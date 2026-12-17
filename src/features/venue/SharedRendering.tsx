import React, { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import {
  EffectComposer,
  SMAA,
  N8AO,
  Bloom,
  DepthOfField,
  Vignette,
  Noise,
} from '@react-three/postprocessing';
import { BlendFunction } from 'postprocessing';
import * as THREE from 'three';

export type QualityTier = 'high' | 'medium';

/**
 * Returns 50 deg FOV on desktop/landscape and 60 deg on portrait phones.
 */
export function useSeatViewFov(): number {
  const [fov, setFov] = useState<number>(() => {
    if (typeof window === 'undefined') return 50;
    return window.innerWidth < 768 && window.innerHeight > window.innerWidth ? 60 : 50;
  });

  useEffect(() => {
    const update = () => {
      const next = window.innerWidth < 768 && window.innerHeight > window.innerWidth ? 60 : 50;
      setFov((prev) => (prev === next ? prev : next));
    };
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return fov;
}

/**
 * Configures sRGB output color space, AgX tone mapping (or ACESFilmic fallback),
 * and scene-specific exposure.
 */
export const SharedRendererConfig: React.FC<{ exposure?: number }> = ({ exposure = 1.0 }) => {
  const { gl } = useThree();

  useEffect(() => {
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.toneMapping =
      (THREE as unknown as { AgXToneMapping?: THREE.ToneMapping }).AgXToneMapping ??
      THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = exposure;
  }, [gl, exposure]);

  return null;
};

/**
 * Loads a 1k Poly Haven CC0 HDRI through PMREM (<Environment>) for reflections and IBL.
 */
export const SharedVenueEnvironment: React.FC<{
  venue: 'cinema' | 'stadium';
  intensity?: number;
}> = ({ venue, intensity }) => {
  const hdrFile = venue === 'cinema' ? '/env/cinema-dim.hdr' : '/env/stadium-day.hdr';
  const envIntensity = intensity ?? (venue === 'cinema' ? 0.22 : 0.72);

  return (
    <Environment
      files={hdrFile}
      environmentIntensity={envIntensity}
      frames={1}
    />
  );
};

/**
 * Single shared post-processing composer:
 * - SMAA antialiasing
 * - N8AO (High tier only)
 * - Selective Bloom (high threshold so non-emissive surfaces don't glow)
 * - Subtle DepthOfField (High tier only, focused on screen/pitch)
 * - Subtle Vignette + Film Grain (Noise)
 */
export const SharedPostProcessing: React.FC<{
  qualityTier: QualityTier;
  enableDof?: boolean;
  focusDistance?: number;
  focalLength?: number;
  bokehScale?: number;
  bloomThreshold?: number;
  bloomIntensity?: number;
}> = ({
  qualityTier,
  enableDof = true,
  focusDistance = 0.035,
  focalLength = 0.02,
  bokehScale = 0.85,
  bloomThreshold = 0.96,
  bloomIntensity = 0.35,
}) => {
  const isHigh = qualityTier === 'high';

  return (
    <EffectComposer multisampling={0}>
      <SMAA />
      {isHigh ? (
        <N8AO aoRadius={0.65} intensity={1.15} distanceFalloff={0.8} halfRes />
      ) : (
        <></>
      )}
      <Bloom
        mipmapBlur
        luminanceThreshold={bloomThreshold}
        luminanceSmoothing={0.25}
        intensity={bloomIntensity}
      />
      {isHigh && enableDof ? (
        <DepthOfField
          focusDistance={focusDistance}
          focalLength={focalLength}
          bokehScale={bokehScale}
        />
      ) : (
        <></>
      )}
      <Vignette offset={0.28} darkness={0.30} blendFunction={BlendFunction.NORMAL} />
      <Noise opacity={0.02} blendFunction={BlendFunction.SOFT_LIGHT} />
    </EffectComposer>
  );
};
