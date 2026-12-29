import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { disposeModel } from './modelResources.js'
import { createHealth } from './health.js'
import { createNpcBehavior, NPC_TUNING } from './npcBehavior.js'
import { poseArm } from './playerBody.js'

const VARIANTS = ['ridge', 'dune', 'slate', 'cinder', 'vale']
const MODEL_VARIANTS = { cinder: 'ridge', vale: 'dune' }
const VARIANT_TINTS = { cinder: 0xd5a796, vale: 0xa3b6ce }
const WALK_SPEED = 1.8
const JUMP_SPEED = 2.5
const RESPAWN_SECONDS = 8

function makeShadowTexture() {
  const size = 64
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1)
      data[(y * size + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - r) ** 2)
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function createNpcManager(scene, navigation, baseUrl, {
  loadModel = (url) => new GLTFLoader().loadAsync(url),
  random = Math.random,
  propUrl,
  onPlayerHit,
  onPlayerDamage = onPlayerHit,
  isObscured = () => false,
} = {}) {
  const texture = makeShadowTexture()
  const shadowGeometry = new THREE.PlaneGeometry(1, 1)
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.55, depthWrite: false })
  const hitMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  const hitGeometries = {
    head: new THREE.SphereGeometry(0.155, 16, 10),
    body: new THREE.CapsuleGeometry(0.19, 0.32, 4, 10),
    pelvis: new THREE.CapsuleGeometry(0.15, 0.09, 4, 10),
    leg: new THREE.CapsuleGeometry(0.085, 0.27, 4, 10),
    foot: new THREE.BoxGeometry(0.15, 0.13, 0.31),
  }
  const raycaster = new THREE.Raycaster()
  const localX = new THREE.Vector3(1, 0, 0)
  const bend = new THREE.Quaternion()
  const npcs = []
  let disposed = false
  let propModel
  const flashGeometry = new THREE.IcosahedronGeometry(1, 0)
  const flashMaterial = new THREE.MeshBasicMaterial({ color: 0xffd483, toneMapped: false })
  if (propUrl) {
    loadModel(propUrl).then(({ scene: model }) => {
      if (disposed) { disposeModel(model, { disposeTextures: true }); return }
      propModel = model
      for (const npc of npcs) {
        const prop = model.clone(true)
        prop.scale.setScalar(0.36)
        prop.rotation.y = Math.PI / 2
        npc.prop.add(prop)
      }
    }).catch((error) => { if (!disposed) console.warn('NPC prop could not be loaded.', error) })
  }

  function hitVolume(root, zone, geometry, x, y, z) {
    const object = new THREE.Mesh(geometry, hitMaterial)
    object.position.set(x, y, z)
    object.visible = false
    object.userData.zone = zone
    root.add(object)
    return object
  }
  function makeNpc(variant) {
    const root = new THREE.Group()
    root.name = `NPC_${variant}`
    const visual = new THREE.Group()
    root.add(visual)
    const prop = new THREE.Group()
    prop.position.set(0.05, 1.34, 0.20)
    visual.add(prop)
    const flash = new THREE.Mesh(flashGeometry, flashMaterial)
    flash.position.set(0.05, 1.43, 0.84)
    flash.visible = false
    visual.add(flash)
    const volumes = [
      hitVolume(root, 'head', hitGeometries.head, 0, 1.68, 0),
      hitVolume(root, 'body', hitGeometries.body, 0, 1.25, 0),
      hitVolume(root, 'body', hitGeometries.pelvis, 0, 0.95, 0),
    ]
    for (const side of [-1, 1]) {
      volumes.push(hitVolume(root, 'leg', hitGeometries.leg, side * 0.125, 0.70, 0))
      volumes.push(hitVolume(root, 'leg', hitGeometries.leg, side * 0.135, 0.32, 0))
      volumes.push(hitVolume(root, 'foot', hitGeometries.foot, side * 0.135, 0.065, 0.065))
    }
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial)
    shadow.rotation.x = -Math.PI / 2
    scene.add(shadow, root)
    root.visible = shadow.visible = false
    const npc = { variant, root, visual, prop, flash, flashTime: 0, volumes, shadow,
      behavior: createNpcBehavior(random), health: createHealth(), joints: {}, active: false, segment: null, path: [], phase: 0 }
    npcs.push(npc)
    loadModel(`${baseUrl}${MODEL_VARIANTS[variant] ?? variant}.glb`).then((gltf) => {
      if (disposed) { disposeModel(gltf.scene, { disposeTextures: true }); return }
      npc.model = gltf.scene
      if (VARIANT_TINTS[variant]) {
        const tint = new THREE.Color(VARIANT_TINTS[variant])
        const tinted = new Set()
        npc.model.traverse((object) => {
          if (!object.isMesh) return
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            if (material.color && !tinted.has(material)) {
              material.color.multiply(tint)
              tinted.add(material)
            }
          }
        })
      }
      visual.add(npc.model)
      for (const side of ['L', 'R']) {
        for (const name of ['Thigh', 'Shin', 'UpperArm', 'Forearm', 'Hand']) {
          const joint = npc.model.getObjectByName(name + side)
          if (joint) npc.joints[name + side] = { joint, rest: joint.quaternion.clone() }
        }
      }
      npc.loaded = true
    }).catch((error) => { if (!disposed) console.warn(`Could not load ${variant}.`, error) })
  }
  VARIANTS.forEach(makeNpc)

  function chooseSpawn(npc, player) {
    let index = -1
    for (let attempt = 0; attempt < 80; attempt++) {
      const candidate = navigation.randomNode(random)
      if (candidate < 0) break
      const [x, z] = navigation.vertices[candidate]
      if (Math.hypot(x - player.x, z - player.z) < 10) continue
      if (npcs.some((other) => other !== npc && other.active && Math.hypot(other.root.position.x - x, other.root.position.z - z) < 5)) continue
      index = candidate
      break
    }
    if (index < 0) return false
    const [x, z] = navigation.vertices[index]
    npc.root.position.set(x, 0, z)
    npc.root.rotation.y = random() * Math.PI * 2
    npc.visual.rotation.z = 0
    npc.visual.position.y = 0
    npc.health.reset()
    npc.behavior.reset()
    npc.flashTime = 0
    npc.flash.visible = false
    npc.node = index
    npc.path = []
    npc.segment = null
    npc.active = true
    npc.root.visible = npc.shadow.visible = true
    return true
  }
  function nextRoute(npc) {
    const goal = navigation.randomNode(random, npc.node, 8)
    if (goal < 0 || goal === npc.node) return
    npc.path = navigation.route(npc.node, goal)
    npc.node = goal
  }
  function animate(npc, moving, dt, traveled) {
    npc.phase = (npc.phase + traveled * 4.2) % (Math.PI * 2)
    npc.stride = (npc.stride ?? 0) + ((moving ? 1 : 0) - (npc.stride ?? 0)) * (1 - Math.exp(-9 * dt))
    for (const side of ['L', 'R']) {
      const phase = npc.phase + (side === 'L' ? 0 : Math.PI)
      const swing = Math.sin(phase) * npc.stride
      const parts = [
        ['Thigh', -swing * 0.42],
        ['Shin', Math.max(0, Math.cos(phase)) * npc.stride * 0.45],
      ]
      if (!propModel) parts.push(['UpperArm', swing * 0.32], ['Forearm', 0.12 * npc.stride])
      for (const [part, angle] of parts) {
        const joint = npc.joints[part + side]
        if (joint) joint.joint.quaternion.copy(joint.rest).multiply(bend.setFromAxisAngle(localX, angle))
      }
    }
  }
  function poseHands(npc) {
    if (!propModel || npc.handsPosed) return
    npc.root.updateMatrixWorld(true)
    for (const side of ['L', 'R']) {
      const parts = ['UpperArm', 'Forearm', 'Hand'].map((part) => npc.joints[part + side])
      if (parts.some((part) => !part)) continue
      for (const { joint, rest } of parts) joint.quaternion.copy(rest)
      npc.root.updateMatrixWorld(true)
      const left = side === 'L'
      const target = npc.root.localToWorld(new THREE.Vector3(left ? 0.10 : 0.04, left ? 1.34 : 1.30, left ? 0.48 : 0.23))
      const rotation = npc.root.getWorldQuaternion(new THREE.Quaternion())
      const pole = new THREE.Vector3(left ? 0.25 : -0.25, -0.8, -0.2).applyQuaternion(rotation)
      const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(rotation)
      poseArm(...parts.map((part) => part.joint), target, pole, direction)
    }
    npc.handsPosed = true
  }
  function updateNpc(npc, dt, player) {
    if (!npc.loaded) return
    if (!npc.active && !chooseSpawn(npc, player)) return
    if (!npc.health.alive) {
      npc.deadTime += dt
      npc.visual.rotation.z = -Math.min(1, npc.deadTime * 2.5) * Math.PI / 2
      npc.visual.position.y = 0.13 * Math.min(1, npc.deadTime * 2.5)
      if (npc.deadTime >= RESPAWN_SECONDS) {
        npc.active = false
        npc.root.visible = npc.shadow.visible = false
      }
      return
    }
    const position = npc.root.position
    const distance = Math.hypot(player.x - position.x, player.z - position.z)
    const npcEye = { x: position.x, y: position.y + 1.55, z: position.z }
    const playerEye = { x: player.x, y: (player.y ?? 0) + 1.55, z: player.z }
    const visible = distance <= NPC_TUNING.range &&
      navigation.visibleBetween?.(npcEye, playerEye) === true && !isObscured(npcEye, playerEye)
    const encounter = npc.behavior.update(dt, {
      x: position.x, z: position.z, yaw: npc.root.rotation.y,
    }, player, visible)
    npc.flashTime = Math.max(0, npc.flashTime - dt)
    if (encounter.mode !== 'patrol') {
      npc.root.rotation.y = encounter.yaw
      // Discard the old route after an encounter and plan from the current position.
      npc.segment = null
      npc.path = []
      npc.node = navigation.nearest(position.x, position.z)
      animate(npc, false, dt, 0)
      poseHands(npc)
      if (encounter.fire) {
        npc.flashTime = 0.09
        if (encounter.hit) onPlayerDamage?.(NPC_TUNING.damage)
      }
      npc.flash.visible = npc.flashTime > 0
      if (npc.flash.visible) npc.flash.scale.setScalar(0.10 * npc.flashTime / 0.09)
      npc.shadow.position.set(position.x, 0.025, position.z)
      npc.root.updateMatrixWorld(true)
      return
    }
    npc.flash.visible = false
    if (!npc.segment && !npc.path.length) nextRoute(npc)
    if (!npc.segment && npc.path.length) {
      const next = npc.path.shift()
      const start = [npc.root.position.x, npc.root.position.z]
      const length = Math.hypot(next.point[0] - start[0], next.point[1] - start[1])
      if (length > 0.001) npc.segment = { start, end: next.point, jump: next.jump, length, progress: 0 }
    }
    let traveled = 0
    if (npc.segment) {
      const s = npc.segment
      const previous = s.progress
      s.progress = Math.min(1, s.progress + dt * (s.jump ? JUMP_SPEED : WALK_SPEED) / s.length)
      traveled = (s.progress - previous) * s.length
      const t = s.progress
      npc.root.position.set(
        THREE.MathUtils.lerp(s.start[0], s.end[0], t),
        s.jump ? navigation.jumpHeight * 4 * t * (1 - t) : 0,
        THREE.MathUtils.lerp(s.start[1], s.end[1], t),
      )
      const desired = Math.atan2(s.end[0] - s.start[0], s.end[1] - s.start[1])
      const difference = Math.atan2(Math.sin(desired - npc.root.rotation.y), Math.cos(desired - npc.root.rotation.y))
      npc.root.rotation.y += difference * (1 - Math.exp(-12 * dt))
      if (t >= 1) npc.segment = null
    }
    animate(npc, traveled > 0, dt, traveled)
    poseHands(npc)
    npc.shadow.position.set(npc.root.position.x, 0.025, npc.root.position.z)
    npc.shadow.scale.set(0.8 + npc.root.position.y * 0.15, 0.8 + npc.root.position.y * 0.15, 1)
    npc.root.updateMatrixWorld(true)
  }

  return {
    update(dt, player) {
      for (const npc of npcs) updateNpc(npc, Math.max(0, Math.min(dt, 0.1)), player)
    },
    hitTest(camera, maxDistance = Infinity, ndc = new THREE.Vector2(0, 0)) {
      camera.updateMatrixWorld(true)
      raycaster.setFromCamera(ndc, camera)
      raycaster.far = maxDistance
      let closest = null
      for (const npc of npcs) {
        if (!npc.active || !npc.health.alive) continue
        npc.root.updateMatrixWorld(true)
        const hit = raycaster.intersectObjects(npc.volumes, false)[0]
        if (hit && (!closest || hit.distance < closest.distance)) {
          closest = { npc, zone: hit.object.userData.zone, distance: hit.distance }
        }
      }
      return closest
    },
    applyHit(hit, weapon) {
      if (!hit?.npc.health.apply(hit.zone, weapon)) return false
      if (!hit.npc.health.alive) {
        hit.npc.deadTime = 0
        hit.npc.segment = null
        hit.npc.path = []
        hit.npc.root.position.y = 0
      }
      return true
    },
    dispose() {
      disposed = true
      for (const npc of npcs) {
        scene.remove(npc.root, npc.shadow)
        if (npc.model) disposeModel(npc.model, { disposeTextures: true })
      }
      if (propModel) disposeModel(propModel, { disposeTextures: true })
      flashGeometry.dispose()
      flashMaterial.dispose()
      shadowGeometry.dispose()
      shadowMaterial.dispose()
      texture.dispose()
      hitMaterial.dispose()
      for (const geometry of Object.values(hitGeometries)) geometry.dispose()
    },
  }
}
