import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createPlayerController } from './playerController'
import { createViewModel } from './createViewModel'
import { disposeModel } from './modelResources'
import { BASE_FOV, scopeFov } from './weaponState'
import { createRecoilMotion } from './recoilMotion'
import { createAmmoState } from './ammoState'
import { createImpactDecals } from './impactDecals'
import { createNavigation } from './navigation'
import { createNpcManager } from './npcManager'
import { createHealth } from './health'
import navmesh from '../data/navmesh.json'
import layout from '../data/map-layout.json'

export function createGameScene(canvas, { onPauseChange, onWeaponChange, onScopedShot, onAmmoChange, onHealthChange, onHit } = {}) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#dcebe9')
  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.08, 350)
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

  let paused = false
  let mapLoaded = false
  let selectedWeapon = 'rifle'
  const recoil = createRecoilMotion()
  const ammo = createAmmoState()
  const health = createHealth()
  const navigation = createNavigation(navmesh, layout)
  let npcs
  const impacts = createImpactDecals(scene)
  const player = createPlayerController(canvas, camera, pause, weaponChanged, fire, beginReload, () => !ammo.reloading)
  const viewModel = createViewModel({
    body: `${import.meta.env.BASE_URL}models/characters/player.glb`,
    rifle: `${import.meta.env.BASE_URL}models/vesper-72.glb`,
    awp: `${import.meta.env.BASE_URL}models/alpine-90.glb`,
  }, BASE_FOV)
  let disposed = false
  let model
  function notifyAmmo() { onAmmoChange?.(ammo.snapshot(selectedWeapon)) }
  function weaponChanged(state) {
    if (state.weapon !== selectedWeapon) {
      ammo.cancelReload()
      selectedWeapon = state.weapon
      notifyAmmo()
      if (ammo.snapshot(selectedWeapon).rounds === 0) beginReload()
    }
    onWeaponChange?.(state)
  }
  function beginReload() {
    if (!ammo.startReload(selectedWeapon)) return
    player.resetAim()
    notifyAmmo()
  }
  function fire({ weapon, aimed }) {
    if (!ammo.fire(weapon)) return
    const surface = impacts.trace(camera)
    const hit = npcs?.hitTest(camera, surface?.distance ?? camera.far)
    if (hit) {
      if (npcs.applyHit(hit)) onHit?.({ eliminated: !hit.npc.health.alive })
    } else impacts.mark(camera, surface)
    const settle = recoil.fire(weapon, aimed)
    player.addAimOffset(settle.pitch, settle.yaw)
    if (weapon === 'awp' && aimed) onScopedShot?.()
    else viewModel.fire(weapon)
    notifyAmmo()
    if (ammo.snapshot(weapon).rounds === 0) beginReload()
  }

  function pause() {
    if (paused || disposed || !health.alive) return
    paused = true
    player.setEnabled(false)
    recoil.reset()
    player.setRecoilOffset(0, 0)
    viewModel.clearFlashes()
    onPauseChange?.(true)
  }

  function resume() {
    if (!paused || disposed || !health.alive) return
    paused = false
    player.setEnabled(mapLoaded)
    onPauseChange?.(false)
    if (mapLoaded) player.capturePointer(true)
  }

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
    impacts.setMap(model)
    npcs = createNpcManager(scene, navigation, `${import.meta.env.BASE_URL}models/characters/`)
    renderer.shadowMap.needsUpdate = true
    mapLoaded = true
    player.setEnabled(!paused)
  })

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    viewModel.resize(camera.aspect)
    renderer.setSize(width, height, false)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  let last = 0
  let zoom = 1
  renderer.setAnimationLoop((time) => {
    const delta = last ? (time - last) / 1000 : 0
    last = time
    const distance = player.update(delta)
    const dt = Math.max(0, Math.min(delta, 0.1))
    if (!paused && health.alive) npcs?.update(dt, player.state)
    if (!paused && ammo.update(dt)) notifyAmmo()
    zoom += (player.zoom - zoom) * (1 - Math.exp(-18 * dt))
    if (Math.abs(player.zoom - zoom) < 0.0001) zoom = player.zoom
    const fov = scopeFov(zoom)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const kick = recoil.update(dt)
    player.setRecoilOffset(kick.pitch, kick.yaw)
    viewModel.update(distance, player.state.grounded, delta, player, kick, ammo.progress, camera.rotation.x)
    renderer.render(scene, camera)
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(viewModel.bodyScene, viewModel.camera)
    renderer.clearDepth()
    renderer.render(viewModel.scene, viewModel.camera)
    renderer.autoClear = true
  })

  return {
    scene, camera, renderer, ready, resume,
    applyPlayerDamage(zone) {
      if (paused || !health.apply(zone)) return
      onHealthChange?.(health.value)
      if (!health.alive) {
        player.setEnabled(false)
        recoil.reset()
        viewModel.clearFlashes()
      }
    },
    respawnPlayer() {
      if (health.alive || disposed) return
      health.reset()
      player.respawn()
      player.setEnabled(mapLoaded)
      onHealthChange?.(health.value)
      if (mapLoaded) player.capturePointer(true)
    },
    dispose() {
      disposed = true
      observer.disconnect()
      player.dispose()
      viewModel.dispose()
      impacts.dispose()
      npcs?.dispose()
      renderer.setAnimationLoop(null)
      if (model) disposeModel(model)
      sun.shadow.map?.dispose()
      renderer.dispose()
    },
  }
}
