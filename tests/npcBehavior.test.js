import test from 'node:test'
import assert from 'node:assert/strict'
import { createNpcBehavior, NPC_TUNING } from '../src/game/simulation/npcBehavior.ts'

const npc = { x: 0, z: 0, yaw: 0 }
const player = { x: 0, z: 10, speed: 0 }

test('NPCs react after a delay, search on losing sight and resume patrol', () => {
  const behavior = createNpcBehavior(() => 0.5)
  assert.equal(behavior.update(0.1, npc, player, false).mode, 'patrol')
  let result = behavior.update(0.1, npc, player, true)
  assert.equal(result.mode, 'engage')
  assert.equal(result.fire, false)
  for (let i = 0; i < 10; i++) result = behavior.update(0.1, npc, player, true)
  assert.equal(result.mode, 'engage')
  result = behavior.update(0.1, npc, player, false)
  assert.equal(result.mode, 'search')
  assert.equal(result.fire, false)
  for (let i = 0; i < 40; i++) result = behavior.update(0.1, npc, player, false)
  assert.equal(result.mode, 'patrol')
})

test('stationary targets become easier to hit than moving targets', () => {
  function hits(speed) {
    // A fixed roll between the moving and stationary probabilities.
    const behavior = createNpcBehavior(() => 0.35)
    let count = 0
    for (let i = 0; i < 100; i++) {
      const result = behavior.update(0.1, npc, { ...player, speed }, true)
      if (result.fire && result.hit) count++
    }
    return count
  }
  assert.ok(hits(0) > hits(4.2))
})

test('out-of-range and unseen players cannot be engaged', () => {
  const behavior = createNpcBehavior(() => 0)
  assert.equal(behavior.update(0.1, npc, { ...player, z: NPC_TUNING.range + 1 }, true).mode, 'patrol')
  assert.equal(behavior.update(0.1, npc, player, false).fire, false)
  assert.equal(behavior.update(0.1, npc, { ...player, z: -10 }, true).mode, 'patrol')
})
