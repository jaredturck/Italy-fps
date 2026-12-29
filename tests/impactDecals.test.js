import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { findWallImpact } from '../src/game/scene/impactDecals.ts'

function target(mesh) {
  mesh.updateMatrixWorld(true)
  mesh.geometry.computeBoundingBox()
  return { object: mesh, bounds: mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld) }
}

test('marks the nearest wall with its world-space normal', () => {
  const camera = new THREE.PerspectiveCamera(65, 1, 0.08, 350)
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  wall.position.z = -4
  wall.rotation.y = 0.3
  const hit = findWallImpact(camera, [target(wall)])
  assert.ok(hit)
  assert.ok(Math.abs(hit.point.z + 4) < 0.001)
  assert.ok(hit.normal.distanceTo(new THREE.Vector3(Math.sin(0.3), 0, Math.cos(0.3))) < 0.001)
})

test('a nearer horizontal surface blocks a mark on the wall behind it', () => {
  const camera = new THREE.PerspectiveCamera(65, 1, 0.08, 350)
  camera.position.y = 1
  camera.lookAt(0, -1, -4)
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), material)
  wall.position.z = -6
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), material)
  floor.rotation.x = -Math.PI / 2
  assert.equal(findWallImpact(camera, [target(wall), target(floor)]), null)
})
