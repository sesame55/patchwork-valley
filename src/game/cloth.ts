import type { Vec2 } from '../level/types';

/**
 * Controlled cloth deformation. One shape (root, end, sag) defines the cloth:
 * the rendered mesh and the walkable surface both read from these functions,
 * so what you see is exactly what you can stand on.
 *
 * Curve: P(u) = lerp(root, end, u) - (0, 4 · sag · u · (1 - u)),  u ∈ [0, 1]
 * The curve is the top face of the cloth.
 */
export interface ClothShape {
  root: Vec2;
  end: Vec2;
  sag: number;
}

export type Anchor = 'hang' | 'upper' | 'lower';

/** Tension at or above which the bridge holds the player. */
export const STIFF = 0.6;

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function pointAt(s: ClothShape, u: number): Vec2 {
  return {
    x: lerp(s.root.x, s.end.x, u),
    y: lerp(s.root.y, s.end.y, u) - 4 * s.sag * u * (1 - u),
  };
}

/** Unit tangent along increasing u. */
export function tangentAt(s: ClothShape, u: number): Vec2 {
  const dx = s.end.x - s.root.x;
  const dy = s.end.y - s.root.y - 4 * s.sag * (1 - 2 * u);
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

/** Height of the cloth's top face at world X, or null if the cloth does not cover X. */
export function heightAtX(s: ClothShape, x: number): number | null {
  const dx = s.end.x - s.root.x;
  if (Math.abs(dx) < 0.3) return null;
  const u = (x - s.root.x) / dx;
  if (u < 0 || u > 1) return null;
  return pointAt(s, u).y;
}

/** How far the middle of the cloth droops for a given anchor and tension. */
export function targetSag(anchor: Anchor, tension: number): number {
  if (anchor === 'hang') return 0.08;
  if (anchor === 'lower') return lerp(0.26, 0.04, tension);
  return tension < STIFF
    ? lerp(1.25, 0.8, tension / STIFF)
    : lerp(0.34, 0.07, (tension - STIFF) / (1 - STIFF));
}

/** Slope dy/dx of the cloth's top face at world X (0 outside the cloth). */
export function slopeAtX(s: ClothShape, x: number): number {
  const dx = s.end.x - s.root.x;
  if (Math.abs(dx) < 0.3) return 0;
  const u = clamp((x - s.root.x) / dx, 0, 1);
  return (s.end.y - s.root.y - 4 * s.sag * (1 - 2 * u)) / dx;
}
