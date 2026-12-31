import test from 'node:test'
import assert from 'node:assert/strict'
import { createScoreState, HIT_POINTS, KILL_POINTS } from '../src/game/simulation/scoreState.ts'

function setup() {
  return createScoreState([
    { id: 'player', name: 'You', player: true },
    { id: 'ridge', name: 'Ridge', player: false },
    { id: 'dune', name: 'Dune', player: false },
  ])
}
function row(score, id) {
  return score.snapshot().find((entry) => entry.id === id)
}

test('hits score points by zone and headshots are counted', () => {
  const score = setup()
  score.recordHit('player', 'head')
  score.recordHit('player', 'body')
  score.recordHit('player', 'leg')
  score.recordHit('player', 'foot')
  const player = row(score, 'player')
  assert.equal(player.points, HIT_POINTS.head + HIT_POINTS.body + HIT_POINTS.leg + HIT_POINTS.foot)
  assert.equal(player.headshots, 1)
  assert.equal(player.kills, 0)
})

test('kills add a kill, a death and the kill bonus, independent of hit points', () => {
  const score = setup()
  score.recordHit('player', 'body')
  score.recordKill('player', 'ridge')
  score.recordKill('ridge', 'player')
  const player = row(score, 'player')
  const ridge = row(score, 'ridge')
  assert.equal(player.kills, 1)
  assert.equal(player.deaths, 1)
  assert.equal(player.points, HIT_POINTS.body + KILL_POINTS)
  assert.equal(ridge.kills, 1)
  assert.equal(ridge.deaths, 1)
  assert.equal(ridge.points, KILL_POINTS)
})

test('snapshot sorts by points then kills and ignores unknown ids', () => {
  const score = setup()
  score.recordHit('nobody', 'head')
  score.recordKill('nobody', 'player')
  assert.equal(row(score, 'player').deaths, 0)
  score.recordHit('dune', 'head')
  score.recordHit('ridge', 'body')
  const order = score.snapshot().map((entry) => entry.id)
  assert.deepEqual(order, ['dune', 'ridge', 'player'])
})

test('reset zeroes every row', () => {
  const score = setup()
  score.recordHit('player', 'head')
  score.recordKill('player', 'dune')
  score.reset()
  for (const entry of score.snapshot()) {
    assert.deepEqual(
      { kills: entry.kills, deaths: entry.deaths, points: entry.points, headshots: entry.headshots },
      { kills: 0, deaths: 0, points: 0, headshots: 0 },
    )
  }
})
