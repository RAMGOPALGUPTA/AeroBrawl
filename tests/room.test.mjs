import test from 'node:test'
import assert from 'node:assert/strict'
import { WebSocket } from 'ws'
import { once } from 'node:events'
import { Room, roomCode } from '../shared/room.js'
import { createGameServer } from '../server.mjs'
test('room authority, input validation, team size, rematch and host migration', () => {
  const room = new Room(roomCode(), { map: 1, mode: 0, seed: 7 })
  const ids = Array.from({ length: 6 }, (_, i) => room.join({ name: 'Guest ' + i, jet: i }, () => {}))
  assert.equal(
    room.join({}, () => {}),
    null,
  )
  room.receive(ids[2], { type: 'start' })
  assert.equal(room.state, null)
  room.leave(ids[0])
  assert.equal(room.host, ids[1])
  room.receive(ids[1], { type: 'start' })
  assert.equal(room.state.planes.length, 5)
  room.receive(ids[1], { type: 'input', x: 500, hp: 99999, turn: 500, fire: true })
  assert.deepEqual(room.inputs[ids[1]].turn, 1)
  assert.equal(room.inputs[ids[1]].hp, undefined)
  const [a, b] = room.state.planes
  assert.notEqual(a.x, b.x)
  room.state.result = 'Time expired'
  room.receive(ids[1], { type: 'rematch' })
  assert.equal(room.state, null)
  room.receive(ids[1], { type: 'start' })
  assert.equal(room.state.t, 0)
})
function until(socket, fn) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off('message', receive)
      reject(Error('packet timeout waiting for ' + fn))
    }, 3500)
    function receive(data) {
      const m = JSON.parse(data)
      if (fn(m)) {
        clearTimeout(timeout)
        socket.off('message', receive)
        resolve(m)
      }
    }
    socket.on('message', receive)
  })
}
test('two real WebSocket clients create, join, exchange authoritative frames, disconnect and regroup', async (t) => {
  const server = createGameServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'ws://127.0.0.1:' + server.address().port + '/live'
  const a = new WebSocket(url),
    b = new WebSocket(url)
  t.after(() => {
    a.terminate()
    b.terminate()
    server.close()
  })
  await Promise.all([once(a, 'open'), once(b, 'open')])
  const send = (ws, obj) => ws.send(JSON.stringify(obj))
  const lobby = until(a, (m) => m.type === 'lobby')
  send(a, { type: 'create', mode: 0, map: 1, seed: 8457, name: 'Pilot A', jet: 2 })
  const host = await lobby
  assert.match(host.code, /^[A-HJ-NP-Z2-9]{6}$/)
  const error = until(b, (m) => m.type === 'error')
  send(b, { type: 'join', code: '---' })
  await error
  const pair = until(a, (m) => m.players?.length === 2),
    guest = until(b, (m) => m.type === 'lobby')
  send(b, { type: 'join', code: host.code, name: 'Pilot B', jet: 3 })
  assert.equal((await pair).players[1].jet, 3)
  assert.notEqual((await guest).id, host.id)
  const startA = until(a, (m) => m.type === 'start'),
    startB = until(b, (m) => m.type === 'start')
  send(a, { type: 'start' })
  assert.deepEqual((await startA).state, (await startB).state)
  const flight = (m) => m.type === 'frame' && m.state.planes[1].ammo < 440
  const frameA = until(a, flight),
    frameB = until(b, flight)
  send(b, { type: 'input', turn: 1, fire: true, hp: 100000 })
  const state = (await frameA).state
  assert.deepEqual(state, (await frameB).state)
  assert.equal(state.planes[1].hp, 190)
  assert.ok(state.planes[1].bank < 0)
  const final = until(a, (m) => m.state?.result === 'Opponent left')
  b.close()
  assert.equal((await final).state.winner, host.id)
  const again = until(a, (m) => m.type === 'lobby')
  send(a, { type: 'rematch' })
  assert.equal((await again).players.length, 1)
})
