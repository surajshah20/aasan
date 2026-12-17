export interface SightlineMetrics {
  distanceM: number;
  elevationM: number;
  angleDeg: number;
}

export const STADIUM_PITCH_CENTER: [number, number, number] = [0, 0.2, 0];
export const CINEMA_SCREEN_CENTER: [number, number, number] = [0, 3.6, -15.2];

/**
 * Computes real 3D sightline distance, elevation, and vertical viewing angle
 * from a seat's eye position to a target point (pitch center or screen center).
 */
export function computeSeatSightline(
  eyePos: [number, number, number],
  targetPos: [number, number, number]
): SightlineMetrics {
  const dx = targetPos[0] - eyePos[0];
  const dy = targetPos[1] - eyePos[1];
  const dz = targetPos[2] - eyePos[2];
  const horiz = Math.hypot(dx, dz);
  const dist = Math.hypot(horiz, dy);
  const angle = Math.atan2(dy, Math.max(0.01, horiz)) * (180 / Math.PI);

  return {
    distanceM: Math.round(dist * 10) / 10,
    elevationM: Math.round(eyePos[1] * 10) / 10,
    angleDeg: Math.round(angle * 10) / 10,
  };
}
