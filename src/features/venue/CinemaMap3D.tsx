import React, { useRef, useMemo, useState, useLayoutEffect, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useDemandRenderManager } from '../../lib/performanceManager';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Section, SelectedSeat } from '../../types';
import { useBookingStore } from '../../store/useBookingStore';
import { formatPrice } from '../../lib/money';
import { SeatViewHeadControls } from './SeatViewHeadControls';
import { Pill, Tooltip } from '../../ui';

interface CinemaMap3DProps {
  sections: Section[];
  onSelectSection?: (sectionId: string) => void;
}

interface CinemaSeatInstance {
  instanceId: number;
  sectionId: string;
  sectionName: string;
  row: string;
  number: number;
  priceNPR: number;
  tier: string;
  position: [number, number, number];
  baseColor: THREE.Color;
  isAccessible?: boolean;
}

const _fabricNormalScale = new THREE.Vector2(0.38, 0.38);

// ─── Procedural Carpet Floor Texture (Dark Neutral Acoustic Weave) ───
function createCarpetTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c8cbd2';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#b4b8c0';
  ctx.lineWidth = 1;
  const step = 16;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 176 + Math.random() * 28;
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 16);
  return tex;
}

// ─── Procedural 256px Tiling Fabric Normal Map for Seats ───
function createFabricNormalTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Subtle twill weave + micro grain
      const twill = Math.sin((x + y * 0.5) * 0.85) * 14;
      const cross = Math.cos((x * 0.5 - y) * 0.85) * 10;
      const grain = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const nx = 128 + twill + (grain - 0.5) * 12;
      const ny = 128 + cross + (grain - 0.5) * 12;
      d[idx] = Math.max(0, Math.min(255, nx));
      d[idx + 1] = Math.max(0, Math.min(255, ny));
      d[idx + 2] = 248;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

// ─── Dark Cinematic Screen Texture (Deep blue-to-dusk gradient with soft stars) ───
function createCinematicScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Deep blue-to-warm-dusk gradient (matches mockup, peaks ~75% without clipping)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  baseGrad.addColorStop(0.0, '#0b1628');
  baseGrad.addColorStop(0.36, '#1c3154');
  baseGrad.addColorStop(0.68, '#384e73');
  baseGrad.addColorStop(0.88, '#7b6b6a');
  baseGrad.addColorStop(1.0, '#b28e78');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // A few soft stars in the upper twilight sky
  for (let s = 0; s < 36; s++) {
    const sx = (Math.sin(s * 91.3 + 4.7) * 0.5 + 0.5) * canvas.width;
    const sy = (Math.cos(s * 57.1 + 9.2) * 0.5 + 0.5) * (canvas.height * 0.62);
    const sr = 0.8 + (Math.sin(s * 29.7) * 0.5 + 0.5) * 1.4;
    const sa = 0.18 + (Math.cos(s * 43.9) * 0.5 + 0.5) * 0.35;
    const starGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 2.2);
    starGrad.addColorStop(0.0, `rgba(215, 228, 248, ${sa.toFixed(2)})`);
    starGrad.addColorStop(1.0, 'rgba(215, 228, 248, 0.0)');
    ctx.fillStyle = starGrad;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dithering noise to eliminate banding
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * 3;
    data[i] = Math.min(255, Math.max(0, data[i] + noise));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
  }
  ctx.putImageData(imgData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

// ─── Small Wheelchair Icon Geometry for Accessible Seats ───
function buildWheelchairGeometry(): THREE.BufferGeometry {
  // 1. Head circle
  const head = new THREE.CylinderGeometry(0.014, 0.014, 0.008, 12);
  head.rotateX(Math.PI / 2);
  head.translate(-0.01, 0.046, 0);

  // 2. Wheel ring
  const wheel = new THREE.TorusGeometry(0.028, 0.006, 8, 16);
  wheel.translate(-0.016, -0.012, 0);

  // 3. Spine / Back
  const back = new THREE.BoxGeometry(0.007, 0.044, 0.008);
  back.translate(-0.016, 0.016, 0);

  // 4. Seat
  const seat = new THREE.BoxGeometry(0.034, 0.007, 0.008);
  seat.translate(0.001, -0.005, 0);

  // 5. Leg rest
  const leg = new THREE.BoxGeometry(0.007, 0.028, 0.008);
  leg.translate(0.018, -0.019, 0);

  const wheelchair = mergeGeometries([head, wheel, back, seat, leg], false);
  return wheelchair;
}

// ─── Seat Geometries (Rounded Merged BufferGeometry per Tier) ───
// Built natively facing -Z (screen), with backrests at +Z (back wall)

function createRoundedPart(
  width: number,
  height: number,
  depth: number,
  radius: number,
  bevelSegments: number = 2
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -depth / 2;
  const w = width;
  const h = depth;
  const r = Math.min(radius, w / 2, h / 2);

  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);

  const extrudeSettings = {
    steps: 1,
    depth: Math.max(0.01, height - r * 2),
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelOffset: 0,
    bevelSegments: bevelSegments,
  };

  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

function paintGeometry(geo: THREE.BufferGeometry, r: number, g: number, b: number): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  const count = nonIndexed.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

function buildReclinerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Base pedestal (dark)
  const base = createRoundedPart(0.72, 0.07, 0.68, 0.018, 1);
  base.translate(0, 0.035, 0.02);
  parts.push(paintGeometry(base, 0.32, 0.32, 0.35));

  // 2. Plush seat cushion (~75cm wide recliner overall)
  const cushion = createRoundedPart(0.54, 0.16, 0.50, 0.03, 2);
  cushion.translate(0, 0.145, -0.05);
  parts.push(paintGeometry(cushion, 1.0, 1.0, 1.0));

  // 3. Curved reclined backrest
  const back = createRoundedPart(0.54, 0.50, 0.11, 0.028, 2);
  const backM = new THREE.Matrix4().makeRotationX(0.20);
  backM.setPosition(0, 0.44, 0.19);
  back.applyMatrix4(backM);
  parts.push(paintGeometry(back, 1.0, 1.0, 1.0));

  // 4. Taller sculpted headrest pillow
  const head = createRoundedPart(0.38, 0.20, 0.10, 0.035, 2);
  const headM = new THREE.Matrix4().makeRotationX(0.12);
  headM.setPosition(0, 0.74, 0.25);
  head.applyMatrix4(headM);
  parts.push(paintGeometry(head, 1.0, 1.0, 1.0));

  // 5. Thicker rolled armrests (slightly darker than seat fabric)
  const armL = createRoundedPart(0.11, 0.22, 0.56, 0.035, 2);
  armL.translate(-0.32, 0.25, -0.03);
  parts.push(paintGeometry(armL, 0.76, 0.76, 0.78));
  const armR = createRoundedPart(0.11, 0.22, 0.56, 0.035, 2);
  armR.translate(0.32, 0.25, -0.03);
  parts.push(paintGeometry(armR, 0.76, 0.76, 0.78));

  // 6. Recessed cupholders on both armrests (dark charcoal)
  const cupL = new THREE.CylinderGeometry(0.038, 0.034, 0.025, 12);
  cupL.translate(-0.32, 0.365, -0.20);
  parts.push(paintGeometry(cupL, 0.26, 0.26, 0.30));
  const cupR = new THREE.CylinderGeometry(0.038, 0.034, 0.025, 12);
  cupR.translate(0.32, 0.365, -0.20);
  parts.push(paintGeometry(cupR, 0.26, 0.26, 0.30));

  // 7. Visible angled footrest extending forward (-Z)
  const foot = createRoundedPart(0.52, 0.07, 0.28, 0.025, 2);
  const footM = new THREE.Matrix4().makeRotationX(-0.26);
  footM.setPosition(0, 0.10, -0.40);
  foot.applyMatrix4(footM);
  parts.push(paintGeometry(foot, 0.92, 0.92, 0.92));

  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return merged;
}

function buildPremiumGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Base pedestal (dark)
  const base = createRoundedPart(0.54, 0.06, 0.52, 0.018, 1);
  base.translate(0, 0.03, 0.02);
  parts.push(paintGeometry(base, 0.32, 0.32, 0.35));

  // 2. Rounded seat cushion
  const cushion = createRoundedPart(0.46, 0.13, 0.44, 0.025, 2);
  cushion.translate(0, 0.13, -0.04);
  parts.push(paintGeometry(cushion, 1.0, 1.0, 1.0));

  // 3. Curved backrest
  const back = createRoundedPart(0.46, 0.46, 0.09, 0.022, 2);
  const backM = new THREE.Matrix4().makeRotationX(0.14);
  backM.setPosition(0, 0.42, 0.17);
  back.applyMatrix4(backM);
  parts.push(paintGeometry(back, 1.0, 1.0, 1.0));

  // 4. Separate headrest pad
  const head = createRoundedPart(0.30, 0.15, 0.085, 0.025, 2);
  const headM = new THREE.Matrix4().makeRotationX(0.08);
  headM.setPosition(0, 0.67, 0.21);
  head.applyMatrix4(headM);
  parts.push(paintGeometry(head, 1.0, 1.0, 1.0));

  // 5. Rounded armrests standing slightly proud of the seat
  const armL = createRoundedPart(0.07, 0.19, 0.44, 0.022, 1);
  armL.translate(-0.265, 0.23, -0.02);
  parts.push(paintGeometry(armL, 0.76, 0.76, 0.78));
  const armR = createRoundedPart(0.07, 0.19, 0.44, 0.022, 1);
  armR.translate(0.265, 0.23, -0.02);
  parts.push(paintGeometry(armR, 0.76, 0.76, 0.78));

  // 6. Cupholder on right shared armrest
  const cup = new THREE.CylinderGeometry(0.032, 0.028, 0.022, 12);
  cup.translate(0.265, 0.33, -0.15);
  parts.push(paintGeometry(cup, 0.26, 0.26, 0.30));

  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return merged;
}

function buildStandardGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Base pedestal (dark, ~55cm wide seat)
  const base = createRoundedPart(0.50, 0.055, 0.48, 0.016, 1);
  base.translate(0, 0.028, 0.02);
  parts.push(paintGeometry(base, 0.32, 0.32, 0.35));

  // 2. Rounded seat cushion (bevel ~1.8cm)
  const cushion = createRoundedPart(0.43, 0.115, 0.40, 0.018, 2);
  cushion.translate(0, 0.115, -0.03);
  parts.push(paintGeometry(cushion, 1.0, 1.0, 1.0));

  // 3. Curved backrest
  const back = createRoundedPart(0.43, 0.42, 0.08, 0.018, 2);
  const backM = new THREE.Matrix4().makeRotationX(0.12);
  backM.setPosition(0, 0.39, 0.16);
  back.applyMatrix4(backM);
  parts.push(paintGeometry(back, 1.0, 1.0, 1.0));

  // 4. Separate headrest pad
  const head = createRoundedPart(0.28, 0.13, 0.075, 0.02, 2);
  const headM = new THREE.Matrix4().makeRotationX(0.08);
  headM.setPosition(0, 0.62, 0.195);
  head.applyMatrix4(headM);
  parts.push(paintGeometry(head, 1.0, 1.0, 1.0));

  // 5. Two armrests standing slightly proud of the seat
  const armL = createRoundedPart(0.06, 0.175, 0.40, 0.018, 1);
  armL.translate(-0.245, 0.215, -0.02);
  parts.push(paintGeometry(armL, 0.76, 0.76, 0.78));
  const armR = createRoundedPart(0.06, 0.175, 0.40, 0.018, 1);
  armR.translate(0.245, 0.215, -0.02);
  parts.push(paintGeometry(armR, 0.76, 0.76, 0.78));

  // 6. Small cupholder on shared right armrest
  const cup = new THREE.CylinderGeometry(0.028, 0.025, 0.02, 10);
  cup.translate(0.245, 0.308, -0.14);
  parts.push(paintGeometry(cup, 0.26, 0.26, 0.30));

  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return merged;
}

// ─── Cinema Seat Palette (Muted Navy #2B3552, Deep Brick Red #6B1F27, Amber #F5B335) ───
const TIER_COLORS = {
  recliner: {
    base: new THREE.Color('#6B1F27'),    // Deep brick red
    hover: new THREE.Color('#822933'),   // Gentle brightness lift
    selected: new THREE.Color('#F5B335'),// Warm amber
    sold: new THREE.Color('#1A1B22'),    // Darker, desaturated
  },
  premium: {
    base: new THREE.Color('#2F3A59'),    // Muted navy fabric
    hover: new THREE.Color('#3E4D75'),
    selected: new THREE.Color('#F5B335'),
    sold: new THREE.Color('#1A1B22'),
  },
  standard: {
    base: new THREE.Color('#2B3552'),    // Muted navy fabric
    hover: new THREE.Color('#39476D'),
    selected: new THREE.Color('#F5B335'),
    sold: new THREE.Color('#1A1B22'),
  },
};

function getTierKey(tier: string): 'recliner' | 'premium' | 'standard' {
  const t = tier.toLowerCase();
  if (t.includes('recliner')) return 'recliner';
  if (t.includes('premium') || t.includes('club')) return 'premium';
  return 'standard';
}

// ─── Tone Mapping & WebGL Context Loss Handler (Zero real-time post-processing FBOs) ───
const CinemaToneAndContext: React.FC = () => {
  const { gl } = useThree();

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.2;

    const canvas = gl.domElement;
    const onLost = (e: Event) => {
      e.preventDefault();
      window.dispatchEvent(new Event('webglcontextlost'));
    };
    const onRestored = () => {
      window.dispatchEvent(new Event('webglcontextrestored'));
    };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
    };
  }, [gl]);

  return null;
};

// Scene-level Three.js Resource Disposer for Cinema on Unmount
const CinemaSceneDisposer: React.FC = () => {
  const { scene, gl } = useThree();
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__THREE_RENDERER__ = gl;
    }
    return () => {
      scene.traverse((obj: any) => {
        if (obj.geometry) {
          obj.geometry.dispose();
        }
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((mat: any) => {
              for (const k in mat) {
                if (mat[k]?.isTexture) mat[k].dispose();
              }
              mat.dispose();
            });
          } else {
            for (const k in obj.material) {
              if (obj.material[k]?.isTexture) obj.material[k].dispose();
            }
            obj.material.dispose();
          }
        }
      });
      gl.renderLists?.dispose();
    };
  }, [scene, gl]);
  return null;
};

// Demand loop coordinator inside Cinema Canvas
const CinemaDemandLoopCoordinator: React.FC<{
  isContinuousAnimationActive: boolean;
  domElementRef?: React.RefObject<HTMLDivElement | null>;
}> = ({ isContinuousAnimationActive, domElementRef }) => {
  useDemandRenderManager({ isContinuousAnimationActive, domElementRef });
  return null;
};

const _cinemaTargetV = new THREE.Vector3();
const _cinemaTargetL = new THREE.Vector3();

// ─── Camera Animation Rig ───
const CinemaCameraRig: React.FC<{
  targetPos: [number, number, number];
  targetLookAt: [number, number, number];
  isSeatView: boolean;
  onArrival?: () => void;
}> = ({ targetPos, targetLookAt, isSeatView, onArrival }) => {
  const lookAtRef = useRef(new THREE.Vector3(...targetLookAt));
  const arrivedRef = useRef(false);

  useFrame((state) => {
    _cinemaTargetV.set(targetPos[0], targetPos[1], targetPos[2]);
    _cinemaTargetL.set(targetLookAt[0], targetLookAt[1], targetLookAt[2]);

    // Smooth cubic damping
    state.camera.position.lerp(_cinemaTargetV, 0.05);
    lookAtRef.current.lerp(_cinemaTargetL, 0.05);

    if (!isSeatView) {
      state.camera.lookAt(lookAtRef.current);
    }

    const dist = state.camera.position.distanceTo(_cinemaTargetV);
    if (dist < 0.2 && !arrivedRef.current) {
      arrivedRef.current = true;
      if (onArrival) onArrival();
    } else if (dist >= 0.2) {
      arrivedRef.current = false;
      state.invalidate();
    }
  });

  return null;
};

// ─── Baked Screen Light Spill (Zero real-time lights: additive gradient planes on floor & nearby walls) ───
const CinemaAmbienceGlow: React.FC<{ isSeatView: boolean; isLiteMode: boolean }> = ({ isSeatView: _isSeatView, isLiteMode: _isLiteMode }) => {
  const spillTexture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    // Soft blue-to-warm-orange screen wash fading smoothly with distance
    const g = ctx.createRadialGradient(256, 40, 10, 256, 180, 320);
    g.addColorStop(0.00, 'rgba(186, 154, 130, 0.52)'); // warm dusk horizon spill near screen
    g.addColorStop(0.32, 'rgba(104, 138, 196, 0.34)'); // cool blue wash across front floor/rows
    g.addColorStop(0.68, 'rgba(72, 102, 158, 0.12)');
    g.addColorStop(1.00, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    return new THREE.CanvasTexture(c);
  }, []);

  const wallSpillTexture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(24, 128, 6, 24, 128, 122);
    g.addColorStop(0.00, 'rgba(130, 152, 198, 0.34)');
    g.addColorStop(0.45, 'rgba(166, 140, 126, 0.14)');
    g.addColorStop(1.00, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }, []);

  return (
    <group>
      {/* Baked floor & front-row light spill fading with distance from screen */}
      <mesh position={[0, 0.03, -6.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[22, 14]} />
        <meshBasicMaterial
          map={spillTexture}
          transparent
          opacity={0.72}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {/* Left nearby wall screen spill */}
      <mesh position={[-12.48, 4.4, -7.2]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[14, 9.6]} />
        <meshBasicMaterial
          map={wallSpillTexture}
          transparent
          opacity={0.32}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {/* Right nearby wall screen spill */}
      <mesh position={[12.48, 4.4, -7.2]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[14, 9.6]} />
        <meshBasicMaterial
          map={wallSpillTexture}
          transparent
          opacity={0.32}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
};

// ─── Step 3: Pure Clean Movie Screen with Sharp Bezel & Cinematic Art ───
const CleanCinematicScreen: React.FC = () => {
  const curveGeometry = useMemo(() => {
    const width = 18.2;
    const height = 7.6;
    const segments = 32;
    const radius = 24;
    const geo = new THREE.PlaneGeometry(width, height, segments, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = -(x * x) / (2 * radius);
      pos.setZ(i, z);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const screenTexture = useMemo(() => createCinematicScreenTexture(), []);

  return (
    <group position={[0, 4.3, -13.5]} rotation={[-0.08, 0, 0]}>
      {/* 1. Outer Backing Plate / Shadow Housing */}
      <mesh geometry={curveGeometry} position={[0, 0, -0.06]} scale={[1.02, 1.03, 1]}>
        <meshStandardMaterial color="#040508" roughness={0.9} metalness={0.1} side={THREE.DoubleSide} />
      </mesh>

      {/* 2. Thin Dark Architectural Bezel Frame (Sharp, High-Contrast Perimeter) */}
      {/* Top Bezel Bar */}
      <mesh position={[0, 3.83, -0.01]}>
        <boxGeometry args={[18.35, 0.06, 0.08]} />
        <meshStandardMaterial color="#07080c" roughness={0.38} metalness={0.82} />
      </mesh>
      {/* Bottom Bezel Bar */}
      <mesh position={[0, -3.83, -0.01]}>
        <boxGeometry args={[18.35, 0.06, 0.08]} />
        <meshStandardMaterial color="#07080c" roughness={0.38} metalness={0.82} />
      </mesh>
      {/* Left Bezel Pillar */}
      <mesh position={[-9.14, 0, -1.74]}>
        <boxGeometry args={[0.07, 7.72, 0.08]} />
        <meshStandardMaterial color="#07080c" roughness={0.38} metalness={0.82} />
      </mesh>
      {/* Right Bezel Pillar */}
      <mesh position={[9.14, 0, -1.74]}>
        <boxGeometry args={[0.07, 7.72, 0.08]} />
        <meshStandardMaterial color="#07080c" roughness={0.38} metalness={0.82} />
      </mesh>

      {/* 3. Emissive Screen Surface (Muted dusk gradient, 0.78 emissive intensity: 70-80% brightness) */}
      <mesh geometry={curveGeometry}>
        <meshStandardMaterial
          map={screenTexture}
          emissive="#ffffff"
          emissiveMap={screenTexture}
          emissiveIntensity={0.78}
          roughness={0.85}
          metalness={0.02}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
};

// ─── Step 2: Modern Multiplex Hall Architecture ───
// Sloped carpet floor, 11 tiered risers, vertical wood acoustic slats, warm sconces, cove ceiling
const ModernMultiplexHall: React.FC<{ carpetTexture: THREE.CanvasTexture; isSeatView: boolean }> = ({ carpetTexture, isSeatView: _isSeatView }) => {
  // 11 dedicated row riser heights & Z positions matching rows A through K (1.08m spacing)
  const rowRisers = useMemo(() => {
    return Array.from({ length: 11 }).map((_, idx) => {
      const rowLetter = String.fromCharCode('A'.charCodeAt(0) + idx);
      const z = -3.80 + idx * 1.08;
      const y = 0.38 + idx * 0.28;
      return { row: rowLetter, y, z };
    });
  }, []);

  return (
    <group>
      {/* 1. Main Dark Carpeted Auditorium Subfloor (#1A1B22) */}
      <mesh position={[0, -0.3, 0]}>
        <boxGeometry args={[26, 0.6, 32]} />
        <meshStandardMaterial map={carpetTexture} roughness={0.92} color="#1A1B22" />
      </mesh>

      {/* Continuous Center Aisle Runner along Subfloor */}
      <mesh position={[0, 0.005, 3.5]}>
        <boxGeometry args={[1.7, 0.01, 26]} />
        <meshStandardMaterial color="#15161c" roughness={0.95} />
      </mesh>

      {/* 2. 11 Stepped Tier Risers with Baked AO Strips & Thin Warm Aisle Step-Lights */}
      {rowRisers.map((riser, idx) => (
        <group key={`riser-${idx}`}>
          {/* Carpeted riser block */}
          <mesh position={[0, riser.y / 2, riser.z]}>
            <boxGeometry args={[21.5, riser.y, 1.08]} />
            <meshStandardMaterial map={carpetTexture} roughness={0.92} color="#1A1B22" />
          </mesh>

          {/* Faint baked AO strip under seat row */}
          <mesh position={[0, riser.y + 0.001, riser.z + 0.12]}>
            <boxGeometry args={[17.8, 0.002, 0.72]} />
            <meshBasicMaterial color="#07080b" transparent opacity={0.45} />
          </mesh>

          {/* Center Aisle Runner */}
          <mesh position={[0, riser.y + 0.003, riser.z]}>
            <boxGeometry args={[1.7, 0.006, 1.08]} />
            <meshStandardMaterial color="#111217" roughness={0.95} />
          </mesh>

          {/* Thin warm light strip along front edge of each step (#FFB86B) */}
          <mesh position={[0, riser.y + 0.003, riser.z - 0.54]}>
            <boxGeometry args={[19.2, 0.005, 0.014]} />
            <meshStandardMaterial color="#FFB86B" emissive="#FFB86B" emissiveIntensity={1.05} roughness={0.45} />
          </mesh>
          <mesh position={[-8.8, riser.y + 0.003, riser.z - 0.54]}>
            <boxGeometry args={[1.35, 0.006, 0.016]} />
            <meshStandardMaterial color="#FFB86B" emissive="#FFB86B" emissiveIntensity={1.15} roughness={0.45} />
          </mesh>
          <mesh position={[8.8, riser.y + 0.003, riser.z - 0.54]}>
            <boxGeometry args={[1.35, 0.006, 0.016]} />
            <meshStandardMaterial color="#FFB86B" emissive="#FFB86B" emissiveIntensity={1.15} roughness={0.45} />
          </mesh>

          {/* Left & Right Aisle Runners */}
          <mesh position={[-8.8, riser.y + 0.002, riser.z]}>
            <boxGeometry args={[1.5, 0.005, 1.08]} />
            <meshStandardMaterial color="#0b0b0d" roughness={0.95} />
          </mesh>
          <mesh position={[8.8, riser.y + 0.002, riser.z]}>
            <boxGeometry args={[1.5, 0.005, 1.08]} />
            <meshStandardMaterial color="#0b0b0d" roughness={0.95} />
          </mesh>

          {/* Subtle front riser nose trim */}
          <mesh position={[0, riser.y, riser.z - 0.54]}>
            <boxGeometry args={[21.5, 0.02, 0.02]} />
            <meshStandardMaterial color="#18181c" roughness={0.75} />
          </mesh>
        </group>
      ))}

      {/* 3. Side Walls: Left Plum-Grey (#32242E), Right Navy-Grey (#242B3D) Acoustic Panels */}
      <mesh position={[-12.8, 5.5, 0]}>
        <boxGeometry args={[0.5, 12, 32]} />
        <meshStandardMaterial
          color="#32242E"
          emissive="#2b1e28"
          emissiveIntensity={0.22}
          roughness={0.86}
        />
      </mesh>
      <mesh position={[12.8, 5.5, 0]}>
        <boxGeometry args={[0.5, 12, 32]} />
        <meshStandardMaterial
          color="#242B3D"
          emissive="#1b2234"
          emissiveIntensity={0.22}
          roughness={0.86}
        />
      </mesh>
      {/* Subtle lighter acoustic wash near screen on left & right walls */}
      <mesh position={[-12.53, 4.6, -7.5]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[12, 8.5]} />
        <meshStandardMaterial color="#372b36" roughness={0.88} transparent opacity={0.42} />
      </mesh>
      <mesh position={[12.53, 4.6, -7.5]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[12, 8.5]} />
        <meshStandardMaterial color="#2a3145" roughness={0.88} transparent opacity={0.42} />
      </mesh>

      {/* Front-left Door + Illuminated Green EXIT Sign */}
      <group position={[-12.50, 1.3, -10.8]}>
        <mesh>
          <boxGeometry args={[0.08, 2.4, 1.2]} />
          <meshStandardMaterial color="#0b0c10" roughness={0.8} />
        </mesh>
        <mesh position={[0.04, 1.48, 0]}>
          <boxGeometry args={[0.06, 0.22, 0.48]} />
          <meshStandardMaterial color="#0b0f0d" roughness={0.5} />
        </mesh>
        <mesh position={[0.075, 1.48, 0]}>
          <boxGeometry args={[0.01, 0.14, 0.38]} />
          <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={0.85} />
        </mesh>
      </group>

      {/* 4. Visible Vertical Panel Seams & Small Wall Speakers */}
      {Array.from({ length: 18 }).map((_, i) => {
        const z = -12.5 + i * 1.52;
        return (
          <group key={`seam-pair-${i}`}>
            <mesh position={[-12.52, 5.5, z]}>
              <boxGeometry args={[0.04, 10.5, 0.045]} />
              <meshStandardMaterial color="#181218" roughness={0.78} />
            </mesh>
            <mesh position={[12.52, 5.5, z]}>
              <boxGeometry args={[0.04, 10.5, 0.045]} />
              <meshStandardMaterial color="#12151f" roughness={0.78} />
            </mesh>
          </group>
        );
      })}
      {[-7, -1, 5].map((z, idx) => (
        <group key={`wall-speaker-${idx}`}>
          <mesh position={[-12.42, 5.4, z]}>
            <boxGeometry args={[0.2, 0.44, 0.3]} />
            <meshStandardMaterial color="#14161e" roughness={0.7} metalness={0.2} />
          </mesh>
          <mesh position={[-12.42, 5.05, z]}>
            <boxGeometry args={[0.06, 0.06, 0.14]} />
            <meshBasicMaterial color="#e8cfa8" transparent opacity={0.35} />
          </mesh>
          <mesh position={[12.42, 5.4, z]}>
            <boxGeometry args={[0.2, 0.44, 0.3]} />
            <meshStandardMaterial color="#1a1419" roughness={0.7} metalness={0.2} />
          </mesh>
          <mesh position={[12.42, 5.05, z]}>
            <boxGeometry args={[0.06, 0.06, 0.14]} />
            <meshBasicMaterial color="#e8cfa8" transparent opacity={0.35} />
          </mesh>
        </group>
      ))}

      {/* Clean Dark Acoustic Ceiling (seals flush to walls, zero stray cove strips) + 8 Downlights */}
      <group position={[0, 10.5, 0]}>
          {/* Main Dark Acoustic Ceiling Cloud Plane */}
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[26.2, 0.35, 32]} />
            <meshStandardMaterial color="#0c0d12" roughness={0.94} />
          </mesh>

          {/* 4. 8 Architectural Recessed Downlights in 2 clean rows above the aisles */}
          {[-7, -2, 3, 8].map((pz, idx) => (
            <group key={`downlight-row-${idx}`}>
              {/* Left Aisle Downlight */}
              <group position={[-8.8, -0.18, pz]}>
                {/* Matte slate outer trim ring */}
                <mesh>
                  <cylinderGeometry args={[0.20, 0.20, 0.035, 16]} />
                  <meshStandardMaterial color="#131620" roughness={0.5} metalness={0.6} />
                </mesh>
                {/* Warm frosted lens */}
                <mesh position={[0, -0.015, 0]}>
                  <cylinderGeometry args={[0.11, 0.11, 0.015, 16]} />
                  <meshBasicMaterial color="#fef3c7" />
                </mesh>
              </group>

              {/* Right Aisle Downlight */}
              <group position={[8.8, -0.18, pz]}>
                {/* Matte slate outer trim ring */}
                <mesh>
                  <cylinderGeometry args={[0.20, 0.20, 0.035, 16]} />
                  <meshStandardMaterial color="#131620" roughness={0.5} metalness={0.6} />
                </mesh>
                {/* Warm frosted lens */}
                <mesh position={[0, -0.015, 0]}>
                  <cylinderGeometry args={[0.11, 0.11, 0.015, 16]} />
                  <meshBasicMaterial color="#fef3c7" />
                </mesh>
              </group>
            </group>
          ))}
        </group>

      {/* 7. Low Front Stage Platform */}
      <mesh position={[0, 0.15, -13.0]}>
        <boxGeometry args={[20, 0.3, 2.5]} />
        <meshStandardMaterial color="#0c0e16" roughness={0.8} />
      </mesh>
    </group>
  );
};

// ─── Per-tier Instanced Mesh component ───
interface TierSeatsMeshProps {
  seatsData: CinemaSeatInstance[];
  tierKey: 'recliner' | 'premium' | 'standard';
  geometry: THREE.BufferGeometry;
  bumpMap: THREE.Texture;
  soldKeys: string[];
  selectedSeats: SelectedSeat[];
  activeSeatKey?: string | null;
  hoveredInstanceId: number | null;
  onHoverSeat: (seat: CinemaSeatInstance | null) => void;
  onSeatClick: (seat: CinemaSeatInstance) => void;
}

const TierSeatsMesh: React.FC<TierSeatsMeshProps> = ({
  seatsData,
  tierKey,
  geometry,
  bumpMap,
  soldKeys,
  selectedSeats,
  activeSeatKey,
  hoveredInstanceId,
  onHoverSeat,
  onSeatClick,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const { invalidate } = useThree();
  const colors = TIER_COLORS[tierKey];

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || seatsData.length === 0) return;

    const dummy = new THREE.Object3D();

    seatsData.forEach((seat, idx) => {
      dummy.position.set(...seat.position);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);

      const seatKey = `${seat.row}-${seat.number}`;
      const isSold = soldKeys.includes(seatKey);
      const isActive = activeSeatKey === `${seat.sectionId}:${seatKey}`;
      const isSelected = selectedSeats.some(
        (s) => s.sectionId === seat.sectionId && `${s.row}-${s.number}` === seatKey
      );
      const isHovered = seat.instanceId === hoveredInstanceId;

      if (isSelected || isActive) {
        mesh.setColorAt(idx, colors.selected);
      } else if (isHovered) {
        mesh.setColorAt(idx, colors.hover);
      } else if (isSold) {
        mesh.setColorAt(idx, colors.sold);
      } else {
        mesh.setColorAt(idx, colors.base);
      }
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [seatsData, selectedSeats, soldKeys, activeSeatKey, hoveredInstanceId, colors, invalidate]);

  const lastCinemaPointerMove = useRef(0);

  if (seatsData.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, undefined, seatsData.length]}
      count={seatsData.length}
      frustumCulled={false}
      onPointerMove={(e) => {
        e.stopPropagation();
        const now = performance.now();
        if (now - lastCinemaPointerMove.current < 32) return; // ~30 Hz throttle
        lastCinemaPointerMove.current = now;
        if (e.instanceId !== undefined && e.instanceId < seatsData.length) {
          onHoverSeat(seatsData[e.instanceId]);
        }
      }}
      onPointerOut={() => {
        onHoverSeat(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.instanceId !== undefined && e.instanceId < seatsData.length) {
          onSeatClick(seatsData[e.instanceId]);
        }
      }}
    >
      <meshStandardMaterial
        vertexColors
        roughness={0.85}
        metalness={0.03}
        envMapIntensity={0.4}
        normalMap={bumpMap}
        normalScale={_fabricNormalScale}
      />
    </instancedMesh>
  );
};

// ─── Small Wheelchair Icon Badge Instanced Mesh for Accessible Seats ───
const AccessibleSeatMarks: React.FC<{
  seatsData: CinemaSeatInstance[];
  soldKeys: string[];
}> = ({ seatsData, soldKeys }) => {
  const accessibleSeats = useMemo(() => {
    return seatsData.filter((s) => s.isAccessible && !soldKeys.includes(`${s.row}-${s.number}`));
  }, [seatsData, soldKeys]);

  const wheelchairGeo = useMemo(() => buildWheelchairGeometry(), []);
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || accessibleSeats.length === 0) return;

    const dummy = new THREE.Object3D();
    accessibleSeats.forEach((seat, idx) => {
      dummy.position.set(seat.position[0], seat.position[1] + 0.69, seat.position[2] + 0.22);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });

    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [accessibleSeats]);

  if (accessibleSeats.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[wheelchairGeo, undefined, accessibleSeats.length]}
      count={accessibleSeats.length}
      frustumCulled={false}
    >
      <meshBasicMaterial color="#f8fafc" />
    </instancedMesh>
  );
};

// ─── Light Crowd on ~38% of Sold Seats (Muted colors, InstancedMesh, skipped in Lite mode) ───
const CinemaCrowdSpectators: React.FC<{
  seatsData: CinemaSeatInstance[];
  soldKeys: string[];
  isLiteMode: boolean;
}> = ({ seatsData, soldKeys, isLiteMode }) => {
  const crowdSeats = useMemo(() => {
    if (isLiteMode) return [];
    const soldSet = new Set(soldKeys);
    return seatsData.filter((s, idx) => {
      if (!soldSet.has(`${s.row}-${s.number}`)) return false;
      // ~38% of sold seats have a seated person
      const h = ((Math.sin((s.number * 31 + idx * 17) * 12.9898) * 43758.5453) % 1 + 1) % 1;
      return h < 0.38;
    });
  }, [seatsData, soldKeys, isLiteMode]);

  const personGeo = useMemo(() => {
    const torso = new THREE.BoxGeometry(0.32, 0.36, 0.22).toNonIndexed();
    torso.translate(0, 0.34, -0.02);
    const head = new THREE.SphereGeometry(0.105, 8, 8).toNonIndexed();
    head.translate(0, 0.62, -0.02);
    const merged = mergeGeometries([torso, head], false);
    merged.computeVertexNormals();
    return merged;
  }, []);

  const meshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || crowdSeats.length === 0) return;

    const palette = [
      new THREE.Color('#475569'),
      new THREE.Color('#52525b'),
      new THREE.Color('#78716c'),
      new THREE.Color('#6b3f47'),
      new THREE.Color('#3f4e45'),
      new THREE.Color('#8c8274'),
    ];

    if (!mesh.instanceColor || mesh.instanceColor.count !== crowdSeats.length) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(crowdSeats.length * 3),
        3
      );
    }

    const dummy = new THREE.Object3D();
    crowdSeats.forEach((seat, idx) => {
      dummy.position.set(seat.position[0], seat.position[1], seat.position[2]);
      dummy.rotation.set(0, ((idx % 5) - 2) * 0.04, 0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      mesh.setColorAt(idx, palette[(seat.number + idx) % palette.length]);
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [crowdSeats]);

  if (isLiteMode || crowdSeats.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[personGeo, undefined, crowdSeats.length]}
      count={crowdSeats.length}
      frustumCulled={false}
    >
      <meshStandardMaterial roughness={0.86} metalness={0.02} />
    </instancedMesh>
  );
};

// ─── Main CinemaMap3D Component ───
export const CinemaMap3D: React.FC<CinemaMap3DProps> = ({
  sections,
  onSelectSection,
}) => {
  // Narrow Zustand selectors to prevent unnecessary re-renders of the 3D scene
  const activeSeat = useBookingStore((s) => s.activeSeat);
  const flyToSeat = useBookingStore((s) => s.flyToSeat);
  const cameraMode = useBookingStore((s) => s.cameraMode);
  const setCameraMode = useBookingStore((s) => s.setCameraMode);
  const selectedSeats = useBookingStore((s) => s.selectedSeats);
  const toggleSeat = useBookingStore((s) => s.toggleSeat);
  const getSoldSeatKeys = useBookingStore((s) => s.getSoldSeatKeys);
  const isLiteMode = useBookingStore((s) => s.isLiteMode);

  const [hoveredSeat, setHoveredSeat] = useState<CinemaSeatInstance | null>(null);
  const [seatHintVisible, setSeatHintVisible] = useState(true);

  const activeSeatKey = activeSeat
    ? `${activeSeat.sectionId}:${activeSeat.row}-${activeSeat.number}`
    : null;

  useEffect(() => {
    if (!cameraMode || cameraMode !== 'seatview') return;
    setSeatHintVisible(true);
    const timer = setTimeout(() => setSeatHintVisible(false), 4000);
    return () => clearTimeout(timer);
  }, [cameraMode, activeSeatKey]);

  const soldKeys = useMemo(() => getSoldSeatKeys(), [getSoldSeatKeys]);

  // Geometries and procedural textures (compiled once)
  const reclinerGeo = useMemo(() => buildReclinerGeometry(), []);
  const premiumGeo = useMemo(() => buildPremiumGeometry(), []);
  const standardGeo = useMemo(() => buildStandardGeometry(), []);
  const fabricBump = useMemo(() => createFabricNormalTexture(), []);
  const carpetTexture = useMemo(() => createCarpetTexture(), []);

  useEffect(() => {
    return () => {
      reclinerGeo.dispose();
      premiumGeo.dispose();
      standardGeo.dispose();
      fabricBump.dispose();
      carpetTexture.dispose();
    };
  }, [reclinerGeo, premiumGeo, standardGeo, fabricBump, carpetTexture]);

  // Generate All Individual Cinema Seats
  const seatsData = useMemo(() => {
    const list: CinemaSeatInstance[] = [];
    let currentId = 0;

    sections.forEach((section) => {
      const tierKey = getTierKey(section.tier);

      const baseCol = TIER_COLORS[tierKey].base;
      const startLetterCode = (section.startRowLetter || 'A').charCodeAt(0);

      for (let r = 0; r < section.rows; r++) {
        const rowLetter = String.fromCharCode(startLetterCode + r);
        // Even row spacing 108 cm (1.08m), flush on riser top
        const letterIndex = Math.max(0, rowLetter.charCodeAt(0) - 'A'.charCodeAt(0));
        const rowZ = -3.80 + letterIndex * 1.08;
        const rowY = 0.38 + letterIndex * 0.28;
        const halfSeats = Math.ceil(section.seatsPerRow / 2);
        const seatPitch = tierKey === 'recliner' ? 1.24 : tierKey === 'premium' ? 0.98 : 0.88;

        for (let s = 0; s < section.seatsPerRow; s++) {
          const seatNum = s + 1;
          const aisleOffset = s >= halfSeats ? 0.90 : -0.90;
          const seatX = (s - section.seatsPerRow / 2 + 0.5) * seatPitch + aisleOffset;
          const isAccessible = (rowLetter === 'A' || rowLetter === 'F') && (seatNum === 1 || seatNum === section.seatsPerRow);
          const h = ((Math.sin((letterIndex + 1) * 127.1 + (s + 1) * 311.7) * 43758.5453) % 1 + 1) % 1;
          const seatCol = baseCol.clone().multiplyScalar(0.93 + h * 0.14);

          list.push({
            instanceId: currentId++,
            sectionId: section.id,
            sectionName: section.name.en,
            row: rowLetter,
            number: seatNum,
            priceNPR: section.priceNPR,
            tier: section.tier,
            position: [seatX, rowY, rowZ],
            baseColor: seatCol,
            isAccessible,
          });
        }
      }
    });

    return list;
  }, [sections]);

  // Split seats by tier for instanced meshes
  const { reclinerSeats, premiumSeats, standardSeats } = useMemo(() => {
    const r: CinemaSeatInstance[] = [];
    const p: CinemaSeatInstance[] = [];
    const s: CinemaSeatInstance[] = [];

    seatsData.forEach((seat) => {
      const tk = getTierKey(seat.tier);
      if (tk === 'recliner') {
        r.push({ ...seat, instanceId: r.length });
      } else if (tk === 'premium') {
        p.push({ ...seat, instanceId: p.length });
      } else {
        s.push({ ...seat, instanceId: s.length });
      }
    });

    return { reclinerSeats: r, premiumSeats: p, standardSeats: s };
  }, [seatsData]);

  // Debug hook
  useLayoutEffect(() => {
    (window as any).__CINEMA_DEBUG__ = {
      seatsCount: seatsData.length,
      first3Positions: seatsData.slice(0, 3).map((s) => s.position),
      seatsData,
    };
  }, [seatsData]);

  // Handle Seat Click (Fly into exact eye position)
  const handleSeatClick = (seat: CinemaSeatInstance) => {
    const seatKey = `${seat.row}-${seat.number}`;
    if (soldKeys.includes(seatKey)) return;

    // Eye position: seat.x, seat.y + 1.1m, seat.z
    const eyePos: [number, number, number] = [
      seat.position[0],
      seat.position[1] + 1.1,
      seat.position[2],
    ];
    // Aim directly at screen center
    const targetLook: [number, number, number] = [0, 4.3, -13.5];

    flyToSeat({
      sectionId: seat.sectionId,
      sectionName: seat.sectionName,
      row: seat.row,
      number: seat.number,
      priceNPR: seat.priceNPR,
      tier: seat.tier,
      cameraPosition: eyePos,
      cameraTarget: targetLook,
    });

    if (onSelectSection) onSelectSection(seat.sectionId);
  };

  // Overview Camera position: Closer & lower (~5.6m height) so seats fill ~60% width and screen stays visible
  const overviewPos: [number, number, number] = [6.8, 5.6, 10.6];
  const overviewTarget: [number, number, number] = [-0.4, 2.5, -3.5];

  const targetPos = activeSeat ? activeSeat.cameraPosition : overviewPos;
  const targetLookAt = activeSeat ? activeSeat.cameraTarget : overviewTarget;
  const isSeatView = cameraMode === 'seatview';

  // Best Available (1 to 8 contiguous seats in prime central rows)
  const handleBestAvailable = (count: number = 2) => {
    const rows = Array.from(new Set(seatsData.map((s) => s.row)));
    const midIdx = Math.floor(rows.length * 0.5);
    const sortedRows = [...rows].sort((a, b) => {
      const distA = Math.abs(rows.indexOf(a) - midIdx);
      const distB = Math.abs(rows.indexOf(b) - midIdx);
      return distA - distB;
    });

    for (const r of sortedRows) {
      const rowSeats = seatsData
        .filter((s) => s.row === r)
        .sort((a, b) => a.number - b.number);

      for (let i = 0; i <= rowSeats.length - count; i++) {
        const candidateRun = rowSeats.slice(i, i + count);
        const allAvailable = candidateRun.every(
          (s) => !soldKeys.includes(`${s.row}-${s.number}`) && !selectedSeats.some((sel) => sel.sectionId === s.sectionId && `${sel.row}-${sel.number}` === `${s.row}-${s.number}`)
        );
        if (allAvailable) {
          candidateRun.forEach((seat) => {
            toggleSeat({
              sectionId: seat.sectionId,
              row: seat.row,
              number: seat.number,
              tier: seat.tier,
              priceNPR: seat.priceNPR,
            });
          });
          handleSeatClick(candidateRun[0]);
          return;
        }
      }
    }
  };

  const containerRef = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={containerRef}
      className="w-full h-full relative select-none"
      onPointerDown={() => setSeatHintVisible(false)}
    >
      {/* Top-right Best Available Pill (Overview only) */}
      {!activeSeat && (
        <div className="absolute top-3.5 right-4 z-30 pointer-events-auto hidden sm:block">
          <Pill className="py-1 px-2.5 gap-2">
            <span className="text-[#8A8A90]">Best available</span>
            <div className="flex items-center gap-1">
              {[1, 2, 4].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => handleBestAvailable(count)}
                  className="px-2 py-0.5 rounded-[6px] text-[11px] font-medium bg-[#17171A] hover:bg-[#F5B335] hover:text-[#0A0A0B] text-[#EDEDED] transition-colors duration-150 cursor-pointer tabular-nums"
                >
                  {count}
                </button>
              ))}
            </div>
          </Pill>
        </div>
      )}

      <Canvas
        frameloop="demand"
        dpr={[1, 1.5]}
        camera={{ position: overviewPos, fov: 54 }}
        className={`w-full h-full ${isSeatView ? 'cursor-grab active:cursor-grabbing' : ''}`}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        }}
      >
        {/* Demand rendering and tab visibility coordinator (idle when camera settles) */}
        <CinemaDemandLoopCoordinator
          isContinuousAnimationActive={cameraMode === 'flying'}
          domElementRef={containerRef}
        />

        <color attach="background" args={['#0A0B10']} />
        <fog attach="fog" args={['#0A0B10', 22, 65]} />

        {/* Automatic Resource Disposal on Unmount */}
        <CinemaSceneDisposer />

        {/* Screen Light Spill onto front rows, side walls, and floor */}
        <CinemaAmbienceGlow isSeatView={isSeatView} isLiteMode={isLiteMode} />

        {/* Cool Hemisphere + Raised Ambient Fill so darkest surfaces sit at 8-10% + Warm Rear Rim */}
        <hemisphereLight args={['#758ba8', '#252120', 1.55]} />
        <ambientLight intensity={0.95} color="#a0aec0" />
        <directionalLight position={[2, 12, 16]} intensity={1.75} color="#f0d6b8" />
        {/* Front Screen Rim Spill */}
        <directionalLight
          position={[0, 4.3, -13.5]}
          intensity={isSeatView ? 1.15 : 0.90}
          color="#a8c0e0"
        />

        {/* Dynamic Camera Animation Rig */}
        <CinemaCameraRig
          targetPos={targetPos}
          targetLookAt={targetLookAt}
          isSeatView={isSeatView}
          onArrival={() => {
            if (activeSeat && cameraMode === 'flying') {
              setCameraMode('seatview');
            }
          }}
        />

        {/* Head Look-Around with organic breathing sway */}
        {activeSeat && (
          <SeatViewHeadControls
            enabled={isSeatView}
            baseLookAt={activeSeat.cameraTarget}
            seatPos={activeSeat.cameraPosition}
          />
        )}

        {/* High-End Multiplex Hall Architecture */}
        <ModernMultiplexHall carpetTexture={carpetTexture} isSeatView={isSeatView} />

        {/* Clean Movie Screen */}
        <CleanCinematicScreen />

        {/* Subtle Projector Port on Back Wall */}
        <group position={[0, 7.8, 15.8]}>
          <mesh>
            <boxGeometry args={[1.2, 0.6, 0.1]} />
            <meshStandardMaterial color="#111114" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0, -0.06]}>
            <boxGeometry args={[0.45, 0.2, 0.05]} />
            <meshBasicMaterial color="#cbd5e1" transparent opacity={0.45} />
          </mesh>
          <pointLight position={[0, 0, -0.5]} intensity={1.6} distance={26} color="#e2e8f0" />
        </group>

        {/* Instanced Seats */}
        <TierSeatsMesh
          seatsData={reclinerSeats}
          tierKey="recliner"
          geometry={reclinerGeo}
          bumpMap={fabricBump}
          soldKeys={soldKeys}
          selectedSeats={selectedSeats}
          activeSeatKey={activeSeatKey}
          hoveredInstanceId={hoveredSeat && getTierKey(hoveredSeat.tier) === 'recliner' ? hoveredSeat.instanceId : null}
          onHoverSeat={setHoveredSeat}
          onSeatClick={handleSeatClick}
        />

        <TierSeatsMesh
          seatsData={premiumSeats}
          tierKey="premium"
          geometry={premiumGeo}
          bumpMap={fabricBump}
          soldKeys={soldKeys}
          selectedSeats={selectedSeats}
          activeSeatKey={activeSeatKey}
          hoveredInstanceId={hoveredSeat && getTierKey(hoveredSeat.tier) === 'premium' ? hoveredSeat.instanceId : null}
          onHoverSeat={setHoveredSeat}
          onSeatClick={handleSeatClick}
        />

        <TierSeatsMesh
          seatsData={standardSeats}
          tierKey="standard"
          geometry={standardGeo}
          bumpMap={fabricBump}
          soldKeys={soldKeys}
          selectedSeats={selectedSeats}
          activeSeatKey={activeSeatKey}
          hoveredInstanceId={hoveredSeat && getTierKey(hoveredSeat.tier) === 'standard' ? hoveredSeat.instanceId : null}
          onHoverSeat={setHoveredSeat}
          onSeatClick={handleSeatClick}
        />

        {/* Subtle Wheelchair Icon Badge for Accessible Seats */}
        <AccessibleSeatMarks seatsData={seatsData} soldKeys={soldKeys} />

        {/* Light Crowd on ~38% of Sold Seats */}
        <CinemaCrowdSpectators seatsData={seatsData} soldKeys={soldKeys} isLiteMode={isLiteMode} />

        {/* Selected / Active Seat Warm Amber Emissive + Thin Outline */}
        {(() => {
          const highlighted = seatsData.find((s) => {
            const key = `${s.row}-${s.number}`;
            return (
              activeSeatKey === `${s.sectionId}:${key}` ||
              selectedSeats.some((sel) => sel.sectionId === s.sectionId && `${sel.row}-${sel.number}` === key)
            );
          });
          if (!highlighted) return null;
          const tk = getTierKey(highlighted.tier);
          const geo = tk === 'recliner' ? reclinerGeo : tk === 'premium' ? premiumGeo : standardGeo;
          return (
            <group position={highlighted.position}>
              <mesh geometry={geo} scale={[1.03, 1.03, 1.03]}>
                <meshBasicMaterial color="#F5B335" side={THREE.BackSide} transparent opacity={0.85} />
              </mesh>
              <mesh geometry={geo} scale={[1.005, 1.005, 1.005]}>
                <meshStandardMaterial
                  color="#F5B335"
                  emissive="#F5B335"
                  emissiveIntensity={0.35}
                  roughness={0.6}
                />
              </mesh>
            </group>
          );
        })()}

        {/* Tone Mapping & Context Loss Handler */}
        <CinemaToneAndContext />
      </Canvas>

      {/* Seat View Look-Around Guidance Hint (fades after 4s or first interaction) */}
      {isSeatView && (
        <div
          className={`absolute top-3.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-opacity duration-300 ease-studio ${
            seatHintVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <Pill className="text-[11px] text-[#8A8A90] whitespace-nowrap">
            Drag to look around · Double-click to re-center
          </Pill>
        </div>
      )}

      {/* Single-line Hover Tooltip with Amber Price Pill */}
      {hoveredSeat && !activeSeat && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <Tooltip
            label={`${hoveredSeat.sectionName} · Row ${hoveredSeat.row} · Seat ${hoveredSeat.number}`}
            price={formatPrice(hoveredSeat.priceNPR, 'en')}
          />
        </div>
      )}
    </div>
  );
};
