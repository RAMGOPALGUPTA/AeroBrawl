import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { relay } from '../edge/worker.mjs'

test('HTTPS relay limits room control to the host and isolates guest inputs', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync(new URL('../drizzle/0000_relay.sql', import.meta.url), 'utf8'))
  const DB = {
    prepare(sql) {
      return {
        bind(...args) {
          const q = db.prepare(sql)
          return {
            run: () => (sql.startsWith('SELECT') ? { results: q.all(...args) } : { meta: q.run(...args) }),
          }
        },
      }
    },
    batch(items) {
      return items.map((it) => it.run())
    },
  }
  const host = { seat: 'host', secret: crypto.randomUUID() },
    guest = { seat: crypto.randomUUID(), secret: crypto.randomUUID() }
  async function call(auth, kind, data = {}, status = 200) {
    const response = await relay(
      new Request('https://game.example/api/relay', {
        method: 'POST',
        body: JSON.stringify({ code: 'ABCDEF', kind, data, ...auth }),
        headers: { 'content-type': 'application/json', origin: 'https://game.example' },
      }),
      DB,
    )
    assert.equal(response.status, status)
    return response.json()
  }
  assert.equal((await call(guest, 'guest')).error, 'Room not found')
  assert.equal((await call(host, 'create')).ok, true)
  const other = { ...host, secret: crypto.randomUUID() }
  assert.equal((await call(other, 'create')).ok, false)
  await call(other, 'host', {}, 403)
  const input = { input: { boost: true } }
  await call(guest, 'guest', input)
  const frame = { t: 0.25 },
    state = { seats: { [guest.seat]: 'p2' }, frame }
  assert.deepEqual((await call(host, 'host', state)).guests, [{ seat: guest.seat, data: input }])
  assert.deepEqual(await call(guest, 'guest', input), { id: 'p2', frame })
  await call({ ...guest, secret: crypto.randomUUID() }, 'leave')
  assert.equal((await call(host, 'host', state)).guests.length, 1)
  await call(guest, 'leave')
  assert.deepEqual((await call(host, 'host', state)).guests, [])
  await call(host, 'leave')
  assert.equal((await call(guest, 'guest')).error, 'Room not found')
})
