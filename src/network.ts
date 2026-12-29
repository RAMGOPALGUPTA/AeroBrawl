import { Relay } from './relay'
import { Room, roomCode, clockwork } from '../shared/room.js'
export class Link {
  private relay: Relay
  private fallback: any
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
      clearTimeout(this.fallback)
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
    else if (this.relay) this.relay.send(m)
    else if (this.channel instanceof WebSocket) {
      if (this.channel.readyState === 1) this.channel.send(JSON.stringify(m))
    } else if (this.channel?.open) this.channel.send(m)
  }
  close() {
    this.stopped = true
    clearTimeout(this.fallback)
    this.relay?.close()
    clearTimeout(this.deadline)
    clearInterval(this.timer)
    this.channel?.close()
    this.peer?.destroy()
  }
  async open(request: any) {
    this.deadline = setTimeout(() => this.error('Connection timed out. Check the code or network.'), 18000)
    const transport = await fetch('/api/transport', { signal: AbortSignal.timeout(3000) })
      .then((r) => r.json())
      .then((m) => m.transport)
      .catch(() => false)
    if (this.stopped) return
    if (transport === 'socket') {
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
    const hybrid = transport === 'hybrid'
    const host = request.type === 'create',
      code = host ? roomCode() : request.code
    const key = 'aerobrawl-v1-' + code
    this.method = hybrid && host ? 'Direct + HTTPS' : 'Direct connection'
    const fallback = () => {
      if (this.ready || this.stopped || this.relay || host) return
      this.method = 'HTTPS relay'
      this.relay = new Relay(code, request, this.packet, this.error)
      this.peer?.destroy()
      this.relay.poll()
    }
    const startHost = () => {
      if (this.stopped || this.ready) return
      this.pid = this.room.join(request, (m) => {
        const snapshot = structuredClone(m)
        this.relay?.capture(snapshot)
        this.packet(snapshot)
      })
      this.timer = clockwork(() => this.room.tick())
      this.relay?.poll()
    }
    if (host) {
      this.room = new Room(code, request)
      if (hybrid) {
        this.relay = new Relay(code, request, this.packet, this.error, this.room)
        if (!(await this.relay.reserve())) return this.error('Room code taken. Create another room.')
        startHost()
      }
    } else if (hybrid) {
      this.fallback = setTimeout(fallback, 4600)
    }
    if (this.stopped) return
    let peer
    try {
      const { Peer } = await import('peerjs')
      peer = this.peer = host ? new Peer(key) : new Peer()
    } catch {
      if (!hybrid) this.error('Direct connections are unavailable')
      else if (!host) fallback()
      return
    }
    peer.on('error', (e) => {
      if (this.stopped || (host && this.ready)) return
      if (hybrid && !host && !this.ready) return fallback()
      if (!this.relay)
        this.error(e.type === 'peer-unavailable' ? 'Room not found' : 'Unable to connect to the host.')
    })
    peer.on('open', () => {
      if (this.stopped || (!host && this.relay)) return
      if (host) {
        if (!this.ready) startHost()
        const room = this.room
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
        c.on('open', () => {
          if (!this.relay) c.send(request)
        })
        c.on('data', (m) => {
          if (!this.relay) this.packet(m)
        })
        c.on('close', () => {
          if (hybrid && !this.ready) return fallback()
          if (!this.relay) this.error('The host left the room')
        })
        c.on('error', () => {
          if (hybrid && !this.ready) return fallback()
          if (!this.relay) this.error('Connection interrupted')
        })
      }
    })
  }
}
