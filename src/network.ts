import { Room, roomCode, clockwork } from '../shared/room.js'
export class Link {
  private peer: any
  private channel: any
  private timer: any
  private deadline: any
  private room: Room
  private pid: string
  private stopped = false
  private ready = false
  method = 'Connecting'
  constructor(
    private onPacket: (m: any) => void,
    private fail: (msg: string) => void,
  ) {}
  private error = (msg: string) => {
    if (!this.stopped) {
      this.close()
      this.fail(msg)
    }
  }
  private packet = (m: any) => {
    if (this.stopped || !m || typeof m !== 'object') return
    if (m.type === 'error') return this.error(String(m.message))
    if (m.type === 'lobby') {
      clearTimeout(this.deadline)
      this.ready = true
    }
    try {
      this.onPacket(m)
    } catch {
      this.error('Incompatible room data')
    }
  }
  send(m: any) {
    if (this.stopped) return
    if (this.room) this.room.receive(this.pid, m)
    else if (this.channel instanceof WebSocket) {
      if (this.channel.readyState === 1) this.channel.send(JSON.stringify(m))
    } else if (this.channel?.open) this.channel.send(m)
  }
  close() {
    this.stopped = true
    clearTimeout(this.deadline)
    clearInterval(this.timer)
    this.channel?.close()
    this.peer?.destroy()
  }
  async open(request: any) {
    this.deadline = setTimeout(() => this.error('Connection timed out. Check the code or network.'), 18000)
    const socket = await fetch('/api/transport', { signal: AbortSignal.timeout(3000) })
      .then((r) => r.json())
      .then((m) => m.transport === 'socket')
      .catch(() => false)
    if (this.stopped) return
    if (socket) {
      this.method = 'Dedicated server'
      const ws = (this.channel = new WebSocket(
        (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/live',
      ))
      ws.onopen = () => this.send(request)
      ws.onmessage = (e) => this.packet(JSON.parse(e.data))
      ws.onclose = () => this.error('Game server disconnected')
      ws.onerror = () => this.error('Could not reach the game server')
      return
    }
    this.method = 'Direct connection'
    const { Peer } = await import('peerjs')
    if (this.stopped) return
    const host = request.type === 'create',
      code = host ? roomCode() : request.code
    const key = 'aerobrawl-v1-' + code
    const peer = (this.peer = host ? new Peer(key) : new Peer())
    peer.on('error', (e) => {
      if (!host || !this.ready)
        this.error(
          e.type === 'peer-unavailable'
            ? 'Room not found'
            : 'Direct connection failed. Check network access.',
        )
    })
    peer.on('open', () => {
      if (this.stopped || this.ready) return
      if (host) {
        const room = (this.room = new Room(code, request))
        this.pid = room.join(request, (m) => this.packet(structuredClone(m)))
        this.timer = clockwork(() => room.tick())
        peer.on('connection', (conn) => {
          let id = null
          const limit = setTimeout(() => {
            if (!id) conn.close()
          }, 9000)
          conn.on('data', (m: any) => {
            if (!id && m?.type === 'join')
              id = room.join(m, (p) => {
                if (conn.open) conn.send(p)
              })
            else if (id) room.receive(id, m)
          })
          conn.on('close', () => {
            clearTimeout(limit)
            if (id) room.leave(id)
          })
        })
      } else {
        const c = (this.channel = peer.connect(key, { reliable: true }))
        c.on('open', () => c.send(request))
        c.on('data', this.packet)
        c.on('close', () => this.error('The host left the room'))
        c.on('error', () => this.error('Connection interrupted'))
      }
    })
  }
}
