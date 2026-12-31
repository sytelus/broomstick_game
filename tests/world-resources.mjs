import assert from 'node:assert/strict';
import * as THREE from 'three';
import { disposeWorld } from '../src/world-resources.js';

// A custom onBeforeCompile sampler is not a built-in material map. Evicting a
// world must release it exactly once, but not while a cached neighbor uses it.
const texture = new THREE.Texture();
let disposals = 0;
texture.addEventListener('dispose', () => disposals++);
const world = () => {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  material.userData.ownedTextures = [texture, texture];
  group.add(new THREE.Mesh(new THREE.BoxGeometry(), material));
  return { group };
};
const first = world(), retained = world();
disposeWorld(first, [retained]);
assert.equal(disposals, 0, 'A retained world still owns the custom sampler');
disposeWorld(retained, []);
assert.equal(disposals, 1, 'The final eviction releases the sampler once');
console.log('PASS custom shader textures survive shared-world eviction and release once');
