import { pilot, cleanInput, makeWorld, DT, step } from './sim.js'
import { terrain } from './world.js'
export const roomCode = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (v) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v % 32],
  ).join('')
export class Room {
  constructor(code, options) {
    this.code = code
    this.config = {
      map: [0, 1, 2, 3, 4, 5].includes(options.map) ? options.map : 0,
      mode: [0, 1, 2, 3, 4, 5].includes(options.mode) ? options.mode : 0,
      seed: Math.trunc(options.seed) >>> 0,
    }
    this.members = new Map()
    this.n = 0
    this.inputs = {}
    this.ticks = 0
    this.state = null
    this.terrain = null
  }
  get host() {
    return this.members.keys().next().value
  }
  send(payload) {
    for (const member of this.members.values()) member.send(payload)
  }
  lobby() {
    for (const [id, m] of this.members)
      m.send({
        type: 'lobby',
        id,
        players: [...this.members.values()].map((m) => m.pilot),
        host: this.host,
        code: this.code,
        cfg: this.config,
      })
  }
  join(profile, send) {
    if (this.members.size >= 6 || this.state) {
      send({ type: 'error', message: this.state ? 'Match already started' : 'Room is full' })
      return null
    }
    const id = 'p' + ++this.n
    this.members.set(id, { pilot: pilot(id, profile), send })
    this.lobby()
    return id
  }
  leave(id) {
    this.members.delete(id)
    delete this.inputs[id]
    if (!this.state) this.lobby()
    else {
      this.state.planes = this.state.planes.filter((p) => p.id !== id)
      if (this.members.size === 1 && [0, 4].includes(this.config.mode) && !this.state.result) {
        this.state.result = 'Opponent left'
        this.state.winner = this.host
        this.send({ type: 'frame', state: this.state })
      }
    }
  }
  receive(id, msg) {
    if (!this.members.has(id) || !msg) return
    if (msg.type === 'input' && this.state) {
      this.inputs[id] = cleanInput(msg)
      return
    }
    if (id !== this.host) return
    if (msg.type === 'rematch' && this.state?.result) {
      this.state = null
      this.inputs = {}
      this.lobby()
    }
    if (msg.type === 'start' && !this.state && this.members.size >= 2) {
      this.terrain = terrain(this.config.map, this.config.seed)
      this.state = makeWorld(
        this.config,
        [...this.members.values()].map((m) => m.pilot),
        this.terrain,
      )
      this.send({ type: 'start', cfg: this.config, state: this.state })
    }
  }
  tick() {
    if (!this.state || this.state.result) return
    step(this.state, this.terrain, this.inputs, DT)
    if (++this.ticks % 3 === 0 || this.state.result) {
      this.send({ type: 'frame', state: this.state })
      this.state.events = []
    }
  }
}
export function clockwork(tick) {
  let last = performance.now(),
    acc = 0
  return setInterval(() => {
    const now = performance.now()
    acc += Math.min(0.2, (now - last) / 1000)
    last = now
    while (acc >= DT) {
      tick()
      acc -= DT
    }
  }, 1000 / 60)
}
