import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createPlayerController } from './playerController'
import { createViewModel } from './createViewModel'
import { disposeModel } from './modelResources'
import { BASE_FOV, scopeFov } from './weaponState'
import { createRecoilMotion } from './recoilMotion'
import { createSprayMotion, spreadToNdc } from './sprayMotion'
import { createAmmoState } from './ammoState'
import { createImpactDecals } from './impactDecals'
import { createNavigation } from './navigation'
import { createNpcManager } from './npcManager'
import { createHealth } from './health'
import { createMediterraneanSky } from './mediterraneanSky'
import navmesh from '../data/navmesh.json'
import layout from '../data/map-layout.json'
import { createSmokeSimulation } from './smokeSimulation'
import { createSmokeRenderer } from './smokeRenderer'

export function createGameScene(canvas, { onPauseChange, onWeaponChange, onScopedShot, onAmmoChange, onHealthChange, onHit, onDamage } = {}) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#f3d9b3')
  const sky = createMediterraneanSky(scene)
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
  const spray = createSprayMotion()
  const ammo = createAmmoState()
  const health = createHealth()
  const navigation = createNavigation(navmesh, layout)
  const smoke = createSmokeSimulation(layout)
  const smokeVisuals = createSmokeRenderer(scene, smoke, `${import.meta.env.BASE_URL}models/smoke-prop.glb`)
  let npcs
  const impacts = createImpactDecals(scene)
  const player = createPlayerController(canvas, camera, pause, weaponChanged, fire, beginReload, () => !ammo.reloading, throwSmoke)
  const viewModel = createViewModel({
    body: `${import.meta.env.BASE_URL}models/characters/player.glb`,
    rifle: `${import.meta.env.BASE_URL}models/vesper-72.glb`,
    awp: `${import.meta.env.BASE_URL}models/alpine-90.glb`,
    smoke: `${import.meta.env.BASE_URL}models/smoke-prop.glb`,
  }, BASE_FOV)
  let disposed = false
  let model
  function notifyAmmo() { onAmmoChange?.({ ...ammo.snapshot(selectedWeapon), reserve: ammo.reserveRounds(selectedWeapon) }) }
  function weaponChanged(state) {
    if (state.weapon === 'smoke') {
      ammo.cancelReload()
      spray.reset()
      recoil.reset()
      player.setSprayOffset(0, 0)
      player.setRecoilOffset(0, 0)
      notifyAmmo()
      onWeaponChange?.(state)
      return
    }
    if (state.weapon !== selectedWeapon) {
      ammo.cancelReload()
      spray.reset()
      player.setSprayOffset(0, 0)
      recoil.reset()
      player.setRecoilOffset(0, 0)
      selectedWeapon = state.weapon
      notifyAmmo()
      if (ammo.snapshot(selectedWeapon).rounds === 0) beginReload()
    }
    onWeaponChange?.(state)
  }
  function throwSmoke(long) {
    if (paused || !health.alive || !mapLoaded) return
    const direction = camera.getWorldDirection(new THREE.Vector3())
    smoke.throw(camera.position, direction, long)
    viewModel.throwSmoke()
  }
  function beginReload() {
    if (!ammo.startReload(selectedWeapon)) return
    player.resetAim()
    notifyAmmo()
  }
  function fire({ weapon, aimed }) {
    if (!ammo.fire(weapon)) return false
    let ndc
    if (weapon === 'rifle') {
      const shot = spray.fire()
      player.setSprayOffset(shot.pitch, shot.yaw)
      ndc = spreadToNdc(shot.spreadX, shot.spreadY, camera.fov, camera.aspect)
    }
    const surface = impacts.trace(camera, ndc)
    const hit = npcs?.hitTest(camera, surface?.distance ?? camera.far, ndc)
    if (hit) {
      if (npcs.applyHit(hit, weapon)) onHit?.({ eliminated: !hit.npc.health.alive })
    } else impacts.mark(camera, surface)
    const settle = recoil.fire(weapon, aimed)
    if (weapon !== 'rifle') player.addAimOffset(settle.pitch, settle.yaw)
    if (weapon === 'awp' && aimed) onScopedShot?.()
    else viewModel.fire(weapon)
    notifyAmmo()
    if (ammo.snapshot(weapon).rounds === 0) beginReload()
    return true
  }

  function applyPlayerDamage(amount) {
    if (paused || !health.applyDamage(amount)) return
    onHealthChange?.(health.value)
    onDamage?.()
    if (!health.alive) {
      player.setEnabled(false)
      recoil.reset()
      viewModel.clearFlashes()
    }
  }

  function pause() {
    if (paused || disposed || !health.alive) return
    paused = true
    player.setEnabled(false)
    recoil.reset()
    spray.reset()
    player.setSprayOffset(0, 0)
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
    npcs = createNpcManager(scene, navigation, `${import.meta.env.BASE_URL}models/characters/`, {
      propUrl: `${import.meta.env.BASE_URL}models/vesper-72.glb`,
      onPlayerDamage: applyPlayerDamage,
      isObscured: smoke.obscures,
    })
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
  let gameTime = 0
  renderer.setAnimationLoop((time) => {
    const delta = last ? (time - last) / 1000 : 0
    last = time
    const distance = player.update(delta)
    const dt = Math.max(0, Math.min(delta, 0.1))
    if (!paused && health.alive) {
      gameTime += dt
      smoke.update(dt)
    }
    if (!paused && health.alive) npcs?.update(dt, { ...player.state, speed: dt > 0 ? distance / dt : 0 })
    if (!paused && ammo.update(dt)) notifyAmmo()
    zoom += (player.zoom - zoom) * (1 - Math.exp(-18 * dt))
    if (Math.abs(player.zoom - zoom) < 0.0001) zoom = player.zoom
    const fov = scopeFov(zoom)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const kick = recoil.update(dt)
    const sprayOffset = spray.update(dt)
    player.setSprayOffset(sprayOffset.pitch, sprayOffset.yaw)
    player.setRecoilOffset(selectedWeapon === 'rifle' ? 0 : kick.pitch, selectedWeapon === 'rifle' ? 0 : kick.yaw)
    viewModel.update(distance, player.state.grounded, delta, player, kick, ammo.progress, camera.rotation.x, player.state.velocityY)
    sky.update(camera.position)
    smokeVisuals.render(renderer, scene, camera, gameTime)
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(viewModel.bodyScene, viewModel.camera)
    renderer.render(viewModel.scene, viewModel.camera)
    renderer.autoClear = true
  })

  return {
    scene, camera, renderer, ready, resume,
    setSensitivity: player.setSensitivity,
    applyPlayerDamage,
    respawnPlayer() {
      if (health.alive || disposed) return
      health.reset()
      ammo.reset()
      spray.reset()
      recoil.reset()
      smoke.clear()
      notifyAmmo()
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
      smokeVisuals.dispose()
      sky.dispose()
      npcs?.dispose()
      renderer.setAnimationLoop(null)
      if (model) disposeModel(model)
      sun.shadow.map?.dispose()
      renderer.dispose()
    },
  }
}
