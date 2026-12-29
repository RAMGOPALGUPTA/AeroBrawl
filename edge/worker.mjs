// Short-lived mailboxes for networks that cannot establish a direct data channel.
// Only the host can publish the world. Guests can replace their own input slot.
const reply = (value, status = 200) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } })
export async function relay(request, DB) {
  const now = Date.now()
  if (request.method !== 'POST' || !request.headers.get('content-type')?.startsWith('application/json'))
    return reply({}, 405)
  if (request.headers.get('sec-fetch-site') === 'cross-site') return reply({}, 403)
  const raw = await request.text()
  if (raw.length > 90000) return reply({}, 413)
  const { code, secret, seat, kind, data } = JSON.parse(raw)
  if (
    !/^[A-HJ-NP-Z2-9]{6}$/.test(code) ||
    !/^[a-f0-9-]{36}$/.test(secret) ||
    !(seat === 'host' || /^[a-f0-9-]{36}$/.test(seat))
  )
    return reply({}, 400)
  const host = seat === 'host'
  const stmt = (q, ...values) => DB.prepare(q).bind(...values)
  if (kind === 'leave') {
    await stmt('DELETE FROM air_relay WHERE code=? AND seat=? AND secret=?', code, seat, secret).run()
    return reply({})
  }
  const payload = JSON.stringify(data)
  if (!payload || (!host && payload.length > 1100)) return reply({}, 413)
  if (kind === 'create' && host) {
    const result = await DB.batch([
      stmt(
        'DELETE FROM air_relay WHERE rowid IN (SELECT rowid FROM air_relay WHERE updated < ? LIMIT 100)',
        now - 60000,
      ),
      stmt("INSERT OR IGNORE INTO air_relay VALUES(?, 'host', ?, ?, ?)", code, secret, payload, now),
    ])
    return reply({ ok: result[1].meta.changes === 1 })
  }
  if (host) {
    const [update, guests] = await DB.batch([
      stmt(
        "UPDATE air_relay SET payload=?,updated=? WHERE code=? AND seat='host' AND secret=?",
        payload,
        now,
        code,
        secret,
      ),
      stmt(
        "SELECT seat,payload FROM air_relay WHERE code=? AND seat!='host' AND updated>? LIMIT 6",
        code,
        now - 14000,
      ),
    ])
    return update.meta.changes
      ? reply({ guests: guests.results.map((r) => ({ seat: r.seat, data: JSON.parse(r.payload) })) })
      : reply({}, 403)
  }
  const [room, updated] = await DB.batch([
    stmt("SELECT payload FROM air_relay WHERE code=? AND seat='host' AND updated>?", code, now - 17000),
    stmt(
      `INSERT INTO air_relay(code,seat,secret,payload,updated)
 SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM air_relay WHERE code=? AND seat='host' AND updated>?)
 AND (EXISTS(SELECT 1 FROM air_relay WHERE code=? AND seat=? AND secret=?) OR
 (SELECT COUNT(*) FROM air_relay WHERE code=? AND updated>?)<7)
 ON CONFLICT(code,seat) DO UPDATE SET payload=excluded.payload,updated=excluded.updated
 WHERE air_relay.secret=excluded.secret`,
      code,
      seat,
      secret,
      payload,
      now,
      code,
      now - 17000,
      code,
      seat,
      secret,
      code,
      now - 14000,
    ),
  ])
  if (!room.results.length) return reply({ error: 'Room not found' })
  if (!updated.meta.changes) return reply({ error: 'Room full' })
  const packet = JSON.parse(room.results[0].payload)
  return reply({ id: packet.seats?.[seat] || null, lobby: packet.lobby, frame: packet.frame })
}
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path === '/api/transport') return reply({ transport: 'hybrid' })
    if (path === '/api/relay') {
      try {
        return await relay(request, env.DB)
      } catch {
        return reply({ error: 'Relay unavailable' }, 400)
      }
    }
    const file = assets[path === '/' ? '/index.html' : path]
    if (!Array.isArray(file)) return new Response('Not found', { status: 404 })
    const bytes = Uint8Array.from(atob(file[1]), (c) => c.charCodeAt(0))
    return new Response(bytes, {
      headers: {
        'Content-Type': file[0],
        'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      },
    })
  },
}
