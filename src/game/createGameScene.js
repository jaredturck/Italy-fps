import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createPlayerController } from './playerController'

function disposeModel(model) {
  const geometries = new Set()
  const materials = new Set()
  model.traverse((object) => {
    if (!object.isMesh) return
    geometries.add(object.geometry)
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
  })
  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) material.dispose()
}

export function createGameScene(canvas) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#dcebe9')
  const camera = new THREE.PerspectiveCamera(65, 1, 0.08, 350)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.AgXToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false

  scene.add(new THREE.HemisphereLight(0xfff1dc, 0xd2bda0, 1.4))
  const sun = new THREE.DirectionalLight(0xffe5bf, 3.0)
  sun.position.set(-35, 60, 25)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 1, far: 180 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0003
  sun.shadow.normalBias = 0.035
  scene.add(sun, sun.target)

  const player = createPlayerController(canvas, camera)
  let disposed = false
  let model
  const ready = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/italian-quarter.glb`).then((gltf) => {
    if (disposed) {
      disposeModel(gltf.scene)
      return
    }
    model = gltf.scene
    model.traverse((object) => {
      if (object.isMesh) {
        // Tiny paving bevels should receive building shadows without casting noisy ones.
        object.castShadow = !/Hand-laid limestone paving|Street foundation/.test(object.name)
        object.receiveShadow = true
      }
    })
    scene.add(model)
    renderer.shadowMap.needsUpdate = true
    player.setEnabled(true)
  })

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  let last = 0
  renderer.setAnimationLoop((time) => {
    const delta = last ? (time - last) / 1000 : 0
    last = time
    player.update(delta)
    renderer.render(scene, camera)
  })

  return {
    scene, camera, renderer, ready,
    dispose() {
      disposed = true
      observer.disconnect()
      player.dispose()
      renderer.setAnimationLoop(null)
      if (model) disposeModel(model)
      sun.shadow.map?.dispose()
      renderer.dispose()
    },
  }
}
