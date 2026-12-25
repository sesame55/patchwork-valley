import * as THREE from 'three';
import type { Look } from './look';

/**
 * Warm key light from the upper left, cool fill: soft handmade-diorama lighting.
 * Ground bounce warm beige (was a dusky purple #937182) so the shadows read warm, not mauve.
 */
export function addLights(scene: THREE.Scene, look?: Look): void {
  scene.add(new THREE.HemisphereLight(...(look?.sky ?? (['#c9d4ff', '#b89a7e', 1.55] as const))));
  const key = new THREE.DirectionalLight(look?.key.color ?? '#ffe6bf', look?.key.power ?? 2.4);
  key.position.set(...(look?.key.at ?? ([-5, 9, 7] as const)));
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  sc.left = -8;
  sc.right = 8;
  sc.top = 6;
  sc.bottom = -3;
  sc.near = 1;
  sc.far = 30;
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const rim = new THREE.DirectionalLight(...(look?.rim ?? (['#8fb0ff', 0.6] as const)));
  rim.position.set(6, 4, -5);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(...(look?.fill ?? (['#ffecd8', 0.85] as const)));
  fill.position.set(2, 1, 7);
  scene.add(fill);
}
