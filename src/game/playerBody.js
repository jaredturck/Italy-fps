import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { disposeModel } from './modelResources.js'

// Rotate a rig joint in world space while preserving its local hierarchy.
function pointJoint(joint, from, to) {
  const current = new THREE.Quaternion()
  const parent = new THREE.Quaternion()
  joint.getWorldQuaternion(current)
  joint.parent.getWorldQuaternion(parent)
  const turn = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize())
  joint.quaternion.copy(parent.invert().multiply(turn).multiply(current))
  joint.updateWorldMatrix(false, true)
}

export function poseArm(upper, forearm, hand, target, pole, handDirection, widthAxis) {
  upper.scale.setScalar(1)
  hand.scale.setScalar(1)
  const start = upper.getWorldPosition(new THREE.Vector3())
  let elbow = forearm.getWorldPosition(new THREE.Vector3())
  let wrist = hand.getWorldPosition(new THREE.Vector3())
  const reach = start.distanceTo(elbow) + elbow.distanceTo(wrist)
  const stretch = Math.min(1.45, Math.max(1, start.distanceTo(target) / Math.max(reach, 0.001)))
  // A modest view-model stretch keeps the hands within reach of the screen-space anchors.
  upper.scale.setScalar(stretch)
  hand.scale.setScalar(1 / stretch)
  elbow = forearm.getWorldPosition(new THREE.Vector3())
  wrist = hand.getWorldPosition(new THREE.Vector3())
  const a = start.distanceTo(elbow)
  const b = elbow.distanceTo(wrist)
  if (a < 0.001 || b < 0.001) return
  const direction = target.clone().sub(start)
  const distance = THREE.MathUtils.clamp(direction.length(), Math.abs(a - b) + 0.001, a + b - 0.001)
  direction.normalize()
  if (direction.lengthSq() < 0.5) return
  const perpendicular = pole.clone().addScaledVector(direction, -pole.dot(direction)).normalize()
  const along = (a * a - b * b + distance * distance) / (2 * distance)
  const height = Math.sqrt(Math.max(0, a * a - along * along))
  const desiredElbow = start.clone().addScaledVector(direction, along).addScaledVector(perpendicular, height)
  pointJoint(upper, elbow.sub(start), desiredElbow.sub(start))
  const nextElbow = forearm.getWorldPosition(new THREE.Vector3())
  const nextWrist = hand.getWorldPosition(new THREE.Vector3())
  const desiredWrist = start.clone().addScaledVector(direction, distance)
  pointJoint(forearm, nextWrist.sub(nextElbow), desiredWrist.sub(nextElbow))
  if (widthAxis) {
    const y = handDirection.clone().normalize()
    const x = widthAxis.clone().addScaledVector(y, -widthAxis.dot(y)).normalize()
    const z = new THREE.Vector3().crossVectors(x, y).normalize()
    const rotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
    const parent = hand.parent.getWorldQuaternion(new THREE.Quaternion())
    hand.quaternion.copy(parent.invert().multiply(rotation))
    hand.updateWorldMatrix(false, true)
  } else {
    const handRotation = hand.getWorldQuaternion(new THREE.Quaternion())
    const handAxis = new THREE.Vector3(0, 1, 0).applyQuaternion(handRotation)
    pointJoint(hand, handAxis, handDirection.clone())
  }
}

export function createPlayerBody(scene, url) {
  // The eye pivot keeps the torso upright as the player looks down.
  const eye = new THREE.Group()
  const body = new THREE.Group()
  body.position.set(0.08, -1.70, 0.01)
  body.rotation.y = Math.PI
  eye.add(body)
  scene.add(eye)
  let model
  let torso
  let arms = []
  let legs = []
  let torsoMaterials = []
  const shoulders = []
  let stepPhase = 0
  let stride = 0
  const bend = new THREE.Quaternion()
  const localX = new THREE.Vector3(1, 0, 0)
  let disposed = false

  new GLTFLoader().loadAsync(url).then((gltf) => {
    if (disposed) {
      disposeModel(gltf.scene, { disposeTextures: true })
      return
    }
    model = gltf.scene
    // Multi-material parts can load as groups containing several meshes.
    for (const name of ['PartHead', 'PartNeck']) {
      const part = model.getObjectByName(name)
      if (part) part.visible = false
    }
    model.traverse((object) => {
      if (object.isMesh) {
        object.frustumCulled = false
      }
    })
    torso = model.getObjectByName('PartSpine')
    function isolateMaterials(part, materials) {
      part?.traverse((object) => {
        if (!object.isMesh) return
        const clone = (material) => {
          const copy = material.clone()
          materials.push(copy)
          return copy
        }
        object.material = Array.isArray(object.material) ? object.material.map(clone) : clone(object.material)
      })
    }
    isolateMaterials(torso, torsoMaterials)
    for (const name of ['PartUpperArmL', 'PartUpperArmR']) {
      const part = model.getObjectByName(name)
      const materials = []
      isolateMaterials(part, materials)
      if (part) shoulders.push({ part, materials })
    }
    body.add(model)
    arms = ['L', 'R'].map((side) => {
      const joints = ['UpperArm', 'Forearm', 'Hand'].map((name) => model.getObjectByName(name + side))
      if (joints.some((joint) => !joint)) return null
      return { side, joints, rest: joints.map((joint) => joint.quaternion.clone()) }
    }).filter(Boolean)
    legs = ['L', 'R'].map((side) => {
      const joints = ['Thigh', 'Shin'].map((name) => model.getObjectByName(name + side))
      if (joints.some((joint) => !joint)) return null
      return { joints, rest: joints.map((joint) => joint.quaternion.clone()) }
    }).filter(Boolean)
  }).catch((error) => {
    if (!disposed) console.warn('The player body could not be loaded.', error)
  })

  return {
    update({ pitch, aim, weapon, scoped, reloadTravel, recoil, distance, grounded, delta, contacts }) {
      const dt = Math.max(0, Math.min(delta, 0.1))
      const moving = grounded && distance > 0.00001
      if (moving) stepPhase = (stepPhase + distance * 3.1) % (Math.PI * 2)
      stride += ((moving ? 1 : 0) - stride) * (1 - Math.exp(-10 * dt))
      eye.visible = !scoped
      if (scoped || !model) return
      eye.rotation.x = -pitch
      // Keep the close chest rig from crowding the view at eye level.
      const chestVisibility = THREE.MathUtils.smoothstep(-pitch, 0.16, 0.55) *
        (1 - THREE.MathUtils.smoothstep(-pitch, 0.75, 1.2))
      if (torso) torso.visible = chestVisibility > 0.01
      for (const material of torsoMaterials) {
        material.transparent = chestVisibility < 1
        material.opacity = chestVisibility
        material.depthWrite = chestVisibility >= 1
      }
      const shoulderVisibility = 1 - THREE.MathUtils.smoothstep(-pitch, 0.75, 1.2)
      for (const { part, materials } of shoulders) {
        part.visible = shoulderVisibility > 0.01
        for (const material of materials) {
          material.transparent = shoulderVisibility < 1
          material.opacity = shoulderVisibility
          material.depthWrite = shoulderVisibility >= 1
        }
      }
      // Hand targets are camera-space animation anchors for the two view models.
      const hip = weapon === 'rifle' ? aim : 1
      const drop = weapon === 'awp' ? -0.06 : 0
      body.position.x = 0.02 + 0.06 * hip
      const lookDown = THREE.MathUtils.smoothstep(-pitch, 0.35, 1.35)
      legs.forEach(({ joints, rest }, index) => {
        const phase = stepPhase + index * Math.PI
        joints[0].quaternion.copy(rest[0]).multiply(bend.setFromAxisAngle(localX, Math.sin(phase) * 0.25 * stride - 0.55 * lookDown))
        joints[1].quaternion.copy(rest[1]).multiply(bend.setFromAxisAngle(localX, Math.max(0, Math.cos(phase)) * 0.28 * stride))
      })
      eye.updateMatrixWorld(true)
      for (const { side, joints, rest } of arms) {
        joints.forEach((joint, i) => joint.quaternion.copy(rest[i]))
      }
      eye.updateMatrixWorld(true)
      for (const { side, joints } of arms) {
        const left = side === 'L'
        const target = contacts?.[side].wrist.clone() ?? (left
          ? new THREE.Vector3(0.02 + 0.31 * hip, -0.29 + 0.04 * hip + drop, -0.58 + 0.01 * hip)
          : new THREE.Vector3(0.13 + 0.32 * hip, -0.35 - 0.02 * hip + drop, -0.46 - 0.07 * hip))
        if (!contacts) target.y += recoil * 0.12
        if (left && !contacts) {
          target.x -= reloadTravel * 0.07
          target.y -= reloadTravel * 0.30
          target.z += reloadTravel * 0.20
        }
        const pole = new THREE.Vector3(left ? -0.25 : 0.25, -0.8, 0.2)
        const direction = contacts?.[side].direction ?? new THREE.Vector3(left ? 0.12 : -0.12, -0.12, -1)
        poseArm(...joints, target, pole, direction, contacts?.[side].width)
      }
    },
    dispose() {
      disposed = true
      scene.remove(eye)
      if (model) disposeModel(model, { disposeTextures: true })
    },
  }
}
