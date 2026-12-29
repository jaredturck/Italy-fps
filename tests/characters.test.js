import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { loadCharacterRig } from './helpers/characterRig.js'
import { poseArm } from '../src/game/viewmodel/playerBody.ts'

test('all four character exports contain a skinned humanoid rig', async () => {
  for (const name of ['player', 'ridge', 'dune', 'slate']) {
    const { scene } = await loadCharacterRig(name)
    for (const joint of ['Pelvis', 'Spine', 'Head', 'UpperArmL', 'ForearmL', 'HandL', 'ThighR', 'ShinR', 'FootR']) {
      assert.ok(scene.getObjectByName(joint)?.isBone, `${name} is missing ${joint}`)
    }
    let count = 0
    scene.traverse((object) => { if (object.isSkinnedMesh) count++ })
    assert.ok(count >= 16)
  }
})

test('first-person arm posing reaches the screen-space targets', async () => {
  const { scene } = await loadCharacterRig()
  const eye = new THREE.Group()
  const body = new THREE.Group()
  body.position.set(0.08, -1.7, 0.01)
  body.rotation.y = Math.PI
  eye.add(body)
  body.add(scene)
  eye.updateMatrixWorld(true)
  for (const side of ['L', 'R']) {
    const joints = ['UpperArm', 'Forearm', 'Hand'].map((name) => scene.getObjectByName(name + side))
    const target = new THREE.Vector3(side === 'L' ? 0.33 : 0.45, -0.3, -0.55)
    poseArm(...joints, target, new THREE.Vector3(0, -1, 0.2), new THREE.Vector3(0, 0, -1))
    const wrist = joints[2].getWorldPosition(new THREE.Vector3())
    assert.ok(wrist.distanceTo(target) < 0.005, `${side} wrist missed its target`)
  }
})
