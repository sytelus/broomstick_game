// Dispose evicted scenery while preserving resources used by another cached
// world. Reusable asset images remain in Three's loader cache for quick revisits.
function resources(group) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  group.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of [object.material].flat().filter(Boolean)) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      for (const uniform of Object.values(material.uniforms || {})) {
        if (uniform.value?.isTexture) textures.add(uniform.value);
      }
      // onBeforeCompile materials may own sampler textures that are not one of
      // Three's built-in map slots. Keep them in the same shared-resource pass.
      for (const texture of material.userData.ownedTextures || [])
        if (texture?.isTexture) textures.add(texture);
    }
  });
  return { geometries, materials, textures };
}

export function disposeWorld(world, retainedWorlds) {
  const owned = resources(world.group);
  for (const retained of retainedWorlds) {
    const shared = resources(retained.group);
    for (const kind of Object.keys(owned)) for (const item of shared[kind]) owned[kind].delete(item);
  }
  // Chapter hooks release offscreen render targets and other non-scene objects.
  world.dispose?.();
  // Instance transforms/colors have their own GPU buffers, separate from the
  // shared geometry. Three releases those only on the mesh's dispose event.
  world.group.traverse(object => { if (object.isInstancedMesh) object.dispose(); });
  for (const items of Object.values(owned)) for (const item of items) item.dispose();
  world.group.clear();
}
