import { clamp, dist, angle, rng, pads, spec, guns, modes, terrain } from './world.js'
const { sin, cos, atan2, hypot, abs, PI } = Math
export const DT = 1 / 60
export const callsign = (n) =>
  String(n || '')
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .trim()
    .slice(0, 14) || 'Pilot'
const idx = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : 0)
export const pilot = (id, o) => ({
  id,
  name: callsign(o.name),
  jet: idx(o.jet, 5),
  kit: idx(o.kit, 3),
  color: idx(o.color, 5),
  assist: o.assist !== false,
})
export const cleanInput = (c) => ({
  turn: clamp(Number(c?.turn) || 0, -1, 1),
  pitch: clamp(Number(c?.pitch) || 0, -1, 1),
  track: !!c?.track,
  roll: clamp(Number(c?.roll) || 0, -1, 1),
  boost: !!c?.boost,
  brake: !!c?.brake,
  fire: !!c?.fire,
  rocket: !!c?.rocket,
  bomb: !!c?.bomb,
  flare: !!c?.flare,
})
export function direction(p) {
  return { x: sin(p.yaw) * cos(p.pitch), y: sin(p.pitch), z: cos(p.yaw) * cos(p.pitch) }
}
const offset = (a, v, d) => ({ x: a.x + v.x * d, y: a.y + v.y * d, z: a.z + v.z * d })
function reset(p, x, y, z, yaw) {
  const a = spec(p.jet, p.kit)
  Object.assign(p, {
    x,
    y,
    z,
    yaw,
    pitch: 0,
    bank: 0,
    spin: 0,
    rollCD: 0,
    speed: 156,
    throttle: 0.62,
    hp: a.hp,
    full: a.hp,
    ammo: a.ammo,
    missiles: a.missiles,
    bombs: a.bombs,
    gunCD: 0,
    rocketCD: 0,
    bombCD: 0,
    flareCD: 0,
    flareTime: 0,
    heat: 0,
    hot: false,
    boost: false,
    dead: 0,
    shield: 1.6,
    gear: false,
    grounded: false,
    target: '',
    lock: 0,
    reload: 0,
    hit: 0,
    contact: 0,
    compression: 0,
    departure: false,
  })
  if (p.boss) {
    p.hp = p.full = 870
    p.speed = 92
  }
  if (p.bot && !p.boss) p.hp = p.full = 78
}
export function makeWorld(cfg, roster, land = terrain(cfg.map, cfg.seed)) {
  const { mode, map, seed } = cfg
  const r = rng(seed)
  const s = {
    mode,
    map,
    seed,
    t: 0,
    planes: [],
    shots: [],
    events: [],
    pads: pads.map((p, i) => ({
      ...p,
      id: 'r' + i,
      station: true,
      hp: i ? 145 : 350,
      full: i ? 145 : 350,
      name: i ? 'Relay ' + i : 'Home base',
    })),
    wave: 1,
    clock: modes[mode][2],
    result: '',
    winner: '',
    gates: [],
    seq: 0,
    supply: null,
    dropAt: 18,
  }
  const peak = (x, z) => land.ground(x, z)
  for (let i = 0; i < 13; i++) {
    const x = i < 2 ? i * 120 : Math.sin((i - 1) * 0.57) * 1800 + (r() - 0.5) * 650,
      z = -2200 + i * 650
    s.gates.push({
      x,
      z,
      y: Math.max(380, peak(x, z) + 240, peak(x, z - 260) + 160, peak(x, z + 260) + 160),
    })
  }
  roster.forEach((u, i) => {
    const p = { ...u, kills: 0, deaths: 0, gate: 0, score: 0 }
    const dueling = mode === 0 && roster.length > 1,
      theta = (i * 2 * PI) / roster.length
    const x = dueling ? 2200 * sin(theta) : i * 52,
      z = dueling ? -2200 * cos(theta) : -3100
    reset(
      p,
      x,
      mode === 4 ? s.gates[0].y : Math.max(peak(x, z) + 330, map === 2 ? 1120 : 750),
      z,
      dueling ? -theta : 0,
    )
    if (mode === 6 || (cfg.runway && roster.length === 1))
      Object.assign(p, { y: 42.1, z: -3910, speed: 0, grounded: true, gear: true, throttle: 0 })
    s.planes.push(p)
  })
  if (mode === 0 && roster.length === 1) addBots(s, land, 3)
  if (mode === 1) addBots(s, land, 2)
  if (mode === 2 || mode === 3) addBots(s, land, 2 + Math.floor(roster.length / 2))
  if (mode === 5) {
    addBots(s, land, 1, true)
    addBots(s, land, 2)
  }
  return s
}
function addBots(s, land, count, boss = false) {
  const player = s.planes.find((p) => !p.bot)
  for (let i = 0; i < count; i++) {
    const n = ++s.seq,
      a = {
        ...pilot('ai' + n, {
          name: boss ? 'Atlas' : ['Rook', 'Merlin', 'Echo', 'Razor', 'Talon', 'Jinx'][n % 6] + ' ' + n,
          jet: boss ? 3 : (n + s.map) % 6,
          color: 4,
        }),
        bot: true,
        boss,
        kills: 0,
        deaths: 0,
        gate: 0,
        score: 0,
      }
    const x = i === 0 && !s.t && (!s.planes.some((p) => p.boss) || boss) ? 25 : Math.sin(n * 2.1) * 1850,
      z = player.z + 1200 + i * 680
    reset(
      a,
      x,
      Math.max(player.y + sin(i) * 165, land.ground(x, z) + 260, player.grounded ? 720 : 0),
      clamp(z, -5500, 5500),
      PI + 0.2 * sin(n),
    )
    if (s.mode === 2) {
      a.z = 650 + i * 520
      a.y = Math.max(a.y, land.ground(x, a.z) + 200)
    }
    s.planes.push(a)
  }
}
export const foe = (s, a, b) => a !== b && b.hp > 0 && (a.bot !== b.bot || (!a.bot && s.mode === 0))
export function target(s, p, cone = 0.75) {
  let best = 0,
    obj = null
  const v = direction(p)
  for (const b of s.planes.concat(s.mode === 1 && !p.bot ? s.pads.slice(1) : [])) {
    if (b.station ? b.hp <= 0 : !foe(s, p, b)) continue
    const d = dist(p, b),
      dot = ((b.x - p.x) * v.x + (b.y - p.y) * v.y + (b.z - p.z) * v.z) / Math.max(d, 0.1)
    const score = dot - (0.046 * d) / 2500
    if (dot > cone && score > best && d < 3350) {
      best = score
      obj = b
    }
  }
  return obj
}
function event(s, type, p, extra = {}) {
  s.events.push({ id: ++s.seq, type, x: p.x, y: p.y, z: p.z, who: p.id, ...extra })
}
function hurt(s, b, dmg, p) {
  if (b.hp <= 0 || b.shield > 0 || s.result) return
  b.hp = Math.max(0, b.hp - dmg)
  b.hit = 0.2
  if (p && p !== b) {
    p.contact = 0.17
    p.score += Math.ceil(dmg)
  }
  if (b.hp > 0) return
  event(s, 'blast', b, { by: p?.id || '', victim: b.name })
  b.dead = 3
  if (!b.station) b.deaths++
  if (p && p !== b) {
    if (!b.station) p.kills++
    p.score += 200
  }
  if (s.mode === 0 && p?.kills >= 6) {
    s.winner = p.id
    s.result = 'Score limit'
  }
}
function botControls(s, p, land) {
  const pilots = s.planes.filter((q) => !q.bot && q.hp > 0)
  let q = pilots.sort((a, b) => dist(p, a) - dist(p, b))[0] || pads[0]
  if (s.mode === 2 && p.id.charCodeAt(2) % 2 === 1) q = s.pads[0]
  if (p.boss) q = { x: 2300 * cos(s.t * 0.05), z: 2200 * sin(s.t * 0.05), y: 1300 }
  const d = dist(p, q),
    yaw = angle(atan2(q.x - p.x, q.z - p.z) - p.yaw)
  const f = direction(p),
    a = offset(p, f, 410),
    safe = land.ground(a.x, a.z) + 170
  const desired = Math.max(safe, q.y + (q.station ? 90 : sin(s.t * 0.57 + p.x * 0.002) * 72))
  const dy = atan2(desired - p.y, Math.max(240, d))
  return {
    turn: clamp(yaw * 1.8, -1, 1),
    pitch: clamp(dy * 1.8, -0.8, 0.95),
    fire: abs(yaw) < 0.19 && d < 1280 && sin(s.t * 2.1) > 0.33,
    rocket: d < 1650 && abs(yaw) < 0.3 && s.t > 8 && sin(s.t * 0.6) > 0.84,
    brake: d < 380 && p.speed > 125,
  }
}
export function fly(p, c, land, dt) {
  const a = spec(p.jet, p.kit)
  p.boost = !!c.boost && !c.brake
  const goal = c.brake ? 0 : p.boost ? 1 : p.grounded ? 0 : 0.53
  p.throttle += (goal - p.throttle) * dt * 4
  const density = 1.225 * Math.exp(-p.y / 8500),
    dynamic = 0.5 * density * p.speed * p.speed * a.area
  const weight = 9.81 * a.mass
  const liftLimit = (dynamic * 1.55) / weight
  const drag = dynamic * (0.047 + 0.018 * Math.abs(sin(p.bank)) + (c.brake ? 0.23 : 0))
  const thrust = p.throttle * a.thrust * 1000 * (p.boost ? 1.45 : 1) * (0.8 + (0.2 * p.hp) / p.full)
  p.speed = clamp(
    p.speed + dt * ((thrust - drag) / a.mass - 9.81 * sin(p.pitch) - (p.grounded ? (c.brake ? 19 : 1) : 0)),
    p.grounded ? 0 : 56,
    515,
  )
  if (p.grounded) {
    p.compression = Math.max(0, p.compression - 2.5 * dt)
    p.y = 42.1 - p.compression * 0.38
    p.pitch = 0
    p.bank = 0
    p.yaw = cos(p.yaw) >= 0 ? 0 : PI
    if (p.speed > 77 && (c.boost || c.pitch > 0.2)) {
      p.grounded = false
      p.departure = true
      p.pitch = 0.24
      p.y = 42.5
    }
  } else {
    const rate = a.agility * clamp(180 / p.speed, 0.58, 1.2) * (p.boss ? 0.36 : 1)
    p.bank += (-c.turn * 1.23 - p.bank) * dt * 5.5
    p.yaw = angle(p.yaw - sin(p.bank) * rate * (p.bot ? 0.54 : 0.92) * dt)
    p.rollCD = Math.max(0, p.rollCD - dt)
    if (c.roll && !p.rollCD) {
      p.rollCD = 1.2
      p.rollDir = c.roll
    }
    p.spin = p.rollCD > 0.38 ? (p.rollDir * 2 * PI * (1.2 - p.rollCD)) / 0.82 : 0
    if (c.pitch < -0.3 || p.y > 650) p.departure = false
    let desiredPitch = c.pitch * 1.16
    if (p.departure && c.pitch >= 0) desiredPitch = Math.max(0.4, desiredPitch)
    // Preview the terrain in the direction of travel. Allow a deliberate dive.
    const level = direction({ ...p, pitch: 0 })
    const aligning =
      abs(p.x) < 90 && abs(p.z + 3200) < 1220 && abs(sin(p.yaw)) < 0.32 && p.speed < 148 && !p.departure
    if ((p.bot || p.assist) && c.pitch > -0.4 && !aligning) {
      for (const time of [1, 2, 3, 4, 5, 6]) {
        const reach = Math.max(110, p.speed) * time
        const sample = offset(p, level, reach)
        const grade = atan2(land.ground(sample.x, sample.z) + 125 - p.y, reach)
        if (grade > 0) desiredPitch = Math.max(desiredPitch, Math.min(1.2, grade + 0.16))
      }
    }
    p.pitch += clamp((desiredPitch - p.pitch) * 2.5, -rate, rate) * dt
    // Flight assistance trims lift to weight when possible. Low speed produces sink.
    const lift = clamp(liftLimit * Math.max(0.52, cos(p.bank)))
    p.pitch = clamp(p.pitch - (1 - lift) * dt * 1.9, -1.23, 1.23)
    if (p.y > 3450) p.pitch = Math.min(-0.23, p.pitch)
  }
  const next = offset(p, direction(p), dt * p.speed)
  Object.assign(p, next)
  if (
    land.city?.some(
      (b) => abs(p.x - b.x) < b.w * 0.5 + 3 && abs(p.z - b.z) < b.w * 0.5 + 3 && p.y < b.y + b.h,
    )
  )
    return false
  const runway = abs(p.x) < 66 && abs(p.z + 3200) < 940
  const h = land.ground(p.x, p.z)
  p.gear = p.grounded || (runway && p.y < 150 && p.speed < 150)
  if (p.grounded && !runway) return false
  if (!p.grounded && p.y < h + 2.1) {
    if (
      runway &&
      p.speed < 146 &&
      p.speed * Math.abs(sin(p.pitch)) < 25 &&
      abs(p.bank) < 0.45 &&
      abs(sin(p.yaw)) < 0.35
    ) {
      p.grounded = true
      p.departure = false
      p.y = 42.1
      p.compression = 1
      p.ammo = a.ammo
      p.hp = a.hp
      p.bombs = a.bombs
      p.missiles = a.missiles
    } else return false
  }
  if (hypot(p.x, p.z) > 7200) {
    const turn = angle(atan2(-p.x, -p.z) - p.yaw)
    p.yaw += clamp(turn, -1.7, 1.7) * dt
    if (hypot(p.x, p.z) > 8150) {
      p.yaw = atan2(-p.x, -p.z)
      p.pitch = 0.14
    }
  }
  return true
}
function launch(s, p, type, b = null, spread = 0) {
  let v = direction(p)
  const speed = type === 'gun' ? 900 : type === 'missile' ? 455 : p.speed
  const origin = offset(p, v, type === 'bomb' ? 0 : 13)
  if (b && type === 'gun') {
    const lead = dist(p, b) / speed,
      w = b.station ? { x: 0, y: 0, z: 0 } : direction(b)
    const q = offset(b, w, (b.speed || 0) * lead)
    const d = dist(q, p) || 1
    v = { x: (q.x - p.x) / d, y: (q.y - p.y + 4.905 * lead * lead) / d, z: (q.z - p.z) / d }
  }
  const gun = guns[spec(p.jet, p.kit).gun]
  s.shots.push({
    ...origin,
    id: ++s.seq,
    owner: p.id,
    type,
    aim: b?.id || '',
    life: type === 'gun' ? 1.95 : type === 'bomb' ? 34 : 7.7,
    vx: v.x * speed + spread,
    vy: v.y * speed,
    vz: v.z * speed - spread,
    damage: (type === 'gun' ? gun[2] : type === 'bomb' ? 185 : 72) * (p.bot ? 0.18 : 1),
  })
}
function arm(s, p, c, dt) {
  const a = spec(p.jet, p.kit),
    gun = guns[a.gun]
  let q = target(s, p, 0.927)
  if (p.bot && s.mode === 2 && dist(p, pads[0]) < 1500 && p.id.charCodeAt(2) % 2 === 1) q = s.pads[0]
  p.lock = q ? clamp((q.id === p.target ? p.lock : 0) + dt * 1.65) : 0
  p.target = q?.id || ''
  p.heat = Math.max(0, p.heat - dt * 0.26)
  if (p.heat < 0.35) p.hot = false
  if (!p.ammo && !p.reload) p.reload = 4.5
  if (p.reload > 0 && (p.reload -= dt) <= 0) {
    p.ammo = a.ammo
    p.reload = 0
  }
  if (c.fire && !p.gunCD && p.ammo && !p.hot) {
    const count = Math.min(gun[3], p.ammo)
    for (let j = 0; j < count; j++)
      launch(s, p, 'gun', p.bot ? q : target(s, p, 0.985), (j - (count - 1) / 2) * 5)
    p.gunCD = gun[1]
    p.ammo -= count
    p.heat += gun[1] * 0.53
    p.hot = p.heat >= 1
    event(s, 'gun', p)
  }
  if (c.rocket && !p.rocketCD && p.missiles && p.lock >= 1) {
    launch(s, p, 'missile', q)
    p.missiles--
    p.rocketCD = p.bot ? 10 : 1.1
    event(s, 'missile', p)
  }
  if (c.bomb && !p.bombCD && p.bombs) {
    launch(s, p, 'bomb')
    p.bombCD = 0.63
    p.bombs--
    event(s, 'bomb', p)
  }
  if (c.flare && !p.flareCD) {
    p.flareCD = 6
    p.flareTime = 1.65
    event(s, 'flare', p)
  }
}
function advance(s, sh, land, dt) {
  const p = s.planes.find((b) => b.id === sh.owner)
  if (!p) return false
  const hit = s.planes.filter((b) => foe(s, p, b))
  if (s.mode === 1 && !p.bot) hit.push(...s.pads.slice(1).filter((b) => b.hp > 0))
  if (s.mode === 2 && p.bot) hit.push(s.pads[0])
  if (sh.type === 'missile') {
    const b = hit.find((b) => b.id === sh.aim)
    if (b?.flareTime > 0 || (b?.rollCD > 0.77 && b?.rollCD < 1.08 && dist(sh, b) < 250)) sh.aim = ''
    else if (b) {
      const d = dist(sh, b) || 1,
        k = clamp(dt * 6)
      sh.vx += ((455 * (b.x - sh.x)) / d - sh.vx) * k
      sh.vy += ((455 * (b.y - sh.y)) / d - sh.vy) * k
      sh.vz += ((455 * (b.z - sh.z)) / d - sh.vz) * k
    }
  } else sh.vy -= 9.81 * dt
  sh.x += sh.vx * dt
  sh.y += sh.vy * dt
  sh.z += sh.vz * dt
  sh.life -= dt
  const b = hit.find((b) => dist(sh, b) < (b.station ? 65 : b.boss ? 58 : sh.type === 'gun' ? 22 : 34))
  const impact = sh.y <= land.ground(sh.x, sh.z)
  if (!b && !impact) return sh.life > 0
  if (sh.type === 'gun') {
    if (b) hurt(s, b, sh.damage, p)
  } else {
    const radius = sh.type === 'bomb' ? 230 : 93
    for (const other of hit) {
      const factor = other === b ? 1 : clamp(1 - dist(sh, other) / radius)
      if (factor > 0) hurt(s, other, sh.damage * factor, p)
    }
    event(s, 'impact', sh)
  }
  return false
}
function assist(s, p, c) {
  if (!c.track || p.grounded) return c
  const candidates =
    s.mode === 4
      ? [s.gates[p.gate]]
      : s.mode === 1
        ? s.pads.slice(1).filter((b) => b.hp > 0)
        : s.planes.filter((b) => foe(s, p, b))
  const q =
    candidates.find((b) => b && b.id === p.target) || candidates.sort((a, b) => dist(p, a) - dist(p, b))[0]
  if (!q) return c
  const horizontal = hypot(q.x - p.x, q.z - p.z)
  const heading = angle(atan2(q.x - p.x, q.z - p.z) - p.yaw)
  const climb = atan2(q.y + (q.station ? 35 : 0) - p.y, horizontal)
  return {
    ...c,
    turn: c.turn || clamp(heading * 1.8, -1, 1),
    pitch: c.pitch || clamp(climb / 1.16, -0.54, 0.9),
  }
}
function supplies(s, land) {
  if (s.mode === 4 || s.mode === 6) return
  if (s.supply && s.t > s.supply.expires) s.supply = null
  if (s.t >= s.dropAt) {
    const n = Math.floor(s.t / 38),
      u = s.seed + n * 71
    const x = 2100 * sin(u),
      z = 2100 * cos(u * 0.435)
    s.supply = { x, y: land.ground(x, z) + 380, z, expires: s.t + 32, id: 'supply', name: 'Resupply' }
    s.dropAt = s.t + 44
  }
  if (!s.supply) return
  for (const p of s.planes)
    if (!p.bot && p.hp > 0 && dist(s.supply, p) < 210) {
      const a = spec(p.jet, p.kit)
      p.ammo = a.ammo
      p.missiles = a.missiles
      p.bombs = a.bombs
      p.reload = 0
      p.hp = Math.min(p.full, p.hp + 45)
      p.score += 150
      event(s, 'pickup', p)
      s.supply = null
      break
    }
}
export function step(s, land, inputs, dt = DT) {
  if (s.result) return
  s.t += dt
  supplies(s, land)
  if (s.clock > 0) s.clock = Math.max(0, s.clock - dt)
  for (const p of s.planes) {
    if (p.hp <= 0) {
      p.dead -= dt
      if (p.dead <= 0 && s.mode !== 3 && (!p.bot || s.mode === 0)) {
        const x = sin(s.t + p.deaths + p.id.charCodeAt(1)) * 1300
        if (s.mode === 4) {
          const marker = s.gates[Math.max(0, p.gate - 1)],
            next = s.gates[p.gate]
          const z = marker.z - (p.gate === 0 ? 650 : 0)
          reset(
            p,
            marker.x,
            Math.max(marker.y, land.ground(marker.x, z) + 180),
            z,
            atan2(next.x - marker.x, next.z - z),
          )
        } else reset(p, x, Math.max(850, land.ground(x, -2850) + 450), -2850, 0)
      }
      continue
    }
    for (const k of ['gunCD', 'rocketCD', 'bombCD', 'flareCD', 'flareTime', 'hit', 'contact', 'shield'])
      p[k] = Math.max(0, p[k] - dt)
    const c = p.bot ? botControls(s, p, land) : assist(s, p, inputs[p.id] || cleanInput({}))
    if (!p.grounded && p.y > 200 && s.map === 5) {
      const gust = sin(s.t * 1.3 + p.z * 0.004) * sin(s.t * 0.36)
      p.yaw += gust * 0.095 * dt
      p.pitch += gust * 0.18 * dt
    }
    if (!fly(p, c, land, dt)) {
      if (p.boss) {
        p.y = land.ground(p.x, p.z) + 350
        p.pitch = 0.35
      } else {
        p.shield = 0
        hurt(s, p, p.full, null)
        continue
      }
    }
    if (
      p.bot &&
      s.mode === 2 &&
      p.id.charCodeAt(2) % 2 === 1 &&
      hypot(p.x, p.z + 3200) < 900 &&
      !p.bombCD
    ) {
      launch(s, p, 'bomb')
      p.bombCD = 8
    }
    if (!p.grounded && s.mode !== 4 && s.mode !== 6 && (!p.bot || s.t > 3.25)) arm(s, p, c, dt)
    if (s.mode === 4 && s.gates[p.gate] && dist(p, s.gates[p.gate]) < 180) {
      event(s, 'gate', p)
      p.gate++
      p.score += 300
      if (p.gate === s.gates.length) {
        s.result = 'Finish line'
        s.winner = p.id
      }
    }
  }
  s.shots = s.shots.filter((sh) => advance(s, sh, land, dt))
  const bots = s.planes.filter((p) => p.bot && p.hp > 0),
    humans = s.planes.filter((p) => !p.bot && p.hp > 0)
  if (s.mode === 1 && s.pads.slice(1).every((b) => b.hp <= 0)) s.result = 'Relays offline'
  if (s.mode === 5 && !bots.some((b) => b.boss)) s.result = 'Atlas down'
  if (s.mode === 2 && s.pads[0].hp <= 0) s.result = 'Base lost'
  if (s.mode === 3 && !humans.length) s.result = 'Squad down'
  if ((s.mode === 2 || s.mode === 3) && !bots.length && !s.result) {
    if (s.mode === 2 && s.wave === 3) s.result = 'Base secured'
    else {
      s.wave++
      s.planes = s.planes.filter((p) => !p.bot)
      addBots(s, land, Math.min(s.wave + 1, 9))
      for (const p of humans) {
        p.hp = p.full
        p.missiles = spec(p.jet, p.kit).missiles
      }
    }
  }
  if (!s.result && modes[s.mode][2] && s.clock <= 0) {
    s.result = 'Time expired'
    if (s.mode === 0) s.winner = [...s.planes].sort((a, b) => b.kills - a.kills || b.score - a.score)[0].id
  }
  if (s.events.length > 40) s.events.splice(0, s.events.length - 40)
}
export function victory(s, id) {
  return s.winner ? s.winner === id : ['Base secured', 'Atlas down', 'Relays offline'].includes(s.result)
}
export const campaign = [0, 1, 2, 4, 1, 5]
