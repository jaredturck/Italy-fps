import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createHitMarkers } from '../src/game/scene/hitMarkers.ts'

test('hit markers appear at the impact point, white for a hit and red for a kill, then fade out', () => {
  const scene = new THREE.Scene()
  const markers = createHitMarkers(scene)
  const cameraPosition = new THREE.Vector3(0, 1.6, 5)
  markers.spawn(new THREE.Vector3(0, 1.2, 0), 'hit')
  markers.update(0.016, cameraPosition)
  const visible = scene.children.filter((object) => object.visible)
  assert.equal(visible.length, 1)
  assert.deepEqual(visible[0].position.toArray(), [0, 1.2, 0])
  assert.equal(visible[0].children[0].material.color.getHexString(), 'ffffff')
  markers.update(0.4, cameraPosition)
  assert.equal(scene.children.filter((object) => object.visible).length, 0)
  markers.spawn(new THREE.Vector3(1, 1, 0), 'kill')
  markers.update(0.016, cameraPosition)
  const killMarker = scene.children.find((object) => object.visible)
  assert.ok(killMarker)
  assert.equal(killMarker.children[0].material.color.getHexString(), 'ff4d4d')
  markers.update(0.4, cameraPosition)
  markers.spawn(new THREE.Vector3(2, 1, 0), 'miss')
  markers.update(0.016, cameraPosition)
  const missMarker = scene.children.find((object) => object.visible)
  assert.ok(missMarker)
  assert.equal(missMarker.children[0].material.color.getHexString(), 'bdbdbd')
  assert.ok(missMarker.children[0].material.opacity < 0.5)
  markers.dispose()
  assert.equal(scene.children.length, 0)
})
