export function disposeModel(model, { disposeTextures = false } = {}) {
  const geometries = new Set()
  const materials = new Set()
  model.traverse((object) => {
    if (!object.isMesh) return
    geometries.add(object.geometry)
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
  })
  for (const geometry of geometries) geometry.dispose()
  if (disposeTextures) {
    const textures = new Set()
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value)
    }
    for (const texture of textures) texture.dispose()
  }
  for (const material of materials) material.dispose()
}
