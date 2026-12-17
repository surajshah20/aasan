import React, { useRef, useMemo, useState, useLayoutEffect, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useDemandRenderManager } from '../../lib/performanceManager';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';

if (typeof window !== 'undefined') {
  RectAreaLightUniformsLib.init();
}
import { Section, SelectedSeat } from '../../types';
import { useBookingStore } from '../../store/useBookingStore';
import { formatPrice } from '../../lib/money';
import { SeatViewHeadControls } from './SeatViewHeadControls';
import {
  SharedRendererConfig,
  SharedVenueEnvironment,
  SharedPostProcessing,
  useSeatViewFov,
} from './SharedRendering';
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

// ─── Procedural 256px Carpet Floor Texture (Very Low Contrast Dark Weave) ───
function createCarpetTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c6c9cf';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#bec1c8';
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

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 188 + Math.random() * 14;
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 18);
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

// ─── Pre-show Cinematic Screen Texture (distinct mood per showtime, sRGB, film grain) ───
function createCinematicScreenTexture(showtime: string = '06:30 PM'): { texture: THREE.CanvasTexture; avgColor: string } {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const palettes: Record<string, { top: string; mid: string; horizon: string; glow: string; avg: string }> = {
    '11:15 AM': { top: '#183254', mid: '#3a6289', horizon: '#d6a473', glow: '#f3d2a2', avg: '#8aa7c8' },
    '02:45 PM': { top: '#142742', mid: '#2d4e73', horizon: '#c88b5a', glow: '#e8bc8e', avg: '#7ba0c4' },
    '06:30 PM': { top: '#101b36', mid: '#243a68', horizon: '#b9714a', glow: '#e29e6c', avg: '#7ea2d0' },
    '09:30 PM': { top: '#151226', mid: '#32213d', horizon: '#a85046', glow: '#d87a5e', avg: '#8c6e8e' },
  };
  const pal = palettes[showtime] || palettes['06:30 PM'];

  const baseGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  baseGrad.addColorStop(0.0, pal.top);
  baseGrad.addColorStop(0.52, pal.mid);
  baseGrad.addColorStop(0.84, pal.horizon);
  baseGrad.addColorStop(1.0, '#18141c');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Soft atmospheric horizon glow
  const rad = ctx.createRadialGradient(512, 360, 20, 512, 360, 420);
  rad.addColorStop(0.0, pal.glow + '44');
  rad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Distant Himalayan ridge silhouette
  ctx.fillStyle = '#0d111a';
  ctx.beginPath();
  ctx.moveTo(0, 512);
  ctx.lineTo(0, 392);
  for (let x = 0; x <= 1024; x += 32) {
    const h = 382 - Math.sin(x * 0.008) * 26 - Math.cos(x * 0.021) * 14 - Math.sin(x * 0.045) * 6;
    ctx.lineTo(x, h);
  }
  ctx.lineTo(1024, 512);
  ctx.closePath();
  ctx.fill();

  // Subtle stars in upper twilight sky
  for (let s = 0; s < 42; s++) {
    const sx = (Math.sin(s * 91.3 + 4.7) * 0.5 + 0.5) * canvas.width;
    const sy = (Math.cos(s * 57.1 + 9.2) * 0.5 + 0.5) * (canvas.height * 0.54);
    const sr = 0.7 + (Math.sin(s * 29.7) * 0.5 + 0.5) * 1.2;
    const sa = 0.16 + (Math.cos(s * 43.9) * 0.5 + 0.5) * 0.30;
    const starGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 2.2);
    starGrad.addColorStop(0.0, `rgba(220, 232, 250, ${sa.toFixed(2)})`);
    starGrad.addColorStop(1.0, 'rgba(220, 232, 250, 0.0)');
    ctx.fillStyle = starGrad;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Quiet pre-show typography card
  ctx.fillStyle = 'rgba(244, 243, 239, 0.65)';
  ctx.font = '500 18px "Space Grotesk", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`FEATURE PRESENTATION · ${showtime}`, 512, 224);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return { texture, avgColor: pal.avg };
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

  // 4. Taller sculpted headrest pillow (slight highlight for leather specular)
  const head = createRoundedPart(0.38, 0.20, 0.10, 0.035, 2);
  const headM = new THREE.Matrix4().makeRotationX(0.12);
  headM.setPosition(0, 0.74, 0.25);
  head.applyMatrix4(headM);
  parts.push(paintGeometry(head, 1.08, 1.08, 1.08));

  // 5. Thicker rolled armrests (subtle highlight on top edge)
  const armL = createRoundedPart(0.11, 0.22, 0.56, 0.035, 2);
  armL.translate(-0.32, 0.25, -0.03);
  parts.push(paintGeometry(armL, 0.86, 0.86, 0.88));
  const armR = createRoundedPart(0.11, 0.22, 0.56, 0.035, 2);
  armR.translate(0.32, 0.25, -0.03);
  parts.push(paintGeometry(armR, 0.86, 0.86, 0.88));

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

  // 3. Curved backrest (subtle #34406A top-edge highlight)
  const back = createRoundedPart(0.46, 0.46, 0.09, 0.022, 2);
  const backM = new THREE.Matrix4().makeRotationX(0.14);
  backM.setPosition(0, 0.42, 0.17);
  back.applyMatrix4(backM);
  parts.push(paintGeometry(back, 1.06, 1.06, 1.08));

  // 4. Separate headrest pad (lighter #34406A top-edge highlight)
  const head = createRoundedPart(0.30, 0.15, 0.085, 0.025, 2);
  const headM = new THREE.Matrix4().makeRotationX(0.08);
  headM.setPosition(0, 0.67, 0.21);
  head.applyMatrix4(headM);
  parts.push(paintGeometry(head, 1.32, 1.32, 1.35));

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

  // 3. Curved backrest (subtle #34406A top-edge highlight)
  const back = createRoundedPart(0.43, 0.42, 0.08, 0.018, 2);
  const backM = new THREE.Matrix4().makeRotationX(0.12);
  backM.setPosition(0, 0.39, 0.16);
  back.applyMatrix4(backM);
  parts.push(paintGeometry(back, 1.06, 1.06, 1.08));

  // 4. Separate headrest pad (lighter #34406A top-edge highlight)
  const head = createRoundedPart(0.28, 0.13, 0.075, 0.02, 2);
  const headM = new THREE.Matrix4().makeRotationX(0.08);
  headM.setPosition(0, 0.62, 0.195);
  head.applyMatrix4(headM);
  parts.push(paintGeometry(head, 1.32, 1.32, 1.35));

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
    base: new THREE.Color('#641c27'),    // Deep red velvet
    hover: new THREE.Color('#802836'),   // Gentle brightness lift
    selected: new THREE.Color('#8f3638'),// Brightened warm fabric (with amber outline)
    sold: new THREE.Color('#3b161d'),    // Slightly dimmed velvet (not grey boxes)
  },
  premium: {
    base: new THREE.Color('#273254'),    // Dark blue fabric
    hover: new THREE.Color('#384876'),
    selected: new THREE.Color('#42568c'),
    sold: new THREE.Color('#192036'),    // Slightly dimmed navy fabric
  },
  standard: {
    base: new THREE.Color('#222c4a'),    // Dark blue fabric
    hover: new THREE.Color('#32406a'),
    selected: new THREE.Color('#3e5082'),
    sold: new THREE.Color('#171e32'),    // Slightly dimmed navy fabric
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
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.toneMapping =
      (THREE as unknown as { AgXToneMapping?: THREE.ToneMapping }).AgXToneMapping ??
      THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.35;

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
  fov: number;
  isSeatView: boolean;
  onArrival?: () => void;
}> = ({ targetPos, targetLookAt, fov, isSeatView, onArrival }) => {
  const lookAtRef = useRef(new THREE.Vector3(...targetLookAt));
  const arrivedRef = useRef(false);
  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  );

  useFrame((state, delta) => {
    _cinemaTargetV.set(targetPos[0], targetPos[1], targetPos[2]);
    _cinemaTargetL.set(targetLookAt[0], targetLookAt[1], targetLookAt[2]);

    if (reducedMotion) {
      state.camera.position.copy(_cinemaTargetV);
      lookAtRef.current.copy(_cinemaTargetL);
    } else {
      // ~0.8s eased transition
      const alpha = 1 - Math.exp(-5.5 * Math.min(delta, 0.05));
      state.camera.position.lerp(_cinemaTargetV, alpha);
      lookAtRef.current.lerp(_cinemaTargetL, alpha);
    }

    if (state.camera instanceof THREE.PerspectiveCamera && Math.abs(state.camera.fov - fov) > 0.1) {
      state.camera.fov = reducedMotion ? fov : state.camera.fov + (fov - state.camera.fov) * 0.14;
      state.camera.updateProjectionMatrix();
    }

    if (!isSeatView) {
      state.camera.lookAt(lookAtRef.current);
    }

    const dist = state.camera.position.distanceTo(_cinemaTargetV);
    if (dist < 0.15 && !arrivedRef.current) {
      arrivedRef.current = true;
      if (onArrival) onArrival();
    } else if (dist >= 0.15) {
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
    // Soft blue-orange screen wash near the screen fading smoothly with distance
    const g = ctx.createRadialGradient(256, 40, 10, 256, 180, 320);
    g.addColorStop(0.00, 'rgba(185, 113, 74, 0.36)');
    g.addColorStop(0.28, 'rgba(72, 114, 194, 0.42)');
    g.addColorStop(0.68, 'rgba(40, 68, 128, 0.14)');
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
    const g = ctx.createRadialGradient(24, 128, 6, 24, 128, 128);
    g.addColorStop(0.00, 'rgba(84, 122, 198, 0.34)');
    g.addColorStop(0.45, 'rgba(150, 105, 86, 0.16)');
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

// ─── Step 3: Pure Clean Movie Screen with RectAreaLight, Velvet Masking & Pre-show / Video ───
const CleanCinematicScreen: React.FC<{
  isLiteMode: boolean;
  qualityTier: 'high' | 'medium';
  showtime: string;
}> = ({ isLiteMode, qualityTier, showtime }) => {
  const invalidate = useThree((s) => s.invalidate);
  const rectLightRef = useRef<THREE.RectAreaLight>(null);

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

  const { texture: fallbackTexture, avgColor } = useMemo(
    () => createCinematicScreenTexture(showtime),
    [showtime]
  );
  const [videoTexture, setVideoTexture] = useState<THREE.VideoTexture | null>(null);
  const useVideo = !isLiteMode && qualityTier === 'high';

  useEffect(() => {
    if (rectLightRef.current) {
      rectLightRef.current.lookAt(0, 2.2, 4.0);
    }
  }, []);

  useEffect(() => {
    if (!useVideo) {
      setVideoTexture(null);
      return;
    }

    const video = document.createElement('video');
    video.src = '/video/cinema-abstract.webm';
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    const tex = new THREE.VideoTexture(video);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;

    let rafTimer: number | null = null;
    const startLoop = () => {
      if (rafTimer !== null || document.hidden) return;
      rafTimer = window.setInterval(() => {
        if (!document.hidden && video.readyState >= 2) {
          invalidate();
        }
      }, 66); // ~15fps gentle refresh in demand mode
    };
    const stopLoop = () => {
      if (rafTimer !== null) {
        window.clearInterval(rafTimer);
        rafTimer = null;
      }
    };

    const onLoadedData = () => {
      setVideoTexture(tex);
      invalidate();
      startLoop();
    };

    const handleVisibility = () => {
      if (document.hidden) {
        video.pause();
        stopLoop();
      } else {
        video.play().catch(() => {});
        startLoop();
      }
    };

    video.addEventListener('loadeddata', onLoadedData);
    document.addEventListener('visibilitychange', handleVisibility);
    if (!document.hidden) {
      video.play().catch(() => {});
    }

    return () => {
      stopLoop();
      video.removeEventListener('loadeddata', onLoadedData);
      document.removeEventListener('visibilitychange', handleVisibility);
      video.pause();
      video.removeAttribute('src');
      video.load();
      tex.dispose();
    };
  }, [useVideo, invalidate]);

  const activeTexture = useVideo && videoTexture ? videoTexture : fallbackTexture;

  return (
    <group position={[0, 4.3, -13.5]} rotation={[-0.08, 0, 0]}>
      {/* Real RectAreaLight from the screen casting soft bounce onto seat backs, armrests & front rows */}
      <rectAreaLight
        ref={rectLightRef}
        position={[0, 0, 0.35]}
        width={17.6}
        height={7.2}
        intensity={5.8}
        color={avgColor}
      />

      {/* Velvet-Black Side & Top Masking (light-absorbing matte) */}
      <mesh position={[-10.6, 0.4, -0.9]}>
        <boxGeometry args={[2.8, 9.6, 0.25]} />
        <meshStandardMaterial color="#030305" roughness={0.98} metalness={0.0} />
      </mesh>
      <mesh position={[10.6, 0.4, -0.9]}>
        <boxGeometry args={[2.8, 9.6, 0.25]} />
        <meshStandardMaterial color="#030305" roughness={0.98} metalness={0.0} />
      </mesh>
      <mesh position={[0, 4.9, -0.4]}>
        <boxGeometry args={[24.0, 2.2, 0.25]} />
        <meshStandardMaterial color="#030305" roughness={0.98} metalness={0.0} />
      </mesh>

      {/* 1. Outer Backing Plate / Shadow Housing */}
      <mesh geometry={curveGeometry} position={[0, 0, -0.06]} scale={[1.02, 1.03, 1]}>
        <meshStandardMaterial color="#030406" roughness={0.95} metalness={0.05} side={THREE.DoubleSide} />
      </mesh>

      {/* 2. Thin Dark Architectural Bezel Frame */}
      <mesh position={[0, 3.83, -0.01]}>
        <boxGeometry args={[18.35, 0.06, 0.08]} />
        <meshStandardMaterial color="#050608" roughness={0.45} metalness={0.65} />
      </mesh>
      <mesh position={[0, -3.83, -0.01]}>
        <boxGeometry args={[18.35, 0.06, 0.08]} />
        <meshStandardMaterial color="#050608" roughness={0.45} metalness={0.65} />
      </mesh>
      <mesh position={[-9.14, 0, -1.74]}>
        <boxGeometry args={[0.07, 7.72, 0.08]} />
        <meshStandardMaterial color="#050608" roughness={0.45} metalness={0.65} />
      </mesh>
      <mesh position={[9.14, 0, -1.74]}>
        <boxGeometry args={[0.07, 7.72, 0.08]} />
        <meshStandardMaterial color="#050608" roughness={0.45} metalness={0.65} />
      </mesh>

      {/* 3. Emissive Screen Surface (toneMapped: false so it glows and blooms naturally) */}
      <mesh geometry={curveGeometry}>
        <meshBasicMaterial
          map={activeTexture}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
};

// ─── Step 2: Modern Multiplex Hall Architecture ───
// Sloped carpet floor, 11 tiered risers, vertical wood acoustic slats, warm sconces, cove ceiling
const ModernMultiplexHall: React.FC<{
  carpetTexture: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  isSeatView: boolean;
}> = ({ carpetTexture, fabricNormal, isSeatView: _isSeatView }) => {
  // 11 dedicated row riser heights & Z positions matching rows A through K (1.05m spacing)
  const rowRisers = useMemo(() => {
    return Array.from({ length: 11 }).map((_, idx) => {
      const rowLetter = String.fromCharCode('A'.charCodeAt(0) + idx);
      const z = -3.80 + idx * 1.05;
      const y = 0.38 + idx * 0.28;
      return { row: rowLetter, y, z };
    });
  }, []);

  // Soft sconce cone texture: vertical fade from fixture to tip + horizontal radial edge blur
  const sconceConeTexture = useMemo(() => {
    const w = 64;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const v = 1 - y / (h - 1); // 1 at fixture, 0 at tip
      const vertAlpha = Math.pow(v, 1.5);
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1); // 0..1 around cone
        const horizAlpha = Math.pow(Math.sin(u * Math.PI), 1.6);
        const a = Math.round(255 * vertAlpha * horizAlpha);
        const idx = (y * w + x) * 4;
        img.data[idx] = 255;
        img.data[idx + 1] = 226;
        img.data[idx + 2] = 184;
        img.data[idx + 3] = a;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  // Soft radial downlight glow sprite texture (no hard edge)
  const downlightGlowTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0.0, 'rgba(255, 226, 184, 0.85)');
    grad.addColorStop(0.35, 'rgba(255, 226, 184, 0.25)');
    grad.addColorStop(1.0, 'rgba(255, 226, 184, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  // Baked radial light pool decal for wall behind each sconce
  const sconcePoolTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 64, 2, 32, 64, 58);
    grad.addColorStop(0, 'rgba(255, 226, 184, 0.32)');
    grad.addColorStop(0.5, 'rgba(255, 226, 184, 0.10)');
    grad.addColorStop(1, 'rgba(255, 226, 184, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      sconceConeTexture.dispose();
      sconcePoolTexture.dispose();
      downlightGlowTexture.dispose();
    };
  }, [sconceConeTexture, sconcePoolTexture, downlightGlowTexture]);

  return (
    <group>
      {/* 1. Main Dark Carpeted Auditorium Subfloor (#1A1B22) with subtle normal map */}
      <mesh position={[0, -0.3, 0]}>
        <boxGeometry args={[26, 0.6, 32]} />
        <meshStandardMaterial
          map={carpetTexture}
          normalMap={fabricNormal}
          normalScale={_fabricNormalScale}
          roughness={0.94}
          color="#1A1B22"
          emissive="#181922"
          emissiveIntensity={0.35}
        />
      </mesh>

      {/* Continuous Center Aisle Runner along Subfloor + Continuous Side Warm Strips */}
      <mesh position={[0, 0.005, 3.5]}>
        <boxGeometry args={[1.7, 0.01, 26]} />
        <meshStandardMaterial color="#16171f" emissive="#15161e" emissiveIntensity={0.40} roughness={0.95} />
      </mesh>
      <mesh position={[-0.84, 0.012, -6.9]}>
        <boxGeometry args={[0.014, 0.004, 5.2]} />
        <meshStandardMaterial color="#FFB86B" emissive="#FFB86B" emissiveIntensity={0.55} roughness={0.45} />
      </mesh>
      <mesh position={[0.84, 0.012, -6.9]}>
        <boxGeometry args={[0.014, 0.004, 5.2]} />
        <meshStandardMaterial color="#FFB86B" emissive="#FFB86B" emissiveIntensity={0.55} roughness={0.45} />
      </mesh>

      {/* Visible Front Step Edge under Row A so first rows sit on a stepped floor, not in a void */}
      <mesh position={[0, 0.09, -4.34]}>
        <boxGeometry args={[21.5, 0.18, 0.06]} />
        <meshStandardMaterial map={carpetTexture} roughness={0.92} color="#1A1B22" emissive="#1e1f2a" emissiveIntensity={0.48} />
      </mesh>
      <mesh position={[0, 0.182, -4.365]}>
        <boxGeometry args={[19.2, 0.005, 0.016]} />
        <meshStandardMaterial color="#FFB86B" emissive="#FFB86B" emissiveIntensity={0.60} roughness={0.45} />
      </mesh>

      {/* 2. 11 Stepped Tier Risers with Baked AO Strips & Continuous Warm Step/Aisle Strips */}
      {rowRisers.map((riser, idx) => (
        <group key={`riser-${idx}`}>
          {/* Carpeted riser block (1.05m spacing) */}
          <mesh position={[0, riser.y / 2, riser.z]}>
            <boxGeometry args={[21.5, riser.y, 1.05]} />
            <meshStandardMaterial map={carpetTexture} roughness={0.92} color="#1A1B22" emissive="#1c1d26" emissiveIntensity={0.42} />
          </mesh>

          {/* Faint baked AO strip under seat row */}
          <mesh position={[0, riser.y + 0.001, riser.z + 0.12]}>
            <boxGeometry args={[17.8, 0.002, 0.72]} />
            <meshBasicMaterial color="#07080b" transparent opacity={0.45} />
          </mesh>

          {/* Center Aisle Runner */}
          <mesh position={[0, riser.y + 0.003, riser.z]}>
            <boxGeometry args={[1.7, 0.006, 1.05]} />
            <meshStandardMaterial color="#16171f" emissive="#15161e" emissiveIntensity={0.40} roughness={0.95} />
          </mesh>

          {/* Continuous thin warm light strip along front edge of each riser (#FFB86B, low intensity) */}
          <mesh position={[0, riser.y + 0.003, riser.z - 0.525]}>
            <boxGeometry args={[19.2, 0.004, 0.014]} />
            <meshStandardMaterial color="#FFB86B" emissive="#FFB86B" emissiveIntensity={0.58} roughness={0.45} />
          </mesh>
          {/* Continuous thin warm strips along both sides of the center aisle */}
          <mesh position={[-0.84, riser.y + 0.005, riser.z]}>
            <boxGeometry args={[0.014, 0.004, 1.05]} />
            <meshStandardMaterial color="#FFB86B" emissive="#FFB86B" emissiveIntensity={0.60} roughness={0.45} />
          </mesh>
          <mesh position={[0.84, riser.y + 0.005, riser.z]}>
            <boxGeometry args={[0.014, 0.004, 1.05]} />
            <meshStandardMaterial color="#FFB86B" emissive="#FFB86B" emissiveIntensity={0.60} roughness={0.45} />
          </mesh>
          <mesh position={[-8.8, riser.y + 0.003, riser.z - 0.525]}>
            <boxGeometry args={[1.35, 0.004, 0.014]} />
            <meshStandardMaterial color="#FFB86B" emissive="#FFB86B" emissiveIntensity={0.58} roughness={0.45} />
          </mesh>
          <mesh position={[8.8, riser.y + 0.003, riser.z - 0.525]}>
            <boxGeometry args={[1.35, 0.004, 0.014]} />
            <meshStandardMaterial color="#FFB86B" emissive="#FFB86B" emissiveIntensity={0.58} roughness={0.45} />
          </mesh>

          {/* Left & Right Aisle Runners */}
          <mesh position={[-8.8, riser.y + 0.002, riser.z]}>
            <boxGeometry args={[1.5, 0.005, 1.05]} />
            <meshStandardMaterial color="#16171f" emissive="#15161e" emissiveIntensity={0.38} roughness={0.95} />
          </mesh>
          <mesh position={[8.8, riser.y + 0.002, riser.z]}>
            <boxGeometry args={[1.5, 0.005, 1.05]} />
            <meshStandardMaterial color="#16171f" emissive="#15161e" emissiveIntensity={0.38} roughness={0.95} />
          </mesh>

          {/* Subtle front riser nose trim */}
          <mesh position={[0, riser.y, riser.z - 0.525]}>
            <boxGeometry args={[21.5, 0.02, 0.02]} />
            <meshStandardMaterial color="#18181c" roughness={0.75} />
          </mesh>
        </group>
      ))}

      {/* Aisle Handrails (sloped -0.26 rad to match riser incline, with stanchion posts and thin warm light line) */}
      {[-0.88, 0.88].map((hx, idx) => (
        <group key={`center-handrail-${idx}`}>
          <group position={[hx, 2.48, 1.45]} rotation={[-0.26, 0, 0]}>
            <mesh>
              <boxGeometry args={[0.04, 0.04, 10.9]} />
              <meshStandardMaterial color="#30323c" roughness={0.4} metalness={0.7} />
            </mesh>
            <mesh position={[0, -0.024, 0]}>
              <boxGeometry args={[0.015, 0.008, 10.85]} />
              <meshBasicMaterial color="#FFB86B" transparent opacity={0.65} />
            </mesh>
          </group>
          {/* Vertical stanchion posts grounding the handrail to the risers */}
          {[-3.8, 1.45, 6.7].map((pz, pIdx) => {
            const py = 0.38 + ((pz + 3.8) / 1.05) * 0.28;
            return (
              <mesh key={`post-${idx}-${pIdx}`} position={[hx, py + 0.38, pz]}>
                <cylinderGeometry args={[0.018, 0.018, 0.76, 8]} />
                <meshStandardMaterial color="#2a2c35" roughness={0.45} metalness={0.7} />
              </mesh>
            );
          })}
        </group>
      ))}
      {/* Tier divider handrail between Recliners (Row B) and Standard/Premium tiers */}
      {[-5.2, 5.2].map((tx, idx) => (
        <group key={`tier-handrail-${idx}`} position={[tx, 1.38, -2.2]}>
          <mesh>
            <boxGeometry args={[7.2, 0.035, 0.04]} />
            <meshStandardMaterial color="#30323c" roughness={0.4} metalness={0.7} />
          </mesh>
          <mesh position={[0, -0.02, 0]}>
            <boxGeometry args={[7.1, 0.008, 0.015]} />
            <meshBasicMaterial color="#FFB86B" transparent opacity={0.55} />
          </mesh>
        </group>
      ))}

      {/* 3. Side & Back Walls: Dark Warm Grey Acoustic Panels + Thin Vertical Slats */}
      <mesh position={[-12.8, 5.5, 0]}>
        <boxGeometry args={[0.5, 12, 32]} />
        <meshStandardMaterial color="#252328" roughness={0.86} />
      </mesh>
      <mesh position={[12.8, 5.5, 0]}>
        <boxGeometry args={[0.5, 12, 32]} />
        <meshStandardMaterial color="#252328" roughness={0.86} />
      </mesh>
      <mesh position={[0, 5.5, 16.0]}>
        <boxGeometry args={[26.2, 12, 0.5]} />
        <meshStandardMaterial color="#252328" roughness={0.88} />
      </mesh>

      {/* Alternating Slightly Angled Acoustic Facet Panels on Left & Right Walls */}
      {Array.from({ length: 12 }).map((_, i) => {
        const z = -11.5 + i * 2.2;
        const angle = i % 2 === 0 ? 0.035 : -0.035;
        const shade = i % 3 === 0 ? '#2b282f' : i % 2 === 0 ? '#252328' : '#211f24';
        return (
          <group key={`acoustic-facet-${i}`}>
            <mesh position={[-12.48, 5.4, z]} rotation={[0, angle, 0]}>
              <boxGeometry args={[0.08, 9.6, 2.08]} />
              <meshStandardMaterial color={shade} normalMap={fabricNormal} normalScale={_fabricNormalScale} roughness={0.92} />
            </mesh>
            <mesh position={[12.48, 5.4, z]} rotation={[0, -angle, 0]}>
              <boxGeometry args={[0.08, 9.6, 2.08]} />
              <meshStandardMaterial color={shade} normalMap={fabricNormal} normalScale={_fabricNormalScale} roughness={0.92} />
            </mesh>
          </group>
        );
      })}

      {/* Thin Vertical Panel Slats */}
      {Array.from({ length: 16 }).map((_, i) => {
        const z = -12.2 + i * 1.7;
        return (
          <group key={`slat-pair-${i}`}>
            <mesh position={[-12.41, 5.4, z]}>
              <boxGeometry args={[0.03, 9.6, 0.04]} />
              <meshStandardMaterial color="#131215" roughness={0.82} />
            </mesh>
            <mesh position={[12.41, 5.4, z]}>
              <boxGeometry args={[0.03, 9.6, 0.04]} />
              <meshStandardMaterial color="#131215" roughness={0.82} />
            </mesh>
          </group>
        );
      })}

      {/* Front-left Door + Illuminated Green EXIT Sign */}
      <group position={[-12.40, 1.3, -10.8]}>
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

      {/* 4. Wall Sconces on Both Side Walls (every ~3m) with Up/Down Additive Cones & Radial Pool Decals */}
      {[-10, -7, -4, -1, 2, 5, 8].map((z, idx) => (
        <group key={`side-sconce-${idx}`}>
          {/* Left Wall Sconce */}
          <group position={[-12.36, 4.9, z]}>
            <mesh>
              <boxGeometry args={[0.14, 0.28, 0.18]} />
              <meshStandardMaterial color="#18171c" roughness={0.6} metalness={0.3} />
            </mesh>
            {/* Baked radial wall light pool decal */}
            <mesh position={[-0.04, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <planeGeometry args={[1.7, 3.6]} />
              <meshBasicMaterial
                map={sconcePoolTexture}
                transparent
                opacity={0.75}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
            {/* Upward light cone */}
            <mesh position={[0.08, 1.15, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.72, 2.1, 16, 1, true]} />
              <meshBasicMaterial
                map={sconceConeTexture}
                color="#FFE2B8"
                transparent
                opacity={0.18}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Downward light cone */}
            <mesh position={[0.08, -1.15, 0]}>
              <coneGeometry args={[0.72, 2.1, 16, 1, true]} />
              <meshBasicMaterial
                map={sconceConeTexture}
                color="#FFE2B8"
                transparent
                opacity={0.18}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>

          {/* Right Wall Sconce */}
          <group position={[12.36, 4.9, z]}>
            <mesh>
              <boxGeometry args={[0.14, 0.28, 0.18]} />
              <meshStandardMaterial color="#18171c" roughness={0.6} metalness={0.3} />
            </mesh>
            {/* Baked radial wall light pool decal */}
            <mesh position={[0.04, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
              <planeGeometry args={[1.7, 3.6]} />
              <meshBasicMaterial
                map={sconcePoolTexture}
                transparent
                opacity={0.75}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
            {/* Upward light cone */}
            <mesh position={[-0.08, 1.15, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.72, 2.1, 16, 1, true]} />
              <meshBasicMaterial
                map={sconceConeTexture}
                color="#FFE2B8"
                transparent
                opacity={0.18}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Downward light cone */}
            <mesh position={[-0.08, -1.15, 0]}>
              <coneGeometry args={[0.72, 2.1, 16, 1, true]} />
              <meshBasicMaterial
                map={sconceConeTexture}
                color="#FFE2B8"
                transparent
                opacity={0.18}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        </group>
      ))}

      {/* Back Wall Sconces */}
      {[-7.5, -2.5, 2.5, 7.5].map((x, idx) => (
        <group key={`back-sconce-${idx}`} position={[x, 5.2, 15.66]}>
          <mesh>
            <boxGeometry args={[0.18, 0.28, 0.14]} />
            <meshStandardMaterial color="#18171c" roughness={0.6} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.04]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.7, 3.4]} />
            <meshBasicMaterial
              map={sconcePoolTexture}
              transparent
              opacity={0.7}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 1.1, -0.08]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.7, 2.0, 16, 1, true]} />
            <meshBasicMaterial
              map={sconceConeTexture}
              color="#FFE2B8"
              transparent
              opacity={0.18}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0, -1.1, -0.08]}>
            <coneGeometry args={[0.7, 2.0, 16, 1, true]} />
            <meshBasicMaterial
              map={sconceConeTexture}
              color="#FFE2B8"
              transparent
              opacity={0.18}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}

      {/* Clean Dark Charcoal Ceiling (#14151B) + Even Grid of Flush Circular Downlights with Soft Glow Sprites */}
      <group position={[0, 10.5, 0]}>
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[26.2, 0.35, 32]} />
            <meshStandardMaterial color="#14151B" emissive="#121319" emissiveIntensity={0.35} roughness={0.94} />
          </mesh>

          {/* Even 3x4 grid of flush circular downlights dimmed to ~20% */}
          {[-7.5, -2.5, 2.5, 7.5].map((pz, rIdx) => (
            [-6.5, 0, 6.5].map((px, cIdx) => (
              <group key={`downlight-${rIdx}-${cIdx}`} position={[px, -0.185, pz]}>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.08, 16]} />
                  <meshBasicMaterial color="#d8ba8e" transparent opacity={0.22} />
                </mesh>
                <sprite position={[0, -0.05, 0]} scale={[0.95, 0.95, 1]}>
                  <spriteMaterial
                    map={downlightGlowTexture}
                    transparent
                    opacity={0.14}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                  />
                </sprite>
              </group>
            ))
          ))}
        </group>

      {/* 7. Low Front Stage Platform + Thin Warm Amber LED Strip along Stage Base */}
      <mesh position={[0, 0.15, -13.0]}>
        <boxGeometry args={[20, 0.3, 2.5]} />
        <meshStandardMaterial color="#0c0e16" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.03, -11.74]}>
        <boxGeometry args={[19.8, 0.018, 0.025]} />
        <meshStandardMaterial color="#FFB86B" emissive="#F5B335" emissiveIntensity={1.15} roughness={0.4} />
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
      dummy.scale.set(0.90, 0.90, 0.90);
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
        // 5% deterministic per-seat color variation
        const h = ((Math.sin((idx + 1) * 73.1 + seat.number * 19.7) * 43758.5453) % 1 + 1) % 1;
        const cTmp = colors.base.clone().multiplyScalar(0.95 + h * 0.10);
        mesh.setColorAt(idx, cTmp);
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
        roughness={tierKey === 'recliner' ? 0.78 : 0.85}
        metalness={0.03}
        envMapIntensity={tierKey === 'recliner' ? 0.45 : 0.35}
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

// ─── Seat Numbers on Seat Backs & Row Letters on Aisle-End Seats (Single Merged Draw Call) ───
const CinemaSeatAndRowLabels: React.FC<{ seatsData: CinemaSeatInstance[] }> = ({ seatsData }) => {
  const { geometry, texture } = useMemo(() => {
    const atlas = document.createElement('canvas');
    atlas.width = 512;
    atlas.height = 512;
    const ctx = atlas.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);

    const cols = 8;
    const cell = 512 / cols;
    const labels: string[] = [
      ...Array.from({ length: 32 }, (_, i) => String(i + 1)),
      ...'ABCDEFGHIJK'.split(''),
    ];
    const indexMap = new Map<string, number>();

    labels.forEach((lbl, idx) => {
      indexMap.set(lbl, idx);
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = col * cell + cell / 2;
      const cy = row * cell + cell / 2;
      ctx.fillStyle = 'rgba(18, 20, 26, 0.88)';
      ctx.fillRect(col * cell + 6, row * cell + 14, cell - 12, cell - 28);
      ctx.fillStyle = '#d4d8e0';
      ctx.font = '600 28px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, cx, cy);
    });

    const tex = new THREE.CanvasTexture(atlas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;

    const quads: THREE.BufferGeometry[] = [];
    const addBadge = (lbl: string, x: number, y: number, z: number, rotY: number, w: number, h: number) => {
      const idx = indexMap.get(lbl);
      if (idx === undefined) return;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const u0 = col / cols;
      const u1 = (col + 1) / cols;
      const v1 = 1 - row / cols;
      const v0 = 1 - (row + 1) / cols;

      const q = new THREE.PlaneGeometry(w, h);
      const uv = q.attributes.uv;
      uv.setXY(0, u0, v1);
      uv.setXY(1, u1, v1);
      uv.setXY(2, u0, v0);
      uv.setXY(3, u1, v0);
      q.rotateY(rotY);
      q.translate(x, y, z);
      quads.push(q);
    };

    const rowMap = new Map<string, CinemaSeatInstance[]>();
    seatsData.forEach((s) => {
      // Seat number on back of headrest facing row behind (+Z)
      const isRecliner = getTierKey(s.tier) === 'recliner';
      addBadge(
        String(s.number),
        s.position[0],
        s.position[1] + (isRecliner ? 0.67 : 0.56),
        s.position[2] + (isRecliner ? 0.28 : 0.22),
        0,
        0.095,
        0.075
      );
      const list = rowMap.get(s.row) || [];
      list.push(s);
      rowMap.set(s.row, list);
    });

    // Row letters on aisle-end seats (closest left and right of center aisle x=0)
    rowMap.forEach((rowSeats, rowLetter) => {
      const leftAisle = rowSeats
        .filter((s) => s.position[0] < 0)
        .sort((a, b) => b.position[0] - a.position[0])[0];
      const rightAisle = rowSeats
        .filter((s) => s.position[0] > 0)
        .sort((a, b) => a.position[0] - b.position[0])[0];

      if (leftAisle) {
        addBadge(rowLetter, leftAisle.position[0] + 0.28, leftAisle.position[1] + 0.22, leftAisle.position[2] - 0.12, Math.PI / 2, 0.11, 0.09);
      }
      if (rightAisle) {
        addBadge(rowLetter, rightAisle.position[0] - 0.28, rightAisle.position[1] + 0.22, rightAisle.position[2] - 0.12, -Math.PI / 2, 0.11, 0.09);
      }
    });

    const merged = quads.length > 0 ? mergeGeometries(quads, false) : new THREE.BufferGeometry();
    return { geometry: merged, texture: tex };
  }, [seatsData]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      texture.dispose();
    };
  }, [geometry, texture]);

  if (seatsData.length === 0) return null;

  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial map={texture} transparent roughness={0.65} />
    </mesh>
  );
};

// ─── Light Crowd Silhouettes on ~30% of Sold Seats (Muted dark tones, InstancedMesh, skipped in Lite mode) ───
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
      // ~30% of sold seats have a seated viewer
      const h = ((Math.sin((s.number * 31 + idx * 17) * 12.9898) * 43758.5453) % 1 + 1) % 1;
      return h < 0.30;
    });
  }, [seatsData, soldKeys, isLiteMode]);

  const personGeo = useMemo(() => {
    const torso = new THREE.CapsuleGeometry(0.135, 0.16, 4, 8).toNonIndexed();
    torso.scale(1.05, 1.0, 0.72);
    torso.translate(0, 0.25, -0.04);
    const head = new THREE.SphereGeometry(0.085, 8, 8).toNonIndexed();
    head.translate(0, 0.47, -0.04);
    const merged = mergeGeometries([torso, head], false);
    merged.computeVertexNormals();
    return merged;
  }, []);

  const meshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || crowdSeats.length === 0) return;

    const palette = [
      new THREE.Color('#2A2A33'),
      new THREE.Color('#2F2E38'),
      new THREE.Color('#35303B'),
      new THREE.Color('#3A3340'),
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
  const selectedShowtime = useBookingStore((s) => s.selectedShowtime) || '06:30 PM';
  const qualityTier = useBookingStore((s) => s.qualityTier);
  const seatViewFov = useSeatViewFov();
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
        // Even row spacing 105 cm (1.05m), flush on riser top
        const letterIndex = Math.max(0, rowLetter.charCodeAt(0) - 'A'.charCodeAt(0));
        const rowZ = -3.80 + letterIndex * 1.05;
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

    // Eye position: seat base + 1.15 m, slightly back from seat front
    const eyePos: [number, number, number] = [
      seat.position[0],
      seat.position[1] + 1.15,
      seat.position[2] + 0.14,
    ];
    // Aim directly at screen center
    const targetLook: [number, number, number] = [0, 3.6, -15.2];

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

  // Overview Camera position: Behind & ~4.8m above last row (Row K at y=3.18, z=6.70), seats ~60% frame width
  const overviewPos: [number, number, number] = [2.4, 8.0, 13.8];
  const overviewTarget: [number, number, number] = [0.0, 2.2, -3.5];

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
        camera={{ position: overviewPos, fov: 52 }}
        className={`w-full h-full ${isSeatView ? 'cursor-grab active:cursor-grabbing' : ''}`}
        shadows="soft"
        gl={{
          antialias: false,
          alpha: false,
          powerPreference: 'high-performance',
        }}
      >
        <SharedRendererConfig exposure={1.35} />
        <SharedVenueEnvironment venue="cinema" intensity={0.22} />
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

        {/* Strictly ONE Real-Time Light (Cool-Top / Warm-Ground Hemisphere) */}
        <hemisphereLight args={['#b8cce6', '#4a3d38', 3.6]} />

        {/* Dynamic Camera Animation Rig */}
        <CinemaCameraRig
          targetPos={targetPos}
          targetLookAt={targetLookAt}
          fov={activeSeat ? seatViewFov : 52}
          isSeatView={isSeatView}
          onArrival={() => {
            if (activeSeat && cameraMode === 'flying') {
              setCameraMode('seatview');
            }
          }}
        />

        {/* Head Look-Around with organic breathing sway (High tier only) */}
        {activeSeat && (
          <SeatViewHeadControls
            enabled={isSeatView}
            baseLookAt={activeSeat.cameraTarget}
            seatPos={activeSeat.cameraPosition}
            enableBreathing={qualityTier === 'high'}
          />
        )}

        {/* High-End Multiplex Hall Architecture */}
        <ModernMultiplexHall carpetTexture={carpetTexture} fabricNormal={fabricBump} isSeatView={isSeatView} />

        {/* Clean Movie Screen with RectAreaLight */}
        <CleanCinematicScreen isLiteMode={isLiteMode} qualityTier={qualityTier} showtime={selectedShowtime} />

        {/* Subtle Projector Port on Back Wall */}
        <group position={[0, 7.8, 15.72]}>
          <mesh>
            <boxGeometry args={[1.2, 0.6, 0.1]} />
            <meshStandardMaterial color="#111114" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0, -0.06]}>
            <boxGeometry args={[0.45, 0.2, 0.05]} />
            <meshBasicMaterial color="#cbd5e1" transparent opacity={0.45} />
          </mesh>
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

        {/* Seat Numbers on Seat Backs & Row Letters on Aisle-End Seats */}
        <CinemaSeatAndRowLabels seatsData={seatsData} />

        {/* Light Crowd on ~38% of Sold Seats */}
        <CinemaCrowdSpectators seatsData={seatsData} soldKeys={soldKeys} isLiteMode={isLiteMode} />

        {/* Shared Post-Processing (SMAA, N8AO on High, Bloom, DOF in seat view only, Vignette, Grain) */}
        <SharedPostProcessing
          qualityTier={qualityTier}
          enableDof={isSeatView}
          focusDistance={0.065}
          focalLength={0.015}
          bokehScale={0.65}
          bloomThreshold={0.94}
          bloomIntensity={0.36}
        />

        {/* Quiet Hover Wireframe Outline (1.5px equivalent, 70% opacity white, no fill) */}
        {hoveredSeat && !activeSeat && (() => {
          const tk = getTierKey(hoveredSeat.tier);
          const geo = tk === 'recliner' ? reclinerGeo : tk === 'premium' ? premiumGeo : standardGeo;
          return (
            <group position={hoveredSeat.position}>
              <mesh geometry={geo} scale={[0.93, 0.93, 0.93]}>
                <meshBasicMaterial color="#ffffff" wireframe transparent opacity={0.7} />
              </mesh>
            </group>
          );
        })()}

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
              <mesh geometry={geo} scale={[0.93, 0.93, 0.93]}>
                <meshBasicMaterial color="#F5B335" side={THREE.BackSide} transparent opacity={0.85} />
              </mesh>
              <mesh geometry={geo} scale={[0.905, 0.905, 0.905]}>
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
