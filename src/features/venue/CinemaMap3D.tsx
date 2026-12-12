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

// ─── Procedural Fabric Bump Texture for Seats ───
function createFabricBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 3) {
    const v = 118 + Math.random() * 20;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }

  for (let x = 0; x < size; x += 4) {
    const v = 122 + Math.random() * 16;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, 0, 1, size);
  }

  for (let i = 0; i < 3000; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const v = 110 + Math.random() * 36;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(px, py, 1, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

// ─── Dark Cinematic Screen Texture (Deep blue-to-dusk gradient with soft stars) ───
function createCinematicScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Deep blue-to-dusk gradient (peaks well below white)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  baseGrad.addColorStop(0.0, '#0b1628');
  baseGrad.addColorStop(0.38, '#172947');
  baseGrad.addColorStop(0.72, '#243b61');
  baseGrad.addColorStop(0.90, '#384a6b');
  baseGrad.addColorStop(1.0, '#4d4759');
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

function buildReclinerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Base pedestal
  const base = createRoundedPart(0.74, 0.08, 0.70, 0.02, 1);
  base.translate(0, 0.04, 0);
  parts.push(base);

  // 2. Soft seat cushion (plush, facing -Z toward screen)
  const cushion = createRoundedPart(0.66, 0.16, 0.52, 0.04, 2);
  cushion.translate(0, 0.15, -0.06);
  parts.push(cushion);

  // 3. Curved backrest (tilted slightly back toward +Z)
  const back = createRoundedPart(0.62, 0.52, 0.11, 0.035, 2);
  const backM = new THREE.Matrix4().makeRotationX(0.18);
  backM.setPosition(0, 0.46, 0.20);
  back.applyMatrix4(backM);
  parts.push(back);

  // 4. Contoured headrest pillow
  const head = createRoundedPart(0.34, 0.16, 0.10, 0.04, 2);
  head.translate(0, 0.74, 0.24);
  parts.push(head);

  // 5. Rounded armrests (Left & Right)
  const armL = createRoundedPart(0.09, 0.20, 0.52, 0.03, 1);
  armL.translate(-0.35, 0.24, -0.04);
  parts.push(armL);
  const armR = createRoundedPart(0.09, 0.20, 0.52, 0.03, 1);
  armR.translate(0.35, 0.24, -0.04);
  parts.push(armR);

  // 6. Recessed cup holders on armrests
  const cupL = new THREE.CylinderGeometry(0.038, 0.038, 0.03, 12).toNonIndexed();
  cupL.translate(-0.35, 0.35, -0.18);
  parts.push(cupL);
  const cupR = new THREE.CylinderGeometry(0.038, 0.038, 0.03, 12).toNonIndexed();
  cupR.translate(0.35, 0.35, -0.18);
  parts.push(cupR);

  // 7. Extended footrest lounge section (forward toward -Z)
  const foot = createRoundedPart(0.56, 0.07, 0.28, 0.03, 2);
  foot.translate(0, 0.09, -0.42);
  parts.push(foot);

  // 8. Outer side structural panels
  const panelL = createRoundedPart(0.03, 0.40, 0.62, 0.02, 1);
  panelL.translate(-0.39, 0.26, 0.02);
  parts.push(panelL);
  const panelR = createRoundedPart(0.03, 0.40, 0.62, 0.02, 1);
  panelR.translate(0.39, 0.26, 0.02);
  parts.push(panelR);

  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return merged;
}

function buildPremiumGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Base pedestal
  const base = createRoundedPart(0.64, 0.07, 0.60, 0.02, 1);
  base.translate(0, 0.035, 0);
  parts.push(base);

  // 2. Thick plush cushion (forward toward -Z)
  const cushion = createRoundedPart(0.56, 0.14, 0.46, 0.035, 2);
  cushion.translate(0, 0.135, -0.04);
  parts.push(cushion);

  // 3. Curved backrest (tilted back toward +Z)
  const back = createRoundedPart(0.52, 0.50, 0.10, 0.03, 2);
  const backM = new THREE.Matrix4().makeRotationX(0.14);
  backM.setPosition(0, 0.43, 0.18);
  back.applyMatrix4(backM);
  parts.push(back);

  // 4. Integrated headrest
  const head = createRoundedPart(0.28, 0.14, 0.09, 0.035, 2);
  head.translate(0, 0.68, 0.22);
  parts.push(head);

  // 5. Rounded armrests
  const armL = createRoundedPart(0.08, 0.18, 0.46, 0.025, 1);
  armL.translate(-0.30, 0.22, -0.02);
  parts.push(armL);
  const armR = createRoundedPart(0.08, 0.18, 0.46, 0.025, 1);
  armR.translate(0.30, 0.22, -0.02);
  parts.push(armR);

  // 6. Right cup holder
  const cup = new THREE.CylinderGeometry(0.035, 0.035, 0.025, 12).toNonIndexed();
  cup.translate(0.30, 0.32, -0.15);
  parts.push(cup);

  // 7. Side panels
  const panelL = createRoundedPart(0.025, 0.36, 0.54, 0.02, 1);
  panelL.translate(-0.33, 0.24, 0.02);
  parts.push(panelL);
  const panelR = createRoundedPart(0.025, 0.36, 0.54, 0.02, 1);
  panelR.translate(0.33, 0.24, 0.02);
  parts.push(panelR);

  // 8. Thin luxury gold piping trim along the backrest top shoulder
  const goldTrim = createRoundedPart(0.53, 0.018, 0.022, 0.008, 1);
  goldTrim.translate(0, 0.65, 0.23);
  parts.push(goldTrim);

  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return merged;
}

function buildStandardGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Base
  const base = createRoundedPart(0.54, 0.06, 0.50, 0.02, 1);
  base.translate(0, 0.03, 0);
  parts.push(base);

  // 2. Rounded seat cushion
  const cushion = createRoundedPart(0.48, 0.11, 0.40, 0.03, 2);
  cushion.translate(0, 0.11, -0.03);
  parts.push(cushion);

  // 3. Curved backrest (tilted back toward +Z)
  const back = createRoundedPart(0.46, 0.44, 0.08, 0.025, 2);
  const backM = new THREE.Matrix4().makeRotationX(0.10);
  backM.setPosition(0, 0.38, 0.16);
  back.applyMatrix4(backM);
  parts.push(back);

  // 4. Slim rounded armrests
  const armL = createRoundedPart(0.06, 0.15, 0.40, 0.02, 1);
  armL.translate(-0.25, 0.20, -0.02);
  parts.push(armL);
  const armR = createRoundedPart(0.06, 0.15, 0.40, 0.02, 1);
  armR.translate(0.25, 0.20, -0.02);
  parts.push(armR);

  // 5. Cup holder on right armrest
  const cup = new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10).toNonIndexed();
  cup.translate(0.25, 0.28, -0.14);
  parts.push(cup);

  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return merged;
}

// ─── Cinema Seat Palette (Muted Navy Standard, Deep Burgundy Recliner, Amber Selected) ───
const TIER_COLORS = {
  recliner: {
    base: new THREE.Color('#5E1A26'),    // Deep burgundy
    hover: new THREE.Color('#752332'),   // Gentle brightness lift
    selected: new THREE.Color('#F5B335'),// Warm amber
    sold: new THREE.Color('#181920'),    // Low-contrast sold
  },
  premium: {
    base: new THREE.Color('#2D3854'),    // Muted slate-navy fabric
    hover: new THREE.Color('#3B4A6E'),
    selected: new THREE.Color('#F5B335'),
    sold: new THREE.Color('#181920'),
  },
  standard: {
    base: new THREE.Color('#26304A'),    // Muted navy fabric
    hover: new THREE.Color('#344263'),
    selected: new THREE.Color('#F5B335'),
    sold: new THREE.Color('#181920'),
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
    gl.toneMappingExposure = 1.38;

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

// ─── Ambience Screen Glow: Reaches front rows, floor, side acoustic panels with <5% slow sine variation ───
const CinemaAmbienceGlow: React.FC<{ isSeatView: boolean; isLiteMode: boolean }> = ({ isSeatView, isLiteMode }) => {
  const lightRefFront = useRef<THREE.SpotLight>(null);
  const lightRefFloor = useRef<THREE.PointLight>(null);
  const lightRefLeftPanel = useRef<THREE.PointLight>(null);
  const lightRefRightPanel = useRef<THREE.PointLight>(null);

  const prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useFrame((state) => {
    // Under 5% brightness variation, slow sine at 0.75 rad/s (~0.12 Hz, strictly < 1 Hz).
    // Steady 1.0 if prefers-reduced-motion or in Lite mode. No sudden changes or flicker.
    const factor = (prefersReducedMotion || isLiteMode)
      ? 1.0
      : 1.0 + 0.038 * Math.sin(state.clock.elapsedTime * 0.75);

    const baseFront = isSeatView ? 2.6 : 2.1;
    const baseFloor = isSeatView ? 1.8 : 1.5;
    const basePanel = isSeatView ? 1.5 : 1.3;

    if (lightRefFront.current) lightRefFront.current.intensity = baseFront * factor;
    if (lightRefFloor.current) lightRefFloor.current.intensity = baseFloor * factor;
    if (lightRefLeftPanel.current) lightRefLeftPanel.current.intensity = basePanel * factor;
    if (lightRefRightPanel.current) lightRefRightPanel.current.intensity = basePanel * factor;
  });

  return (
    <group>
      {/* 1. Cool screen light spill onto front rows, fading with distance */}
      <spotLight
        ref={lightRefFront}
        position={[0, 4.3, -12.5]}
        target-position={[0, 0.9, -2.5]}
        angle={0.95}
        penumbra={0.95}
        color="#9db8dc"
        distance={26}
        decay={1.8}
        intensity={2.1}
      />
      {/* 2. Cool floor ambience wash near the screen */}
      <pointLight
        ref={lightRefFloor}
        position={[0, 1.4, -7.8]}
        color="#8ba6cc"
        distance={18}
        decay={2}
        intensity={1.5}
      />
      {/* 3. Left nearby acoustic wall screen spill */}
      <pointLight
        ref={lightRefLeftPanel}
        position={[-10.4, 4.2, -9.0]}
        color="#8ca8cf"
        distance={16}
        decay={2}
        intensity={1.3}
      />
      {/* 4. Right nearby acoustic wall screen spill */}
      <pointLight
        ref={lightRefRightPanel}
        position={[10.4, 4.2, -9.0]}
        color="#9ab0cf"
        distance={16}
        decay={2}
        intensity={1.3}
      />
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

      {/* 3. Emissive Screen Surface (Dark twilight gradient, 0.85 emissive intensity: brightest without clipping) */}
      <mesh geometry={curveGeometry}>
        <meshStandardMaterial
          map={screenTexture}
          emissive="#ffffff"
          emissiveMap={screenTexture}
          emissiveIntensity={0.85}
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
const ModernMultiplexHall: React.FC<{ carpetTexture: THREE.CanvasTexture; isSeatView: boolean }> = ({ carpetTexture, isSeatView }) => {
  // Part E: 11 dedicated row riser heights & Z positions matching rows A through K smoothly
  const rowRisers = useMemo(() => {
    return Array.from({ length: 11 }).map((_, idx) => {
      const rowLetter = String.fromCharCode('A'.charCodeAt(0) + idx);
      const z = -4.50 + idx * 1.45;
      const y = 0.38 + idx * 0.30;
      return { row: rowLetter, y, z };
    });
  }, []);

  return (
    <group>
      {/* 1. Main Dark Carpeted Auditorium Subfloor (#14151B) */}
      <mesh position={[0, -0.3, 0]}>
        <boxGeometry args={[26, 0.6, 32]} />
        <meshStandardMaterial map={carpetTexture} roughness={0.92} color="#14151B" />
      </mesh>

      {/* Continuous Center Aisle Runner along Subfloor */}
      <mesh position={[0, 0.005, 3.5]}>
        <boxGeometry args={[1.7, 0.01, 26]} />
        <meshStandardMaterial color="#101116" roughness={0.95} />
      </mesh>

      {/* 2. 11 Stepped Tier Risers with Baked AO Strips & Thin Warm Aisle Step-Lights */}
      {rowRisers.map((riser, idx) => (
        <group key={`riser-${idx}`}>
          {/* Carpeted riser block */}
          <mesh position={[0, riser.y / 2, riser.z]}>
            <boxGeometry args={[21.5, riser.y, 1.45]} />
            <meshStandardMaterial map={carpetTexture} roughness={0.92} color="#14151B" />
          </mesh>

          {/* Faint baked AO strip under seat row */}
          <mesh position={[0, riser.y + 0.001, riser.z + 0.15]}>
            <boxGeometry args={[17.8, 0.002, 0.85]} />
            <meshBasicMaterial color="#07080b" transparent opacity={0.4} />
          </mesh>

          {/* Center Aisle Runner */}
          <mesh position={[0, riser.y + 0.003, riser.z]}>
            <boxGeometry args={[1.7, 0.006, 1.45]} />
            <meshStandardMaterial color="#111217" roughness={0.95} />
          </mesh>

          {/* Subtle warm aisle step-lights along center & side stairs */}
          <mesh position={[0, riser.y - 0.008, riser.z - 0.725]}>
            <boxGeometry args={[1.65, 0.014, 0.016]} />
            <meshBasicMaterial color="#f0cf90" transparent opacity={0.5} />
          </mesh>
          <mesh position={[-8.8, riser.y - 0.008, riser.z - 0.725]}>
            <boxGeometry args={[1.35, 0.012, 0.016]} />
            <meshBasicMaterial color="#f0cf90" transparent opacity={0.32} />
          </mesh>
          <mesh position={[8.8, riser.y - 0.008, riser.z - 0.725]}>
            <boxGeometry args={[1.35, 0.012, 0.016]} />
            <meshBasicMaterial color="#f0cf90" transparent opacity={0.32} />
          </mesh>

          {/* Left & Right Aisle Runners */}
          <mesh position={[-8.8, riser.y + 0.002, riser.z]}>
            <boxGeometry args={[1.5, 0.005, 1.45]} />
            <meshStandardMaterial color="#0b0b0d" roughness={0.95} />
          </mesh>
          <mesh position={[8.8, riser.y + 0.002, riser.z]}>
            <boxGeometry args={[1.5, 0.005, 1.45]} />
            <meshStandardMaterial color="#0b0b0d" roughness={0.95} />
          </mesh>

          {/* Subtle front riser nose trim */}
          <mesh position={[0, riser.y, riser.z - 0.72]}>
            <boxGeometry args={[21.5, 0.025, 0.025]} />
            <meshStandardMaterial color="#18181c" roughness={0.75} />
          </mesh>
        </group>
      ))}

      {/* 3. Side Walls: Dark Acoustic Panels (#1B1E2B left, #241C26 right) with subtle vertical gradient */}
      <mesh position={[-12.8, 5.5, 0]}>
        <boxGeometry args={[0.5, 12, 32]} />
        <meshStandardMaterial color="#1B1E2B" roughness={0.86} />
      </mesh>
      <mesh position={[12.8, 5.5, 0]}>
        <boxGeometry args={[0.5, 12, 32]} />
        <meshStandardMaterial color="#241C26" roughness={0.86} />
      </mesh>
      {/* Subtle lighter acoustic wash near screen on left & right walls */}
      <mesh position={[-12.53, 4.6, -7.5]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[12, 8.5]} />
        <meshStandardMaterial color="#272c40" roughness={0.88} transparent opacity={0.42} />
      </mesh>
      <mesh position={[12.53, 4.6, -7.5]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[12, 8.5]} />
        <meshStandardMaterial color="#332836" roughness={0.88} transparent opacity={0.42} />
      </mesh>

      {/* 4. Visible Vertical Panel Seams & Small Wall Speakers with Faint Warm Sconce Light */}
      {Array.from({ length: 18 }).map((_, i) => {
        const z = -12.5 + i * 1.52;
        return (
          <group key={`seam-pair-${i}`}>
            <mesh position={[-12.52, 5.5, z]}>
              <boxGeometry args={[0.04, 10.5, 0.045]} />
              <meshStandardMaterial color="#11131c" roughness={0.78} />
            </mesh>
            <mesh position={[12.52, 5.5, z]}>
              <boxGeometry args={[0.04, 10.5, 0.045]} />
              <meshStandardMaterial color="#171119" roughness={0.78} />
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

      {/* Part 1: Suspended Acoustic Ceiling with Hidden Architectural Cove Lighting & Downlights (Shown in seat view) */}
      {isSeatView && (
        <group position={[0, 10.5, 0]}>
          {/* Main Dark Acoustic Ceiling Cloud Plane */}
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[23.5, 0.35, 29]} />
            <meshStandardMaterial color="#07090e" roughness={0.94} />
          </mesh>

          {/* 1. Left Side Wall Cove Lighting (Hidden trough with warm emissive strip) */}
          <group position={[-12.1, -0.15, 0]}>
            {/* Concealing baffle / pelmet lip so viewer NEVER sees raw glowing strip */}
            <mesh position={[0.25, -0.06, 0]}>
              <boxGeometry args={[0.08, 0.14, 28]} />
              <meshStandardMaterial color="#0b0e14" roughness={0.9} />
            </mesh>
            {/* Recessed warm emitter tucked inside cove */}
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[0.16, 0.02, 27.5]} />
              <meshBasicMaterial color="#fed7aa" />
            </mesh>
          </group>

          {/* 2. Right Side Wall Cove Lighting (Hidden trough with warm emissive strip) */}
          <group position={[12.1, -0.15, 0]}>
            {/* Concealing baffle / pelmet lip */}
            <mesh position={[-0.25, -0.06, 0]}>
              <boxGeometry args={[0.08, 0.14, 28]} />
              <meshStandardMaterial color="#0b0e14" roughness={0.9} />
            </mesh>
            {/* Recessed warm emitter tucked inside cove */}
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[0.16, 0.02, 27.5]} />
              <meshBasicMaterial color="#fed7aa" />
            </mesh>
          </group>

          {/* 3. Front Cove Lighting above Screen (Hidden trough with warm emissive strip) */}
          <group position={[0, -0.15, -13.2]}>
            {/* Concealing baffle lip toward viewer */}
            <mesh position={[0, -0.06, 0.25]}>
              <boxGeometry args={[21.0, 0.14, 0.08]} />
              <meshStandardMaterial color="#0b0e14" roughness={0.9} />
            </mesh>
            {/* Recessed warm emitter strip tucked behind lip */}
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[20.5, 0.02, 0.16]} />
              <meshBasicMaterial color="#fed7aa" />
            </mesh>
          </group>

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
      )}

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
        roughness={tierKey === 'recliner' ? 0.65 : tierKey === 'premium' ? 0.72 : 0.86}
        metalness={tierKey === 'recliner' ? 0.06 : tierKey === 'premium' ? 0.08 : 0.02}
        envMapIntensity={0.45}
        bumpMap={bumpMap}
        bumpScale={tierKey === 'standard' ? 0.022 : 0.014}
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
  const fabricBump = useMemo(() => createFabricBumpTexture(), []);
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
        // Part E: Precise row placement so Standard is in front (A-E), Premium in middle (F-I), Recliner in back (J-K)
        const letterIndex = Math.max(0, rowLetter.charCodeAt(0) - 'A'.charCodeAt(0));
        const rowZ = -4.50 + letterIndex * 1.45;
        const rowY = 0.46 + letterIndex * 0.30;
        const halfSeats = Math.ceil(section.seatsPerRow / 2);

        for (let s = 0; s < section.seatsPerRow; s++) {
          const seatNum = s + 1;
          const aisleOffset = s >= halfSeats ? 0.85 : -0.85;
          const seatX = (s - section.seatsPerRow / 2 + 0.5) * 0.9 + aisleOffset;
          const isAccessible = (rowLetter === 'A' || rowLetter === 'F') && (seatNum === 1 || seatNum === section.seatsPerRow);

          list.push({
            instanceId: currentId++,
            sectionId: section.id,
            sectionName: section.name.en,
            row: rowLetter,
            number: seatNum,
            priceNPR: section.priceNPR,
            tier: section.tier,
            position: [seatX, rowY, rowZ],
            baseColor: baseCol,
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

  // Overview Camera position: Studio 3/4 auditorium angle matching mockup
  const overviewPos: [number, number, number] = [9.5, 8.8, 15.2];
  const overviewTarget: [number, number, number] = [-0.8, 2.8, -3.6];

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
        camera={{ position: overviewPos, fov: 46 }}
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

        {/* Moderate Hemisphere (cool blue-grey sky, dark warm ground) + Ambient Fill */}
        <hemisphereLight args={['#647896', '#1f1a18', 1.35]} />
        <ambientLight intensity={0.75} color="#94a3b8" />
        {/* Soft Rim Light from behind & above so seat top edges & backrests separate from the floor */}
        <directionalLight position={[2, 13, 18]} intensity={1.75} color="#cbd5e1" />
        {/* Front Screen Rim Spill */}
        <directionalLight
          position={[0, 4.3, -13.5]}
          intensity={isSeatView ? 1.25 : 0.95}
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
