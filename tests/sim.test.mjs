import test from 'node:test'
import assert from 'node:assert/strict'
import { pilot, cleanInput, makeWorld, step, fly, DT, victory } from '../shared/sim.js'
import { maps, jets, spec, terrain, pads } from '../shared/world.js'

const seed = 8457,
  worlds = maps.map((_, map) => terrain(map, seed))
const fresh = (mode = 0, map = 0, jet = 0, kit = 0) =>
  makeWorld({ map, seed, mode }, [pilot('p1', { name: 'Pilot', jet, kit })], worlds[map])
const run = (s, n, keys = {}) => {
  const inputs = { p1: cleanInput(keys) }
  for (let i = 0; i < n; i++) step(s, worlds[s.map], inputs)
}
test('landmarks are level and generation is reproducible across clients', () => {
  for (const [i, l] of worlds.entries()) {
    assert.deepEqual(l.H, terrain(i, seed).H)
    assert.notDeepEqual(l.H, terrain(i, seed + 1).H)
    for (const p of pads) assert.equal(l.ground(p.x, p.z), p.y)
  }
})
test('all 36 aircraft / sector combinations can depart under boost', () => {
  for (let j = 0; j < jets.length; j++)
    for (let m = 0; m < maps.length; m++) {
      const s = fresh(6, m, j)
      assert.ok(s.planes[0].grounded)
      run(s, 24 * 60, { boost: true })
      const p = s.planes[0]
      assert.equal(p.deaths, 0)
      assert.ok(!p.grounded && p.y > 200)
    }
})
test('loadout changes affect speed, armor, magazines and handling', () => {
  for (let i = 0; i < 6; i++) {
    const b = spec(i, 0),
      a = spec(i, 2),
      k = spec(i, 3)
    assert.ok(spec(i, 1).agility > b.agility && a.hp > b.hp && a.mass > b.mass)
    assert.ok(k.missiles > b.missiles && k.bombs > b.bombs)
  }
  const a = fresh(0, 0, 0),
    b = fresh(0, 0, 0, 2)
  run(a, 30, { boost: true })
  run(b, 30, { boost: true })
  assert.ok(a.planes[0].speed > b.planes[0].speed)
})
test('gear compression and rearming only on a controlled runway landing', () => {
  const p = fresh(6).planes[0]
  Object.assign(p, { y: 42.15, pitch: -0.1, speed: 111, grounded: false, ammo: 1, hp: 7 })
  assert.ok(fly(p, cleanInput({ brake: true }), worlds[0], DT))
  assert.ok(p.grounded && p.compression === 1 && p.hp === p.full && p.ammo > 1)
  Object.assign(p, { y: 42.15, pitch: -0.6, speed: 211, grounded: false })
  assert.equal(fly(p, cleanInput({ pitch: -1 }), worlds[0], DT), false)
})
test('guns consume ammo and lead targets, missiles lock and flares divert them', () => {
  const s = fresh(),
    p = s.planes[0]
  run(s, 1, { fire: true, rocket: true })
  assert.ok(p.ammo < 280)
  assert.equal(p.missiles, 8)
  run(s, 43, { rocket: true })
  assert.equal(p.missiles, 7)
  const missile = s.shots.find((b) => b.type === 'missile')
  const victim = s.planes.find((a) => a.id === missile.aim)
  victim.flareTime = 1
  run(s, 1)
  assert.equal(missile.aim, '')
  run(s, 160, { fire: true })
  assert.ok(p.kills > 0 || s.planes.some((q) => q.bot && q.hp < q.full))
})
test('a bomb inherits velocity, falls under gravity and destroys a relay on impact', () => {
  const s = fresh(1),
    p = s.planes[0],
    b = s.pads[1]
  Object.assign(p, { x: b.x, z: b.z - 25, y: b.y + 30, pitch: -0.44, speed: 100, assist: false })
  run(s, 1, { bomb: true, pitch: -1 })
  assert.ok(b.hp <= 0)
  assert.equal(p.bombs, 4)
  Object.assign(p, { y: 1050, pitch: 0 })
  run(s, 41)
  run(s, 1, { bomb: true })
  const shot = s.shots.find((b) => b.type === 'bomb'),
    before = shot.vy
  run(s, 6)
  assert.ok(Math.abs(shot.vy - before + 0.981) < 1e-6)
})
test('mission outcomes, ordered race checkpoints and boss victory', () => {
  const strike = fresh(1)
  strike.pads.slice(1).forEach((b) => (b.hp = 0))
  run(strike, 1)
  assert.ok(victory(strike, 'p1'))
  const defense = fresh(2)
  defense.pads[0].hp = 0
  run(defense, 1)
  assert.equal(defense.result, 'Base lost')
  const survival = fresh(3)
  survival.planes[0].hp = 0
  run(survival, 1)
  assert.equal(survival.result, 'Squad down')
  const race = fresh(4)
  Object.assign(race.planes[0], race.gates[2])
  run(race, 1)
  assert.equal(race.planes[0].gate, 0)
  for (const g of race.gates) {
    Object.assign(race.planes[0], g)
    run(race, 1)
  }
  assert.equal(race.winner, 'p1')
  const hunt = fresh(5)
  hunt.planes.find((p) => p.boss).hp = 0
  run(hunt, 1)
  assert.ok(victory(hunt, 'p1'))
})
test('simulation remains finite and bounded across maps, modes and inputs', () => {
  for (let m = 0; m < 7; m++) {
    const s = fresh(m, m % 6, m % 6)
    for (let n = 0; n < 40; n++) {
      run(s, 60, {
        turn: Math.sin(n),
        pitch: Math.cos(n),
        boost: n % 3 === 0,
        fire: true,
        bomb: true,
        rocket: true,
      })
      assert.ok(s.events.length <= 40)
      assert.ok(s.planes.every((p) => [p.x, p.y, p.z, p.speed, p.hp].every(Number.isFinite)))
    }
  }
})
test('resupply, pursuit and radar targets follow game rules', () => {
  const s = fresh(1),
    p = s.planes[0]
  p.missiles = 1
  p.hp = 36
  s.supply = { x: p.x, z: p.z, y: p.y, id: 'supply', expires: 12 }
  run(s, 1, { track: true })
  assert.equal(p.missiles, 8)
  assert.equal(p.hp, 81)
  assert.equal(s.supply, null)
  assert.ok(s.events.some((e) => e.type === 'pickup'))
  const t = fresh(4)
  run(t, 500, { track: true })
  assert.ok(t.planes[0].gate > 0)
})
