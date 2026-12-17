import React, { useRef, useMemo, useState, useEffect, useLayoutEffect, useCallback } from 'react';
import { Canvas, useFrame, useThree, ThreeEvent } from '@react-three/fiber';
import { useDemandRenderManager } from '../../lib/performanceManager';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Section, StadiumDrillLevel } from '../../types';
import { useBookingStore } from '../../store/useBookingStore';
import { SeatViewHeadControls } from './SeatViewHeadControls';
import {
  SharedRendererConfig,
  SharedVenueEnvironment,
  SharedPostProcessing,
  useSeatViewFov,
} from './SharedRendering';
import sponsorsData from '../../data/sponsors.json';
import {
  buildStadiumDrillDownData,
  findBestAdjacentSeats,
  StadiumSeatInstance,
  STADIUM_AISLE_ANGLES,
} from './stadiumDrillDownData';
import {
  Sun,
  Moon,
  ChevronRight,
  Filter,
  Check,
} from 'lucide-react';
import { Pill, Panel, Tooltip } from '../../ui';

interface StadiumMap3DProps {
  sections: Section[];
  onSelectSection?: (sectionId: string) => void;
}

const _targetV = new THREE.Vector3();
const _targetL = new THREE.Vector3();

// Camera Animation Rig with smooth easing between levels (1 to 1.5s ease)
const StadiumCameraRig: React.FC<{
  targetPos: [number, number, number];
  targetLookAt: [number, number, number];
  fov: number;
  drillLevel: StadiumDrillLevel;
  instant?: boolean;
  onArrival?: () => void;
}> = ({ targetPos, targetLookAt, fov, drillLevel, instant, onArrival }) => {
  const lookAtRef = useRef(new THREE.Vector3(...targetLookAt));
  const arrivedRef = useRef(false);
  const prevDrillRef = useRef(drillLevel);

  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  );

  useEffect(() => {
    if (prevDrillRef.current !== drillLevel) {
      arrivedRef.current = false;
      prevDrillRef.current = drillLevel;
    }
  }, [drillLevel]);

  useFrame((state, delta) => {
    // In overview, once the camera has arrived, OrbitControls owns orbit & zoom
    if (drillLevel === 'overview' && arrivedRef.current) return;

    _targetV.set(targetPos[0], targetPos[1], targetPos[2]);
    _targetL.set(targetLookAt[0], targetLookAt[1], targetLookAt[2]);

    const aspect = state.size.width / Math.max(1, state.size.height);
    if (drillLevel === 'overview') {
      // On narrow / portrait mobile viewports (aspect < 1.35), scale camera distance
      // back so the full oval stadium and floodlight towers fit horizontally
      if (aspect < 1.35) {
        const portraitScale = Math.min(2.15, 1.35 / Math.max(0.42, aspect));
        _targetV.x = targetLookAt[0] + (targetPos[0] - targetLookAt[0]) * portraitScale;
        _targetV.y = targetLookAt[1] + (targetPos[1] - targetLookAt[1]) * (1 + (portraitScale - 1) * 0.72);
        _targetV.z = targetLookAt[2] + (targetPos[2] - targetLookAt[2]) * portraitScale;
      }
    } else if (drillLevel === 'stand' || drillLevel === 'block') {
      if (aspect < 1.1) {
        const portraitScale = Math.min(1.4, 1.1 / Math.max(0.48, aspect));
        _targetV.x = targetLookAt[0] + (targetPos[0] - targetLookAt[0]) * portraitScale;
        _targetV.y = targetLookAt[1] + (targetPos[1] - targetLookAt[1]) * portraitScale;
        _targetV.z = targetLookAt[2] + (targetPos[2] - targetLookAt[2]) * portraitScale;
      }
    }

    if (instant || reducedMotion) {
      state.camera.position.copy(_targetV);
      lookAtRef.current.copy(_targetL);
    } else {
      // ~0.8s eased transition
      const alpha = 1 - Math.exp(-5.5 * Math.min(delta, 0.05));
      state.camera.position.lerp(_targetV, alpha);
      lookAtRef.current.lerp(_targetL, alpha);
    }

    state.camera.up.set(0, 1, 0);

    if (state.camera instanceof THREE.PerspectiveCamera && Math.abs(state.camera.fov - fov) > 0.1) {
      state.camera.fov += (fov - state.camera.fov) * 0.075;
      state.camera.updateProjectionMatrix();
    }

    if (drillLevel !== 'seat') {
      state.camera.lookAt(lookAtRef.current);
    }

    const dist = state.camera.position.distanceTo(_targetV);
    if (dist < 0.4 && !arrivedRef.current) {
      arrivedRef.current = true;
      if (onArrival) onArrival();
    } else if (dist >= 0.4) {
      arrivedRef.current = false;
      // While traveling to a target, keep demanding frames
      state.invalidate();
    }
  });

  return null;
};

// ─── 0. Sky Dome & Cylindrical Panorama Backdrop (Day & Night) ───
const ProceduralSkyAndTerrain: React.FC<{ isEvening: boolean; isLiteMode: boolean; isOverview: boolean }> = ({
  isEvening,
  isLiteMode,
  isOverview,
}) => {
  const { gl, invalidate } = useThree();
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // 1. Night Sky Dome Texture (#0E1320 zenith -> #1A2133 mid -> subtle warm horizon glow band #272A38)
  const nightSkyTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0.00, '#0E1320');
      grad.addColorStop(0.32, '#161D2E');
      grad.addColorStop(0.45, '#272A38');
      grad.addColorStop(0.52, '#212738');
      grad.addColorStop(1.00, '#1C2230');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);

      if (!isOverview) {
        for (let s = 0; s < 140; s++) {
          const sx = (Math.sin(s * 91.3 + 12.7) * 0.5 + 0.5) * 512;
          const sy = (Math.cos(s * 73.1 + 8.4) * 0.5 + 0.5) * 185;
          const sr = 0.25 + (Math.sin(s * 33.7) * 0.5 + 0.5) * 0.3;
          const sa = 0.14 + (Math.cos(s * 51.9) * 0.5 + 0.5) * 0.22;
          ctx.fillStyle = `rgba(225, 234, 250, ${sa.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }, [isOverview]);

  // 2. Day Sky Dome Texture: soft grey-blue (#9FB4C8) at top -> warm off-white (#E4E0D8) at horizon
  const daySkyTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0.00, isOverview ? '#9FB4C8' : '#5B8FD0');
      grad.addColorStop(0.28, isOverview ? '#C4D0DC' : '#9EC3EC');
      grad.addColorStop(0.48, isOverview ? '#E4E0D8' : '#CFE0F0');
      grad.addColorStop(1.00, isOverview ? '#E4E0D8' : '#96A5B0');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }, [isOverview]);

  // 3. Ring Alpha Mask:
  //    - Overview (3.2km ring): top 15% fades into sky dome, bottom 25% fades into horizon haze
  //    - Eye-level (600m ring): top 12% fades into sky dome, bottom 15% fades into ground haze
  const ringAlphaOverviewTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0.00, '#000000');
      g.addColorStop(0.15, '#ffffff');
      g.addColorStop(0.70, '#ffffff');
      g.addColorStop(1.00, '#000000');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 4, 256);
    }
    return new THREE.CanvasTexture(c);
  }, []);

  const ringAlphaTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0.00, '#000000');
      g.addColorStop(0.12, '#ffffff');
      g.addColorStop(0.85, '#ffffff');
      g.addColorStop(1.00, '#000000');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 4, 256);
    }
    return new THREE.CanvasTexture(c);
  }, []);

  // 4. Soft Cloud Sprites (5-6 sprites on the dome)
  const cloudTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(64, 34, 4, 64, 34, 56);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
      g.addColorStop(0.55, 'rgba(240, 245, 250, 0.22)');
      g.addColorStop(1, 'rgba(240, 245, 250, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 64);
    }
    return new THREE.CanvasTexture(canvas);
  }, []);

  // 5. Lazy-loaded 360 Rings (4096px normal, 2048px Lite; night loaded lazily when needed)
  const [dayRingTex, setDayRingTex] = useState<THREE.Texture | null>(null);
  const [nightRingTex, setNightRingTex] = useState<THREE.Texture | null>(null);
  const [dayLoaded, setDayLoaded] = useState(false);

  const configureRingTex = (tex: THREE.Texture) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
  };

  useEffect(() => {
    const loader = new THREE.TextureLoader();
    let active = true;
    const url = isLiteMode ? '/images/env/panorama-day-ring-2048.webp' : '/images/env/panorama-day-ring.webp';
    loader.load(url, (tex) => {
      if (!active) { tex.dispose(); return; }
      configureRingTex(tex);
      setDayRingTex((prev) => { if (prev) prev.dispose(); return tex; });
      setDayLoaded(true);
      invalidate();
    });
    return () => { active = false; };
  }, [isLiteMode, gl, invalidate]);

  useEffect(() => {
    if (!isEvening && !dayLoaded) return;
    if (!isEvening && isLiteMode) {
      // On Lite mode, free unused night texture when returning to day
      setNightRingTex((prev) => { if (prev) prev.dispose(); return null; });
      return;
    }
    if (nightRingTex && !isLiteMode) return;
    const loader = new THREE.TextureLoader();
    let active = true;
    const url = isLiteMode ? '/images/env/panorama-night-ring-2048.webp' : '/images/env/panorama-night-ring.webp';
    loader.load(url, (tex) => {
      if (!active) { tex.dispose(); return; }
      configureRingTex(tex);
      setNightRingTex((prev) => { if (prev) prev.dispose(); return tex; });
      invalidate();
    });
    return () => { active = false; };
  }, [isEvening, dayLoaded, isLiteMode, gl, invalidate]);

  const nightSkyMaterial = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      map: nightSkyTexture,
      side: THREE.BackSide,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
      fog: false,
      opacity: isEvening ? 1.0 : 0.0,
    });
  }, [nightSkyTexture]);

  const daySkyMaterial = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      map: daySkyTexture,
      side: THREE.BackSide,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
      fog: false,
      opacity: isEvening ? 0.0 : 1.0,
    });
  }, [daySkyTexture]);

  const activeAlphaMap = isOverview ? ringAlphaOverviewTex : ringAlphaTex;

  const dayRingMaterial = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      map: dayRingTex,
      alphaMap: activeAlphaMap,
      side: THREE.BackSide,
      transparent: true,
      toneMapped: false,
      fog: false,
      depthWrite: false,
      opacity: isEvening ? 0.0 : 1.0,
    });
  }, [dayRingTex, activeAlphaMap]);

  const nightRingMaterial = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      map: nightRingTex,
      alphaMap: activeAlphaMap,
      side: THREE.BackSide,
      transparent: true,
      toneMapped: false,
      fog: false,
      depthWrite: false,
      opacity: isEvening ? 1.0 : 0.0,
    });
  }, [nightRingTex, activeAlphaMap]);

  const cloudGroupRef = useRef<THREE.Group>(null);
  const fadeProgressRef = useRef(isEvening ? 1 : 0);

  useFrame((_, delta) => {
    const target = isEvening ? 1 : 0;
    const step = Math.min(1, delta / 0.4); // 400ms cross-fade
    if (Math.abs(fadeProgressRef.current - target) > 0.002) {
      fadeProgressRef.current += (target - fadeProgressRef.current) * Math.min(1, step * 2.5);
      if (Math.abs(fadeProgressRef.current - target) <= 0.005) {
        fadeProgressRef.current = target;
      }
      invalidate();
    }

    const p = fadeProgressRef.current;
    daySkyMaterial.opacity = 1 - p;
    daySkyMaterial.visible = daySkyMaterial.opacity > 0.01;
    nightSkyMaterial.opacity = p;
    nightSkyMaterial.visible = nightSkyMaterial.opacity > 0.01;

    dayRingMaterial.opacity = dayRingTex ? (1 - p) : 0;
    dayRingMaterial.visible = dayRingMaterial.opacity > 0.01;
    nightRingMaterial.opacity = nightRingTex ? p : 0;
    nightRingMaterial.visible = nightRingMaterial.opacity > 0.01;

    if (cloudGroupRef.current && !isLiteMode && !prefersReducedMotion && !isEvening) {
      cloudGroupRef.current.rotation.y += delta * 0.003;
    }
  });

  // Overview uses a 3.2km ring (natural 4096x760 aspect scaled up cleanly); eye-level keeps 600m ring unchanged
  const ringRadius = isOverview ? 3200 : 600;
  const domeRadius = isOverview ? 3800 : 680;
  const ringHeight = isOverview
    ? Math.round((2 * Math.PI * 3200) * (760 / 4096) * 0.78)
    : Math.round((2 * Math.PI * 600) * (760 / 4096));
  const ringY = isOverview ? ringHeight / 2 - 780 + ringHeight * 0.07 : ringHeight / 2 - 140;

  return (
    <group position={[0, 0, 0]}>
      {/* Sky Domes */}
      <mesh position={[0, -20, 0]}>
        <sphereGeometry args={[domeRadius, 32, 16]} />
        <primitive object={nightSkyMaterial} attach="material" />
      </mesh>
      <mesh position={[0, -20, 0]}>
        <sphereGeometry args={[domeRadius, 32, 16]} />
        <primitive object={daySkyMaterial} attach="material" />
      </mesh>

      {/* Full 360-degree Open Cylinder (eye-level only; overview uses clean architectural site model) */}
      {!isOverview && dayRingTex && (
        <mesh position={[0, ringY, 0]}>
          <cylinderGeometry args={[ringRadius, ringRadius, ringHeight, 96, 1, true]} />
          <primitive object={dayRingMaterial} attach="material" />
        </mesh>
      )}
      {!isOverview && nightRingTex && (
        <mesh position={[0, ringY, 0]}>
          <cylinderGeometry args={[ringRadius, ringRadius, ringHeight, 96, 1, true]} />
          <primitive object={nightRingMaterial} attach="material" />
        </mesh>
      )}

      {/* 6 Soft Cloud Sprites on Dome (Eye-level Day only) */}
      {!isOverview && !isEvening && !isLiteMode && (
        <group ref={cloudGroupRef}>
          {[
            [-240, 210, -420, 220, 72],
            [80, 235, -460, 260, 82],
            [360, 200, -340, 210, 68],
            [-410, 195, 180, 230, 74],
            [120, 220, 440, 250, 78],
            [-140, 240, 410, 200, 64],
          ].map(([x, y, z, w, h], idx) => (
            <mesh key={`sky-cloud-${idx}`} position={[x, y, z]} lookAt={[0, 0, 0] as any}>
              <planeGeometry args={[w, h]} />
              <meshBasicMaterial map={cloudTexture} transparent opacity={0.45} depthWrite={false} fog={false} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
};

// ─── 1. Field & Pitch with Saturated Warm Night Turf & Floodlight Illumination Pool ───
const ProceduralCricketField: React.FC<{ isEvening: boolean; isOverview: boolean }> = ({
  isEvening,
  isOverview,
}) => {
  const turfTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Natural mid-green turf with ~12% contrast straight parallel mowing stripes
      ctx.fillStyle = isEvening ? '#243f29' : '#387233';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const stripeH = 32;
      for (let y = 0; y < canvas.height; y += stripeH * 2) {
        ctx.fillStyle = isEvening ? '#29472e' : '#3F7F3A';
        ctx.fillRect(0, y, canvas.width, stripeH);
      }

      if (isEvening) {
        // Even pitch lighting with gentle natural falloff ONLY near the boundary (NO central hotspot)
        const pool = ctx.createRadialGradient(512, 512, 400, 512, 512, 512);
        pool.addColorStop(0.00, 'rgba(0, 0, 0, 0.0)');
        pool.addColorStop(0.85, 'rgba(0, 0, 0, 0.0)');
        pool.addColorStop(1.00, 'rgba(10, 35, 18, 0.32)'); // Soft natural falloff to boundary
        ctx.fillStyle = pool;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        const grad = ctx.createRadialGradient(512, 512, 380, 512, 512, 510);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(10,30,15,0.4)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }, [isEvening]);

  // World-space planar UVs on CircleGeometry so mowing stripes are parallel straight bands (no radial wedges)
  const turfGeometry = useMemo(() => {
    const geom = new THREE.CircleGeometry(1, 128);
    const pos = geom.attributes.position;
    const uv = geom.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 0.5 + 0.5, pos.getY(i) * 0.5 + 0.5);
    }
    uv.needsUpdate = true;
    return geom;
  }, []);

  const ropeCurve = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segments = 128;
    const Rx = 58;
    const Rz = 68;
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(theta) * Rx, 0.08, Math.sin(theta) * Rz));
    }
    return new THREE.CatmullRomCurve3(pts, true);
  }, []);

  const outerGrassTexture = useMemo(() => {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = isEvening ? '#18241d' : '#4a623c';
      ctx.fillRect(0, 0, size, size);

      // Subtle large-scale organic patches (wrapped across tile borders to avoid seams/circles)
      for (let i = 0; i < 24; i++) {
        const cx = ((Math.sin(i * 73.1) * 0.5 + 0.5) * size);
        const cy = ((Math.cos(i * 41.9) * 0.5 + 0.5) * size);
        const r = 90 + (i % 4) * 35;
        const isLight = i % 2 === 0;
        const col0 = isLight
          ? (isEvening ? 'rgba(32, 48, 36, 0.14)' : 'rgba(98, 124, 76, 0.14)')
          : (isEvening ? 'rgba(14, 22, 18, 0.16)' : 'rgba(54, 74, 42, 0.14)');
        const col1 = isLight
          ? (isEvening ? 'rgba(32, 48, 36, 0.0)' : 'rgba(98, 124, 76, 0.0)')
          : (isEvening ? 'rgba(14, 22, 18, 0.0)' : 'rgba(54, 74, 42, 0.0)');
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            const g = ctx.createRadialGradient(cx + ox, cy + oy, 4, cx + ox, cy + oy, r);
            g.addColorStop(0, col0);
            g.addColorStop(1, col1);
            ctx.fillStyle = g;
            ctx.fillRect(cx + ox - r, cy + oy - r, r * 2, r * 2);
          }
        }
      }

      // Fine subtle grass grain (no circles)
      for (let i = 0; i < 4500; i++) {
        const x = ((Math.sin(i * 127.1 + 1.3) * 0.5 + 0.5) * size);
        const y = ((Math.cos(i * 311.7 + 2.7) * 0.5 + 0.5) * size);
        ctx.fillStyle = i % 2 === 0
          ? (isEvening ? 'rgba(34, 52, 40, 0.18)' : 'rgba(95, 120, 74, 0.15)')
          : (isEvening ? 'rgba(16, 26, 20, 0.18)' : 'rgba(52, 72, 40, 0.15)');
        ctx.fillRect(x, y, 2, 3);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(isOverview ? 140 : 30, isOverview ? 140 : 30);
    return tex;
  }, [isEvening, isOverview]);

  const radialPoolTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
      g.addColorStop(0.0, 'rgba(215, 232, 255, 0.24)');
      g.addColorStop(0.35, 'rgba(205, 224, 252, 0.10)');
      g.addColorStop(0.70, 'rgba(195, 216, 248, 0.02)');
      g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(canvas);
  }, []);

  const mistRingTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(128, 128, 64, 128, 128, 128);
      const col = isEvening ? '27, 35, 56' : '207, 224, 240';
      g.addColorStop(0.0, `rgba(${col}, 0.0)`);
      g.addColorStop(0.55, `rgba(${col}, 0.18)`);
      g.addColorStop(0.88, `rgba(${col}, 0.72)`);
      g.addColorStop(1.0, `rgba(${col}, 0.92)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
    return new THREE.CanvasTexture(canvas);
  }, [isEvening]);

  const blobShadowTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 18, 64, 64, 64);
      g.addColorStop(0.0, 'rgba(8, 10, 14, 0.45)');
      g.addColorStop(0.7, 'rgba(8, 10, 14, 0.18)');
      g.addColorStop(1.0, 'rgba(8, 10, 14, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(canvas);
  }, []);

  // Irregular Sage Belt Geometry (noise on outer radius + fingers reaching out along radial roads)
  const irregularBeltGeom = useMemo(() => {
    const shape = new THREE.Shape();
    const pts = 96;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const roadFinger =
        Math.pow(Math.max(0, Math.cos(a * 4)), 6) * 58 +
        Math.pow(Math.max(0, Math.cos(a - 0.62)), 8) * 42 +
        Math.pow(Math.max(0, Math.cos(a - 3.76)), 8) * 42;
      const noise = 22 * Math.sin(a * 3 + 0.5) + 14 * Math.cos(a * 5 - 1.1) + 9 * Math.sin(a * 7 + 0.3);
      const r = 212 + noise + roadFinger;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * (r * 1.04);
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  // Subtle Ground Falloff Texture (Day: gentle directional falloff; Night: brighter near stadium fading to #1C2230)
  const maquetteGroundTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    if (isEvening) {
      const g = ctx.createRadialGradient(256, 256, 18, 256, 256, 250);
      g.addColorStop(0.0, '#273044');
      g.addColorStop(0.32, '#21293A');
      g.addColorStop(1.0, '#1C2230');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    } else {
      const g = ctx.createLinearGradient(0, 0, 512, 512);
      g.addColorStop(0.0, '#D7D2C8');
      g.addColorStop(0.55, '#CFCAC0');
      g.addColorStop(1.0, '#C5C0B6');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [isEvening]);

  return (
    <group position={[0, 0, 0]}>
      {/* Smooth Radial Horizon Mist only in eye-level */}
      {!isOverview && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
          <planeGeometry args={[1240, 1240]} />
          <meshBasicMaterial
            map={mistRingTexture}
            transparent
            depthWrite={false}
            fog={false}
          />
        </mesh>
      )}
      {/* Ground: warm-grey (#CFCAC0) / deep blue-grey (#1C2230) with gentle falloff */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]}>
        <circleGeometry args={[isOverview ? 2600 : 605, 64]} />
        {isOverview ? (
          <meshStandardMaterial
            map={maquetteGroundTex}
            roughness={0.96}
            metalness={0.0}
          />
        ) : (
          <meshStandardMaterial
            map={outerGrassTexture}
            emissive={isEvening ? '#1a2920' : '#000000'}
            emissiveIntensity={isEvening ? 0.55 : 0.0}
            roughness={0.95}
            metalness={0.0}
          />
        )}
      </mesh>

      {/* Irregular Soft Sage Belt around Stadium in Overview (#B9C2AC day / #212A3A night) */}
      {isOverview && (
        <mesh geometry={irregularBeltGeom} position={[0, -0.052, 0]}>
          <meshStandardMaterial
            color={isEvening ? '#212A3A' : '#B9C2AC'}
            roughness={0.96}
            metalness={0.0}
          />
        </mesh>
      )}

      {/* Clean Ring Road Band + Faint Centerline */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} scale={[84, 96, 1]}>
        <ringGeometry args={[0.955, 1.020, 72]} />
        <meshStandardMaterial color={isEvening ? '#3A4357' : '#DDD9D0'} roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.035, 0]} scale={[84, 96, 1]}>
        <ringGeometry args={[0.986, 0.989, 72]} />
        <meshBasicMaterial color={isEvening ? '#5A6782' : '#EBE8E1'} transparent opacity={0.45} />
      </mesh>

      {/* Thin Lighter Radial Road Bands with Faint Centerlines */}
      {[
        [0, -0.035, 488, 5.2, 784, 0],        // South Avenue
        [0, -0.035, -488, 5.2, 784, 0],       // North Avenue
        [482, -0.035, 0, 796, 5.2, 0],        // East Avenue
        [-482, -0.035, 0, 796, 5.2, 0],       // West Avenue
        [395, -0.035, -280, 780, 4.4, 0.62],  // NE Radial Street
        [-380, -0.035, 295, 780, 4.4, 0.66],  // SW Radial Street
      ].map(([x, y, z, w, h, rot], i) => (
        <group key={`avenue-${i}`}>
          <mesh rotation={[-Math.PI / 2, 0, rot]} position={[x, y, z]}>
            <planeGeometry args={[w, h]} />
            <meshStandardMaterial color={isEvening ? '#3A4357' : '#E3DFD6'} roughness={0.92} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, rot]} position={[x, y + 0.004, z]}>
            <planeGeometry args={[w > h ? w : 0.22, h > w ? h : 0.22]} />
            <meshBasicMaterial color={isEvening ? '#5A6782' : '#EFECE6'} transparent opacity={0.45} />
          </mesh>
        </group>
      ))}

      {/* Soft Baked Contact Shadows under 6 Floodlight Towers (Day) */}
      {!isEvening && [
        [-44, -86], [44, -86], [84, -10], [82, 42], [-82, 42], [-84, -10],
      ].map(([tx, tz], idx) => (
        <mesh key={`tower-shadow-${idx}`} rotation={[-Math.PI / 2, 0, 0]} position={[tx + 1.5, -0.033, tz + 1.5]}>
          <planeGeometry args={[11, 11]} />
          <meshBasicMaterial map={blobShadowTexture} transparent opacity={0.42} depthWrite={false} />
        </mesh>
      ))}

      {/* Paved Concourse Apron (~9m wide) + Soft Stadium Shadow Decal */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.045, 0]} scale={[82, 92, 1]}>
        <ringGeometry args={[0.91, 1.02, 72]} />
        <meshStandardMaterial color={isEvening ? '#242A38' : '#E0DCD3'} roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.032, 0]} scale={[81.2, 91.2, 1]}>
        <ringGeometry args={[0.96, 1.015, 64]} />
        <meshBasicMaterial color="#0d1016" transparent opacity={isEvening ? 0.28 : 0.20} depthWrite={false} />
      </mesh>

      {/* Soft Cool-White Radial Light Pools under Floodlight Towers (Night, 40% opacity) */}
      {isEvening && [
        [-44, -86], [44, -86], [84, -10], [82, 42], [-82, 42], [-84, -10],
      ].map(([tx, tz], idx) => (
        <mesh key={`tower-pool-${idx}`} rotation={[-Math.PI / 2, 0, 0]} position={[tx, -0.025, tz]}>
          <planeGeometry args={[64, 64]} />
          <meshBasicMaterial map={radialPoolTexture} transparent opacity={0.40} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}

      {/* Baked Shadow Blobs under Towers (Day) */}
      {!isEvening && [
        [-44, -86], [44, -86], [84, -10], [82, 42], [-82, 42], [-84, -10],
      ].map(([tx, tz], idx) => (
        <mesh key={`tower-shadow-${idx}`} rotation={[-Math.PI / 2, 0, 0]} position={[tx + 2.5, -0.025, tz + 2.5]}>
          <planeGeometry args={[10, 10]} />
          <meshBasicMaterial map={blobShadowTexture} transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ))}

      <group scale={[65, 1, 75]}>
        <mesh geometry={turfGeometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
          <meshStandardMaterial map={turfTexture} roughness={0.85} />
        </mesh>
      </group>

      <group scale={[27.4, 1, 27.4]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.985, 1.0, 96]} />
          <meshBasicMaterial color="#ffffff" opacity={0.42} transparent />
        </mesh>
      </group>

      <group position={[0, 0.025, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[3.4, 21.0]} />
          <meshStandardMaterial color={isEvening ? '#d4b882' : '#ccb078'} roughness={0.88} />
        </mesh>

        {/* Faint wicket & crease markings */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
          <planeGeometry args={[1.2, 18.0]} />
          <meshBasicMaterial color={isEvening ? '#bfa26d' : '#b89a64'} transparent opacity={0.35} />
        </mesh>

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, -8.9]}>
          <planeGeometry args={[3.4, 0.1]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 8.9]}>
          <planeGeometry args={[3.4, 0.1]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, -10.06]}>
          <planeGeometry args={[2.8, 0.08]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 10.06]}>
          <planeGeometry args={[2.8, 0.08]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>

        {[-0.11, 0, 0.11].map((ox, idx) => (
          <React.Fragment key={`stumps-${idx}`}>
            <mesh position={[ox, 0.36, -10.06]}>
              <cylinderGeometry args={[0.02, 0.02, 0.71, 8]} />
              <meshStandardMaterial color="#e2b170" roughness={0.6} />
            </mesh>
            <mesh position={[ox, 0.36, 10.06]}>
              <cylinderGeometry args={[0.02, 0.02, 0.71, 8]} />
              <meshStandardMaterial color="#e2b170" roughness={0.6} />
            </mesh>
          </React.Fragment>
        ))}
        <mesh position={[0, 0.72, -10.06]}>
          <boxGeometry args={[0.26, 0.02, 0.02]} />
          <meshStandardMaterial color="#e2b170" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.72, 10.06]}>
          <boxGeometry args={[0.26, 0.02, 0.02]} />
          <meshStandardMaterial color="#e2b170" roughness={0.6} />
        </mesh>
      </group>

      {/* Thin white boundary rope (4cm) + small posts every ~4m + faint ground shadow underneath */}
      <mesh position={[0, -0.025, 0]}>
        <tubeGeometry args={[ropeCurve, 128, 0.055, 6, true]} />
        <meshBasicMaterial color="#0a0c0a" transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <mesh>
        <tubeGeometry args={[ropeCurve, 128, 0.04, 8, true]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.35} />
      </mesh>
      <BoundaryRopePosts curve={ropeCurve} />
    </group>
  );
};

const BoundaryRopePosts: React.FC<{ curve: THREE.CatmullRomCurve3 }> = ({ curve }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const count = 99; // ~4m spacing around ~396m boundary ellipse
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const pt = curve.getPointAt(i / count);
      dummy.position.set(pt.x, 0.07, pt.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [curve]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <cylinderGeometry args={[0.024, 0.028, 0.14, 8]} />
      <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
    </instancedMesh>
  );
};

// ─── 1b. Upright Boundary Sponsor Boards (0.9m tall, ~2.0m wide, no wedge ends, sRGB 1024px textures) ───
const ProceduralSponsorBoards: React.FC<{ isLiteMode: boolean; isEvening: boolean }> = ({
  isLiteMode,
  isEvening,
}) => {
  const { gl } = useThree();

  const atlasTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;

    if (!ctx) return tex;

    const slotH = Math.floor(1024 / 6); // ~170px per sponsor slot
    const w = 1024;

    const drawAll = (blushImg?: HTMLImageElement) => {
      const sorted = [...sponsorsData].sort((a: any, b: any) => (a.order ?? 99) - (b.order ?? 99));
      sorted.forEach((sp: any, idx: number) => {
        const y0 = idx * slotH;
        ctx.fillStyle = sp.id === 'blushbook' ? '#F4F4F2' : sp.bgColor;
        ctx.fillRect(0, y0, w, slotH);

        // Thin dark border at bottom of every board
        ctx.fillStyle = '#151820';
        ctx.fillRect(0, y0 + slotH - 8, w, 8);

        if (sp.id === 'blushbook') {
          if (blushImg) {
            // 18% vertical padding, centered, no stretching
            const targetH = slotH * 0.64;
            const targetW = targetH * (blushImg.width / blushImg.height);
            const dx = (w - targetW) / 2;
            const dy = y0 + (slotH - 8 - targetH) / 2;
            ctx.drawImage(blushImg, dx, dy, targetW, targetH);
          }
        } else {
          // Clean vector-style geometric emblem + sans wordmark (no italic, no serif)
          ctx.save();
          const cx = 240;
          const cy = y0 + (slotH - 8) / 2;
          ctx.fillStyle = sp.accentColor;
          ctx.strokeStyle = sp.accentColor;
          ctx.lineWidth = 5;

          if (sp.id === 'himal_leaf') {
            ctx.beginPath();
            ctx.moveTo(cx - 26, cy + 16);
            ctx.quadraticCurveTo(cx - 10, cy - 28, cx + 28, cy - 18);
            ctx.quadraticCurveTo(cx + 12, cy + 26, cx - 26, cy + 16);
            ctx.fill();
          } else if (sp.id === 'shikhar_forge') {
            ctx.beginPath();
            ctx.moveTo(cx - 28, cy + 20);
            ctx.lineTo(cx, cy - 24);
            ctx.lineTo(cx + 28, cy + 20);
            ctx.closePath();
            ctx.stroke();
          } else if (sp.id === 'himalayan_spring') {
            ctx.beginPath();
            ctx.moveTo(cx, cy - 24);
            ctx.quadraticCurveTo(cx + 26, cy + 8, cx, cy + 24);
            ctx.quadraticCurveTo(cx - 26, cy + 8, cx, cy - 24);
            ctx.fill();
          } else if (sp.id === 'everest_air') {
            ctx.beginPath();
            ctx.moveTo(cx - 32, cy + 18);
            ctx.lineTo(cx - 4, cy - 22);
            ctx.lineTo(cx + 12, cy + 4);
            ctx.lineTo(cx + 24, cy - 10);
            ctx.lineTo(cx + 36, cy + 18);
            ctx.closePath();
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(cx, cy, 20, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();

          ctx.fillStyle = sp.textColor;
          ctx.font = '700 44px "Space Grotesk", "Helvetica Neue", Arial, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(sp.name.toUpperCase(), 300, cy - 8);

          ctx.fillStyle = sp.accentColor;
          ctx.font = '500 18px "Space Grotesk", "Helvetica Neue", Arial, sans-serif';
          ctx.fillText(sp.tagline.toUpperCase(), 300, cy + 28);
        }
      });
      tex.needsUpdate = true;
    };

    const sortedSponsors = [...sponsorsData].sort((a: any, b: any) => (a.order ?? 99) - (b.order ?? 99));
    const blushSpec = sortedSponsors.find((s: any) => s.id === 'blushbook') as any;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => drawAll(img);
    img.src = blushSpec?.logoTexture || '/images/sponsors/blushbook.png';

    return tex;
  }, [gl]);

  // Double-sided thin box (6cm deep, 0.78m tall, ~1.8m wide, tilted back ~8 deg)
  // Placed at R_rope + 2.2m (Rx=60.2, Rz=70.2) -> 2.2m grass strip from rope, 5m+ inside stand wall (Rx=65.4, Rz=75.4)
  // Leaves gaps at STADIUM_AISLE_ANGLES with neat 6cm end caps
  const { pitchGeometry, audienceGeometry, capGeometry, baseGeometry } = useMemo(() => {
    const Rx = 60.2;
    const Rz = 70.2;
    const N = 160; // ~2.5m max arc, ~1.8-2.4m wide per board around boundary
    const baseH = 0.05;
    const H = 0.78;
    const tilt = 0.11; // ~8 degrees backward tilt
    const halfD = 0.03; // 6 cm total board thickness

    const isGapAngle = (theta: number) => {
      for (const a of STADIUM_AISLE_ANGLES) {
        const diff = Math.abs(Math.atan2(Math.sin(theta - a), Math.cos(theta - a)));
        if (diff < 0.025) return true;
      }
      return false;
    };

    const pitchPos: number[] = [];
    const pitchNorm: number[] = [];
    const pitchUv: number[] = [];

    const audPos: number[] = [];
    const audNorm: number[] = [];
    const audUv: number[] = [];

    const capPos: number[] = [];
    const capNorm: number[] = [];
    const basePos: number[] = [];
    const baseNorm: number[] = [];

    const sorted = [...sponsorsData].sort((a: any, b: any) => (a.order ?? 99) - (b.order ?? 99));
    const pitchPool = sorted.flatMap((sp: any, idx: number) =>
      sp.side === 'audience' ? [] : Array(sp.weight || 1).fill(idx)
    );
    const audPool = sorted.flatMap((sp: any, idx: number) =>
      sp.side === 'pitch' ? [] : Array(sp.weight || 1).fill(idx)
    );

    const addQuad = (
      posArr: number[],
      normArr: number[],
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number],
      d: [number, number, number],
      n: [number, number, number]
    ) => {
      posArr.push(...a, ...b, ...c, ...a, ...c, ...d);
      for (let k = 0; k < 6; k++) normArr.push(...n);
    };

    const slotFrac = 170 / 1024;

    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * Math.PI * 2;
      const t1 = ((i + 1) / N) * Math.PI * 2;
      const tm = (t0 + t1) / 2;
      if (isGapAngle(tm)) continue;

      const prevGap = isGapAngle((((i - 1 + N) % N) + 0.5) / N * Math.PI * 2);
      const nextGap = isGapAngle((((i + 1) % N) + 0.5) / N * Math.PI * 2);

      const xm = Rx * Math.cos(tm);
      const zm = Rz * Math.sin(tm);

      // Default sponsor sequence, offset by +1 on audience face so adjacent/opposite boards alternate
      let pitchIdx = pitchPool[i % pitchPool.length];
      let audIdx = audPool[(i + 1) % audPool.length];
      if ((zm < -58 && Math.abs(xm) <= 22) || (xm > 50 && Math.abs(zm) <= 14) || (zm > 58 && Math.abs(xm) <= 22) || (xm < -50 && Math.abs(zm) <= 14)) {
        // Prominent blushbook placement at prime sightlines (alternating on even/odd for variety)
        if (i % 2 === 0) pitchIdx = 0;
        else audIdx = 0;
      }

      const cos0 = Math.cos(t0), sin0 = Math.sin(t0);
      const cos1 = Math.cos(t1), sin1 = Math.sin(t1);

      // PITCH face (offset -halfD inward toward pitch, reads left-to-right from pitch)
      const p00: [number, number, number] = [(Rx - halfD) * cos0, baseH, (Rz - halfD) * sin0];
      const p10: [number, number, number] = [(Rx - halfD) * cos1, baseH, (Rz - halfD) * sin1];
      const p01: [number, number, number] = [(Rx - halfD + tilt) * cos0, baseH + H, (Rz - halfD + tilt) * sin0];
      const p11: [number, number, number] = [(Rx - halfD + tilt) * cos1, baseH + H, (Rz - halfD + tilt) * sin1];

      // AUDIENCE face (offset +halfD outward toward stands, rotated 180 deg so text reads left-to-right from stands)
      const a00: [number, number, number] = [(Rx + halfD) * cos0, baseH, (Rz + halfD) * sin0];
      const a10: [number, number, number] = [(Rx + halfD) * cos1, baseH, (Rz + halfD) * sin1];
      const a01: [number, number, number] = [(Rx + halfD + tilt) * cos0, baseH + H, (Rz + halfD + tilt) * sin0];
      const a11: [number, number, number] = [(Rx + halfD + tilt) * cos1, baseH + H, (Rz + halfD + tilt) * sin1];

      // Thin 6cm dark base coordinates
      const gp00: [number, number, number] = [(Rx - halfD) * cos0, 0, (Rz - halfD) * sin0];
      const gp10: [number, number, number] = [(Rx - halfD) * cos1, 0, (Rz - halfD) * sin1];
      const ga00: [number, number, number] = [(Rx + halfD) * cos0, 0, (Rz + halfD) * sin0];
      const ga10: [number, number, number] = [(Rx + halfD) * cos1, 0, (Rz + halfD) * sin1];

      // Pitch face geometry + UVs
      const pVt = 1.0 - pitchIdx * slotFrac;
      const pVb = 1.0 - (pitchIdx + 1) * slotFrac;
      const pnx = -Math.cos(tm), pny = 0.14, pnz = -Math.sin(tm);
      pitchPos.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
      for (let k = 0; k < 6; k++) pitchNorm.push(pnx, pny, pnz);
      pitchUv.push(0, pVb, 1, pVb, 1, pVt, 0, pVb, 1, pVt, 0, pVt);

      // Audience face geometry + 180-deg flipped UVs (a10->a00->a01->a11 with u:0->1 reads left-to-right from stands)
      const aVt = 1.0 - audIdx * slotFrac;
      const aVb = 1.0 - (audIdx + 1) * slotFrac;
      const anx = Math.cos(tm), any = -0.14, anz = Math.sin(tm);
      audPos.push(...a10, ...a00, ...a01, ...a10, ...a01, ...a11);
      for (let k = 0; k < 6; k++) audNorm.push(anx, any, anz);
      audUv.push(0, aVb, 1, aVb, 1, aVt, 0, aVb, 1, aVt, 0, aVt);

      // Thin dark base strip (0.06m) on both sides
      addQuad(basePos, baseNorm, gp00, gp10, p10, p00, [pnx, 0, pnz]);
      addQuad(basePos, baseNorm, ga10, ga00, a00, a10, [anx, 0, anz]);

      // Top cap + end caps at stair/aisle gaps
      addQuad(capPos, capNorm, p01, p11, a11, a01, [0, 1, 0]);
      if (prevGap) {
        const tx = Math.sin(t0), tz = -Math.cos(t0);
        addQuad(capPos, capNorm, p00, a00, a01, p01, [tx, 0, tz]);
      }
      if (nextGap) {
        const tx = -Math.sin(t1), tz = Math.cos(t1);
        addQuad(capPos, capNorm, a10, p10, p11, a11, [tx, 0, tz]);
      }
    }

    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute('position', new THREE.Float32BufferAttribute(pitchPos, 3));
    pGeom.setAttribute('normal', new THREE.Float32BufferAttribute(pitchNorm, 3));
    pGeom.setAttribute('uv', new THREE.Float32BufferAttribute(pitchUv, 2));

    const aGeom = new THREE.BufferGeometry();
    aGeom.setAttribute('position', new THREE.Float32BufferAttribute(audPos, 3));
    aGeom.setAttribute('normal', new THREE.Float32BufferAttribute(audNorm, 3));
    aGeom.setAttribute('uv', new THREE.Float32BufferAttribute(audUv, 2));

    const cGeom = new THREE.BufferGeometry();
    cGeom.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
    cGeom.setAttribute('normal', new THREE.Float32BufferAttribute(capNorm, 3));

    const bGeom = new THREE.BufferGeometry();
    bGeom.setAttribute('position', new THREE.Float32BufferAttribute(basePos, 3));
    bGeom.setAttribute('normal', new THREE.Float32BufferAttribute(baseNorm, 3));

    return { pitchGeometry: pGeom, audienceGeometry: aGeom, capGeometry: cGeom, baseGeometry: bGeom };
  }, []);

  return (
    <group position={[0, 0, 0]}>
      {/* PITCH-facing printed plane (FrontSide) */}
      <mesh geometry={pitchGeometry}>
        <meshStandardMaterial
          map={atlasTexture}
          emissiveMap={atlasTexture}
          emissive={isLiteMode || !isEvening ? '#000000' : '#ffffff'}
          emissiveIntensity={isLiteMode ? 0.0 : isEvening ? 0.25 : 0.0}
          side={THREE.FrontSide}
          roughness={0.38}
          metalness={0.05}
        />
      </mesh>
      {/* AUDIENCE-facing printed plane (FrontSide, rotated 180 deg around Y) */}
      <mesh geometry={audienceGeometry}>
        <meshStandardMaterial
          map={atlasTexture}
          emissiveMap={atlasTexture}
          emissive={isLiteMode || !isEvening ? '#000000' : '#ffffff'}
          emissiveIntensity={isLiteMode ? 0.0 : isEvening ? 0.25 : 0.0}
          side={THREE.FrontSide}
          roughness={0.38}
          metalness={0.05}
        />
      </mesh>
      {/* Top cap */}
      <mesh geometry={capGeometry}>
        <meshStandardMaterial color={isEvening ? '#2c313c' : '#c8cac6'} roughness={0.72} metalness={0.1} />
      </mesh>
      {/* Thin 6cm dark base */}
      <mesh geometry={baseGeometry}>
        <meshStandardMaterial color="#151820" roughness={0.82} metalness={0.2} />
      </mesh>
    </group>
  );
};

// ─── 2. Stadium Bowl Architecture ───
const ProceduralStadiumBowl: React.FC<{ isEvening?: boolean }> = ({ isEvening }) => {
  const { bowlGeometry, aislesGeometry, vomitoryGeometry } = useMemo(() => {
    const Rx = 65.0;
    const Rz = 75.0;
    const numAngles = 160;

    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];

    function addQuad(
      p0: [number, number, number],
      p1: [number, number, number],
      p2: [number, number, number],
      p3: [number, number, number],
      n: [number, number, number],
      c: [number, number, number]
    ) {
      positions.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
      for (let k = 0; k < 6; k++) {
        normals.push(...n);
        colors.push(...c);
      }
    }

    function addQuadGrad(
      p0: [number, number, number],
      p1: [number, number, number],
      p2: [number, number, number],
      p3: [number, number, number],
      n: [number, number, number],
      c0: [number, number, number],
      c1: [number, number, number],
      c2: [number, number, number],
      c3: [number, number, number]
    ) {
      positions.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
      normals.push(...n, ...n, ...n, ...n, ...n, ...n);
      colors.push(...c0, ...c1, ...c2, ...c0, ...c2, ...c3);
    }

    // Concrete bowl colors: warm grey treads/walls, dark shadow line on risers
    const treadColor: [number, number, number] = isEvening ? [0.36, 0.39, 0.44] : [0.50, 0.52, 0.55];
    const riserColor: [number, number, number] = isEvening ? [0.13, 0.14, 0.18] : [0.22, 0.24, 0.28];
    const walkColor: [number, number, number] = isEvening ? [0.32, 0.35, 0.40] : [0.46, 0.48, 0.51];

    const aisleHalfWidth = 0.024;
    const isAisleAngle = (theta: number) => {
      for (const a of STADIUM_AISLE_ANGLES) {
        const diff = Math.abs(Math.atan2(Math.sin(theta - a), Math.cos(theta - a)));
        if (diff < aisleHalfWidth) return true;
      }
      return false;
    };

    const aislePositions: number[] = [];
    const aisleNormals: number[] = [];
    const aisleColors: number[] = [];

    function addAisleQuad(
      p0: [number, number, number],
      p1: [number, number, number],
      p2: [number, number, number],
      p3: [number, number, number],
      n: [number, number, number],
      c: [number, number, number]
    ) {
      aislePositions.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
      for (let k = 0; k < 6; k++) {
        aisleNormals.push(...n);
        aisleColors.push(...c);
      }
    }

    for (let a = 0; a < numAngles; a++) {
      const t0 = (a / numAngles) * Math.PI * 2;
      const t1 = ((a + 1) / numAngles) * Math.PI * 2;
      const tm = (t0 + t1) / 2;

      const cos0 = Math.cos(t0), sin0 = Math.sin(t0);
      const cos1 = Math.cos(t1), sin1 = Math.sin(t1);

      const inNorm: [number, number, number] = [-Math.cos(tm), 0, -Math.sin(tm)];
      const upNorm: [number, number, number] = [0, 1, 0];
      const outNorm: [number, number, number] = [Math.cos(tm), 0, Math.sin(tm)];

      const inAisle = isAisleAngle(tm);

      // Lower Tier: 7 Steps (Rise = 0.50m, Run = 0.80m)
      let r = 0.4;
      let y = 0.2;

      for (let i = 0; i < 7; i++) {
        const nextY = y + 0.50;
        const nextR = r + 0.80;
        // Baked light gradient: brighter on lower rows nearest pitch, cool floodlight tint at night
        const rowGlow = 1.12 - (i / 14) * 0.28;
        const coolR = isEvening ? 0.92 : 1.0;
        const coolG = isEvening ? 0.98 : 1.0;
        const coolB = isEvening ? 1.12 : 1.0;
        const cShadow: [number, number, number] = [
          riserColor[0] * 0.68 * rowGlow,
          riserColor[1] * 0.68 * rowGlow,
          riserColor[2] * 0.68 * rowGlow,
        ];
        const cRiser: [number, number, number] = [
          riserColor[0] * rowGlow * coolR,
          riserColor[1] * rowGlow * coolG,
          riserColor[2] * rowGlow * coolB,
        ];
        const cEdge: [number, number, number] = [
          treadColor[0] * 1.22 * rowGlow * coolR,
          treadColor[1] * 1.22 * rowGlow * coolG,
          treadColor[2] * 1.22 * rowGlow * coolB,
        ];
        const cTreadBack: [number, number, number] = [
          treadColor[0] * 0.72 * rowGlow * coolR,
          treadColor[1] * 0.72 * rowGlow * coolG,
          treadColor[2] * 0.72 * rowGlow * coolB,
        ];

        if (!inAisle) {
          const r0: [number, number, number] = [(Rx + r) * cos0, y, (Rz + r) * sin0];
          const r1: [number, number, number] = [(Rx + r) * cos1, y, (Rz + r) * sin1];
          const r2: [number, number, number] = [(Rx + r) * cos1, nextY, (Rz + r) * sin1];
          const r3: [number, number, number] = [(Rx + r) * cos0, nextY, (Rz + r) * sin0];
          addQuadGrad(r0, r1, r2, r3, inNorm, cRiser, cRiser, cShadow, cShadow);

          const t0_: [number, number, number] = [(Rx + r) * cos0, nextY, (Rz + r) * sin0];
          const t1_: [number, number, number] = [(Rx + r) * cos1, nextY, (Rz + r) * sin1];
          const t2_: [number, number, number] = [(Rx + nextR) * cos1, nextY, (Rz + nextR) * sin1];
          const t3_: [number, number, number] = [(Rx + nextR) * cos0, nextY, (Rz + nextR) * sin0];
          addQuadGrad(t0_, t1_, t2_, t3_, upNorm, cEdge, cEdge, cTreadBack, cTreadBack);
        } else {
          const midY = y + 0.25;
          const midR = r + 0.40;

          const ar0: [number, number, number] = [(Rx + r) * cos0, y, (Rz + r) * sin0];
          const ar1: [number, number, number] = [(Rx + r) * cos1, y, (Rz + r) * sin1];
          const ar2: [number, number, number] = [(Rx + r) * cos1, midY, (Rz + r) * sin1];
          const ar3: [number, number, number] = [(Rx + r) * cos0, midY, (Rz + r) * sin0];
          addAisleQuad(ar0, ar1, ar2, ar3, inNorm, [0.25, 0.28, 0.34]);

          const at0: [number, number, number] = [(Rx + r) * cos0, midY, (Rz + r) * sin0];
          const at1: [number, number, number] = [(Rx + r) * cos1, midY, (Rz + r) * sin1];
          const at2: [number, number, number] = [(Rx + midR) * cos1, midY, (Rz + midR) * sin1];
          const at3: [number, number, number] = [(Rx + midR) * cos0, midY, (Rz + midR) * sin0];
          addAisleQuad(at0, at1, at2, at3, upNorm, [0.50, 0.52, 0.54]);

          const br0: [number, number, number] = [(Rx + midR) * cos0, midY, (Rz + midR) * sin0];
          const br1: [number, number, number] = [(Rx + midR) * cos1, midY, (Rz + midR) * sin1];
          const br2: [number, number, number] = [(Rx + midR) * cos1, nextY, (Rz + midR) * sin1];
          const br3: [number, number, number] = [(Rx + midR) * cos0, nextY, (Rz + midR) * sin0];
          addAisleQuad(br0, br1, br2, br3, inNorm, [0.25, 0.28, 0.34]);

          const bt0: [number, number, number] = [(Rx + midR) * cos0, nextY, (Rz + midR) * sin0];
          const bt1: [number, number, number] = [(Rx + midR) * cos1, nextY, (Rz + midR) * sin1];
          const bt2: [number, number, number] = [(Rx + nextR) * cos1, nextY, (Rz + nextR) * sin1];
          const bt3: [number, number, number] = [(Rx + nextR) * cos0, nextY, (Rz + nextR) * sin0];
          addAisleQuad(bt0, bt1, bt2, bt3, upNorm, [0.38, 0.42, 0.48]);
        }

        r = nextR;
        y = nextY;
      }

      // Clear Mid-Concourse Divider & Dark Shadow Lip between Red Lower and Yellow Upper Tiers (keep y unchanged so upper seats sit cleanly on risers)
      const wR = r + 2.0;
      const divH = 0.34;
      const dv0: [number, number, number] = [(Rx + r) * cos0, y - divH, (Rz + r) * sin0];
      const dv1: [number, number, number] = [(Rx + r) * cos1, y - divH, (Rz + r) * sin1];
      const dv2: [number, number, number] = [(Rx + r) * cos1, y, (Rz + r) * sin1];
      const dv3: [number, number, number] = [(Rx + r) * cos0, y, (Rz + r) * sin0];
      const divCol: [number, number, number] = isEvening ? [0.10, 0.12, 0.16] : [0.22, 0.24, 0.28];
      addQuad(dv0, dv1, dv2, dv3, inNorm, divCol);

      const w0: [number, number, number] = [(Rx + r) * cos0, y, (Rz + r) * sin0];
      const w1: [number, number, number] = [(Rx + r) * cos1, y, (Rz + r) * sin1];
      const w2: [number, number, number] = [(Rx + wR) * cos1, y, (Rz + wR) * sin1];
      const w3: [number, number, number] = [(Rx + wR) * cos0, y, (Rz + wR) * sin0];
      addQuad(w0, w1, w2, w3, upNorm, walkColor);
      r = wR;

      // Upper Tier: 8 Steps (Rise = 0.75m, Run = 0.80m) with baked vertical gradient
      for (let j = 0; j < 8; j++) {
        const nextY = y + 0.75;
        const nextR = r + 0.80;
        const rowGlow = isEvening
          ? 1.10 - (j / 7) * 0.30
          : 1.08 - (j / 7) * 0.22; // sunlit lower/mid, softer shade under roof edge
        const cShadow: [number, number, number] = [
          riserColor[0] * 0.68 * rowGlow,
          riserColor[1] * 0.68 * rowGlow,
          riserColor[2] * 0.68 * rowGlow,
        ];
        const cRiser: [number, number, number] = [
          riserColor[0] * rowGlow,
          riserColor[1] * rowGlow,
          riserColor[2] * rowGlow,
        ];
        const cEdge: [number, number, number] = [
          treadColor[0] * 1.20 * rowGlow,
          treadColor[1] * 1.20 * rowGlow,
          treadColor[2] * 1.20 * rowGlow,
        ];
        const cTreadBack: [number, number, number] = [
          treadColor[0] * 0.72 * rowGlow,
          treadColor[1] * 0.72 * rowGlow,
          treadColor[2] * 0.72 * rowGlow,
        ];

        if (!inAisle) {
          const r0: [number, number, number] = [(Rx + r) * cos0, y, (Rz + r) * sin0];
          const r1: [number, number, number] = [(Rx + r) * cos1, y, (Rz + r) * sin1];
          const r2: [number, number, number] = [(Rx + r) * cos1, nextY, (Rz + r) * sin1];
          const r3: [number, number, number] = [(Rx + r) * cos0, nextY, (Rz + r) * sin0];
          addQuadGrad(r0, r1, r2, r3, inNorm, cRiser, cRiser, cShadow, cShadow);

          const t0_: [number, number, number] = [(Rx + r) * cos0, nextY, (Rz + r) * sin0];
          const t1_: [number, number, number] = [(Rx + r) * cos1, nextY, (Rz + r) * sin1];
          const t2_: [number, number, number] = [(Rx + nextR) * cos1, nextY, (Rz + nextR) * sin1];
          const t3_: [number, number, number] = [(Rx + nextR) * cos0, nextY, (Rz + nextR) * sin0];
          addQuadGrad(t0_, t1_, t2_, t3_, upNorm, cEdge, cEdge, cTreadBack, cTreadBack);
        } else {
          const midY = y + 0.375;
          const midR = r + 0.40;

          const ar0: [number, number, number] = [(Rx + r) * cos0, y, (Rz + r) * sin0];
          const ar1: [number, number, number] = [(Rx + r) * cos1, y, (Rz + r) * sin1];
          const ar2: [number, number, number] = [(Rx + r) * cos1, midY, (Rz + r) * sin1];
          const ar3: [number, number, number] = [(Rx + r) * cos0, midY, (Rz + r) * sin0];
          addAisleQuad(ar0, ar1, ar2, ar3, inNorm, [0.25, 0.28, 0.34]);

          const at0: [number, number, number] = [(Rx + r) * cos0, midY, (Rz + r) * sin0];
          const at1: [number, number, number] = [(Rx + r) * cos1, midY, (Rz + r) * sin1];
          const at2: [number, number, number] = [(Rx + midR) * cos1, midY, (Rz + midR) * sin1];
          const at3: [number, number, number] = [(Rx + midR) * cos0, midY, (Rz + midR) * sin0];
          addAisleQuad(at0, at1, at2, at3, upNorm, [0.50, 0.52, 0.54]);

          const br0: [number, number, number] = [(Rx + midR) * cos0, midY, (Rz + midR) * sin0];
          const br1: [number, number, number] = [(Rx + midR) * cos1, midY, (Rz + midR) * sin1];
          const br2: [number, number, number] = [(Rx + midR) * cos1, nextY, (Rz + midR) * sin1];
          const br3: [number, number, number] = [(Rx + midR) * cos0, nextY, (Rz + midR) * sin0];
          addAisleQuad(br0, br1, br2, br3, inNorm, [0.25, 0.28, 0.34]);

          const bt0: [number, number, number] = [(Rx + midR) * cos0, nextY, (Rz + midR) * sin0];
          const bt1: [number, number, number] = [(Rx + midR) * cos1, nextY, (Rz + midR) * sin1];
          const bt2: [number, number, number] = [(Rx + nextR) * cos1, nextY, (Rz + nextR) * sin1];
          const bt3: [number, number, number] = [(Rx + nextR) * cos0, nextY, (Rz + nextR) * sin0];
          addAisleQuad(bt0, bt1, bt2, bt3, upNorm, [0.38, 0.42, 0.48]);
        }

        r = nextR;
        y = nextY;
      }

      // Top Concourse
      const topR = r + 0.60;
      const tc0: [number, number, number] = [(Rx + r) * cos0, y, (Rz + r) * sin0];
      const tc1: [number, number, number] = [(Rx + r) * cos1, y, (Rz + r) * sin1];
      const tc2: [number, number, number] = [(Rx + topR) * cos1, y, (Rz + topR) * sin1];
      const tc3: [number, number, number] = [(Rx + topR) * cos0, y, (Rz + topR) * sin0];
      addQuad(tc0, tc1, tc2, tc3, upNorm, walkColor);
      r = topR;

      // Structured Back Parapet Wall (concrete panel tone + vertical ribs + small overhanging roofline)
      const pY = y + 3.3;
      const pr0: [number, number, number] = [(Rx + r) * cos0, y, (Rz + r) * sin0];
      const pr1: [number, number, number] = [(Rx + r) * cos1, y, (Rz + r) * sin1];
      const pr2: [number, number, number] = [(Rx + r) * cos1, pY, (Rz + r) * sin1];
      const pr3: [number, number, number] = [(Rx + r) * cos0, pY, (Rz + r) * sin0];

      const isRib = a % 4 === 0;
      const panelBot: [number, number, number] = isEvening
        ? [riserColor[0] * 0.9, riserColor[1] * 0.9, riserColor[2] * 0.9]
        : isRib
          ? [0.46, 0.48, 0.50]
          : [0.54, 0.56, 0.58];
      const panelTop: [number, number, number] = isEvening
        ? [riserColor[0] * 1.15, riserColor[1] * 1.15, riserColor[2] * 1.15]
        : isRib
          ? [0.56, 0.58, 0.60]
          : [0.68, 0.70, 0.72];
      addQuadGrad(pr0, pr1, pr2, pr3, inNorm, panelBot, panelBot, panelTop, panelTop);

      // Vertical concrete structural rib protruding inward
      if (isRib) {
        const ribR = r - 0.24;
        const tRib = t0 + (t1 - t0) * 0.28;
        const cR = Math.cos(tRib), sR = Math.sin(tRib);
        const rb0: [number, number, number] = [(Rx + ribR) * cos0, y, (Rz + ribR) * sin0];
        const rb1: [number, number, number] = [(Rx + ribR) * cR, y, (Rz + ribR) * sR];
        const rb2: [number, number, number] = [(Rx + ribR) * cR, pY + 0.12, (Rz + ribR) * sR];
        const rb3: [number, number, number] = [(Rx + ribR) * cos0, pY + 0.12, (Rz + ribR) * sin0];
        const ribCol: [number, number, number] = isEvening ? [0.16, 0.18, 0.22] : [0.44, 0.46, 0.48];
        addQuad(rb0, rb1, rb2, rb3, inNorm, ribCol);
      }

      // Small overhanging roofline / fascia rim
      const fasciaInR = r - 0.55;
      const fasciaY = pY + 0.16;
      const rf0: [number, number, number] = [(Rx + fasciaInR) * cos0, pY, (Rz + fasciaInR) * sin0];
      const rf1: [number, number, number] = [(Rx + fasciaInR) * cos1, pY, (Rz + fasciaInR) * sin1];
      const rf2: [number, number, number] = [(Rx + fasciaInR) * cos1, fasciaY, (Rz + fasciaInR) * sin1];
      const rf3: [number, number, number] = [(Rx + fasciaInR) * cos0, fasciaY, (Rz + fasciaInR) * sin0];
      const fasciaCol: [number, number, number] = isEvening ? [0.22, 0.25, 0.30] : [0.76, 0.77, 0.76];
      addQuad(rf0, rf1, rf2, rf3, inNorm, fasciaCol);

      const capR = r + 0.35;
      const pc0: [number, number, number] = [(Rx + fasciaInR) * cos0, fasciaY, (Rz + fasciaInR) * sin0];
      const pc1: [number, number, number] = [(Rx + fasciaInR) * cos1, fasciaY, (Rz + fasciaInR) * sin1];
      const pc2: [number, number, number] = [(Rx + capR) * cos1, fasciaY, (Rz + capR) * sin1];
      const pc3: [number, number, number] = [(Rx + capR) * cos0, fasciaY, (Rz + capR) * sin0];
      addQuad(pc0, pc1, pc2, pc3, upNorm, treadColor);

      // Outer Wall Exterior (lowered ~15% + tapered upper facade + darker plinth + stepped bowl rising above)
      // Leaves 6 gate openings (wider at main pavilion entrance z > 0)
      const isGateBay =
        a === 40 || a === 41 || // Gate 1 (Main Pavilion South)
        a === 13 ||             // Gate 2 (SE)
        a === 67 ||             // Gate 3 (SW)
        a === 114 ||            // Gate 4 (North, clear of canopy pillars)
        a === 146 ||            // Gate 5 (NW)
        a === 94;               // Gate 6 (West)

      const gateTopY = (a === 40 || a === 41) ? 5.0 : 4.2;
      const wallTopY = fasciaY * 0.84;
      const plinthY = 0.95;
      const midPY = 4.75;
      const owR = Rx + capR;
      const owRz = Rz + capR;
      const owTopR = owR - 0.65;
      const owTopRz = owRz - 0.65;

      const ow0: [number, number, number] = [owR * cos0, isGateBay ? gateTopY : 0, owRz * sin0];
      const ow1: [number, number, number] = [owR * cos1, isGateBay ? gateTopY : 0, owRz * sin1];
      const owP0: [number, number, number] = [owR * cos0, plinthY, owRz * sin0];
      const owP1: [number, number, number] = [owR * cos1, plinthY, owRz * sin1];
      const owM0: [number, number, number] = [owR * cos0, midPY, owRz * sin0];
      const owM1: [number, number, number] = [owR * cos1, midPY, owRz * sin1];
      const ow2: [number, number, number] = [owTopR * cos1, wallTopY, owTopRz * sin1];
      const ow3: [number, number, number] = [owTopR * cos0, wallTopY, owTopRz * sin0];

      // Stepped coping shelf at wallTopY + upper seating bowl back rising from wallTopY to fasciaY
      const bowlBackR = owTopR - 0.15;
      const bowlBackRz = owTopRz - 0.15;
      const bb0: [number, number, number] = [bowlBackR * cos0, wallTopY, bowlBackRz * sin0];
      const bb1: [number, number, number] = [bowlBackR * cos1, wallTopY, bowlBackRz * sin1];
      const bb2: [number, number, number] = [bowlBackR * cos1, fasciaY, bowlBackRz * sin1];
      const bb3: [number, number, number] = [bowlBackR * cos0, fasciaY, bowlBackRz * sin0];
      const bowlStepCol: [number, number, number] = isEvening ? [0.24, 0.28, 0.35] : [0.58, 0.57, 0.55];
      addQuad(bb1, bb0, bb3, bb2, outNorm, bowlStepCol);

      // Sloped concrete underside (rake) closing the back of the lower/upper tiers to the ground
      const rakeBotR = Rx + 0.4;
      const rakeBotRz = Rz + 0.4;
      const rk0: [number, number, number] = [rakeBotR * cos0, 0, rakeBotRz * sin0];
      const rk1: [number, number, number] = [rakeBotR * cos1, 0, rakeBotRz * sin1];
      const rk2: [number, number, number] = [owR * cos1, pY * 0.55, owRz * sin1];
      const rk3: [number, number, number] = [owR * cos0, pY * 0.55, owRz * sin0];
      const rakeCol: [number, number, number] = isEvening ? [0.16, 0.19, 0.24] : [0.54, 0.53, 0.51];
      addQuad(rk0, rk1, rk2, rk3, inNorm, rakeCol);

      if (isGateBay) {
        // Dark recessed gate alcove interior behind gate opening
        const recR = owR - 2.6;
        const recRz = owRz - 2.6;
        const gr0: [number, number, number] = [recR * cos0, 0, recRz * sin0];
        const gr1: [number, number, number] = [recR * cos1, 0, recRz * sin1];
        const gr2: [number, number, number] = [recR * cos1, gateTopY, recRz * sin1];
        const gr3: [number, number, number] = [recR * cos0, gateTopY, recRz * sin0];
        addQuad(gr1, gr0, gr3, gr2, outNorm, [0.06, 0.07, 0.10]);
      }

      if (isEvening) {
        // Night mode: darker plinth band + warm uplight wash on facade fading up toward top
        const nPlinth: [number, number, number] = [0.20, 0.22, 0.28];
        const nBase: [number, number, number] = [0.68, 0.56, 0.44];
        const nMid: [number, number, number] = [0.42, 0.38, 0.36];
        const nTop: [number, number, number] = [0.24, 0.27, 0.34];
        if (!isGateBay) {
          addQuadGrad(ow1, ow0, owP0, owP1, outNorm, nPlinth, nPlinth, nPlinth, nPlinth);
          addQuadGrad(owP1, owP0, owM0, owM1, outNorm, nBase, nBase, nMid, nMid);
          addQuadGrad(owM1, owM0, ow3, ow2, outNorm, nMid, nMid, nTop, nTop);
        } else {
          addQuadGrad(ow1, ow0, ow3, ow2, outNorm, nMid, nMid, nTop, nTop);
        }
      } else {
        // Day mode: darker plinth band + warm white architectural facade
        const isPanelSeam = (a % 3 === 0);
        const streak = ((a * 37) % 5) * 0.008;
        const cPlinth: [number, number, number] = [0.32, 0.31, 0.30];
        const cBase0: [number, number, number] = isPanelSeam ? [0.76, 0.74, 0.70] : [0.83 - streak, 0.81 - streak, 0.77 - streak];
        const cBase1: [number, number, number] = [0.83 - streak, 0.81 - streak, 0.77 - streak];
        const cMid0: [number, number, number] = isPanelSeam ? [0.79, 0.77, 0.73] : [0.86 - streak, 0.84 - streak, 0.80 - streak];
        const cMid1: [number, number, number] = [0.86 - streak, 0.84 - streak, 0.80 - streak];
        const cTop0: [number, number, number] = isPanelSeam ? [0.68, 0.67, 0.65] : [0.76 - streak, 0.74 - streak, 0.71 - streak];
        const cTop1: [number, number, number] = [0.76 - streak, 0.74 - streak, 0.71 - streak];

        if (!isGateBay) {
          addQuadGrad(ow1, ow0, owP0, owP1, outNorm, cPlinth, cPlinth, cPlinth, cPlinth);
          addQuadGrad(owP1, owP0, owM0, owM1, outNorm, cBase1, cBase0, cMid0, cMid1);
          addQuadGrad(owM1, owM0, ow3, ow2, outNorm, cMid1, cMid0, cTop0, cTop1);
        } else {
          addQuadGrad(ow1, ow0, ow3, ow2, outNorm, cMid1, cMid0, cTop0, cTop1);
        }
      }
    }

    const vomPositions: number[] = [];
    const vomNormals: number[] = [];
    STADIUM_AISLE_ANGLES.forEach((theta) => {
      const rVom = 8.0;
      const px = (Rx + rVom) * Math.cos(theta);
      const pz = (Rz + rVom) * Math.sin(theta);
      const normX = -Math.cos(theta);
      const normZ = -Math.sin(theta);
      const tx = -Math.sin(theta);
      const tz = Math.cos(theta);

      const hw = 1.0;
      const h = 2.2;
      const by = 3.70;

      const p0 = [px - tx * hw, by, pz - tz * hw];
      const p1 = [px + tx * hw, by, pz + tz * hw];
      const p2 = [px + tx * hw, by + h, pz + tz * hw];
      const p3 = [px - tx * hw, by + h, pz - tz * hw];

      vomPositions.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
      for (let k = 0; k < 6; k++) vomNormals.push(normX, 0, normZ);
    });

    const bGeom = new THREE.BufferGeometry();
    bGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    bGeom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    bGeom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

    const aGeom = new THREE.BufferGeometry();
    aGeom.setAttribute('position', new THREE.Float32BufferAttribute(aislePositions, 3));
    aGeom.setAttribute('normal', new THREE.Float32BufferAttribute(aisleNormals, 3));
    aGeom.setAttribute('color', new THREE.Float32BufferAttribute(aisleColors, 3));

    const vGeom = new THREE.BufferGeometry();
    vGeom.setAttribute('position', new THREE.Float32BufferAttribute(vomPositions, 3));
    vGeom.setAttribute('normal', new THREE.Float32BufferAttribute(vomNormals, 3));

    return { bowlGeometry: bGeom, aislesGeometry: aGeom, vomitoryGeometry: vGeom };
  }, [isEvening]);

  return (
    <group position={[0, 0, 0]}>
      <mesh geometry={bowlGeometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.82} metalness={0.06} />
      </mesh>
      <mesh geometry={aislesGeometry}>
        <meshStandardMaterial vertexColors roughness={0.78} metalness={0.08} />
      </mesh>
      <mesh geometry={vomitoryGeometry}>
        <meshBasicMaterial color="#080b12" />
      </mesh>

      {STADIUM_AISLE_ANGLES.map((theta, idx) => {
        const Rx = 65.0;
        const Rz = 75.0;
        const rStart = 1.2;
        const yStart = 0.95;
        const rEnd = 14.4;
        const yEnd = 10.15;

        const x0 = (Rx + rStart) * Math.cos(theta);
        const z0 = (Rz + rStart) * Math.sin(theta);
        const x1 = (Rx + rEnd) * Math.cos(theta);
        const z1 = (Rz + rEnd) * Math.sin(theta);

        const midX = (x0 + x1) / 2;
        const midY = (yStart + yEnd) / 2;
        const midZ = (z0 + z1) / 2;
        const len = Math.hypot(x1 - x0, z1 - z0);
        const dy = yEnd - yStart;
        const railLength = Math.hypot(len, dy);

        const rotY = Math.atan2(x1 - x0, z1 - z0);
        const slopeAngle = Math.atan2(dy, len);

        return (
          <group key={`handrail-${idx}`} position={[midX, midY + 0.85, midZ]} rotation={[0, rotY, 0]}>
            {/* Top pipe following the stair rake accurately */}
            <mesh rotation={[Math.PI / 2 - slopeAngle, 0, 0]}>
              <cylinderGeometry args={[0.03, 0.03, railLength, 8]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
            </mesh>
            {/* Vertical baluster posts planted on steps */}
            {[-0.4, -0.2, 0, 0.2, 0.4].map((t, bIdx) => (
              <mesh key={`baluster-${bIdx}`} position={[0, t * dy - 0.425, t * len]}>
                <cylinderGeometry args={[0.02, 0.02, 0.85, 6]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
};

// ─── 2b. Stadium Exterior Facade (Columns, Mid-Ledge, Windows, Stair Towers, Gate Signs, Main Name) ───
const StadiumExteriorFacade: React.FC<{ isEvening: boolean; isLiteMode: boolean }> = ({
  isEvening,
  isLiteMode,
}) => {
  const { gl } = useThree();
  const colRef = useRef<THREE.InstancedMesh>(null);
  const ledgeRef = useRef<THREE.InstancedMesh>(null);
  const railRef = useRef<THREE.InstancedMesh>(null);
  const winRef = useRef<THREE.InstancedMesh>(null);
  const pipeRef = useRef<THREE.InstancedMesh>(null);
  const fixtureRef = useRef<THREE.InstancedMesh>(null);

  const Rx = 80.35;
  const Rz = 90.35;
  const bayCount = 80; // ~6.6m spacing around ~535m exterior perimeter

  // Gate positions aligned with outer wall gate bays
  const gates = useMemo(
    () => [
      { id: 'GATE 1', angle: (40.5 / 160) * Math.PI * 2, isMain: true },
      { id: 'GATE 2', angle: (13.5 / 160) * Math.PI * 2, isMain: false },
      { id: 'GATE 3', angle: (67.5 / 160) * Math.PI * 2, isMain: false },
      { id: 'GATE 4', angle: (114.5 / 160) * Math.PI * 2, isMain: false },
      { id: 'GATE 5', angle: (146.5 / 160) * Math.PI * 2, isMain: false },
      { id: 'GATE 6', angle: (94.5 / 160) * Math.PI * 2, isMain: false },
    ],
    []
  );

  // Canvas textures for Gate Signage ("GATE 1" .. "GATE 6") & Main Stadium Name
  const gateTextures = useMemo(() => {
    return gates.map((g) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#181b22';
      ctx.fillRect(0, 0, 256, 64);
      ctx.strokeStyle = g.isMain ? '#F5B335' : '#6b7280';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, 252, 60);
      ctx.fillStyle = g.isMain ? '#F5B335' : '#f1f5f9';
      ctx.font = '700 32px "Space Grotesk", "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(g.id, 128, 33);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
      return tex;
    });
  }, [gates, gl]);

  const stadiumNameTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#181b22';
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = '#F5B335';
    ctx.fillRect(0, 118, 1024, 10);
    ctx.fillStyle = '#F4F3EF';
    ctx.font = '600 44px "Space Grotesk", "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TU International Cricket Ground', 512, 60);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return tex;
  }, [gl]);

  const isNearGate = (theta: number) =>
    gates.some((g) => Math.abs(Math.atan2(Math.sin(theta - g.angle), Math.cos(theta - g.angle))) < 0.045);

  const bayIndices = useMemo(() => Array.from({ length: bayCount }, (_, i) => i), []);
  const pipeIndices = useMemo(() => bayIndices.filter((i) => i % 3 === 0), [bayIndices]);

  // Framed Architectural Arcade Bay Textures (Day: muted recessed frame; Night: warm white bottom -> amber top gradient)
  const { arcadeDayTex, arcadeNightTex } = useMemo(() => {
    const mk = (night: boolean) => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = night ? '#181c26' : '#3a3936';
      ctx.fillRect(0, 0, 128, 128);
      if (night) {
        const g = ctx.createLinearGradient(0, 10, 0, 118);
        g.addColorStop(0.00, '#cf883c');
        g.addColorStop(0.45, '#eab36c');
        g.addColorStop(1.00, '#ffe8c2');
        ctx.fillStyle = g;
        ctx.fillRect(8, 8, 112, 112);
        const rad = ctx.createRadialGradient(64, 72, 10, 64, 64, 62);
        rad.addColorStop(0.0, 'rgba(255, 244, 220, 0.25)');
        rad.addColorStop(1.0, 'rgba(20, 22, 30, 0.22)');
        ctx.fillStyle = rad;
        ctx.fillRect(8, 8, 112, 112);
      } else {
        ctx.fillStyle = '#52504c';
        ctx.fillRect(8, 8, 112, 112);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    return { arcadeDayTex: mk(false), arcadeNightTex: mk(true) };
  }, []);

  useLayoutEffect(() => {
    if (isLiteMode) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    bayIndices.forEach((i) => {
      const t = (i / bayCount) * Math.PI * 2;
      const tm = ((i + 0.5) / bayCount) * Math.PI * 2;
      const x = Rx * Math.cos(t);
      const z = Rz * Math.sin(t);
      const xm = Rx * Math.cos(tm);
      const zm = Rz * Math.sin(tm);
      const yaw = Math.atan2(x, z);
      const yawM = Math.atan2(xm, zm);

      // 1. Vertical columns / facade ribs every ~6.6m (y = 0 to 11.1m)
      if (colRef.current) {
        dummy.position.set(x * 1.001, 5.55, z * 1.001);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(0.62, 11.1, 0.68);
        dummy.updateMatrix();
        colRef.current.setMatrixAt(i, dummy.matrix);
      }

      // 2. Mid-level horizontal ledge (y = 4.75m)
      if (ledgeRef.current) {
        dummy.position.set(xm * 1.003, 4.75, zm * 1.003);
        dummy.rotation.set(0, yawM, 0);
        dummy.scale.set(6.8, 0.34, 0.58);
        dummy.updateMatrix();
        ledgeRef.current.setMatrixAt(i, dummy.matrix);
      }

      // 3. Stepped upper facade rim rail (y = 11.4m, below seating bowl parapet)
      if (railRef.current) {
        dummy.position.set(xm * 0.994, 11.4, zm * 0.994);
        dummy.rotation.set(0, yawM, 0);
        dummy.scale.set(6.7, 0.14, 0.22);
        dummy.updateMatrix();
        railRef.current.setMatrixAt(i, dummy.matrix);
      }

      // 4. Concourse window / dark recess bays (skip gate bays)
      if (winRef.current) {
        const nearGate = isNearGate(tm);
        dummy.position.set(xm * 1.001, 2.35, zm * 1.001);
        dummy.rotation.set(0, yawM, 0);
        dummy.scale.set(nearGate ? 0.001 : 4.2, nearGate ? 0.001 : 2.9, 0.16);
        dummy.updateMatrix();
        winRef.current.setMatrixAt(i, dummy.matrix);

        col.set('#ffffff');
        winRef.current.setColorAt(i, col);
      }
    });

    pipeIndices.forEach((bayIdx, pIdx) => {
      const t = (bayIdx / bayCount) * Math.PI * 2;
      const x = Rx * Math.cos(t);
      const z = Rz * Math.sin(t);
      const yaw = Math.atan2(x, z);

      if (pipeRef.current) {
        dummy.position.set(x * 1.005, 6.5, z * 1.005);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(0.14, 13.0, 0.14);
        dummy.updateMatrix();
        pipeRef.current.setMatrixAt(pIdx, dummy.matrix);
      }
      if (fixtureRef.current) {
        dummy.position.set(x * 1.008, 4.4, z * 1.008);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(0.45, 0.22, 0.28);
        dummy.updateMatrix();
        fixtureRef.current.setMatrixAt(pIdx, dummy.matrix);
      }
    });

    [colRef, ledgeRef, railRef, winRef, pipeRef, fixtureRef].forEach((r) => {
      if (r.current) {
        r.current.instanceMatrix.needsUpdate = true;
        if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
      }
    });
  }, [bayIndices, pipeIndices, isEvening, isLiteMode]);

  if (isLiteMode) return null;

  // 5 External Stair Towers positioned cleanly between gate openings
  const stairAngles = [0.22, 1.15, 2.25, 3.85, 5.25];

  return (
    <group>
      {/* Concourse Columns */}
      <instancedMesh ref={colRef} args={[undefined, undefined, bayCount]} count={bayCount}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={isEvening ? '#525b6e' : '#EAE6DD'} roughness={0.85} />
      </instancedMesh>

      {/* Mid-Level Horizontal Ledge */}
      <instancedMesh ref={ledgeRef} args={[undefined, undefined, bayCount]} count={bayCount}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={isEvening ? '#5b657a' : '#F0ECE3'} roughness={0.82} />
      </instancedMesh>

      {/* Top Parapet Handrail */}
      <instancedMesh ref={railRef} args={[undefined, undefined, bayCount]} count={bayCount}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={isEvening ? '#64748b' : '#7b828c'} metalness={0.5} roughness={0.45} />
      </instancedMesh>

      {/* Concourse Bays (Framed Arcade: warm white -> amber gradient at night) */}
      <instancedMesh ref={winRef} args={[undefined, undefined, bayCount]} count={bayCount}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial map={isEvening ? arcadeNightTex : arcadeDayTex} />
      </instancedMesh>

      {/* Vertical Downpipes */}
      <instancedMesh ref={pipeRef} args={[undefined, undefined, pipeIndices.length]} count={pipeIndices.length}>
        <cylinderGeometry args={[0.5, 0.5, 1, 6]} />
        <meshStandardMaterial color={isEvening ? '#333b48' : '#6d737d'} roughness={0.7} />
      </instancedMesh>

      {/* Exterior Wall Light Fixtures */}
      <instancedMesh ref={fixtureRef} args={[undefined, undefined, pipeIndices.length]} count={pipeIndices.length}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color={isEvening ? '#ffe2b8' : '#4a505a'}
          emissive={isEvening ? '#ffe2b8' : '#000000'}
          emissiveIntensity={isEvening ? 0.85 : 0.0}
          roughness={0.5}
        />
      </instancedMesh>

      {/* 5 External Stair Towers with Handrails */}
      {stairAngles.map((ang, idx) => {
        const sx = (Rx + 2.4) * Math.cos(ang);
        const sz = (Rz + 2.4) * Math.sin(ang);
        const rotY = Math.atan2(sx, sz);
        return (
          <group key={`ext-stair-${idx}`} position={[sx, 0, sz]} rotation={[0, rotY, 0]}>
            <mesh position={[0, 1.9, 0]} rotation={[-0.38, 0, 0]}>
              <boxGeometry args={[3.4, 0.45, 7.6]} />
              <meshStandardMaterial color={isEvening ? '#384152' : '#9c968c'} roughness={0.88} />
            </mesh>
            {[-1.65, 1.65].map((rx, rIdx) => (
              <mesh key={`rail-${rIdx}`} position={[rx, 2.75, 0]} rotation={[-0.38, 0, 0]}>
                <boxGeometry args={[0.12, 0.85, 7.6]} />
                <meshStandardMaterial color={isEvening ? '#4c5668' : '#7a7f87'} roughness={0.65} />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* 6 Gate Signage Bands ("GATE 1" .. "GATE 6") */}
      {gates.map((g, idx) => {
        const gx = (Rx + 0.55) * Math.cos(g.angle);
        const gz = (Rz + 0.55) * Math.sin(g.angle);
        const rotY = Math.atan2(gx, gz);
        const signY = g.isMain ? 5.65 : 4.55;
        const signW = g.isMain ? 6.4 : 3.8;
        return (
          <mesh key={g.id} position={[gx, signY, gz]} rotation={[0, rotY, 0]}>
            <planeGeometry args={[signW, 1.05]} />
            <meshStandardMaterial
              map={gateTextures[idx]}
              emissiveMap={gateTextures[idx]}
              emissive={isEvening ? '#ffffff' : '#000000'}
              emissiveIntensity={isEvening ? 0.65 : 0.0}
              roughness={0.45}
            />
          </mesh>
        );
      })}

      {/* Banner Panels with Stadium Name ("TU International Cricket Ground") */}
      <mesh position={[0, 7.6, Rz + 0.58]}>
        <planeGeometry args={[16.0, 2.0]} />
        <meshStandardMaterial
          map={stadiumNameTex}
          emissiveMap={stadiumNameTex}
          emissive={isEvening ? '#ffffff' : '#000000'}
          emissiveIntensity={isEvening ? 0.55 : 0.0}
          roughness={0.45}
        />
      </mesh>
      <mesh position={[0, 7.6, -(Rz + 0.58)]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[16.0, 2.0]} />
        <meshStandardMaterial
          map={stadiumNameTex}
          emissiveMap={stadiumNameTex}
          emissive={isEvening ? '#ffffff' : '#000000'}
          emissiveIntensity={isEvening ? 0.55 : 0.0}
          roughness={0.45}
        />
      </mesh>
    </group>
  );
};

// ─── 3. Architectural Details: VIP Canopy, Pavilion, 6 Floodlights, Scoreboard ───
const ProceduralStadiumDetails: React.FC<{
  isEvening: boolean;
  stadiumLevel: StadiumDrillLevel;
  showBeamAxes?: boolean;
  isLiteMode?: boolean;
}> = ({ isEvening, stadiumLevel, showBeamAxes, isLiteMode }) => {
  const scoreboardTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(0.5, 0.5);
      // High contrast deep stadium black display background
      ctx.fillStyle = '#05070d';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Top Header: Navy banner with yellow tournament title
      ctx.fillStyle = '#002b7f';
      ctx.fillRect(0, 0, canvas.width, 136);
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 64px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NEPAL vs NETHERLANDS  ·  T20 FINAL', 1024, 90);

      // Teams: Bold white crisp lettering
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 128px system-ui, -apple-system, sans-serif';
      ctx.fillText('NEPAL   vs   NETHERLANDS', 1024, 320);

      // Match DateTime: Vibrant cyan monospace
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 84px monospace';
      ctx.fillText('28 NOV 2026  ·  01:15 PM NPT', 1024, 460);

      // Venue Location
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 56px system-ui, -apple-system, sans-serif';
      ctx.fillText('TU INTERNATIONAL CRICKET GROUND, KIRTIPUR', 1024, 580);

      // Info pill badge for Toss & Gates
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(320, 670, 1408, 120, 24);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 52px monospace';
      ctx.fillText('TOSS: 12:45 PM  ·  GATES OPEN: 10:00 AM', 1024, 750);

      // Bottom Bar: CAN Red Banner
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 888, canvas.width, 136);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
      ctx.fillText('CRICKET ASSOCIATION OF NEPAL (CAN)', 1024, 976);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 8;
    return tex;
  }, []);

  // High-density stadium floodlight lamp face: 60 modular reflector cells (10 cols x 6 rows)
  const lampFaceTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Dark graphite base plate
      ctx.fillStyle = '#080c14';
      ctx.fillRect(0, 0, 1024, 512);

      const cols = 10;
      const rows = 6;
      const cellW = 1024 / cols;
      const cellH = 512 / rows;

      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const cx = (c + 0.5) * cellW;
          const cy = (r + 0.5) * cellH;
          const radius = Math.min(cellW, cellH) * 0.44;

          // Outer bezel ring
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.stroke();

          // Chrome parabolic reflector cup
          const cupGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius);
          cupGrad.addColorStop(0.0, '#ffffff'); // Intense hot white emitter core
          cupGrad.addColorStop(0.20, '#fffbeb'); // Warm core glow
          cupGrad.addColorStop(0.50, '#fef08a'); // Gold reflection
          cupGrad.addColorStop(0.85, '#475569'); // Metallic bezel
          cupGrad.addColorStop(1.0, '#0f172a');  // Recessed cup rim
          ctx.fillStyle = cupGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, radius - 2, 0, Math.PI * 2);
          ctx.fill();

          // Concentric parabolic reflector ridge
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, radius * 0.55, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }, []);

  // Stadium floodlight lamp face in Day Mode: crisp precision 10 cols x 6 rows reflector cell grid with faint sky reflections
  const lampDayFaceTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Dark reflector base
      ctx.fillStyle = '#161d24';
      ctx.fillRect(0, 0, 1024, 512);

      const cols = 10;
      const rows = 6;
      const cellW = 1024 / cols;
      const cellH = 512 / rows;

      // Draw each modular reflector cell
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const x0 = c * cellW;
          const y0 = r * cellH;
          const cx = (c + 0.5) * cellW;
          const cy = (r + 0.5) * cellH;
          const radius = Math.min(cellW, cellH) * 0.44;

          // Recessed cell cup
          ctx.fillStyle = '#1e2632';
          ctx.fillRect(x0 + 2, y0 + 2, cellW - 4, cellH - 4);

          // Precision cell border ribs
          ctx.strokeStyle = '#384452';
          ctx.lineWidth = 2;
          ctx.strokeRect(x0 + 1, y0 + 1, cellW - 2, cellH - 2);

          // Parabolic reflector rim with subtle sky reflection
          const cupGrad = ctx.createRadialGradient(cx, cy, 3, cx, cy, radius);
          cupGrad.addColorStop(0.0, '#3a4654');
          cupGrad.addColorStop(0.40, '#2b3644');
          cupGrad.addColorStop(0.75, '#202934');
          cupGrad.addColorStop(1.0, '#161c24');
          ctx.fillStyle = cupGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fill();

          // Subtle sky reflection arc inside reflector cup
          ctx.strokeStyle = 'rgba(180, 210, 240, 0.28)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(cx, cy, radius * 0.72, Math.PI * 0.8, Math.PI * 1.6);
          ctx.stroke();

          // Circular outer bezel ring around lens socket
          ctx.strokeStyle = '#475464';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(cx, cy, radius * 0.88, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Outer master grid frame
      ctx.strokeStyle = '#4e5b6c';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 1020, 508);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.generateMipmaps = true;
    return tex;
  }, []);

  // Optical diffraction star flare with intense core and fine cross rays
  const starFlareTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cx = 128;
      const cy = 128;

      // Soft circular core glow
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 54);
      grad.addColorStop(0.00, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.18, 'rgba(255, 253, 235, 0.85)');
      grad.addColorStop(0.50, 'rgba(254, 240, 138, 0.30)');
      grad.addColorStop(0.85, 'rgba(254, 240, 138, 0.05)');
      grad.addColorStop(1.00, 'rgba(255, 240, 138, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // 4-point primary optical diffraction spikes
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.70)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 105, cy); ctx.lineTo(cx + 105, cy);
      ctx.moveTo(cx, cy - 105); ctx.lineTo(cx, cy + 105);
      ctx.stroke();

      // Subtle diagonal secondary spikes
      ctx.strokeStyle = 'rgba(255, 252, 220, 0.28)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(cx - 48, cy - 48); ctx.lineTo(cx + 48, cy + 48);
      ctx.moveTo(cx - 48, cy + 48); ctx.lineTo(cx + 48, cy - 48);
      ctx.stroke();
    }
    return new THREE.CanvasTexture(canvas);
  }, []);

  // Faint localized lamp head haze (3 to 5% opacity, fading out within a few meters)
  const headHazeTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0.00, 'rgba(255, 252, 235, 0.045)');
      grad.addColorStop(0.40, 'rgba(254, 240, 180, 0.025)');
      grad.addColorStop(0.80, 'rgba(254, 240, 180, 0.006)');
      grad.addColorStop(1.00, 'rgba(255, 240, 180, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(canvas);
  }, []);

  const towers = useMemo(
    () => [
      { id: 't-nw', pos: [-44, 0, -86] as [number, number, number], target: [16, 0, -22] as [number, number, number] },
      { id: 't-ne', pos: [44, 0, -86] as [number, number, number], target: [-16, 0, -22] as [number, number, number] },
      { id: 't-east', pos: [84, 0, -10] as [number, number, number], target: [-25, 0, 2] as [number, number, number] },
      { id: 't-se', pos: [82, 0, 42] as [number, number, number], target: [-16, 0, 24] as [number, number, number] },
      { id: 't-sw', pos: [-82, 0, 42] as [number, number, number], target: [16, 0, 24] as [number, number, number] },
      { id: 't-west', pos: [-84, 0, -10] as [number, number, number], target: [25, 0, 2] as [number, number, number] },
    ],
    []
  );

  return (
    <group position={[0, 0, 0]}>
      {/* North VIP Canopy */}
      <group position={[0, 0, -90.5]}>
        {[-12, -6, 0, 6, 12].map((ox, i) => (
          <mesh key={`col-${i}`} position={[ox, 7.5, 0]}>
            <cylinderGeometry args={[0.22, 0.26, 15.0, 10]} />
            <meshStandardMaterial color={isEvening ? "#334155" : "#64748b"} metalness={0.7} roughness={0.3} />
          </mesh>
        ))}
        {[-12, -6, 0, 6, 12].map((ox, i) => (
          <mesh key={`rafter-${i}`} position={[ox, 14.8, 3.8]} rotation={[0.16, 0, 0]}>
            <boxGeometry args={[0.24, 0.45, 8.2]} />
            <meshStandardMaterial color={isEvening ? "#475569" : "#64748b"} metalness={0.7} roughness={0.3} />
          </mesh>
        ))}
        <mesh position={[0, 15.2, 3.8]} rotation={[0.16, 0, 0]}>
          <boxGeometry args={[26.4, 0.18, 8.6]} />
          <meshStandardMaterial color={isEvening ? "#4a5260" : "#c6cbd2"} roughness={0.65} metalness={isEvening ? 0.3 : 0.15} />
        </mesh>
      </group>

      {/* North & South Sightscreens (behind bowler's arm at both ends) */}
      {[-75.8, 75.8].map((sz, idx) => (
        <group key={`sightscreen-${idx}`} position={[0, 0, sz]} rotation={[0, sz > 0 ? Math.PI : 0, 0]}>
          <mesh position={[0, 2.35, 0]} castShadow receiveShadow>
            <boxGeometry args={[11.6, 4.3, 0.35]} />
            <meshStandardMaterial color={isEvening ? '#cbd5e1' : '#f1f5f9'} roughness={0.82} metalness={0.05} />
          </mesh>
          <mesh position={[0, 2.35, -0.2]}>
            <boxGeometry args={[12.0, 4.6, 0.18]} />
            <meshStandardMaterial color="#1e293b" roughness={0.7} metalness={0.4} />
          </mesh>
        </group>
      ))}

      {/* South Pavilion Building (TU Kirtipur brick & terracotta gabled roof) */}
      <group position={[0, 0, 92]}>
        <mesh position={[0, 5.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[32, 11.0, 10.5]} />
          <meshStandardMaterial color={isEvening ? '#4b2c2a' : '#8b3a32'} roughness={0.85} />
        </mesh>
        <mesh position={[0, 5.2, -5.6]} castShadow receiveShadow>
          <boxGeometry args={[28, 0.35, 2.8]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
        </mesh>
        <mesh position={[0, 12.6, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[23.5, 3.6, 4]} />
          <meshStandardMaterial color={isEvening ? '#522224' : '#9a2f2a'} roughness={0.78} />
        </mesh>
      </group>

      {/* 6 Floodlight Towers with High-Density Lamp Heads, Clusters, and Star Glare */}
      {towers.map((tower) => (
        <SingleFloodlightTower
          key={tower.id}
          tower={tower}
          isEvening={isEvening}
          isLiteMode={isLiteMode}
          stadiumLevel={stadiumLevel}
          showBeamAxes={showBeamAxes}
          starFlareTexture={starFlareTexture}
          headHazeTexture={headHazeTexture}
          lampFaceTexture={lampFaceTexture}
          lampDayFaceTexture={lampDayFaceTexture}
        />
      ))}

      {/* Electronic Scoreboard (40% larger for crystal clarity from aerial & opposite seats) */}
      <group position={[48, 17.5, -84]} rotation={[0, -0.52, 0]}>
        {/* Concrete Foundation Base Footing */}
        <mesh position={[0, -16.0, 0]} castShadow receiveShadow>
          <boxGeometry args={[6.0, 3.2, 6.0]} />
          <meshStandardMaterial color={isEvening ? "#334155" : "#78828e"} roughness={0.8} />
        </mesh>
        {/* Dual Galvanized Steel Lattice Support Pylons */}
        {[-3.6, 3.6].map((px, idx) => (
          <mesh key={`pylon-${idx}`} position={[px, -8.5, 0]}>
            <cylinderGeometry args={[0.45, 0.60, 15.0, 8]} />
            <meshStandardMaterial
              color={isEvening ? "#475569" : "#9ea5ad"}
              metalness={isEvening ? 0.85 : 0.50}
              roughness={isEvening ? 0.3 : 0.45}
            />
          </mesh>
        ))}
        {/* Scoreboard Housing: 14.2 * 1.4 = 19.9, 7.4 * 1.4 = 10.4 */}
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[20.0, 10.4, 0.9]} />
          <meshStandardMaterial color={isEvening ? "#0b0f19" : "#343d48"} metalness={0.7} roughness={0.4} />
        </mesh>
        {/* Structural Rear Steel Support Frame & Cross-Braces (visible from back low-orbit) */}
        <mesh position={[0, 2.2, -0.65]}>
          <boxGeometry args={[18.8, 0.55, 0.45]} />
          <meshStandardMaterial color={isEvening ? "#334155" : "#78828e"} metalness={0.7} roughness={0.4} />
        </mesh>
        <mesh position={[0, -2.2, -0.65]}>
          <boxGeometry args={[18.8, 0.55, 0.45]} />
          <meshStandardMaterial color={isEvening ? "#334155" : "#78828e"} metalness={0.7} roughness={0.4} />
        </mesh>
        <mesh position={[0, -8.5, -0.25]}>
          <boxGeometry args={[7.4, 0.55, 0.55]} />
          <meshStandardMaterial color={isEvening ? "#334155" : "#78828e"} metalness={0.7} roughness={0.4} />
        </mesh>
        {/* Electronic Display Face: 13.6 * 1.4 = 19.0, 6.8 * 1.4 = 9.5 */}
        <mesh position={[0, 0, 0.48]}>
          <planeGeometry args={[19.2, 9.6]} />
          <meshBasicMaterial map={scoreboardTex} />
        </mesh>
      </group>
    </group>
  );
};

// ─── Pre-merged Static Tower Geometries & Instanced Lamp Cells ───
const _towerMastGeom = (() => {
  const geoms: THREE.BufferGeometry[] = [];
  const plinth = new THREE.BoxGeometry(6.6, 0.6, 6.6);
  plinth.translate(0, 0.3, 0);
  geoms.push(plinth);

  const footing = new THREE.CylinderGeometry(2.8, 3.2, 1.8, 16);
  footing.translate(0, 1.1, 0);
  geoms.push(footing);

  const flange = new THREE.CylinderGeometry(2.25, 2.35, 0.16, 16);
  flange.translate(0, 1.88, 0);
  geoms.push(flange);

  for (let bi = 0; bi < 12; bi++) {
    const theta = (bi * Math.PI) / 6;
    const bx = Math.cos(theta) * 2.05;
    const bz = Math.sin(theta) * 2.05;
    const bolt = new THREE.CylinderGeometry(0.065, 0.065, 0.16, 6);
    bolt.translate(bx, 2.02, bz);
    geoms.push(bolt);
  }

  const mast = new THREE.CylinderGeometry(0.65, 1.75, 43.04, 16);
  mast.translate(0, 23.48, 0);
  geoms.push(mast);

  const splices = [
    { y: 12.5, r: 1.56, h: 0.28 },
    { y: 23.0, r: 1.29, h: 0.26 },
    { y: 33.5, r: 1.02, h: 0.24 },
    { y: 42.0, r: 0.80, h: 0.22 },
  ];
  for (const s of splices) {
    const sp = new THREE.CylinderGeometry(s.r, s.r, s.h, 16);
    sp.translate(0, s.y, 0);
    geoms.push(sp);
  }

  for (let i = 0; i < 4; i++) {
    const rot = (i * Math.PI) / 2;
    const g = new THREE.BoxGeometry(0.08, 0.9, 0.22);
    g.rotateZ(0.45);
    g.rotateY(-rot);
    g.translate(Math.cos(rot) * 1.45, 29.5 - 0.4, Math.sin(rot) * 1.45);
    geoms.push(g);
  }

  const floor = new THREE.CylinderGeometry(2.1, 2.1, 0.12, 16);
  floor.translate(0, 29.5, 0);
  geoms.push(floor);

  const r1 = new THREE.TorusGeometry(2.08, 0.035, 6, 20);
  r1.rotateX(Math.PI / 2);
  r1.translate(0, 30.5, 0);
  geoms.push(r1);

  const r2 = new THREE.TorusGeometry(2.08, 0.025, 6, 20);
  r2.rotateX(Math.PI / 2);
  r2.translate(0, 30.02, 0);
  geoms.push(r2);

  for (let si = 0; si < 8; si++) {
    const sRad = (si * Math.PI) / 4;
    const st = new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6);
    st.translate(Math.cos(sRad) * 2.06, 30.0, Math.sin(sRad) * 2.06);
    geoms.push(st);
  }

  const topCollar = new THREE.CylinderGeometry(1.05, 0.72, 0.5, 16);
  topCollar.translate(0, 45.2, 0);
  geoms.push(topCollar);

  const topDisc = new THREE.CylinderGeometry(1.5, 1.5, 0.15, 16);
  topDisc.translate(0, 45.5, 0);
  geoms.push(topDisc);

  const topRail = new THREE.CylinderGeometry(1.45, 1.45, 0.9, 16, 1, true);
  topRail.translate(0, 46.0, 0);
  geoms.push(topRail);

  return mergeGeometries(geoms);
})();

const _towerLadderGeom = (() => {
  const geoms: THREE.BufferGeometry[] = [];
  const dx = 0.82 - 1.92;
  const dy = 43.0;
  const slantAngle = Math.atan2(dx, dy);

  for (const railZ of [-0.22, 0.22]) {
    const r = new THREE.BoxGeometry(0.045, 43.0, 0.045);
    r.rotateZ(-slantAngle);
    r.translate(1.37, 23.5, railZ);
    geoms.push(r);
  }

  const bracketYs = [4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44];
  for (const by of bracketYs) {
    const t = (by - 2.0) / 43.0;
    const rMast = 1.75 - t * (1.75 - 0.65);
    const rLad = 1.92 - t * (1.92 - 0.82);
    const wBracket = rLad - rMast;
    const b = new THREE.BoxGeometry(wBracket, 0.04, 0.48);
    b.translate(rMast + wBracket / 2, by, 0);
    geoms.push(b);
  }

  const tray = new THREE.BoxGeometry(0.08, 43.0, 0.06);
  tray.rotateZ(Math.atan2(1.1, 43.0));
  tray.translate(1.42, 23.5, 0.38);
  geoms.push(tray);

  const cabPad = new THREE.BoxGeometry(1.2, 0.12, 0.75);
  cabPad.translate(1.95, 2.45 - 0.65, 0.85);
  geoms.push(cabPad);

  const cabBox = new THREE.BoxGeometry(1.1, 1.45, 0.65);
  cabBox.translate(1.95, 2.45, 0.85);
  geoms.push(cabBox);

  return mergeGeometries(geoms);
})();

const _ledCellGeom = new THREE.BoxGeometry(0.72, 0.66, 0.08);

const _towerHeadGeom = (() => {
  const geoms: THREE.BufferGeometry[] = [];

  const yokeCyl = new THREE.CylinderGeometry(0.65, 0.65, 0.8, 12);
  yokeCyl.translate(0, -0.3, 0);
  geoms.push(yokeCyl);

  const cross = new THREE.BoxGeometry(4.0, 0.45, 1.4);
  cross.translate(0, 0.9, 0.4);
  geoms.push(cross);

  // Slim rectangular housing with horizontal structural ribs (no boxy black back)
  const housing = new THREE.BoxGeometry(9.0, 5.4, 1.15);
  housing.translate(0, 1.0, 1.80);
  geoms.push(housing);

  for (let r = -2; r <= 2; r++) {
    const rib = new THREE.BoxGeometry(8.6, 0.16, 0.34);
    rib.translate(0, 1.0 + r * 1.02, 1.12);
    geoms.push(rib);
  }

  // Thin outer bezel frame around the front face
  const topVisor = new THREE.BoxGeometry(9.28, 0.16, 0.45);
  topVisor.translate(0, 3.74, 2.48);
  geoms.push(topVisor);

  const botVisor = new THREE.BoxGeometry(9.28, 0.16, 0.45);
  botVisor.translate(0, -1.74, 2.48);
  geoms.push(botVisor);

  for (const sx of [-4.58, 4.58]) {
    const sv = new THREE.BoxGeometry(0.16, 5.64, 0.45);
    sv.translate(sx, 1.0, 2.48);
    geoms.push(sv);
  }

  return mergeGeometries(geoms);
})();

// ─── 3b. Individual Floodlight Tower: Vertical Mast & Aimed Pitch-Facing Head ───
const SingleFloodlightTower: React.FC<{
  tower: {
    id: string;
    pos: [number, number, number];
    target: [number, number, number];
  };
  isEvening: boolean;
  isLiteMode?: boolean;
  stadiumLevel?: StadiumDrillLevel;
  showBeamAxes?: boolean;
  starFlareTexture: THREE.Texture;
  headHazeTexture: THREE.Texture;
  lampFaceTexture: THREE.Texture;
  lampDayFaceTexture: THREE.Texture;
}> = ({
  tower,
  isEvening,
  isLiteMode: _isLiteMode,
  stadiumLevel: _stadiumLevel,
  showBeamAxes,
  starFlareTexture,
  headHazeTexture: _headHazeTexture,
  lampFaceTexture: _lampFaceTexture,
  lampDayFaceTexture: _lampDayFaceTexture,
}) => {
    const starFlareRef = useRef<THREE.Sprite>(null);
    const ledCellsRef = useRef<THREE.InstancedMesh>(null);
    const spotLightRef = useRef<THREE.SpotLight>(null);
    const spotTargetRef = useRef<THREE.Object3D>(null);

    // Exact head world coordinates: top of mast at [tx, 46.2 * 0.56, tz]
    const headWorldPos = useMemo(() => {
      return new THREE.Vector3(tower.pos[0], 26.0, tower.pos[2]);
    }, [tower]);

    // Tilt each head toward pitch center [0, 0, 0]
    const { headQuaternion, beamLength, angleDeg } = useMemo(() => {
      const localTgt = new THREE.Vector3(
        -tower.pos[0],
        -46.2,
        -tower.pos[2]
      );
      const len = localTgt.length();
      const D = Math.hypot(localTgt.x, localTgt.z);
      const ang = (Math.atan2(46.2, D) * 180) / Math.PI;

      const dummy = new THREE.Object3D();
      dummy.lookAt(localTgt);

      return {
        headQuaternion: dummy.quaternion.clone(),
        beamLength: len,
        angleDeg: ang,
      };
    }, [tower]);

    // Connect SpotLight to its dedicated target child object
    useLayoutEffect(() => {
      if (spotLightRef.current && spotTargetRef.current) {
        spotLightRef.current.target = spotTargetRef.current;
      }
    }, [beamLength]);

    // Angle check & logging (Angles must be strictly 20° to 40° below horizontal)
    useEffect(() => {
      const isValid = angleDeg >= 20 && angleDeg <= 40;
      console.log(
        `[Floodlight Orientation Check] Tower: ${tower.id} | Head World: [${headWorldPos.x.toFixed(1)}, 47.2, ${headWorldPos.z.toFixed(1)}] | Pitch Target: [${tower.target.join(', ')}] | Angle below horizontal: ${angleDeg.toFixed(1)}° (${isValid ? 'PASS: 20°-40°' : 'FAIL: OUT OF RANGE'})`
      );
      if (typeof window !== 'undefined') {
        if (!(window as any).__FLOODLIGHT_ANGLES__) (window as any).__FLOODLIGHT_ANGLES__ = {};
        (window as any).__FLOODLIGHT_ANGLES__[tower.id] = {
          id: tower.id,
          head: [headWorldPos.x, 47.2, headWorldPos.z],
          target: tower.target,
          distance: Number(beamLength.toFixed(1)),
          angleDeg: Number(angleDeg.toFixed(1)),
          valid: isValid,
        };
      }
    }, [tower, headWorldPos, angleDeg, beamLength]);

    // Star flare scales smoothly with camera distance, spotLight smoothly dims on transition
    useFrame(({ camera }, delta) => {
      const camPos = camera.position;
      const distToHead = camPos.distanceTo(headWorldPos);

      if (starFlareRef.current) {
        if (!isEvening || _isLiteMode) {
          starFlareRef.current.visible = false;
        } else {
          starFlareRef.current.visible = true;
          // Radius ~1.3x panel width (approx 11.7)
          const scaleVal = Math.min(12.2, Math.max(9.5, distToHead * 0.068));
          starFlareRef.current.scale.set(scaleVal, scaleVal, 1);
        }
      }

      if (spotLightRef.current) {
        const targetIntensity = isEvening ? 135 : 0;
        spotLightRef.current.intensity = THREE.MathUtils.damp(
          spotLightRef.current.intensity,
          targetIntensity,
          3.2,
          delta
        );
      }
    });

    // Compute outward yaw angle (away from stadium center) for ladder & base cabinet orientation
    const outwardAngle = useMemo(() => {
      return Math.atan2(tower.pos[2], tower.pos[0]);
    }, [tower.pos]);

    // Populate 8x5 = 40 instanced LED cells with dark gaps and ~3% per-cell variation
    useLayoutEffect(() => {
      const mesh = ledCellsRef.current;
      if (!mesh || _isLiteMode) return;
      const cols = 8;
      const rows = 5;
      const stepX = 1.04;
      const stepY = 0.96;
      const dummy = new THREE.Object3D();
      const c = new THREE.Color();

      if (!mesh.instanceColor || mesh.instanceColor.count !== cols * rows) {
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cols * rows * 3), 3);
      }

      let idx = 0;
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const x = (col - (cols - 1) / 2) * stepX;
          const y = 1.0 + (r - (rows - 1) / 2) * stepY;
          dummy.position.set(x, y, 2.44);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);

          const h = ((Math.sin((idx + 1) * 91.7 + tower.pos[0] * 0.37) * 43758.5453) % 1 + 1) % 1;
          const v = 0.97 + h * 0.06;
          if (isEvening) {
            c.set('#FFF3DC').multiplyScalar(v);
          } else {
            c.set('#cfd6df').multiplyScalar(v);
          }
          mesh.setColorAt(idx, c);
          idx++;
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }, [isEvening, _isLiteMode, tower.pos]);

    // 512px 8x5 LED grid texture for Lite mode (dark gaps + emissive cells)
    const lampGridTexture = useMemo(() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 320;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0f141c';
        ctx.fillRect(0, 0, 512, 320);
        const cols = 8;
        const rows = 5;
        const slotW = 512 / cols;
        const slotH = 320 / rows;
        const cellW = slotW * 0.70;
        const cellH = slotH * 0.70;
        const padX = (slotW - cellW) / 2;
        const padY = (slotH - cellH) / 2;
        ctx.fillStyle = '#FFF3DC';
        for (let r = 0; r < rows; r++) {
          for (let col = 0; col < cols; col++) {
            ctx.fillRect(col * slotW + padX, r * slotH + padY, cellW, cellH);
          }
        }
      }
      return new THREE.CanvasTexture(c);
    }, []);

    const beamConeTexture = useMemo(() => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 128;
      const ctx = c.getContext('2d');
      if (ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0.0, 'rgba(235, 244, 255, 0.55)');
        g.addColorStop(0.45, 'rgba(220, 234, 255, 0.18)');
        g.addColorStop(1.0, 'rgba(220, 234, 255, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 128);
      }
      return new THREE.CanvasTexture(c);
    }, []);

    return (
      <group position={tower.pos} scale={[0.64, 0.56, 0.64]}>
        {/* 1. Pre-merged Static Tower Mast Geometry (Light-Grey Metal) */}
        <mesh geometry={_towerMastGeom}>
          <meshStandardMaterial
            color={isEvening ? "#667387" : "#C8CCD2"}
            metalness={isEvening ? 0.55 : 0.35}
            roughness={isEvening ? 0.38 : 0.45}
          />
        </mesh>

        {/* 2. Pre-merged Rear Ladder & Cable Conduit Run */}
        <group rotation={[0, -outwardAngle, 0]}>
          <mesh geometry={_towerLadderGeom}>
            <meshStandardMaterial
              color={isEvening ? "#566375" : "#B8BDC4"}
              metalness={isEvening ? 0.6 : 0.35}
              roughness={isEvening ? 0.35 : 0.45}
            />
          </mesh>
        </group>

        {/* 3. Swivel Mounting Yoke & Shared Lamp Head Unit at [0, 46.2, 0] (<=3% frame width) */}
        <group position={[0, 46.2, 0]} quaternion={headQuaternion} scale={[0.92, 0.92, 0.92]}>
          {/* Light-Grey Ribbed Rectangular Housing */}
          <mesh geometry={_towerHeadGeom}>
            <meshStandardMaterial
              color={isEvening ? "#4c5768" : "#C4C9D0"}
              metalness={isEvening ? 0.55 : 0.35}
              roughness={isEvening ? 0.38 : 0.42}
            />
          </mesh>

          {/* Dark Recessed Backing Plate behind LED cells so gaps stay dark */}
          <mesh position={[0, 1.0, 2.39]}>
            <planeGeometry args={[8.75, 5.15]} />
            <meshBasicMaterial color="#0e1218" />
          </mesh>

          {/* Front Face: 8x5 Instanced LED Cells (1 draw call per head) or 512px texture in Lite mode */}
          {!_isLiteMode ? (
            <instancedMesh ref={ledCellsRef} args={[_ledCellGeom, undefined, 40]} count={40}>
              <meshStandardMaterial
                color={isEvening ? "#FFF3DC" : "#cfd6df"}
                emissive={isEvening ? "#FFF3DC" : "#d8e0ea"}
                emissiveIntensity={isEvening ? 2.0 : 0.25}
                roughness={0.25}
                metalness={0.1}
              />
            </instancedMesh>
          ) : (
            <mesh position={[0, 1.0, 2.41]}>
              <planeGeometry args={[8.6, 5.0]} />
              <meshStandardMaterial
                map={lampGridTexture}
                emissive="#FFF3DC"
                emissiveMap={lampGridTexture}
                emissiveIntensity={isEvening ? 1.8 : 0.25}
                roughness={0.3}
              />
            </mesh>
          )}

          {/* Night: Soft Additive Glow Sprite placed 5cm IN FRONT of grid (z=2.58, opacity 0.25, no clipping) */}
          {isEvening && !_isLiteMode && (
            <>
              <sprite ref={starFlareRef} position={[0, 1.0, 2.58]} scale={[1.25, 1.25, 1]}>
                <spriteMaterial
                  map={starFlareTexture}
                  color="#FFF3DC"
                  transparent
                  opacity={0.42}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </sprite>
              {/* Thin additive light cone starting strictly in front of head (z=4.5..50.5) */}
              <mesh position={[0, 1.0, 27.5]} rotation={[-Math.PI / 2, 0, 0]}>
                <coneGeometry args={[14, 46, 20, 1, true]} />
                <meshBasicMaterial
                  map={beamConeTexture}
                  transparent
                  opacity={0.14}
                  blending={THREE.AdditiveBlending}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
            </>
          )}

          {/* Dedicated target object for SpotLight at exact pitch target distance */}
          <object3D ref={spotTargetRef} position={[0, 1.0, beamLength]} />

          {/* High-CRI Floodlight: wide angle (~1.08 rad), soft penumbra, even illumination across pitch */}
          <spotLight
            ref={spotLightRef}
            position={[0, 1.0, 2.48]}
            intensity={isEvening ? 135 : 0}
            color="#fffdf0"
            angle={1.08}
            penumbra={0.92}
            distance={180}
            decay={1.0}
            castShadow={false}
          />

          {/* Debug Axis Line and Target Disc on Pitch (enabled via ?debug=1 or toggle button) */}
          {showBeamAxes && (
            <group>
              <mesh position={[0, 1.0, (beamLength + 2.48) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.10, 0.10, beamLength - 2.48, 8]} />
                <meshBasicMaterial color="#38bdf8" />
              </mesh>
              <mesh position={[0, 1.0, beamLength]}>
                <ringGeometry args={[0.8, 1.4, 24]} />
                <meshBasicMaterial color="#38bdf8" side={THREE.DoubleSide} />
              </mesh>
            </group>
          )}
        </group>
      </group>
    );
  };

// ─── 4. Seated Spectators on Sold Seats ───
const CrowdSpectators: React.FC<{
  seatsData: StadiumSeatInstance[];
  soldKeys: string[];
  isOverview?: boolean;
}> = ({ seatsData, soldKeys, isOverview }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const soldSeats = useMemo(() => {
    return seatsData.filter((s, idx) => {
      if (!soldKeys.includes(`${s.row}-${s.number}`)) return false;
      const h = ((Math.sin((s.number * 31 + idx * 17) * 12.9898) * 43758.5453) % 1 + 1) % 1;
      return h < 0.35; // 35% of sold seats on nearest tier
    });
  }, [seatsData, soldKeys]);

  const fanGeometry = useMemo(() => {
    if (isOverview) {
      const body = new THREE.BoxGeometry(0.32, 0.58, 0.24);
      body.translate(0, 0.32, -0.04);
      return body;
    }
    const torso = new THREE.BoxGeometry(0.32, 0.38, 0.24);
    torso.translate(0, 0.22, -0.04);
    const head = new THREE.BoxGeometry(0.20, 0.22, 0.20);
    head.translate(0, 0.48, -0.04);
    const cap = new THREE.BoxGeometry(0.22, 0.06, 0.26);
    cap.translate(0, 0.58, -0.01);
    return mergeGeometries([torso, head, cap]);
  }, [isOverview]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || soldSeats.length === 0) return;
    const dummy = new THREE.Object3D();
    const fanColors = [
      new THREE.Color('#991b1b'), // Nepal crimson red
      new THREE.Color('#b91c1c'), // Match red jersey
      new THREE.Color('#1e3a8a'), // Nepal navy blue
      new THREE.Color('#1d4ed8'), // Royal blue jersey
      new THREE.Color('#334155'), // Muted slate
      new THREE.Color('#cbd5e1'), // Neutral cream/white shirt
    ];

    if (!mesh.instanceColor) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(soldSeats.length * 3),
        3
      );
    }

    soldSeats.forEach((seat, idx) => {
      dummy.position.set(seat.position[0], seat.position[1] + 0.12, seat.position[2]);
      dummy.lookAt(0, seat.position[1] + 0.12, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      const color = fanColors[(seat.number * 7 + idx * 3) % fanColors.length];
      mesh.setColorAt(idx, color);
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [soldSeats]);

  if (soldSeats.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[fanGeometry, undefined, soldSeats.length]}
      count={soldSeats.length}
      frustumCulled={false}
      castShadow
    >
      <meshStandardMaterial roughness={0.65} metalness={0.05} />
    </instancedMesh>
  );
};

// ─── 5. Stand Hit Volumes for Level 1 (Overview) ───
const StandHitVolumes: React.FC<{
  stands: ReturnType<typeof buildStadiumDrillDownData>['stands'];
  hoveredStandId: string | null;
  onHoverStand: (standId: string | null) => void;
  onSelectStand: (standId: string) => void;
}> = ({ stands, hoveredStandId, onHoverStand, onSelectStand }) => {
  const { invalidate, gl } = useThree();
  const Rx = 65.0;
  const Rz = 75.0;

  return (
    <group position={[0, 0, 0]}>
      {stands.map((stand) => {
        const thetaMid = (stand.bayIdx * Math.PI) / 4;
        const isHovered =
          hoveredStandId === stand.id ||
          hoveredStandId === stand.id.replace('_', '-');

        const isLower = stand.tierType === 'lower';
        const rOff = isLower ? 3.2 : 10.8;
        const yElev = isLower ? 2.4 : 7.4;

        const cosM = Math.cos(thetaMid);
        const sinM = Math.sin(thetaMid);
        const px = (Rx + rOff) * cosM;
        const pz = (Rz + rOff) * sinM;
        const yaw = Math.atan2(-px, -pz);

        return (
          <group
            key={stand.id}
            position={[px, yElev, pz]}
            rotation={[0, yaw, 0]}
            onPointerOver={(e) => {
              e.stopPropagation();
              gl.domElement.style.cursor = 'pointer';
              onHoverStand(stand.id);
              invalidate();
            }}
            onPointerOut={() => {
              gl.domElement.style.cursor = 'auto';
              onHoverStand(null);
              invalidate();
            }}
            onClick={(e) => {
              e.stopPropagation();
              gl.domElement.style.cursor = 'auto';
              onSelectStand(stand.id);
            }}
          >
            {/* Subtle amber emissive tint when hovered */}
            {isHovered && (
              <mesh>
                <boxGeometry args={[28.0, isLower ? 4.2 : 5.8, 7.6]} />
                <meshStandardMaterial
                  color="#F5B335"
                  transparent
                  opacity={0.28}
                  emissive="#F5B335"
                  emissiveIntensity={0.45}
                  depthWrite={false}
                />
              </mesh>
            )}
            {/* Hit Box always active & raycastable */}
            <mesh>
              <boxGeometry args={[28.0, isLower ? 4.2 : 5.8, 7.6]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

// ─── 6. Block Hit Volumes and Floating Badges for Level 2 (Stand View) ───
const BlockHitVolumes: React.FC<{
  blocks: ReturnType<typeof buildStadiumDrillDownData>['blocks'];
  selectedStandId: string | null;
  hoveredBlockId: string | null;
  onHoverBlock: (blockId: string | null) => void;
  onSelectBlock: (blockId: string) => void;
}> = ({ blocks, selectedStandId, hoveredBlockId, onHoverBlock, onSelectBlock }) => {
  const visibleBlocks = useMemo(() => {
    if (!selectedStandId) return [];
    return blocks.filter((b) => {
      if (b.standId === selectedStandId) return true;
      if (selectedStandId.startsWith('east_') && b.standId.startsWith('e_')) return true;
      if (selectedStandId.startsWith('west_') && b.standId.startsWith('w_')) return true;
      if (selectedStandId.startsWith('pavilion_') && b.standId.startsWith('p_')) return true;
      return false;
    });
  }, [blocks, selectedStandId]);

  if (!selectedStandId || visibleBlocks.length === 0) return null;

  return (
    <group position={[0, 0, 0]}>
      {visibleBlocks.map((blk) => {
        const isHovered = hoveredBlockId === blk.id;
        const availRatio = blk.availableSeats / (blk.totalSeats || 1);
        const badgeColor =
          availRatio <= 0.1 ? '#64748b' : availRatio <= 0.4 ? '#f59e0b' : '#10b981';
        const statusText =
          availRatio <= 0.1 ? 'Sold out' : availRatio <= 0.4 ? 'Few left' : 'Plenty';

        return (
          <group
            key={blk.id}
            position={blk.centerPos}
            onPointerOver={(e) => {
              e.stopPropagation();
              onHoverBlock(blk.id);
            }}
            onPointerOut={() => onHoverBlock(null)}
            onClick={(e) => {
              e.stopPropagation();
              onSelectBlock(blk.id);
            }}
          >
            {/* Highlight Volume */}
            {isHovered && (
              <mesh position={[0, 0.4, 0]}>
                <boxGeometry args={[4.2, 2.6, 4.2]} />
                <meshStandardMaterial
                  color="#facc15"
                  transparent
                  opacity={0.38}
                  emissive="#facc15"
                  emissiveIntensity={0.5}
                  depthWrite={false}
                />
              </mesh>
            )}

            {/* Hit Box always raycastable */}
            <mesh position={[0, 0.4, 0]}>
              <boxGeometry args={[4.2, 2.6, 4.2]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>

            {/* Floating 3D Block Badge Disc & Text Marker with Html */}
            <Html center position={[0, 2.4, 0]} pointerEvents="none">
              <div
                className={`px-2.5 py-1 rounded-full text-xs font-bold text-white shadow-xl backdrop-blur-md flex items-center gap-1.5 border border-white/20 whitespace-nowrap transition-transform duration-200 ${isHovered ? 'scale-125 ring-2 ring-white' : 'scale-100'
                  }`}
                style={{ backgroundColor: `${badgeColor}ee` }}
              >
                <span>{blk.label}</span>
                <span className="text-[10px] opacity-90 font-normal">({statusText})</span>
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
};

// ─── 6b. Block Row Labels for Level 3 (Block View) ───
const BlockRowLabels: React.FC<{
  currentBlock: ReturnType<typeof buildStadiumDrillDownData>['blocks'][0] | null;
  seats: StadiumSeatInstance[];
}> = ({ currentBlock, seats }) => {
  if (!currentBlock) return null;
  const blockSeats = useMemo(() => {
    return seats.filter((s) => s.blockId === currentBlock.id);
  }, [seats, currentBlock]);

  const byRow = useMemo(() => {
    const map = new Map<string, StadiumSeatInstance[]>();
    blockSeats.forEach((s) => {
      if (!map.has(s.row)) map.set(s.row, []);
      map.get(s.row)!.push(s);
    });
    return map;
  }, [blockSeats]);

  return (
    <group>
      {Array.from(byRow.entries()).map(([rowLetter, rSeats]) => {
        const firstSeat = rSeats[0];
        if (!firstSeat) return null;
        return (
          <Html
            key={`row-label-${rowLetter}`}
            position={[firstSeat.position[0], firstSeat.position[1] + 0.35, firstSeat.position[2]]}
            center
            pointerEvents="none"
          >
            <div className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-extrabold text-[10px] shadow-lg border border-amber-300">
              Row {rowLetter}
            </div>
          </Html>
        );
      })}
    </group>
  );
};

// ─── 6c. Instanced Seats Mesh with Dynamic Color & Transform Updates ───
const StadiumSeatsMesh: React.FC<{
  tier: 'lower' | 'upper';
  seatsData: StadiumSeatInstance[];
  seatGeometry: THREE.BufferGeometry;
  hoveredSeat: StadiumSeatInstance | null;
  selectedSeats: any[];
  soldKeys: string[];
  activeSeat: any;
  isEvening: boolean;
  isInteractive: boolean;
  onPointerMove: (e: ThreeEvent<PointerEvent>, tier: 'lower' | 'upper') => void;
  onPointerOut: () => void;
  onClick: (e: ThreeEvent<MouseEvent>, tier: 'lower' | 'upper') => void;
}> = ({
  tier,
  seatsData,
  seatGeometry,
  hoveredSeat,
  selectedSeats,
  soldKeys,
  activeSeat,
  isEvening,
  isInteractive,
  onPointerMove,
  onPointerOut,
  onClick,
}) => {
    const meshRef = useRef<THREE.InstancedMesh>(null);
    const { gl, invalidate } = useThree();

    // 512px two-tone seat silhouette texture with trilinear filtering & anisotropy 16 for clear far rows
    const seatDetailTex = useMemo(() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#e8e8e8';
        ctx.fillRect(0, 0, 512, 512);
        // Subtle two-tone cushion/backrest shading + crisp dark edge gap
        const g = ctx.createLinearGradient(0, 0, 0, 512);
        g.addColorStop(0.0, '#ffffff');
        g.addColorStop(0.45, '#ebebeb');
        g.addColorStop(0.55, '#dcdcdc');
        g.addColorStop(1.0, '#c8c8c8');
        ctx.fillStyle = g;
        ctx.fillRect(14, 14, 484, 484);
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 14;
        ctx.strokeRect(7, 7, 498, 498);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy());
      return tex;
    }, [gl]);

    // Position, orient, and scale (1.1x for selected/active) each seat towards the pitch center
    useLayoutEffect(() => {
      const mesh = meshRef.current;
      if (!mesh || seatsData.length === 0) return;
      const dummy = new THREE.Object3D();
      const selectedKeys = new Set(selectedSeats.map((s) => `${s.row}-${s.number}`));

      for (let i = 0; i < seatsData.length; i++) {
        const s = seatsData[i];
        const key = `${s.row}-${s.number}`;
        const isSel =
          (activeSeat && activeSeat.row === s.row && activeSeat.number === s.number) ||
          selectedKeys.has(key);
        dummy.position.set(s.position[0], s.position[1], s.position[2]);
        dummy.lookAt(0, s.position[1], 0);
        // Keep selected instance at 1.0 so the dedicated 1.06x solid-amber highlight mesh never Z-fights
        dummy.scale.setScalar(isSel ? 1.0 : 1.0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      invalidate();
    }, [seatsData, seatGeometry, selectedSeats, activeSeat, invalidate]);

    // Dynamic coloring based on seat status
    useLayoutEffect(() => {
      const mesh = meshRef.current;
      if (!mesh || seatsData.length === 0) return;

      if (!mesh.instanceColor || mesh.instanceColor.count !== seatsData.length) {
        mesh.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(seatsData.length * 3),
          3
        );
      }

      const colSelected = new THREE.Color('#F5B335');
      const colActive = new THREE.Color('#F5B335');
      const colDesatGray = new THREE.Color('#52525b');
      const colTmp = new THREE.Color();

      const selectedKeys = new Set(
        selectedSeats.map((s) => `${s.row}-${s.number}`)
      );
      const soldSet = new Set(soldKeys);

      for (let i = 0; i < seatsData.length; i++) {
        const s = seatsData[i];
        const key = `${s.row}-${s.number}`;

        if (activeSeat && activeSeat.row === s.row && activeSeat.number === s.number) {
          mesh.setColorAt(i, colActive);
        } else if (selectedKeys.has(key)) {
          mesh.setColorAt(i, colSelected);
        } else if (
          hoveredSeat &&
          hoveredSeat.instanceId === s.instanceId &&
          hoveredSeat.tierType === s.tierType
        ) {
          colTmp.copy(s.baseColor).multiplyScalar(1.22);
          mesh.setColorAt(i, colTmp);
        } else if (soldSet.has(key)) {
          // Darker desaturated red/grey for sold seats
          colTmp.copy(s.baseColor).lerp(colDesatGray, 0.55).multiplyScalar(0.50);
          mesh.setColorAt(i, colTmp);
        } else {
          // 5-8% deterministic brightness jitter + ~4% darker empty-seat variation
          const h = ((Math.sin((i + 1) * 78.233 + s.number * 19.19) * 43758.5453) % 1 + 1) % 1;
          const jitter = h > 0.96 ? 0.72 : 0.93 + h * 0.14;
          colTmp.copy(s.baseColor).multiplyScalar(jitter);
          // Night lower-row cool-white ~20% lift so red and yellow remain clearly identifiable
          if (isEvening && tier === 'lower') {
            colTmp.multiplyScalar(1.20);
            colTmp.b = Math.min(1, colTmp.b * 1.06);
          }
          mesh.setColorAt(i, colTmp);
        }
      }

      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      invalidate();
    }, [seatsData, seatGeometry, hoveredSeat, selectedSeats, soldKeys, activeSeat, isEvening, tier, invalidate]);

    return (
      <instancedMesh
        key={`${tier}-${seatGeometry.id}`}
        ref={meshRef}
        args={[seatGeometry, undefined, seatsData.length]}
        count={seatsData.length}
        frustumCulled={false}
        onPointerMove={isInteractive ? (e) => onPointerMove(e, tier) : undefined}
        onPointerOut={isInteractive ? onPointerOut : undefined}
        onClick={isInteractive ? (e) => onClick(e, tier) : undefined}
      >
        <meshStandardMaterial map={seatDetailTex} vertexColors roughness={0.82} metalness={0.02} />
      </instancedMesh>
    );
  };

// ─── 6a. Low-Poly Instanced Trees (2 InstancedMeshes) & Small Ground Buildings ───
const StadiumSurroundings: React.FC<{ isEvening: boolean; isLiteMode: boolean; isOverview: boolean }> = ({
  isEvening,
  isLiteMode,
  isOverview,
}) => {
  const { gl } = useThree();
  // Eye-level tree refs (used only when !isOverview)
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const roundCrownRef = useRef<THREE.InstancedMesh>(null);
  const clusterCrownRef = useRef<THREE.InstancedMesh>(null);
  const tallCrownRef = useRef<THREE.InstancedMesh>(null);
  const shadowRef = useRef<THREE.InstancedMesh>(null);

  // Overview Maquette refs
  const massingRef = useRef<THREE.InstancedMesh>(null);
  const pitchedMassingRef = useRef<THREE.InstancedMesh>(null);
  const bShadowRef = useRef<THREE.InstancedMesh>(null);
  const maqTrunkRef = useRef<THREE.InstancedMesh>(null);
  const maqCanopyRef = useRef<THREE.InstancedMesh>(null);
  const maqTreeShadowRef = useRef<THREE.InstancedMesh>(null);
  const nightWindowRef = useRef<THREE.InstancedMesh>(null);
  const lampPoleRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadRef = useRef<THREE.InstancedMesh>(null);
  const sodiumPoolRef = useRef<THREE.InstancedMesh>(null);

  const gridLines = useMemo(() => [-640, -440, -280, 280, 440, 640], []);

  const isOnRoad = useCallback(
    (x: number, z: number, pad = 10) => {
      if (Math.abs(x) < pad || Math.abs(z) < pad) return true;
      if (gridLines.some((g) => Math.abs(x - g) < pad || Math.abs(z - g) < pad)) return true;
      const dDiag = Math.abs(x * 0.58 + z * 0.81);
      if (dDiag < pad && x * z < 0) return true;
      return false;
    },
    [gridLines]
  );

  // 1. Maquette Trees (trunk + 2-sphere overlapping canopy, muted sage +/-10%, clustered along streets & irregular belt edge)
  const maqTrees = useMemo(() => {
    const towerCoords = [
      [-44, -86], [44, -86], [84, -10], [82, 42], [-82, 42], [-84, -10],
    ];
    const beltRadiusAt = (a: number) => {
      const roadFinger =
        Math.pow(Math.max(0, Math.cos(a * 4)), 6) * 58 +
        Math.pow(Math.max(0, Math.cos(a - 0.62)), 8) * 42 +
        Math.pow(Math.max(0, Math.cos(a - 3.76)), 8) * 42;
      const noise = 22 * Math.sin(a * 3 + 0.5) + 14 * Math.cos(a * 5 - 1.1) + 9 * Math.sin(a * 7 + 0.3);
      return 212 + noise + roadFinger;
    };

    const items: Array<{ x: number; z: number; scale: number; rot: number; shade: number }> = [];
    // Cluster groves along the irregular belt edge
    const groveAngles = [0.25, 0.88, 1.42, 2.05, 2.68, 3.35, 4.10, 4.85, 5.55];
    groveAngles.forEach((ga, gIdx) => {
      const baseR = beltRadiusAt(ga) - 24;
      for (let k = 0; k < 7; k++) {
        const h1 = ((Math.sin((gIdx * 13 + k) * 91.7) * 43758.5453) % 1 + 1) % 1;
        const h2 = ((Math.cos((gIdx * 17 + k) * 47.3) * 43758.5453) % 1 + 1) % 1;
        const a = ga + (h1 - 0.5) * 0.24;
        const r = Math.max(106, baseR - k * 9 + (h2 - 0.5) * 18);
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * (r * 1.04);
        if (isOnRoad(x, z, 7.5)) continue;
        if (towerCoords.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 10)) continue;
        items.push({
          x, z,
          scale: 1.55 + h1 * 1.15,
          rot: h2 * Math.PI * 2,
          shade: 0.90 + h2 * 0.20, // +/-10% sage variation
        });
      }
    });

    // Street-side avenue clusters
    for (let s = 0; s < 14; s++) {
      const along = 126 + s * 28;
      const side = s % 2 === 0 ? 7.2 : -7.2;
      [
        [side, along], [-side, -along], [along, side], [-along, -side],
      ].forEach(([tx, tz], k) => {
        if (Math.hypot(tx, tz) > 460) return;
        items.push({
          x: tx, z: tz,
          scale: 1.45 + ((s + k) % 3) * 0.35,
          rot: (s + k) * 1.1,
          shade: 0.92 + ((s * 3 + k) % 5) * 0.04,
        });
      });
    }
    return items;
  }, [isOnRoad]);

  const maqTrunkGeo = useMemo(() => new THREE.CylinderGeometry(0.16, 0.24, 1.35, 6), []);
  const maqCanopyGeo = useMemo(() => {
    const s1 = new THREE.SphereGeometry(0.95, 10, 8);
    s1.translate(0, 0, 0);
    const s2 = new THREE.SphereGeometry(0.72, 10, 8);
    s2.translate(0.45, 0.32, 0.26);
    return mergeGeometries([s1, s2], false);
  }, []);

  // Eye-level tree geometries (unchanged for !isOverview)
  const treeTransforms = useMemo(() => {
    if (isOverview) return [];
    const towerCoords = [
      [-44, -86], [44, -86], [84, -10], [82, 42], [-82, 42], [-84, -10],
    ];
    const items: Array<{ x: number; z: number; scale: number; rot: number; shade: number; variant: number; tint: number }> = [];
    for (let i = 0; i < 120; i++) {
      const h1 = ((Math.sin(i * 127.1 + 1.3) * 43758.5453) % 1 + 1) % 1;
      const h2 = ((Math.cos(i * 311.7 + 2.7) * 43758.5453) % 1 + 1) % 1;
      const angle = (i / 120) * Math.PI * 2 + (h1 - 0.5) * 0.16;
      const dist = 102 + (i % 7) * 14 + h2 * 18;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * (dist * 1.08);
      if (Math.abs(x) < 8 || Math.abs(z) < 8) continue;
      if (towerCoords.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 10)) continue;
      items.push({
        x, z,
        scale: 0.72 + (i % 5) * 0.16,
        rot: (i * 1.37) % (Math.PI * 2),
        shade: 0.84 + (i % 4) * 0.08,
        variant: i % 3,
        tint: i % 4,
      });
    }
    return items;
  }, [isOverview]);

  const roundTrees = useMemo(() => treeTransforms.filter((t) => t.variant === 0), [treeTransforms]);
  const clusterTrees = useMemo(() => treeTransforms.filter((t) => t.variant === 1), [treeTransforms]);
  const tallTrees = useMemo(() => treeTransforms.filter((t) => t.variant === 2), [treeTransforms]);

  const trunkGeo = useMemo(() => new THREE.CylinderGeometry(0.22, 0.36, 2.8, 6), []);
  const roundCrownGeo = useMemo(() => {
    const a = new THREE.DodecahedronGeometry(2.05, 1);
    a.scale(1.15, 0.85, 1.05);
    const b = new THREE.DodecahedronGeometry(1.45, 1);
    b.translate(0.95, 0.4, 0.45);
    const c = new THREE.DodecahedronGeometry(1.35, 1);
    c.translate(-0.85, 0.25, -0.5);
    return mergeGeometries([a, b, c], false);
  }, []);
  const clusterCrownGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(1.15, 6.2, 8);
    g.scale(0.95, 1.0, 0.95);
    return g;
  }, []);
  const tallCrownGeo = useMemo(() => {
    const c1 = new THREE.ConeGeometry(1.85, 2.6, 8);
    c1.translate(0, -0.8, 0);
    const c2 = new THREE.ConeGeometry(1.45, 2.4, 8);
    c2.translate(0, 0.55, 0);
    const c3 = new THREE.ConeGeometry(1.0, 2.0, 8);
    c3.translate(0, 1.75, 0);
    return mergeGeometries([c1, c2, c3], false);
  }, []);

  const canopyTexture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#d4dcd2';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 900; i++) {
        const x = ((Math.sin(i * 91.7) * 0.5 + 0.5) * 256);
        const y = ((Math.cos(i * 53.3) * 0.5 + 0.5) * 256);
        const r = 3 + (i % 5) * 1.5;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(25,40,25,0.24)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return tex;
  }, [gl]);

  const shadowGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(5.6, 5.6);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const treeBlobShadowTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(12, 16, 12, 0.50)');
      grad.addColorStop(0.65, 'rgba(12, 16, 12, 0.18)');
      grad.addColorStop(1, 'rgba(12, 16, 12, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
    return new THREE.CanvasTexture(c);
  }, []);

  // 2. Baked Vertex-Color AO Box Geometry (0.84 base -> 1.0 top, with faint roof rim highlight)
  const massingBoxGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const ny = norm.getY(i);
      const ao = y > 0 ? (ny > 0.5 ? 1.06 : 1.0) : 0.82;
      cols[i * 3] = ao;
      cols[i * 3 + 1] = ao;
      cols[i * 3 + 2] = ao;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  }, []);

  // 3. Street-Aligned Massing in Rows & Clusters (<750 instances, 1 shared matte material)
  const massingBlocks = useMemo(() => {
    const items: Array<{
      x: number; z: number; w: number; h: number; d: number;
      rot: number; isPitched: boolean; hasNightLights: boolean; dist: number;
    }> = [];

    const beltRadiusAt = (a: number) => {
      const roadFinger =
        Math.pow(Math.max(0, Math.cos(a * 4)), 6) * 58 +
        Math.pow(Math.max(0, Math.cos(a - 0.62)), 8) * 42 +
        Math.pow(Math.max(0, Math.cos(a - 3.76)), 8) * 42;
      const noise = 22 * Math.sin(a * 3 + 0.5) + 14 * Math.cos(a * 5 - 1.1) + 9 * Math.sin(a * 7 + 0.3);
      return 212 + noise + roadFinger;
    };

    const isLandmarkClear = (x: number, z: number) =>
      Math.hypot(x - 315, z + 215) < 28 ||
      Math.hypot(x + 305, z + 205) < 24 ||
      Math.hypot(x + 205, z - 175) < 38;

    // Generate street-aligned clusters/rows across grid cells
    let seed = 1;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let gx = -700; gx <= 700; gx += 46) {
      for (let gz = -700; gz <= 700; gz += 46) {
        const dist = Math.hypot(gx, gz);
        if (dist > 770) continue;
        const ang = Math.atan2(gz, gx);
        if (dist < beltRadiusAt(ang) + 28) continue;

        // Cluster height group (lower near stadium, taller deeper in)
        const clusterBaseH = dist < 370 ? 6.5 : dist < 530 ? 10.5 : 14.5;
        const clusterRot = Math.abs(gx) > Math.abs(gz) ? Math.PI / 2 : 0;

        // 2-3 row-aligned blocks per cluster
        const subCount = dist < 360 ? 2 : 3;
        for (let k = 0; k < subCount; k++) {
          const ox = (k % 2 === 0 ? -10.5 : 10.5) + (rand() - 0.5) * 4;
          const oz = (k < 2 ? -10.0 : 10.0) + (rand() - 0.5) * 4;
          const x = gx + ox;
          const z = gz + oz;
          const bDist = Math.hypot(x, z);
          if (bDist < beltRadiusAt(Math.atan2(z, x)) + 20) continue;
          if (isOnRoad(x, z, 11.5)) continue;
          if (isLandmarkClear(x, z)) continue;

          const w = 10 + rand() * 7.5;
          const d = 10 + rand() * 7.5;
          const h = clusterBaseH + rand() * (dist < 370 ? 6.0 : dist < 530 ? 11.0 : 15.5);
          const smallYaw = rand() < 0.12 ? (rand() - 0.5) * 0.10 : 0;

          items.push({
            x, z, w, h, d,
            rot: clusterRot + smallYaw,
            isPitched: rand() < 0.24,
            hasNightLights: rand() < 0.15,
            dist: bDist,
          });
        }
      }
    }
    return items.slice(0, 740);
  }, [isOnRoad]);

  const visibleMassing = useMemo(
    () => (isLiteMode ? massingBlocks.filter((b) => b.dist <= 500) : massingBlocks),
    [massingBlocks, isLiteMode]
  );
  const pitchedMassing = useMemo(
    () => visibleMassing.filter((b) => b.isPitched),
    [visibleMassing]
  );

  // Night warm window dots on ~15% of blocks (grouped by floor, not random pixels)
  const nightWindowQuads = useMemo(() => {
    const quads: Array<{ x: number; y: number; z: number; rot: number; w: number; h: number }> = [];
    visibleMassing.forEach((b) => {
      if (!b.hasNightLights) return;
      const floors = Math.max(1, Math.min(3, Math.floor(b.h / 7)));
      for (let f = 0; f < floors; f++) {
        const wy = 3.2 + f * 4.5;
        if (wy > b.h - 1.5) continue;
        const faceOffset = (b.d * 0.5) + 0.08;
        const sinR = Math.sin(b.rot);
        const cosR = Math.cos(b.rot);
        quads.push({
          x: b.x + sinR * faceOffset,
          y: wy,
          z: b.z + cosR * faceOffset,
          rot: b.rot,
          w: b.w * 0.42,
          h: 0.9,
        });
      }
    });
    return quads;
  }, [visibleMassing]);

  // 4. Street Lamp Poles (thin line along ring road & radial roads so road pattern reads at night)
  const streetLampPositions = useMemo(() => {
    const pts: Array<{ x: number; z: number; yaw: number; dist: number }> = [];
    const ringCount = 20;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      const lx = Math.cos(a) * 86.2;
      const lz = Math.sin(a) * 98.2;
      pts.push({
        x: lx, z: lz,
        yaw: Math.atan2(-Math.cos(a), -Math.sin(a)),
        dist: Math.hypot(lx, lz),
      });
    }
    for (let d = 125; d <= 525; d += 32) {
      const side = ((d / 32) % 2 === 0) ? 3.2 : -3.2;
      pts.push({ x: side, z: d, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, dist: d });
      pts.push({ x: -side, z: -d, yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2, dist: d });
      pts.push({ x: d, z: side, yaw: side > 0 ? Math.PI : 0, dist: d });
      pts.push({ x: -d, z: -side, yaw: side > 0 ? 0 : Math.PI, dist: d });
    }
    return pts;
  }, []);

  const sodiumPoolTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(255, 196, 120, 0.42)');
      g.addColorStop(0.5, 'rgba(255, 175, 95, 0.16)');
      g.addColorStop(1.0, 'rgba(255, 160, 80, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }
    return new THREE.CanvasTexture(c);
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();

    if (isOverview) {
      if (massingRef.current) {
        visibleMassing.forEach((b, idx) => {
          dummy.position.set(b.x, b.h / 2, b.z);
          dummy.rotation.set(0, b.rot, 0);
          dummy.scale.set(b.w, b.h, b.d);
          dummy.updateMatrix();
          massingRef.current!.setMatrixAt(idx, dummy.matrix);
        });
        massingRef.current.instanceMatrix.needsUpdate = true;
      }

      if (pitchedMassingRef.current) {
        pitchedMassing.forEach((b, idx) => {
          dummy.position.set(b.x, b.h + 0.9, b.z);
          dummy.rotation.set(0, b.rot + Math.PI / 4, 0);
          dummy.scale.set(b.w * 0.74, 1.8, b.d * 0.74);
          dummy.updateMatrix();
          pitchedMassingRef.current!.setMatrixAt(idx, dummy.matrix);
        });
        pitchedMassingRef.current.instanceMatrix.needsUpdate = true;
      }

      if (bShadowRef.current && !isEvening && !isLiteMode) {
        visibleMassing.forEach((b, idx) => {
          dummy.position.set(b.x + 1.6, -0.052, b.z + 1.6);
          dummy.rotation.set(0, b.rot, 0);
          dummy.scale.set(b.w * 0.25, 1, b.d * 0.25);
          dummy.updateMatrix();
          bShadowRef.current!.setMatrixAt(idx, dummy.matrix);
        });
        bShadowRef.current.instanceMatrix.needsUpdate = true;
      }

      // Maquette Trees (trunk + 2-sphere sage canopy + contact shadow)
      if (maqTrunkRef.current && maqCanopyRef.current) {
        const baseSage = new THREE.Color(isEvening ? '#25303B' : '#A5B596');
        maqTrees.forEach((t, idx) => {
          dummy.position.set(t.x, t.scale * 0.45, t.z);
          dummy.rotation.set(0, t.rot, 0);
          dummy.scale.setScalar(t.scale * 0.65);
          dummy.updateMatrix();
          maqTrunkRef.current!.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(t.x, t.scale * 1.15, t.z);
          dummy.rotation.set(0, t.rot, 0);
          dummy.scale.setScalar(t.scale * 0.85);
          dummy.updateMatrix();
          maqCanopyRef.current!.setMatrixAt(idx, dummy.matrix);
          c.copy(baseSage).multiplyScalar(t.shade);
          maqCanopyRef.current!.setColorAt(idx, c);

          if (maqTreeShadowRef.current && !isEvening && !isLiteMode) {
            dummy.position.set(t.x + 0.7, -0.046, t.z + 0.7);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.setScalar(t.scale * 0.55);
            dummy.updateMatrix();
            maqTreeShadowRef.current!.setMatrixAt(idx, dummy.matrix);
          }
        });
        maqTrunkRef.current.instanceMatrix.needsUpdate = true;
        maqCanopyRef.current.instanceMatrix.needsUpdate = true;
        if (maqCanopyRef.current.instanceColor) maqCanopyRef.current.instanceColor.needsUpdate = true;
        if (maqTreeShadowRef.current) maqTreeShadowRef.current.instanceMatrix.needsUpdate = true;
      }

      if (nightWindowRef.current && isEvening) {
        nightWindowQuads.forEach((q, idx) => {
          dummy.position.set(q.x, q.y, q.z);
          dummy.rotation.set(0, q.rot, 0);
          dummy.scale.set(q.w, q.h, 1);
          dummy.updateMatrix();
          nightWindowRef.current!.setMatrixAt(idx, dummy.matrix);
        });
        nightWindowRef.current.instanceMatrix.needsUpdate = true;
      }

      if (lampPoleRef.current) {
        streetLampPositions.forEach((p, idx) => {
          dummy.position.set(p.x, 2.5, p.z);
          dummy.rotation.set(0, p.yaw, 0);
          dummy.scale.set(0.12, 5.0, 0.12);
          dummy.updateMatrix();
          lampPoleRef.current!.setMatrixAt(idx, dummy.matrix);
        });
        lampPoleRef.current.instanceMatrix.needsUpdate = true;
      }

      if (lampHeadRef.current) {
        streetLampPositions.forEach((p, idx) => {
          dummy.position.set(p.x + Math.sin(p.yaw) * 0.45, 5.05, p.z + Math.cos(p.yaw) * 0.45);
          dummy.rotation.set(0, p.yaw, 0);
          dummy.scale.set(0.28, 0.14, 0.55);
          dummy.updateMatrix();
          lampHeadRef.current!.setMatrixAt(idx, dummy.matrix);
        });
        lampHeadRef.current.instanceMatrix.needsUpdate = true;
      }

      if (sodiumPoolRef.current && isEvening) {
        const poolLamps = isLiteMode
          ? streetLampPositions.filter((p) => p.dist <= 300)
          : streetLampPositions;
        poolLamps.forEach((p, idx) => {
          dummy.position.set(p.x + Math.sin(p.yaw) * 0.5, -0.02, p.z + Math.cos(p.yaw) * 0.5);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.scale.set(14, 14, 1);
          dummy.updateMatrix();
          sodiumPoolRef.current!.setMatrixAt(idx, dummy.matrix);
        });
        sodiumPoolRef.current.instanceMatrix.needsUpdate = true;
      }
      return;
    }

    // Eye-level trees (unchanged)
    const dayTreePal = ['#3a5b34', '#46683c', '#32502f', '#4e6c42'];
    const nightTreePal = ['#1d2e24', '#22362a', '#18281f', '#25392d'];
    treeTransforms.forEach((t, idx) => {
      if (trunkRef.current) {
        dummy.position.set(t.x, 1.4 * t.scale, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        trunkRef.current.setMatrixAt(idx, dummy.matrix);
      }
      if (shadowRef.current && !isLiteMode) {
        dummy.position.set(t.x + 1.0, 0.015, t.z + 1.0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        shadowRef.current.setMatrixAt(idx, dummy.matrix);
      }
    });
    const fillCrown = (ref: React.RefObject<THREE.InstancedMesh>, list: typeof treeTransforms, yMul: number) => {
      if (!ref.current) return;
      list.forEach((t, idx) => {
        dummy.position.set(t.x, yMul * t.scale, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        ref.current!.setMatrixAt(idx, dummy.matrix);
        c.set(isEvening ? nightTreePal[t.tint] : dayTreePal[t.tint]).multiplyScalar(t.shade);
        ref.current!.setColorAt(idx, c);
      });
      ref.current.instanceMatrix.needsUpdate = true;
      if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    };
    fillCrown(roundCrownRef, roundTrees, 3.8);
    fillCrown(clusterCrownRef, clusterTrees, 4.4);
    fillCrown(tallCrownRef, tallTrees, 4.0);
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    if (shadowRef.current) shadowRef.current.instanceMatrix.needsUpdate = true;
  }, [
    isOverview, isEvening, isLiteMode,
    visibleMassing, pitchedMassing, maqTrees, nightWindowQuads, streetLampPositions,
    treeTransforms, roundTrees, clusterTrees, tallTrees,
  ]);

  const huts: Array<[number, number, number, number, number, number]> = [
    [-18, 108, 4.8, 2.8, 3.6, 0.08],
    [-8, 114, 4.2, 2.6, 3.2, 0.0],
    [10, 114, 4.2, 2.6, 3.2, 0.0],
    [22, 106, 5.0, 2.8, 3.8, -0.12],
    [-98, 24, 6.2, 3.2, 4.5, 0.25],
  ];

  const massingColor = isEvening ? '#2C3447' : '#E7E3DA';

  return (
    <group>
      {isOverview ? (
        <>
          {/* Thin Lighter Grid Road Bands + Faint Centerlines */}
          {gridLines.map((pos) => (
            <group key={`grid-st-${pos}`}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[pos, -0.042, 0]}>
                <planeGeometry args={[4.4, 1520]} />
                <meshStandardMaterial color={isEvening ? '#3A4357' : '#E3DFD6'} roughness={0.94} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[pos, -0.039, 0]}>
                <planeGeometry args={[0.20, 1520]} />
                <meshBasicMaterial color={isEvening ? '#5A6782' : '#EFECE6'} transparent opacity={0.40} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.042, pos]}>
                <planeGeometry args={[1520, 4.4]} />
                <meshStandardMaterial color={isEvening ? '#3A4357' : '#E3DFD6'} roughness={0.94} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.039, pos]}>
                <planeGeometry args={[1520, 0.20]} />
                <meshBasicMaterial color={isEvening ? '#5A6782' : '#EFECE6'} transparent opacity={0.40} />
              </mesh>
            </group>
          ))}

          {/* Architectural Massing: 1 Shared Matte Material, Baked Vertex AO, Faint Night Rim */}
          <instancedMesh
            ref={massingRef}
            args={[massingBoxGeo, undefined, Math.max(1, visibleMassing.length)]}
            count={visibleMassing.length}
          >
            <meshStandardMaterial
              color={massingColor}
              emissive={isEvening ? '#182032' : '#000000'}
              emissiveIntensity={isEvening ? 0.35 : 0.0}
              vertexColors
              roughness={0.92}
              metalness={0.0}
            />
          </instancedMesh>
          {pitchedMassing.length > 0 && (
            <instancedMesh
              ref={pitchedMassingRef}
              args={[undefined, undefined, pitchedMassing.length]}
              count={pitchedMassing.length}
            >
              <coneGeometry args={[0.85, 1, 4]} />
              <meshStandardMaterial
                color={massingColor}
                emissive={isEvening ? '#182032' : '#000000'}
                emissiveIntensity={isEvening ? 0.35 : 0.0}
                roughness={0.92}
                metalness={0.0}
              />
            </instancedMesh>
          )}
          {!isEvening && !isLiteMode && visibleMassing.length > 0 && (
            <instancedMesh
              ref={bShadowRef}
              args={[shadowGeo, undefined, visibleMassing.length]}
              count={visibleMassing.length}
            >
              <meshBasicMaterial map={treeBlobShadowTex} transparent opacity={0.34} depthWrite={false} />
            </instancedMesh>
          )}

          {/* 3 Landmark Shapes (Temple Roof, Water Tower, School Block) with Subtle Accent Tint */}
          {/* 1. Tiered Temple Roof Landmark [315, 0, -215] */}
          <group position={[315, 0, -215]}>
            <mesh position={[0, 4.5, 0]}>
              <boxGeometry args={[14, 9, 14]} />
              <meshStandardMaterial color={isEvening ? '#393742' : '#D9CFC0'} roughness={0.90} />
            </mesh>
            <mesh position={[0, 10.6, 0]} rotation={[0, Math.PI / 4, 0]}>
              <coneGeometry args={[12.5, 3.4, 4]} />
              <meshStandardMaterial color={isEvening ? '#4D413C' : '#B58E68'} roughness={0.85} />
            </mesh>
            <mesh position={[0, 13.4, 0]} rotation={[0, Math.PI / 4, 0]}>
              <coneGeometry args={[8.5, 2.8, 4]} />
              <meshStandardMaterial color={isEvening ? '#5C4D44' : '#C29D76'} roughness={0.85} />
            </mesh>
            {isEvening && (
              <mesh position={[0, 9.1, 0]}>
                <boxGeometry args={[14.2, 0.45, 14.2]} />
                <meshBasicMaterial color="#ffd588" />
              </mesh>
            )}
          </group>

          {/* 2. Elevated Water Tower Landmark [-305, 0, -205] */}
          <group position={[-305, 0, -205]}>
            <mesh position={[0, 8.5, 0]}>
              <cylinderGeometry args={[2.2, 3.2, 17, 8]} />
              <meshStandardMaterial color={isEvening ? '#2E384A' : '#B8C0C8'} roughness={0.88} />
            </mesh>
            <mesh position={[0, 19.5, 0]}>
              <cylinderGeometry args={[6.4, 6.4, 5.2, 16]} />
              <meshStandardMaterial color={isEvening ? '#3B485C' : '#8D9EAB'} roughness={0.82} />
            </mesh>
            {isEvening && (
              <mesh position={[0, 22.3, 0]}>
                <sphereGeometry args={[0.7, 8, 8]} />
                <meshBasicMaterial color="#ffcf82" />
              </mesh>
            )}
          </group>

          {/* 3. School Campus Block Landmark [-205, 0, 175] */}
          <group position={[-205, 0, 175]} rotation={[0, 0.22, 0]}>
            <mesh position={[0, 4.0, -10]}>
              <boxGeometry args={[36, 8, 10]} />
              <meshStandardMaterial color={isEvening ? '#3B4152' : '#C7B693'} roughness={0.90} />
            </mesh>
            <mesh position={[-13, 3.5, 4]}>
              <boxGeometry args={[10, 7, 18]} />
              <meshStandardMaterial color={isEvening ? '#3B4152' : '#C7B693'} roughness={0.90} />
            </mesh>
            <mesh position={[13, 3.5, 4]}>
              <boxGeometry args={[10, 7, 18]} />
              <meshStandardMaterial color={isEvening ? '#3B4152' : '#C7B693'} roughness={0.90} />
            </mesh>
            {isEvening && (
              <mesh position={[0, 4.2, -4.9]}>
                <planeGeometry args={[24, 1.2]} />
                <meshBasicMaterial color="#ffd58e" />
              </mesh>
            )}
          </group>

          {/* Maquette Trees (short trunk + 2-sphere overlapping canopy + contact shadows) */}
          <instancedMesh ref={maqTrunkRef} args={[maqTrunkGeo, undefined, maqTrees.length]} count={maqTrees.length}>
            <meshStandardMaterial color={isEvening ? '#202630' : '#8C7E70'} roughness={0.92} />
          </instancedMesh>
          <instancedMesh ref={maqCanopyRef} args={[maqCanopyGeo, undefined, maqTrees.length]} count={maqTrees.length}>
            <meshStandardMaterial roughness={0.92} metalness={0.0} />
          </instancedMesh>
          {!isEvening && !isLiteMode && (
            <instancedMesh ref={maqTreeShadowRef} args={[shadowGeo, undefined, maqTrees.length]} count={maqTrees.length}>
              <meshBasicMaterial map={treeBlobShadowTex} transparent opacity={0.38} depthWrite={false} />
            </instancedMesh>
          )}

          {/* Night Warm Window Dots on ~15% of Blocks */}
          {isEvening && nightWindowQuads.length > 0 && (
            <instancedMesh
              ref={nightWindowRef}
              args={[undefined, undefined, nightWindowQuads.length]}
              count={nightWindowQuads.length}
            >
              <planeGeometry args={[1, 1]} />
              <meshBasicMaterial color="#ffcf86" side={THREE.DoubleSide} />
            </instancedMesh>
          )}

          {/* Street Lamp Poles + Soft Warm Pools along Roads */}
          <instancedMesh ref={lampPoleRef} args={[undefined, undefined, streetLampPositions.length]} count={streetLampPositions.length}>
            <cylinderGeometry args={[0.45, 0.65, 1, 6]} />
            <meshStandardMaterial color={isEvening ? '#323B4D' : '#b8b4ac'} roughness={0.8} />
          </instancedMesh>
          <instancedMesh ref={lampHeadRef} args={[undefined, undefined, streetLampPositions.length]} count={streetLampPositions.length}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial
              color={isEvening ? '#ffdfad' : '#ccc8c0'}
              emissive={isEvening ? '#ffb86b' : '#000000'}
              emissiveIntensity={isEvening ? 1.4 : 0.0}
            />
          </instancedMesh>
          {isEvening && (
            <instancedMesh
              ref={sodiumPoolRef}
              args={[undefined, undefined, isLiteMode ? streetLampPositions.filter((p) => p.dist <= 300).length : streetLampPositions.length]}
              count={isLiteMode ? streetLampPositions.filter((p) => p.dist <= 300).length : streetLampPositions.length}
            >
              <planeGeometry args={[1, 1]} />
              <meshBasicMaterial map={sodiumPoolTex} transparent opacity={0.42} blending={THREE.AdditiveBlending} depthWrite={false} />
            </instancedMesh>
          )}
        </>
      ) : (
        <>
          {/* Eye-level Detailed Trees & Service Huts (unchanged) */}
          <instancedMesh ref={trunkRef} args={[trunkGeo, undefined, treeTransforms.length]} count={treeTransforms.length}>
            <meshStandardMaterial color={isEvening ? '#2b2420' : '#4a3d33'} roughness={0.9} />
          </instancedMesh>
          <instancedMesh ref={roundCrownRef} args={[roundCrownGeo, undefined, roundTrees.length]} count={roundTrees.length}>
            <meshStandardMaterial map={canopyTexture} roughness={0.88} metalness={0.0} />
          </instancedMesh>
          <instancedMesh ref={clusterCrownRef} args={[clusterCrownGeo, undefined, clusterTrees.length]} count={clusterTrees.length}>
            <meshStandardMaterial map={canopyTexture} roughness={0.88} metalness={0.0} />
          </instancedMesh>
          <instancedMesh ref={tallCrownRef} args={[tallCrownGeo, undefined, tallTrees.length]} count={tallTrees.length}>
            <meshStandardMaterial map={canopyTexture} roughness={0.88} metalness={0.0} />
          </instancedMesh>
          {!isEvening && !isLiteMode && (
            <instancedMesh ref={shadowRef} args={[shadowGeo, undefined, treeTransforms.length]} count={treeTransforms.length}>
              <meshBasicMaterial map={treeBlobShadowTex} transparent opacity={0.85} depthWrite={false} />
            </instancedMesh>
          )}
          {huts.map(([x, z, w, h, d, rot], idx) => (
            <group key={`hut-${idx}`} position={[x, 0, z]} rotation={[0, rot, 0]}>
              <mesh position={[0, h / 2, 0]}>
                <boxGeometry args={[w, h, d]} />
                <meshStandardMaterial color={isEvening ? '#333b4a' : '#b8b4ac'} roughness={0.85} />
              </mesh>
              <mesh position={[0, h + 0.45, 0]} rotation={[0, Math.PI / 4, 0]}>
                <coneGeometry args={[Math.max(w, d) * 0.78, 1.1, 4]} />
                <meshStandardMaterial color={isEvening ? '#47302d' : '#8c4b3e'} roughness={0.8} />
              </mesh>
            </group>
          ))}
        </>
      )}
    </group>
  );
};

// ─── 6b. Dynamic Stadium Lighting (Night Floodlights & Bright Daylight) ───
// Scratch Color objects hoisted out of useFrame in StadiumLighting
const _cSkyNight = new THREE.Color('#4d658f');
const _cSkyDay = new THREE.Color('#c2ddf5');
const _cGroundNight = new THREE.Color('#1d2638');
const _cGroundDay = new THREE.Color('#7a7264');
const _cBgNight = new THREE.Color('#212738');
const _cBgDay = new THREE.Color('#E4E0D8');
const _cFogNight = new THREE.Color('#212738');
const _cFogDay = new THREE.Color('#E4E0D8');

const StadiumLighting: React.FC<{ isEvening: boolean; isLiteMode: boolean; isOverview: boolean }> = ({
  isEvening,
  isLiteMode: _isLiteMode,
  isOverview,
}) => {
  const pitchTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0, 0, 0);
    return obj;
  }, []);

  const sunRef = useRef<THREE.DirectionalLight>(null);
  const fillRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const nightCenterRef = useRef<THREE.PointLight>(null);
  const nightBouncesRef = useRef<THREE.Group>(null);
  const { scene } = useThree();

  const factorRef = useRef(isEvening ? 0.0 : 1.0);

  // Smooth ~1-second cross-fade of sky lighting, sun, and fog
  useFrame((_, delta) => {
    const target = isEvening ? 0.0 : 1.0;
    factorRef.current = THREE.MathUtils.damp(factorRef.current, target, 3.2, delta);
    const f = factorRef.current; // 0.0 = evening, 1.0 = day

    if (sunRef.current) {
      sunRef.current.intensity = THREE.MathUtils.lerp(0.0, 0.95, f);
    }
    if (fillRef.current) {
      fillRef.current.intensity = THREE.MathUtils.lerp(0.0, 0.68, f);
    }
    if (hemiRef.current) {
      hemiRef.current.intensity = THREE.MathUtils.lerp(1.18, 1.38, f);
      hemiRef.current.color.lerpColors(_cSkyNight, _cSkyDay, f);
      hemiRef.current.groundColor.lerpColors(_cGroundNight, _cGroundDay, f);
    }
    if (nightCenterRef.current) {
      nightCenterRef.current.intensity = THREE.MathUtils.lerp(55.0, 0.0, f);
    }
    if (nightBouncesRef.current) {
      nightBouncesRef.current.children.forEach((c) => {
        if (c instanceof THREE.PointLight) {
          c.intensity = THREE.MathUtils.lerp(24.0, 0.0, f);
        }
      });
    }

    // Smoothly blend scene fog and background color
    if (scene.background instanceof THREE.Color) {
      scene.background.lerpColors(_cBgNight, _cBgDay, f);
    }
    if (scene.fog && scene.fog instanceof THREE.Fog) {
      scene.fog.color.lerpColors(_cFogNight, _cFogDay, f);
      scene.fog.near = isOverview ? 260 : 250;
      scene.fog.far = isOverview ? 1050 : THREE.MathUtils.lerp(740, 700, f);
    }
  });

  return (
    <>
      <primitive object={pitchTarget} />

      {/* Hemisphere fill: dark blue-grey night surroundings (~8-10%) vs soft daylight sky */}
      <hemisphereLight
        ref={hemiRef}
        args={[isEvening ? '#3b4e70' : '#c2ddf5', isEvening ? '#1a2030' : '#7a7264', isEvening ? 0.95 : 1.38]}
      />

      {/* Gentle Golden-Hour Directional Sun from upper left */}
      <directionalLight
        ref={sunRef}
        position={[-120, 95, -80]}
        intensity={isEvening ? 0 : 1.05}
        color="#fff3dc"
        castShadow={!isEvening && !_isLiteMode}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0003}
        shadow-radius={4.0}
        shadow-camera-left={-120}
        shadow-camera-right={120}
        shadow-camera-top={120}
        shadow-camera-bottom={-120}
        shadow-camera-far={350}
      />

      {/* Secondary Daytime Sky Fill Light (castShadow=false) */}
      <directionalLight
        ref={fillRef}
        position={[-60, 65, -45]}
        intensity={isEvening ? 0 : 0.88}
        color="#dbeafe"
      />

      {/* Evening Stand warm spill fill */}
      <pointLight
        ref={nightCenterRef}
        position={[0, 26.0, 0]}
        color="#fff8ec"
        intensity={isEvening ? 50 : 0}
        distance={115}
        decay={1.0}
      />

      {/* Evening faint perimeter bounce */}
      <group ref={nightBouncesRef}>
        <pointLight position={[38, 5, 38]} color="#dcfce7" intensity={isEvening ? 22 : 0} distance={55} decay={1.0} />
        <pointLight position={[-38, 5, 38]} color="#dcfce7" intensity={isEvening ? 22 : 0} distance={55} decay={1.0} />
        <pointLight position={[38, 5, -38]} color="#dcfce7" intensity={isEvening ? 22 : 0} distance={55} decay={1.0} />
        <pointLight position={[-38, 5, -38]} color="#dcfce7" intensity={isEvening ? 22 : 0} distance={55} decay={1.0} />
      </group>
    </>
  );
};

// ─── 6c. Tone Mapping & WebGL Context Loss Handler (Zero real-time post-processing FBOs) ───
const StadiumPostProcessing: React.FC<{ isEvening: boolean; isLiteMode: boolean }> = ({ isEvening }) => {
  const { gl } = useThree();

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = isEvening ? 1.05 : 1.0;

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
  }, [gl, isEvening]);

  return null;
};

// Demand loop coordinator inside Canvas
const StadiumDemandLoopCoordinator: React.FC<{
  isContinuousAnimationActive: boolean;
  domElementRef?: React.RefObject<HTMLDivElement | null>;
}> = ({ isContinuousAnimationActive, domElementRef }) => {
  useDemandRenderManager({ isContinuousAnimationActive, domElementRef });
  return null;
};

// Scene-level Three.js Resource Disposer on Unmount
const StadiumSceneDisposer: React.FC = () => {
  const { scene, gl } = useThree();
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__THREE_RENDERER__ = gl;
    }
    return () => {
      scene.traverse((obj: any) => {
        if (obj.geometry) {
          if (
            obj.geometry !== _towerMastGeom &&
            obj.geometry !== _towerLadderGeom &&
            obj.geometry !== _towerHeadGeom &&
            obj.geometry !== _ledCellGeom
          ) {
            obj.geometry.dispose();
          }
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

// ─── 7. Main StadiumMap3D Component ───
export const StadiumMap3D: React.FC<StadiumMap3DProps> = ({
  sections,
  onSelectSection,
}) => {
  // Narrow Zustand selectors to prevent unnecessary re-renders of the 3D scene
  const stadiumLevel = useBookingStore((s) => s.stadiumLevel);
  const setStadiumLevel = useBookingStore((s) => s.setStadiumLevel);
  const selectedStandId = useBookingStore((s) => s.selectedStandId);
  const selectedBlockId = useBookingStore((s) => s.selectedBlockId);
  const selectStand = useBookingStore((s) => s.selectStand);
  const selectBlock = useBookingStore((s) => s.selectBlock);
  const activeSeat = useBookingStore((s) => s.activeSeat);
  const flyToSeat = useBookingStore((s) => s.flyToSeat);
  const cameraMode = useBookingStore((s) => s.cameraMode);
  const setCameraMode = useBookingStore((s) => s.setCameraMode);
  const selectedSeats = useBookingStore((s) => s.selectedSeats);
  const toggleSeat = useBookingStore((s) => s.toggleSeat);
  const getSoldSeatKeys = useBookingStore((s) => s.getSoldSeatKeys);
  const isLiteMode = useBookingStore((s) => s.isLiteMode);
  const qualityTier = useBookingStore((s) => s.qualityTier);
  const seatViewFov = useSeatViewFov();
  const lightingMode = useBookingStore((s) => s.lightingMode);
  const setLightingMode = useBookingStore((s) => s.setLightingMode);

  const soldKeys = useMemo(() => getSoldSeatKeys(), [getSoldSeatKeys]);

  const [hoveredStandId, setHoveredStandId] = useState<string | null>(null);
  const [hoveredBlockId, setHoveredBlockId] = useState<string | null>(null);
  const [hoveredSeat, setHoveredSeat] = useState<StadiumSeatInstance | null>(null);
  const isDebugUrl = useMemo(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      return p.get('debug') === '1';
    }
    return false;
  }, []);

  const [showBeamAxes, setShowBeamAxes] = useState(() => isDebugUrl);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      if (p.get('debug') === '1') {
        setShowBeamAxes(true);
      }
    }
  }, []);
  const [customCamera, setCustomCamera] = useState<{
    pos: [number, number, number];
    lookAt: [number, number, number];
    fov: number;
    instant?: boolean;
  } | null>(null);

  // Filter state
  const [filterMaxPrice, setFilterMaxPrice] = useState<number | undefined>(undefined);
  const [filterCount, setFilterCount] = useState<number>(2);
  const [showFilterPopover, setShowFilterPopover] = useState(false);

  // Generate 16 stands, blocks, and seats
  const {
    stands,
    blocks,
    standsMap,
    blocksMap,
    lowerSeatsData,
    upperSeatsData,
  } = useMemo(() => {
    return buildStadiumDrillDownData(sections, soldKeys);
  }, [sections, soldKeys]);

  const allSeats = useMemo(() => {
    return [...lowerSeatsData, ...upperSeatsData];
  }, [lowerSeatsData, upperSeatsData]);

  // Hook for testing & console access
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__STADIUM_DRILL__ = {
        stands,
        blocks,
        allSeats,
        stadiumLevel,
        selectedStandId,
        selectedBlockId,
        selectStand,
        selectBlock,
        setStadiumLevel,
        setHoveredStandId,
        setHoveredBlockId,
        lightingMode,
        setLightingMode,
        setCustomCamera,
        showBeamAxes,
        setShowBeamAxes,
        toggleBeamAxes: () => setShowBeamAxes((prev) => !prev),
      };
    }
  }, [stands, blocks, allSeats, stadiumLevel, selectedStandId, selectedBlockId, lightingMode, showBeamAxes]);

  // Determine Camera Rig Position & Target according to 4 Drill Levels
  const { targetPos, targetLookAt, targetFov } = useMemo(() => {
    if (customCamera) {
      return {
        targetPos: customCamera.pos,
        targetLookAt: customCamera.lookAt,
        targetFov: customCamera.fov,
      };
    }

    if (stadiumLevel === 'seat' && activeSeat) {
      return {
        targetPos: activeSeat.cameraPosition,
        targetLookAt: activeSeat.cameraTarget,
        targetFov: seatViewFov,
      };
    }

    if (stadiumLevel === 'block' && selectedBlockId) {
      const blk = blocksMap.get(selectedBlockId);
      if (blk) {
        return {
          targetPos: blk.blockCameraPos,
          targetLookAt: blk.blockCameraTarget,
          targetFov: 38,
        };
      }
    }

    if (stadiumLevel === 'stand' && selectedStandId) {
      const st = standsMap.get(selectedStandId);
      if (st) {
        return {
          targetPos: st.cameraPos,
          targetLookAt: st.cameraTarget,
          targetFov: 42,
        };
      }
    }

    // Level 1: Overview Aerial 3/4 (~22.7 deg pitch below horizon, framing entire stadium & surroundings)
    return {
      targetPos: [76, 86, 176] as [number, number, number],
      targetLookAt: [0, 6, -4] as [number, number, number],
      targetFov: 46,
    };
  }, [stadiumLevel, activeSeat, selectedBlockId, selectedStandId, blocksMap, standsMap, customCamera]);

  // Seat Geometry LOD: Two-tone rounded-top backrest + lighter cushion with subtle gradient for detail, wedge for overview
  const seatDetailGeometry = useMemo(() => {
    const cushion = new THREE.BoxGeometry(0.40, 0.08, 0.34).toNonIndexed();
    cushion.translate(0, 0.04, 0.06);

    const backrest = new THREE.BoxGeometry(0.40, 0.32, 0.06).toNonIndexed();
    backrest.translate(0, 0.20, -0.10);

    const roundedTop = new THREE.CylinderGeometry(0.20, 0.20, 0.06, 10, 1, false, 0, Math.PI).toNonIndexed();
    roundedTop.rotateX(Math.PI / 2);
    roundedTop.rotateZ(-Math.PI / 2);
    roundedTop.scale(1.0, 0.45, 1.0);
    roundedTop.translate(0, 0.36, -0.10);

    const merged = mergeGeometries([cushion, backrest, roundedTop], false);
    merged.computeVertexNormals();

    // Two-tone vertex coloring: lighter cushion (1.14), darker backrest with subtle vertical gradient (0.78..0.94)
    const pos = merged.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const shade = pz > -0.05 ? 1.14 : 0.78 + Math.min(1, Math.max(0, py / 0.42)) * 0.16;
      cols[i * 3] = shade;
      cols[i * 3 + 1] = shade;
      cols[i * 3 + 2] = shade;
    }
    merged.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return merged;
  }, []);

  const seatOverviewGeometry = useMemo(() => {
    // 8-triangle solid wedge with clear gap between neighbors
    const w = 0.19, h = 0.34, d = 0.17;
    const positions = new Float32Array([
      // Top face (2 tris)
      -w, h, -d, w, h, -d, w, h, d,
      -w, h, -d, w, h, d, -w, h, d,
      // Front face (2 tris)
      -w, 0, d, w, 0, d, w, h, d,
      -w, 0, d, w, h, d, -w, h, d,
      // Left face (2 tris)
      -w, 0, -d, -w, 0, d, -w, h, d,
      -w, 0, -d, -w, h, d, -w, h, -d,
      // Right face (2 tris)
      w, 0, d, w, 0, -d, w, h, -d,
      w, 0, d, w, h, -d, w, h, d,
    ]);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const cols = new Float32Array((positions.length / 3) * 3).fill(1.0);
    geom.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geom.computeVertexNormals();
    return geom;
  }, []);

  const seatGeometry = stadiumLevel === 'overview' ? seatOverviewGeometry : seatDetailGeometry;

  // Raycasting on seats is only enabled in 'block' and 'seat' levels
  const isSeatInteractionActive = stadiumLevel === 'block' || stadiumLevel === 'seat';
  const lastSeatPointerMoveRef = useRef(0);

  const handlePointerMoveSeat = (e: ThreeEvent<PointerEvent>, tier: 'lower' | 'upper') => {
    if (!isSeatInteractionActive) return;
    const now = performance.now();
    if (now - lastSeatPointerMoveRef.current < 32) return; // ~30 Hz throttle
    lastSeatPointerMoveRef.current = now;
    e.stopPropagation();
    if (e.instanceId !== undefined) {
      const data = tier === 'lower' ? lowerSeatsData : upperSeatsData;
      if (e.instanceId < data.length) {
        const seat = data[e.instanceId];
        // Only hover if seat belongs to currently selected block
        if (stadiumLevel === 'block' && selectedBlockId && seat.blockId !== selectedBlockId) {
          return;
        }
        if (hoveredSeat?.instanceId !== seat.instanceId) {
          setHoveredSeat(seat);
        }
      }
    }
  };

  const handlePointerOutSeat = () => {
    setHoveredSeat(null);
  };

  const handleSeatClick = (e: ThreeEvent<MouseEvent>, tier: 'lower' | 'upper') => {
    if (!isSeatInteractionActive) return;
    e.stopPropagation();
    if (e.instanceId !== undefined) {
      const data = tier === 'lower' ? lowerSeatsData : upperSeatsData;
      if (e.instanceId < data.length) {
        const seat = data[e.instanceId];
        if (stadiumLevel === 'block' && selectedBlockId && seat.blockId !== selectedBlockId) {
          return;
        }
        const seatKey = `${seat.row}-${seat.number}`;
        if (soldKeys.includes(seatKey)) return;

        const phi = Math.atan2(seat.position[2], seat.position[0]);
        const eyePos: [number, number, number] = [
          seat.position[0] + 0.15 * Math.cos(phi),
          seat.position[1] + 1.20,
          seat.position[2] + 0.15 * Math.sin(phi),
        ];
        const targetLook: [number, number, number] = [0, 0.2, 0];

        flyToSeat({
          sectionId: seat.sectionId,
          sectionName: seat.sectionName,
          row: seat.row,
          number: seat.number,
          priceNPR: seat.priceNPR,
          tier: seat.tier,
          cameraPosition: eyePos,
          cameraTarget: targetLook,
          blockId: seat.blockId,
          blockLabel: seat.blockLabel,
          standId: seat.standId,
          standName: seat.standName,
        });

        if (onSelectSection) onSelectSection(seat.sectionId);
      }
    }
  };

  // Best Available action
  const handleBestAvailable = () => {
    const best = findBestAdjacentSeats(
      allSeats,
      soldKeys,
      selectedSeats,
      filterCount,
      filterMaxPrice
    );
    if (!best || best.length === 0) {
      alert('No seats matching filter criteria available. Try adjusting price or quantity.');
      return;
    }

    // Add all to cart
    best.forEach((seat) => {
      toggleSeat({
        sectionId: seat.sectionId,
        row: seat.row,
        number: seat.number,
        priceNPR: seat.priceNPR,
        tier: seat.tier,
        blockId: seat.blockId,
        blockLabel: seat.blockLabel,
        standId: seat.standId,
        standName: seat.standName,
      });
    });

    // Fly straight into the first seat
    const firstSeat = best[0];
    const phi = Math.atan2(firstSeat.position[2], firstSeat.position[0]);
    selectStand(firstSeat.standId);
    selectBlock(firstSeat.blockId);
    flyToSeat({
      sectionId: firstSeat.sectionId,
      sectionName: firstSeat.sectionName,
      row: firstSeat.row,
      number: firstSeat.number,
      priceNPR: firstSeat.priceNPR,
      tier: firstSeat.tier,
      cameraPosition: [
        firstSeat.position[0] + 0.15 * Math.cos(phi),
        firstSeat.position[1] + 1.20,
        firstSeat.position[2] + 0.15 * Math.sin(phi),
      ],
      cameraTarget: [0, 0.2, 0],
      blockId: firstSeat.blockId,
      blockLabel: firstSeat.blockLabel,
      standId: firstSeat.standId,
      standName: firstSeat.standName,
    });
  };

  // Current Stand and Block objects
  const currentStand = selectedStandId ? standsMap.get(selectedStandId) : null;
  const currentBlock = selectedBlockId ? blocksMap.get(selectedBlockId) : null;
  const hoveredStand = hoveredStandId ? standsMap.get(hoveredStandId) : null;
  const hoveredBlock = hoveredBlockId ? blocksMap.get(hoveredBlockId) : null;

  const isEvening = lightingMode === 'evening';
  const containerRef = useRef<HTMLDivElement>(null);
  const [hintVisible, setHintVisible] = useState(true);

  useEffect(() => {
    if (stadiumLevel !== 'seat') {
      setHintVisible(true);
      return;
    }
    setHintVisible(true);
    const timer = window.setTimeout(() => setHintVisible(false), 4000);
    return () => window.clearTimeout(timer);
  }, [stadiumLevel, activeSeat?.sectionId, activeSeat?.row, activeSeat?.number]);

  // In overview mode, camera has continuous breathing drift and clouds drift in day mode.
  // In stand, block, and static seat views, continuous loop goes idle once settled.
  const isContinuousAnimationActive = stadiumLevel === 'overview' && !customCamera;

  return (
    <div
      ref={containerRef}
      onPointerDown={() => {
        if (stadiumLevel === 'seat' && hintVisible) setHintVisible(false);
      }}
      className="w-full h-full relative select-none"
    >
      {/* Subtle vignette overlay to draw the eye to the pitch in evening mode */}
      {isEvening && (
        <div className="pointer-events-none absolute inset-0 z-20 shadow-[inset_0_0_120px_rgba(2,6,18,0.65)]" />
      )}
      <Canvas
        frameloop="demand"
        dpr={[1, 1.5]}
        camera={{ position: [76, 86, 176], fov: 46, near: 0.5, far: 6500 }}
        className={`w-full h-full ${stadiumLevel === 'seat' ? 'cursor-grab active:cursor-grabbing' : ''}`}
        gl={{
          antialias: false,
          alpha: false,
          powerPreference: 'high-performance',
        }}
        shadows="soft"
      >
        <SharedRendererConfig exposure={isEvening ? 1.05 : 1.0} />
        <SharedVenueEnvironment venue="stadium" intensity={isEvening ? 0.12 : 0.72} />
        {/* Demand rendering and tab visibility coordinator */}
        <StadiumDemandLoopCoordinator
          isContinuousAnimationActive={isContinuousAnimationActive}
          domElementRef={containerRef}
        />

        <color attach="background" args={[isEvening ? '#212738' : '#E4E0D8']} />
        <fog attach="fog" args={[isEvening ? '#212738' : '#E4E0D8', stadiumLevel === 'overview' ? 260 : 250, stadiumLevel === 'overview' ? 1050 : (isEvening ? 740 : 700)]} />

        {/* Automatic Resource Disposal on Unmount */}
        <StadiumSceneDisposer />

        {/* Photorealistic Night Stadium Bloom & Post-processing */}
        <StadiumPostProcessing isEvening={isEvening} isLiteMode={isLiteMode} />

        {/* Dynamic Stadium Lighting (Floodlights / Bright Daylight) */}
        <StadiumLighting isEvening={isEvening} isLiteMode={isLiteMode} isOverview={stadiumLevel === 'overview'} />

        {/* Overview OrbitControls: clamp pitch [10 deg, 50 deg] below horizon & clamp zoom */}
        {stadiumLevel === 'overview' && !customCamera && (
          <OrbitControls
            makeDefault
            target={[0, 6, -4]}
            enablePan={false}
            enableDamping
            dampingFactor={0.08}
            minPolarAngle={Math.PI * (40 / 180)}
            maxPolarAngle={Math.PI * (80 / 180)}
            minDistance={95}
            maxDistance={280}
          />
        )}

        {/* Camera Rig with smooth transitions between levels */}
        <StadiumCameraRig
          targetPos={targetPos}
          targetLookAt={targetLookAt}
          fov={targetFov}
          drillLevel={customCamera ? 'stand' : stadiumLevel}
          instant={customCamera?.instant}
          onArrival={() => {
            if (stadiumLevel === 'seat' && activeSeat && cameraMode === 'flying') {
              setCameraMode('seatview');
            }
          }}
        />

        {/* Head look-around when in seat view (High tier breathing) */}
        {stadiumLevel === 'seat' && activeSeat && (
          <SeatViewHeadControls
            enabled={cameraMode === 'seatview'}
            baseLookAt={activeSeat.cameraTarget}
            seatPos={activeSeat.cameraPosition}
            seatKey={`${activeSeat.sectionId}-${activeSeat.row}-${activeSeat.number}`}
            enableBreathing={qualityTier === 'high'}
          />
        )}

        {/* Shared Post-Processing (SMAA, N8AO on High, Bloom, DOF on High, Vignette, Grain) */}
        <SharedPostProcessing
          qualityTier={qualityTier}
          enableDof={stadiumLevel === 'seat'}
          focusDistance={0.04}
          focalLength={0.018}
          bokehScale={0.75}
          bloomThreshold={isEvening ? 0.96 : 1.06}
          bloomIntensity={isEvening ? 0.42 : 0.22}
        />

        {/* 0. Sky & Panorama Backdrop */}
        <ProceduralSkyAndTerrain isEvening={isEvening} isLiteMode={isLiteMode} isOverview={stadiumLevel === 'overview'} />

        {/* 1. Field & Pitch */}
        <ProceduralCricketField isEvening={isEvening} isOverview={stadiumLevel === 'overview'} />

        {/* 1a. Instanced City Blocks, Varied Trees, Cars & Night Street Pools */}
        <StadiumSurroundings isEvening={isEvening} isLiteMode={isLiteMode} isOverview={stadiumLevel === 'overview'} />

        {/* 1b. Boundary Sponsor Boards */}
        <ProceduralSponsorBoards isLiteMode={isLiteMode} isEvening={isEvening} />

        {/* 2. Stepped Concrete Bowl */}
        <ProceduralStadiumBowl isEvening={isEvening} />
        <StadiumExteriorFacade isEvening={isEvening} isLiteMode={isLiteMode} />

        {/* 3. Details: Canopy, Pavilion, 6 Floodlights, Scoreboard */}
        <ProceduralStadiumDetails
          isEvening={isEvening}
          stadiumLevel={stadiumLevel}
          showBeamAxes={showBeamAxes}
          isLiteMode={isLiteMode}
        />

        {/* 4. Light Dark Crowd Silhouettes on Nearest Tiers Only (skipped in Overview & Lite mode) */}
        {!isLiteMode && stadiumLevel !== 'overview' && (
          <CrowdSpectators seatsData={lowerSeatsData} soldKeys={soldKeys} isOverview={false} />
        )}

        {/* LEVEL 1: Stand Hit Volumes (only active in 'overview' level) */}
        {stadiumLevel === 'overview' && (
          <StandHitVolumes
            stands={stands}
            hoveredStandId={hoveredStandId}
            onHoverStand={setHoveredStandId}
            onSelectStand={(standId) => {
              selectStand(standId);
            }}
          />
        )}

        {/* LEVEL 2: Block Hit Volumes & Badges (only active in 'stand' level) */}
        {stadiumLevel === 'stand' && (
          <BlockHitVolumes
            blocks={blocks}
            selectedStandId={selectedStandId}
            hoveredBlockId={hoveredBlockId}
            onHoverBlock={setHoveredBlockId}
            onSelectBlock={(blockId) => {
              selectBlock(blockId);
            }}
          />
        )}

        {/* LEVEL 3: Block Row Labels (only active in 'block' level) */}
        {stadiumLevel === 'block' && currentBlock && (
          <BlockRowLabels currentBlock={currentBlock} seats={allSeats} />
        )}

        {/* Lower Tier Seats InstancedMesh */}
        <StadiumSeatsMesh
          tier="lower"
          seatsData={lowerSeatsData}
          seatGeometry={seatGeometry}
          hoveredSeat={hoveredSeat}
          selectedSeats={selectedSeats}
          soldKeys={soldKeys}
          activeSeat={activeSeat}
          isEvening={isEvening}
          isInteractive={isSeatInteractionActive}
          onPointerMove={handlePointerMoveSeat}
          onPointerOut={handlePointerOutSeat}
          onClick={handleSeatClick}
        />

        {/* Selected & Hovered Seat White Outlines + Soft White-Amber Emissive Glow */}
        {(() => {
          const selectedKeys = new Set(selectedSeats.map((s) => `${s.row}-${s.number}`));
          const selList = allSeats.filter(
            (s) =>
              (activeSeat && activeSeat.row === s.row && activeSeat.number === s.number) ||
              selectedKeys.has(`${s.row}-${s.number}`)
          );
          return (
            <>
              {selList.map((s) => {
                const yaw = Math.atan2(-s.position[0], -s.position[2]);
                return (
                  <group key={`sel-outline-${s.row}-${s.number}`} position={s.position} rotation={[0, yaw, 0]}>
                    <mesh geometry={seatGeometry} scale={[1.11, 1.11, 1.11]}>
                      <meshBasicMaterial color="#ffffff" side={THREE.BackSide} />
                    </mesh>
                    <mesh geometry={seatGeometry} scale={[1.06, 1.06, 1.06]}>
                      <meshStandardMaterial
                        color="#F5B335"
                        emissive="#F5B335"
                        emissiveIntensity={0.26}
                        roughness={0.34}
                        metalness={0.04}
                      />
                    </mesh>
                  </group>
                );
              })}
              {hoveredSeat && !selList.some((s) => s.row === hoveredSeat.row && s.number === hoveredSeat.number) && (
                <mesh
                  geometry={seatGeometry}
                  position={hoveredSeat.position}
                  rotation={[0, Math.atan2(-hoveredSeat.position[0], -hoveredSeat.position[2]), 0]}
                  scale={[1.06, 1.06, 1.06]}
                >
                  <meshBasicMaterial color="#ffffff" side={THREE.BackSide} transparent opacity={0.85} />
                </mesh>
              )}
            </>
          );
        })()}

        {/* Upper Tier Seats InstancedMesh */}
        <StadiumSeatsMesh
          tier="upper"
          seatsData={upperSeatsData}
          seatGeometry={seatGeometry}
          hoveredSeat={hoveredSeat}
          selectedSeats={selectedSeats}
          soldKeys={soldKeys}
          activeSeat={activeSeat}
          isEvening={isEvening}
          isInteractive={isSeatInteractionActive}
          onPointerMove={handlePointerMoveSeat}
          onPointerOut={handlePointerOutSeat}
          onClick={handleSeatClick}
        />
      </Canvas>

      {/* Seat View Look-Around Guidance Hint (fades after 4s or first drag, no cyan dot) */}
      {stadiumLevel === 'seat' && activeSeat && hintVisible && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-opacity duration-300">
          <div className="px-3.5 py-1.5 rounded-full flex items-center gap-2 text-[11px] text-[#EDEDED]/85 bg-[#111113]/85 backdrop-blur-md border border-white/10">
            <span>Drag to look around · Double-click to re-center</span>
          </div>
        </div>
      )}

      {/* ─── BREADCRUMB & TOP CONTROLS (Hidden in Seat View) ─── */}
      {stadiumLevel !== 'seat' && (
        <div className="absolute top-3.5 left-[54px] sm:left-[156px] right-3 sm:right-4 z-30 pointer-events-none flex items-center justify-between gap-2">
          {/* Compact Breadcrumb Pill (no duplicate back arrow) */}
          <nav
            aria-label="Breadcrumb"
            className="pointer-events-auto bg-[#111113]/90 backdrop-blur-md px-3 py-1.5 rounded-full flex items-center gap-1.5 text-xs text-[#EDEDED] border border-white/[0.08] shrink overflow-x-auto no-scrollbar whitespace-nowrap max-w-[56%] sm:max-w-none"
          >
            <button
              type="button"
              onClick={() => {
                selectStand(null);
                setStadiumLevel('overview');
              }}
              className={`transition-colors hover:text-[#EDEDED] cursor-pointer ${stadiumLevel === 'overview' ? 'text-[#EDEDED] font-medium' : 'text-[#8A8A90]'
                }`}
            >
              Stadium
            </button>

            {currentStand && (
              <>
                <ChevronRight className="w-3 h-3 text-white/25 shrink-0" />
                <button
                  type="button"
                  onClick={() => {
                    selectBlock(null);
                    setStadiumLevel('stand');
                  }}
                  title={currentStand.nameEn}
                  className={`transition-colors hover:text-[#EDEDED] whitespace-nowrap cursor-pointer ${stadiumLevel === 'stand' ? 'text-[#EDEDED] font-medium' : 'text-[#8A8A90]'
                    }`}
                >
                  {currentStand.nameEn}
                </button>
              </>
            )}

            {currentBlock && (
              <>
                <ChevronRight className="w-3 h-3 text-white/25 shrink-0" />
                <button
                  type="button"
                  onClick={() => setStadiumLevel('block')}
                  className={`transition-colors hover:text-[#EDEDED] cursor-pointer ${stadiumLevel === 'block' ? 'text-[#EDEDED] font-medium' : 'text-[#8A8A90]'
                    }`}
                >
                  Block {currentBlock.label}
                </button>
              </>
            )}
          </nav>

          {/* Right Toolbar */}
          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleBestAvailable}
              className="px-3 py-1.5 rounded-full bg-[#F5B335] hover:bg-[#f7be52] text-[#0A0A0B] text-xs font-medium transition-colors duration-150 cursor-pointer"
              title="Automatically pick best available seats"
            >
              <span className="hidden sm:inline">Best available</span>
              <span className="sm:hidden">Best</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowFilterPopover(!showFilterPopover)}
                className={`p-1.5 rounded-full border backdrop-blur-md transition-colors duration-150 flex items-center justify-center cursor-pointer ${filterMaxPrice
                  ? 'bg-[#F5B335] text-[#0A0A0B] border-[#F5B335]'
                  : 'bg-[#111113]/90 hover:bg-[#17171A] text-[#8A8A90] hover:text-[#EDEDED] border-white/[0.08]'
                  }`}
                title="Price & Quantity Filter"
                aria-label="Filter seats"
              >
                <Filter className="w-3.5 h-3.5" />
              </button>

              {showFilterPopover && (
                <Panel
                  raised
                  className="absolute right-0 top-10 w-60 p-3.5 text-xs text-[#EDEDED] z-50 animate-fadeIn"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="font-medium mb-3 flex items-center justify-between">
                    <span>Filter seats</span>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterMaxPrice(undefined);
                        setFilterCount(2);
                      }}
                      className="text-[11px] text-[#8A8A90] hover:text-[#EDEDED] cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>

                  <div className="mb-3">
                    <label className="text-[11px] text-[#8A8A90] block mb-1.5">Quantity</label>
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((cnt) => (
                        <button
                          type="button"
                          key={cnt}
                          onClick={() => setFilterCount(cnt)}
                          className={`py-1 rounded-[8px] text-xs tabular-nums border transition-colors cursor-pointer ${filterCount === cnt
                            ? 'bg-[#F5B335] border-[#F5B335] text-[#0A0A0B] font-medium'
                            : 'bg-[#111113] border-white/[0.08] text-[#8A8A90] hover:text-[#EDEDED]'
                            }`}
                        >
                          {cnt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] text-[#8A8A90] block mb-1.5">Max price</label>
                    <div className="space-y-1">
                      {[
                        { label: 'All prices', val: undefined },
                        { label: 'Under NPR 700', val: 700 },
                        { label: 'Under NPR 1,200', val: 1200 },
                        { label: 'Under NPR 1,500', val: 1500 },
                      ].map((opt) => (
                        <button
                          type="button"
                          key={opt.label}
                          onClick={() => {
                            setFilterMaxPrice(opt.val);
                            setShowFilterPopover(false);
                          }}
                          className={`w-full py-1.5 px-2.5 rounded-[8px] text-left text-xs flex items-center justify-between border transition-colors cursor-pointer ${filterMaxPrice === opt.val
                            ? 'bg-[#111113] border-[#F5B335]/60 text-[#EDEDED]'
                            : 'bg-[#111113] border-white/[0.08] text-[#8A8A90] hover:text-[#EDEDED]'
                            }`}
                        >
                          <span>{opt.label}</span>
                          {filterMaxPrice === opt.val && <Check className="w-3.5 h-3.5 text-[#F5B335]" />}
                        </button>
                      ))}
                    </div>
                  </div>
                </Panel>
              )}
            </div>

            {isDebugUrl && (
              <button
                type="button"
                onClick={() => setShowBeamAxes(!showBeamAxes)}
                className={`px-2.5 py-1 rounded-full border text-[11px] transition-colors cursor-pointer ${showBeamAxes
                  ? 'bg-[#F5B335] text-[#0A0A0B] border-[#F5B335]'
                  : 'bg-[#111113]/90 text-[#8A8A90] border-white/[0.08]'
                  }`}
              >
                Beams
              </button>
            )}

            <button
              type="button"
              onClick={() => setLightingMode(isEvening ? 'day' : 'evening')}
              className="p-1.5 rounded-full bg-[#111113]/90 hover:bg-[#17171A] backdrop-blur-md border border-white/[0.08] text-[#8A8A90] hover:text-[#EDEDED] transition-colors duration-150 flex items-center justify-center cursor-pointer"
              title="Toggle Day / Evening Lighting"
              aria-label="Toggle Lighting"
            >
              {isEvening ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* ─── SINGLE-LINE HOVER TOOLTIPS ─── */}
      {stadiumLevel === 'overview' && hoveredStand && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <Tooltip
            label={`${hoveredStand.nameEn} · ${hoveredStand.tierType.toUpperCase()}`}
            price={`from NPR ${hoveredStand.priceNPR.toLocaleString('en-US')}`}
          />
        </div>
      )}

      {stadiumLevel === 'stand' && hoveredBlock && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <Tooltip
            label={`Block ${hoveredBlock.label} · Rows ${hoveredBlock.rowStart}-${hoveredBlock.rowEnd}`}
            price={`NPR ${hoveredBlock.priceNPR}`}
          />
        </div>
      )}

      {stadiumLevel === 'block' && hoveredSeat && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <Tooltip
            label={`Block ${hoveredSeat.blockLabel} · Row ${hoveredSeat.row} · Seat ${hoveredSeat.number}`}
            price={`NPR ${hoveredSeat.priceNPR}`}
          />
        </div>
      )}

      {stadiumLevel === 'block' && currentBlock && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 pointer-events-none text-center">
          <Pill className="text-[11px] text-[#8A8A90]">
            Click any seat to preview the pitch view
          </Pill>
        </div>
      )}
    </div>
  );
};
