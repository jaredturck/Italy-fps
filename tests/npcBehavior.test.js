import test from 'node:test'
import assert from 'node:assert/strict'
import { createNpcBehavior, difficultyBand, NPC_TUNING, tuningForDifficulty } from '../src/game/simulation/npcBehavior.ts'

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

test('a close player can out-turn an engaged bot, a distant one cannot', () => {
  function errorAfter(z, seconds) {
    const behavior = createNpcBehavior(() => 0.5)
    behavior.update(0.1, npc, { x: 0, z, speed: 7 }, true)
    let yaw = 0
    for (let t = 0; t < seconds; t += 0.05) {
      yaw = behavior.update(0.05, { x: 0, z: 0, yaw }, { x: 0, z: -z, speed: 7 }, true).yaw
    }
    return Math.abs(Math.atan2(Math.sin(yaw - Math.PI), Math.cos(yaw - Math.PI)))
  }
  // Point-blank: after 0.6 s the bot is still facing mostly away from the
  // player behind it, so the backstab window is genuinely open.
  assert.ok(errorAfter(1.5, 0.6) > 1.5)
  // At range the bot tracks as before and has the player faced in 1.2 s.
  assert.ok(errorAfter(10, 1.2) < 0.3)
})

test('difficulty 0.5 is exactly the current tuning, and the ends pull opposite ways', () => {
  assert.deepEqual(tuningForDifficulty(0.5), NPC_TUNING)
  const easy = tuningForDifficulty(0)
  const hard = tuningForDifficulty(1)
  assert.ok(easy.reaction > NPC_TUNING.reaction && hard.reaction < NPC_TUNING.reaction)
  assert.ok(easy.shotInterval > NPC_TUNING.shotInterval && hard.shotInterval < NPC_TUNING.shotInterval)
  assert.ok(easy.turnRate < NPC_TUNING.turnRate && hard.turnRate > NPC_TUNING.turnRate)
  assert.ok(easy.damage < NPC_TUNING.damage && hard.damage > NPC_TUNING.damage)
  assert.ok(easy.accuracyScale < 1 && hard.accuracyScale > 1)
  assert.deepEqual(tuningForDifficulty(-3), easy)
  assert.deepEqual(tuningForDifficulty(7), hard)
})

test('the slider falls into five named bands', () => {
  assert.deepEqual(difficultyBand(0), { name: 'Harmless', t: 0, harmless: true })
  assert.deepEqual(difficultyBand(1), { name: 'Easy', t: 0.25, harmless: false })
  assert.deepEqual(difficultyBand(25), { name: 'Easy', t: 0.25, harmless: false })
  assert.deepEqual(difficultyBand(26), { name: 'Medium', t: 0.5, harmless: false })
  assert.deepEqual(difficultyBand(50), { name: 'Medium', t: 0.5, harmless: false })
  assert.deepEqual(difficultyBand(51), { name: 'Hard', t: 0.75, harmless: false })
  assert.deepEqual(difficultyBand(75), { name: 'Hard', t: 0.75, harmless: false })
  assert.deepEqual(difficultyBand(76), { name: 'Very Hard', t: 1, harmless: false })
  assert.deepEqual(difficultyBand(100), { name: 'Very Hard', t: 1, harmless: false })
})

test('tuning is fixed within a band, and Medium is the original tuning', () => {
  assert.deepEqual(tuningForDifficulty(0.5), NPC_TUNING)
  // Anywhere inside a band plays exactly like the band's own step.
  assert.deepEqual(tuningForDifficulty(0.26), tuningForDifficulty(0.5))
  assert.deepEqual(tuningForDifficulty(0.05), tuningForDifficulty(0.25))
  assert.deepEqual(tuningForDifficulty(0.99), tuningForDifficulty(1))
  // The bands themselves are distinct steps either side of Medium.
  assert.ok(tuningForDifficulty(0.25).reaction > NPC_TUNING.reaction)
  assert.ok(tuningForDifficulty(0.75).reaction < NPC_TUNING.reaction)
  assert.ok(tuningForDifficulty(0.25).damage < NPC_TUNING.damage)
  assert.ok(tuningForDifficulty(0.75).damage > NPC_TUNING.damage)
})

test('out-of-range and unseen players cannot be engaged', () => {
  const behavior = createNpcBehavior(() => 0)
  assert.equal(behavior.update(0.1, npc, { ...player, z: NPC_TUNING.range + 1 }, true).mode, 'patrol')
  assert.equal(behavior.update(0.1, npc, player, false).fire, false)
  assert.equal(behavior.update(0.1, npc, { ...player, z: -10 }, true).mode, 'patrol')
})
