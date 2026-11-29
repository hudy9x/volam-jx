export type CrowdFxMode = 'auto' | 'full' | 'minimal';

export const CROWD_LOD_MEDIUM = 15;
export const CROWD_LOD_HEAVY = 25;

export interface CrowdLodState {
  level: 0 | 1 | 2;
  maxOtherFlyingFx: number;
  maxOtherOneShotFx: number;
  skipFarOtherOneShot: boolean;
  hideOtherDecor: boolean;
  hideOtherShadow: boolean;
  hideOtherMantle: boolean;
  hideOtherFxAll: boolean;
}

const FULL_LOD: CrowdLodState = {
  level: 0,
  maxOtherFlyingFx: 90,
  maxOtherOneShotFx: 70,
  skipFarOtherOneShot: false,
  hideOtherDecor: false,
  hideOtherShadow: false,
  hideOtherMantle: false,
  hideOtherFxAll: false,
};

const MEDIUM_LOD: CrowdLodState = {
  level: 1,
  maxOtherFlyingFx: 32,
  maxOtherOneShotFx: 20,
  skipFarOtherOneShot: true,
  hideOtherDecor: true,
  hideOtherShadow: true,
  hideOtherMantle: false,
  hideOtherFxAll: false,
};

const HEAVY_LOD: CrowdLodState = {
  level: 2,
  maxOtherFlyingFx: 24,
  maxOtherOneShotFx: 14,
  skipFarOtherOneShot: true,
  hideOtherDecor: true,
  hideOtherShadow: true,
  hideOtherMantle: true,
  hideOtherFxAll: false,
};

const MINIMAL_LOD: CrowdLodState = {
  level: 2,
  maxOtherFlyingFx: 0,
  maxOtherOneShotFx: 0,
  skipFarOtherOneShot: true,
  hideOtherDecor: true,
  hideOtherShadow: true,
  hideOtherMantle: true,
  hideOtherFxAll: true,
};

export function normalizeCrowdFxMode(v: unknown): CrowdFxMode {
  return v === 'full' || v === 'minimal' ? v : 'auto';
}

/** Resolve GPU crowd LOD state from user preference and visible actor count. */
export function resolveCrowdLod(mode: CrowdFxMode, inViewActors: number): CrowdLodState {
  if (mode === 'full') return FULL_LOD;
  if (mode === 'minimal') return MINIMAL_LOD;
  if (inViewActors > CROWD_LOD_HEAVY) return HEAVY_LOD;
  if (inViewActors > CROWD_LOD_MEDIUM) return MEDIUM_LOD;
  return FULL_LOD;
}
