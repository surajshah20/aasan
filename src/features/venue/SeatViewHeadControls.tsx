import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface SeatViewHeadControlsProps {
  enabled: boolean;
  baseLookAt: [number, number, number];
  seatPos: [number, number, number];
  seatKey?: string;
  enableBreathing?: boolean;
}

const _seatEye = new THREE.Vector3();
const _seatCenter = new THREE.Vector3();
const _seatBaseDir = new THREE.Vector3();
const _seatRight = new THREE.Vector3();
const _seatFinalLook = new THREE.Vector3();
const _axisY = new THREE.Vector3(0, 1, 0);

// Phase 1 limits: yaw +/- 70 deg (~1.2217 rad), pitch -25 deg (-0.4363 rad) to +20 deg (+0.3491 rad)
const MAX_YAW_RAD = (70 * Math.PI) / 180;
const MIN_PITCH_RAD = (-25 * Math.PI) / 180;
const MAX_PITCH_RAD = (20 * Math.PI) / 180;

export const SeatViewHeadControls: React.FC<SeatViewHeadControlsProps> = ({
  enabled,
  baseLookAt,
  seatPos,
  seatKey,
  enableBreathing = true,
}) => {
  const { invalidate } = useThree();
  const yaw = useRef(0);
  const pitch = useRef(0);
  const targetYaw = useRef(0);
  const targetPitch = useRef(0);
  const isDragging = useRef(false);
  const previousMouse = useRef({ x: 0, y: 0 });
  const lastTapRef = useRef(0);
  const prefersReducedMotion = useRef(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      prefersReducedMotion.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
  }, []);

  const activeKey = seatKey || `${seatPos[0].toFixed(2)}-${seatPos[2].toFixed(2)}`;

  useEffect(() => {
    yaw.current = 0;
    pitch.current = 0;
    targetYaw.current = 0;
    targetPitch.current = 0;
    isDragging.current = false;
    invalidate();
  }, [activeKey, enabled, invalidate]);

  useEffect(() => {
    if (!enabled) return;

    const resetView = () => {
      targetYaw.current = 0;
      targetPitch.current = 0;
      invalidate();
    };

    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement)?.closest('button, a, input, select, textarea, [role="button"]')) return;
      const now = performance.now();
      if (e.pointerType === 'touch' && now - lastTapRef.current < 320) {
        resetView();
      }
      lastTapRef.current = now;
      isDragging.current = true;
      previousMouse.current = { x: e.clientX, y: e.clientY };
      invalidate();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging.current) return;
      const dx = e.clientX - previousMouse.current.x;
      const dy = e.clientY - previousMouse.current.y;
      previousMouse.current = { x: e.clientX, y: e.clientY };

      targetYaw.current = Math.max(-MAX_YAW_RAD, Math.min(MAX_YAW_RAD, targetYaw.current - dx * 0.0048));
      targetPitch.current = Math.max(MIN_PITCH_RAD, Math.min(MAX_PITCH_RAD, targetPitch.current - dy * 0.0040));
      invalidate();
    };

    const onPointerUp = () => {
      isDragging.current = false;
      invalidate();
    };

    const onDblClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest('button, a, input, select, textarea, [role="button"]')) return;
      resetView();
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('dblclick', onDblClick);

    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('dblclick', onDblClick);
    };
  }, [enabled, invalidate]);

  useFrame((state, delta) => {
    if (!enabled) return;

    const damp = prefersReducedMotion.current ? 1 : 1 - Math.exp(-10 * Math.min(delta, 0.05));
    yaw.current += (targetYaw.current - yaw.current) * damp;
    pitch.current += (targetPitch.current - pitch.current) * damp;

    const diff = Math.abs(targetYaw.current - yaw.current) + Math.abs(targetPitch.current - pitch.current);
    const shouldBreathe = enableBreathing && !prefersReducedMotion.current;
    if (diff > 0.0003 || isDragging.current || shouldBreathe) {
      state.invalidate();
    }

    const time = state.clock.getElapsedTime();
    const breathY = shouldBreathe ? Math.sin(time * 1.15) * 0.0025 : 0;
    const swayYaw = shouldBreathe ? Math.cos(time * 0.65) * 0.0012 : 0;

    _seatEye.set(seatPos[0], seatPos[1] + breathY, seatPos[2]);
    _seatCenter.set(baseLookAt[0], baseLookAt[1], baseLookAt[2]);

    _seatBaseDir.subVectors(_seatCenter, _seatEye).normalize();
    _seatBaseDir.applyAxisAngle(_axisY, yaw.current + swayYaw);

    _seatRight.crossVectors(_seatBaseDir, _axisY).normalize();
    _seatBaseDir.applyAxisAngle(_seatRight, pitch.current);

    _seatFinalLook.copy(_seatEye).addScaledVector(_seatBaseDir, 25);
    state.camera.position.copy(_seatEye);
    state.camera.up.set(0, 1, 0);
    state.camera.lookAt(_seatFinalLook);
  });

  return null;
};
