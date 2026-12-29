import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { WebSocketServer, WebSocket } from 'ws'
import { Room, roomCode, clockwork } from './shared/room.js'
import { pathToFileURL } from 'node:url'

export function createGameServer(vite = null) {
  const root = resolve('dist'),
    rooms = new Map()
  const http = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://game.local').pathname
      if (path === '/api/transport') {
        res.setHeader('Content-Type', 'application/json')
        res.end('{"transport":"socket"}')
        return
      }
      if (vite) return vite.middlewares(req, res)
      const file = resolve(root, '.' + (path === '/' ? '/index.html' : decodeURIComponent(path)))
      if (!file.startsWith(root + sep)) throw Error()
      res.setHeader(
        'Content-Type',
        {
          '.html': 'text/html',
          '.css': 'text/css',
          '.js': 'text/javascript',
          '.woff2': 'font/woff2',
          '.webp': 'image/webp',
          '.svg': 'image/svg+xml',
        }[extname(file)] || 'application/octet-stream',
      )
      res.end(await readFile(file))
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  const ws = new WebSocketServer({
    server: http,
    path: '/live',
    maxPayload: 2048,
    perMessageDeflate: false,
  })
  ws.on('connection', (socket) => {
    let room,
      id,
      burst = 0,
      since = Date.now()
    const send = (m) => {
      if (
        socket.readyState === WebSocket.OPEN &&
        (socket.bufferedAmount < 200000 || m.type !== 'frame' || m.state.result)
      )
        socket.send(JSON.stringify(m))
    }
    const deadline = setTimeout(() => {
      if (!id) socket.close()
    }, 15000)
    socket.on('message', (raw) => {
      if (Date.now() - since > 1000) {
        since = Date.now()
        burst = 0
      }
      if (++burst > 120) return socket.close(1008)
      try {
        const m = JSON.parse(raw.toString())
        if (id) return room.receive(id, m)
        if (m?.type === 'create' || m?.type === 'quick') {
          if (m.type === 'quick')
            room = [...rooms.values()].find((r) => r.quick && !r.state && r.members.size < 6)
          if (!room) {
            if (rooms.size >= 128) return send({ type: 'error', message: 'Server is busy' })
            let code = roomCode()
            while (rooms.has(code)) code = roomCode()
            room = new Room(code, m)
            room.quick = m.type === 'quick'
            rooms.set(code, room)
          }
        } else if (m?.type === 'join') room = rooms.get(m.code)
        if (!room) return send({ type: 'error', message: 'Room not found' })
        id = room.join(m, send)
      } catch {
        socket.close(1007)
      }
    })
    socket.on('error', () => socket.terminate())
    socket.on('close', () => {
      clearTimeout(deadline)
      if (id) {
        room.leave(id)
        if (!room.members.size) rooms.delete(room.code)
      }
    })
  })
  const timer = clockwork(() => {
    for (const r of rooms.values()) r.tick()
  })
  const ping = setInterval(() => {
    for (const s of ws.clients) {
      if (s.waiting) {
        s.terminate()
        continue
      }
      s.waiting = true
      s.once('pong', () => (s.waiting = false))
      s.ping()
    }
  }, 20000)
  http.once('close', () => {
    clearInterval(timer)
    clearInterval(ping)
    ws.close()
  })
  return http
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const vite = process.argv.includes('--dev')
    ? await (
        await import('vite')
      ).createServer({ server: { middlewareMode: true, hmr: false, allowedHosts: true }, appType: 'spa' })
    : null
  const server = createGameServer(vite)
  const port = Number(process.env.PORT || process.argv[process.argv.indexOf('--port') + 1]) || 5173
  server.listen(port, '0.0.0.0', () => console.log('AeroBrawl listening on http://localhost:' + port))
}
