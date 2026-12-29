import { Room } from '../shared/room.js'
// HTTPS fallback. Keep at most one request outstanding per pilot, sample
// the latest state and never replay stale controls from disconnected guests.
export class Relay {
  private key = crypto.randomUUID()
  private seat: string
  private stopped = false
  private inputs: any = {}
  private seats = new Map<string, string>()
  private lobby: any
  private frame: any
  private playing = false
  private lastLobby = ''
  private lastEvent = 0
  private events: any[] = []
  private failures = 0
  constructor(
    private code: string,
    private request: any,
    private packet: (m: any) => void,
    private fail: (msg: string) => void,
    private room?: Room,
  ) {
    this.seat = room ? 'host' : crypto.randomUUID()
  }
  private async exchange(kind, data = null) {
    const res = await fetch('/api/relay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: this.code, kind, seat: this.seat, secret: this.key, data }),
      signal: AbortSignal.timeout(3800),
      keepalive: kind === 'leave',
    })
    if (!res.ok) throw Error('Relay unavailable')
    return res.json()
  }
  async reserve() {
    return (await this.exchange('create', {})).ok
  }
  send(input) {
    this.inputs = input
  }
  capture(packet) {
    if (packet.type === 'lobby') {
      this.lobby = packet
      this.frame = null
      this.events = []
    }
    if (packet.type === 'start' || packet.type === 'frame') {
      this.events.push(...packet.state.events)
      this.events = this.events.slice(-24)
      this.frame = { ...packet.state, events: this.events }
    }
  }
  close() {
    if (this.stopped) return
    this.stopped = true
    this.exchange('leave').catch(() => {})
  }
  async poll() {
    if (this.stopped) return
    const start = performance.now()
    let period = 650
    try {
      if (this.room) {
        const data = {
          lobby: this.lobby,
          seats: Object.fromEntries(this.seats),
          frame: this.seats.size ? this.frame : null,
        }
        const { guests } = await this.exchange('host', data)
        if (this.stopped) return
        for (const [key, id] of this.seats)
          if (!guests.some((g) => g.seat === key)) {
            this.seats.delete(key)
            if (id) this.room.leave(id)
          }
        for (const guest of guests) {
          if (!this.seats.has(guest.seat)) {
            const id = this.room.join(guest.data?.profile || {}, () => {})
            this.seats.set(guest.seat, id || 'closed')
          }
          const id = this.seats.get(guest.seat)
          if (id && id !== 'closed') this.room.receive(id, { ...guest.data?.input, type: 'input' })
        }
        if (this.seats.size) period = this.frame && !this.frame.result ? 95 : 340
      } else {
        const { id, lobby, frame, error } = await this.exchange('guest', {
          profile: this.request,
          input: this.inputs,
        })
        if (this.stopped) return
        if (error || id === 'closed') {
          this.fail(error || 'Match has started or the room is full')
          return
        }
        if (id && lobby) {
          const key = JSON.stringify(lobby)
          if ((!frame && (this.playing || key !== this.lastLobby)) || !this.lastLobby) {
            this.packet({ ...lobby, id, type: 'lobby' })
            this.lastLobby = key
            this.playing = false
            this.lastEvent = 0
          }
          if (frame) {
            const first = !this.playing
            this.playing = true
            frame.events = frame.events.filter((e) => e.id > this.lastEvent)
            for (const e of frame.events) this.lastEvent = Math.max(this.lastEvent, e.id)
            this.packet({ type: first ? 'start' : 'frame', state: frame })
            period = frame.result ? 800 : 95
          } else period = 310
        } else period = 250
      }
      this.failures = 0
    } catch {
      if (++this.failures > 3) {
        this.fail('Relay connection interrupted')
        return
      }
    }
    if (!this.stopped) setTimeout(() => this.poll(), Math.max(10, period - (performance.now() - start)))
  }
}
