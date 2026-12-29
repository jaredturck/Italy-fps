import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { disposeModel } from './modelResources'
import { createViewModelPose, PROP_SCALE } from './viewModelPose'
import { createViewModelMotion } from './viewModelMotion'
import { createFlashTexture, createMuzzleFlash } from './muzzleFlash'
import { reloadPose } from './reloadPose'
import { createPlayerBody } from './playerBody'

export function createViewModel(urls, fov) {
  // Render in camera space so the prop stays visible near walls and floors.
  const scene = new THREE.Scene()
  const bodyScene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.03, 10)
  const pivot = new THREE.Group()
  const awpPivot = new THREE.Group()
  awpPivot.visible = false
  scene.add(pivot, awpPivot)
  scene.add(new THREE.HemisphereLight(0xfff2e1, 0xb8c8d9, 2.3))
  const key = new THREE.DirectionalLight(0xffe4c4, 3)
  key.position.set(-2, 4, 3)
  scene.add(key)
  const fill = new THREE.DirectionalLight(0xbddaff, 1.4)
  fill.position.set(2, 1, -2)
  scene.add(fill)
  bodyScene.add(new THREE.HemisphereLight(0xfff2e1, 0xb8c8d9, 2.3))
  bodyScene.add(key.clone(), fill.clone())

  const pose = createViewModelPose()
  const body = createPlayerBody(bodyScene, urls.body)
  const awpMotion = createViewModelMotion()
  const flashTexture = createFlashTexture()
  const flashes = {}
  const magazines = {}
  let aspect = 1
  let model
  const models = []
  let disposed = false

  function loadProp(url, parent, scale, yaw, onLoaded) {
    new GLTFLoader().loadAsync(url).then((gltf) => {
      if (disposed) {
        disposeModel(gltf.scene)
        return
      }
      const prop = gltf.scene
      prop.scale.setScalar(scale)
      prop.rotation.y = yaw
      prop.traverse((object) => {
        if (!object.isMesh) return
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          if (material.isMeshStandardMaterial) material.metalness = Math.min(material.metalness, 0.45)
        }
      })
      models.push(prop)
      parent.add(prop)
      onLoaded?.(prop)
    }).catch((error) => {
      if (!disposed) console.warn('The first-person prop could not be loaded.', error)
    })
  }
  function attachFlash(weapon, prop, position, size, duration) {
    const flash = createMuzzleFlash(flashTexture, position, size, duration)
    prop.add(flash.group)
    flashes[weapon] = flash
  }
  loadProp(urls.rifle, pivot, PROP_SCALE, -1.55, (prop) => {
    model = prop
    magazines.rifle = prop.getObjectByName('MagazineVisual')
    attachFlash('rifle', prop, [-1.76, 0.25, 0], 0.72, 0.075)
  })
  loadProp(urls.awp, awpPivot, 0.43, -1.50, (prop) => {
    magazines.awp = prop.getObjectByName('MagazineVisual')
    attachFlash('awp', prop, [-2.17, 0.205, 0], 0.95, 0.11)
  })

  function resize(nextAspect) {
    aspect = nextAspect
    camera.aspect = aspect
    camera.updateProjectionMatrix()
  }

  function update(distance, grounded, delta, player, recoil, reloadProgress = null, pitch = 0) {
    const frame = pose.update(distance, grounded, delta, player.aiming, aspect)
    const reload = reloadPose(reloadProgress)
    body.update({ pitch, aim: frame.aim, weapon: player.weapon, scoped: player.scopeLevel > 0, reloadTravel: reload.travel, recoil: recoil.pitch, distance, grounded, delta })
    const rifleDip = player.weapon === 'rifle' ? reload.dip : 0
    const awpDip = player.weapon === 'awp' ? reload.dip : 0
    pivot.position.set(frame.x, frame.y + recoil.pitch * 0.18 - rifleDip * 0.08, frame.z + recoil.pitch * 0.7)
    pivot.rotation.set(frame.pitch + recoil.pitch * 1.15, recoil.yaw * 0.9, frame.roll - rifleDip * 0.16)
    if (model) model.rotation.y = frame.modelYaw
    pivot.visible = player.weapon === 'rifle'
    awpPivot.visible = player.weapon === 'awp' && player.scopeLevel === 0
    const bob = awpMotion.update(distance, grounded, delta)
    awpPivot.position.set(Math.min(0.38, aspect * 0.30) + bob.x, -0.43 + bob.y + recoil.pitch * 0.18 - awpDip * 0.08, -0.84 + recoil.pitch * 0.7)
    awpPivot.rotation.set(-0.025 + recoil.pitch * 1.15, recoil.yaw * 0.9, bob.roll - awpDip * 0.16)
    for (const [weapon, magazine] of Object.entries(magazines)) {
      if (!magazine) continue
      const travel = player.weapon === weapon ? reload.travel : 0
      magazine.position.set(0, -3.5 * travel, 0.25 * travel)
    }
    for (const flash of Object.values(flashes)) flash.update(delta)
  }

  return {
    scene, bodyScene, camera, resize, update,
    fire(weapon) { flashes[weapon]?.fire() },
    clearFlashes() { for (const flash of Object.values(flashes)) flash.reset() },
    dispose() {
      disposed = true
      body.dispose()
      for (const flash of Object.values(flashes)) flash.dispose()
      flashTexture.dispose()
      for (const prop of models) disposeModel(prop)
    },
  }
}
