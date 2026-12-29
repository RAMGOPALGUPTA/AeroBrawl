import { direction, foe } from '../shared/sim.js'
import { dist, clamp, modes, angle, pads } from '../shared/world.js'
import { el } from './menu'
const canvas = el('hud') as HTMLCanvasElement,
  ctx = canvas.getContext('2d')!
const lime = '#c4ff55',
  white = '#f5fbff',
  red = '#ff7868',
  blue = '#59eaff',
  bg = '#03101fb5'
export const clearHud = () => ctx.clearRect(0, 0, innerWidth, innerHeight)
function label(text, x, y, size = 14, col = white, align: CanvasTextAlign = 'center') {
  ctx.fillStyle = col
  ctx.font = '600 ' + size + 'px Barlow, sans-serif'
  ctx.textAlign = align
  ctx.fillText(text, x, y)
}
function line(x, y, u, v, c, width = 1.6) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(u, v)
  ctx.lineWidth = width
  ctx.strokeStyle = c
  ctx.stroke()
}
function rect(x, y, w, h, c) {
  ctx.fillStyle = c
  ctx.fillRect(x, y, w, h)
}
function ring(x, y, r, col, fill = false) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.strokeStyle = col
  ctx.fillStyle = col
  ctx.lineWidth = 1.8
  if (fill) ctx.fill()
  else ctx.stroke()
}
function mark(pt, txt, col, locked = false) {
  const mid = innerWidth / 2,
    cy = innerHeight / 2
  let x = pt.x,
    y = pt.y
  if (pt.z > 1 || pt.z < 0 || x < 26 || y < 25 || x > innerWidth - 26 || y > innerHeight - 28) {
    const a = Math.atan2(y - cy, x - mid) + (pt.z > 1 || pt.z < 0 ? Math.PI : 0)
    ctx.save()
    ctx.translate(mid + mid * 0.77 * Math.cos(a), cy + cy * 0.63 * Math.sin(a))
    ctx.rotate(a)
    line(-7, -7, 3, 0, col, 3)
    line(-7, 7, 3, 0, col, 3)
    ctx.restore()
    return
  }
  const r = locked ? 17 : 11
  ctx.strokeStyle = col
  ctx.lineWidth = 2
  ctx.strokeRect(x - r, y - r, r * 2, r * 2)
  label(txt, x, y - r - 8, 13, col)
}
export function drawHud(v, s, p, cam, msg) {
  const w = innerWidth,
    h = innerHeight,
    small = w < 720 || h < 500,
    cx = w / 2,
    cy = h / 2,
    dpr = Math.min(devicePixelRatio, 1.6)
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = w * dpr
    canvas.height = h * dpr
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  clearHud()
  ctx.shadowColor = '#001223'
  ctx.shadowBlur = 4
  if ([2, 4, 5].includes(s.map)) {
    const rain = s.map === 5,
      ash = s.map === 4
    for (let i = 0; i < 110; i++) {
      const x = (((i * 131.7 + s.t * (rain ? -125 : 21)) % w) + w) % w,
        y = (((i * 67.3 + s.t * (rain ? 680 : ash ? -64 : 77)) % h) + h) % h
      if (rain) line(x, y, x - 3, y + 17, '#d8f6ff45', 1)
      else rect(x, y, 2.3, 2.3, ash ? '#ff9d48aa' : '#faffffb0')
    }
  }
  if (cam === 1) {
    ctx.strokeStyle = '#101a24'
    ctx.lineWidth = 14
    ctx.beginPath()
    ctx.ellipse(cx, h * 0.82, w * 0.49, h * 0.78, 0, Math.PI, Math.PI * 2)
    ctx.stroke()
    rect(0, h * 0.92, w, h * 0.08, '#09121cbb')
  }
  const radar = small ? 42 : 68,
    rx = small ? w - 60 : w - 105,
    ry = small ? 113 : h - 119
  ring(rx, ry, radar, bg, true)
  ring(rx, ry, radar, '#bde5ff99')
  ring(rx, ry, radar * 0.56, '#ffffff44')
  line(rx - radar, ry, rx + radar, ry, '#fff4')
  line(rx, ry - radar, rx, ry + radar, '#fff4')
  for (let i of [-1, 1]) line(rx, ry - 6, rx + i * 5, ry + 5, white, 2)
  const gate = s.mode === 4 ? s.gates[p.gate] : null
  const targets = s.planes.filter((b) => b !== p && b.hp > 0)
  if (s.mode === 1) targets.push(...s.pads.slice(1).filter((b) => b.hp > 0))
  if (s.supply) targets.push(s.supply)
  if (gate) targets.push({ ...gate, id: 'gate', name: 'Gate ' + (p.gate + 1) })
  if ([2, 6].includes(s.mode) || Math.hypot(p.x, p.z) > 6600)
    targets.push({ ...pads[0], id: 'base', name: 'Airfield' })
  for (const b of targets) {
    const locked = b.id === p.target && p.lock >= 1
    const c =
      b.id === 'gate' || locked ? lime : b.id === 'base' || (!b.station && !foe(s, p, b)) ? blue : red
    const a = angle(Math.atan2(b.x - p.x, b.z - p.z) - p.yaw),
      d = dist(b, p),
      radius = clamp(d / 4100) * radar * 0.95
    ring(rx + Math.sin(a) * radius, ry - Math.cos(a) * radius, 3, c, true)
    if (!p.hp) continue
    const q = v.project(b)
    mark(q, (locked ? 'LOCK · ' : '') + b.name + '  ' + Math.round(d) + ' m', c, locked)
    if (b.hp > 0 && q.z > 0 && q.z < 1) {
      rect(q.x - 18, q.y + 21, 36, 3, bg)
      rect(q.x - 18, q.y + 21, (36 * b.hp) / b.full, 3, c)
    }
  }
  if (p.hp && cam !== 3) {
    const f = direction(p),
      q = v.project({ x: p.x + f.x * 1150, y: p.y + f.y * 1150, z: p.z + f.z * 1150 })
    ring(q.x, q.y, 16, white)
    ring(q.x, q.y, 2, white, true)
    line(q.x - 24, q.y, q.x - 11, q.y, white)
    line(q.x + 11, q.y, q.x + 24, q.y, white)
    line(q.x, q.y - 24, q.x, q.y - 11, white)
    if (p.lock > 0) {
      ctx.beginPath()
      ctx.strokeStyle = lime
      ctx.lineWidth = 3
      ctx.arc(q.x, q.y, 22, -Math.PI / 2, Math.PI * 2 * p.lock - Math.PI / 2)
      ctx.stroke()
    }
    if (s.mode === 1 && p.bombs) {
      for (let t = 0.1; t < 33; t += 0.1) {
        const x = p.x + f.x * p.speed * t,
          z = p.z + f.z * p.speed * t,
          y = p.y + f.y * p.speed * t - 4.905 * t * t
        if (y < v.land.ground(x, z)) {
          const g = v.project({ x, y, z })
          if (g.z < 1 && g.z > 0) {
            ring(g.x, g.y, 9, '#ffdf70')
            label('B', g.x, g.y + 4, 12, '#ffdf70')
          }
          break
        }
      }
    }
  }
  const info = [
    p.kills + ' / 6 kills',
    s.pads.slice(1).filter((a) => a.hp <= 0).length + ' / 3 relays',
    'Wave ' + s.wave + '/3 · Base ' + Math.round(s.pads[0].hp / 3.5) + '%',
    'Wave ' + s.wave + ' · ' + p.kills + ' kills',
    p.gate + ' / ' + s.gates.length + ' gates',
    'Atlas ' + Math.round((s.planes.find((b) => b.boss)?.hp || 0) / 8.7) + '%',
    'Explore',
  ][s.mode]
  const clock = Math.ceil(s.clock || s.t),
    timer = Math.floor(clock / 60) + ':' + String(clock % 60).padStart(2, '0')
  const infoW = small ? 205 : 320
  rect(cx - infoW / 2, 11, infoW, small ? 48 : 60, bg)
  label(
    modes[s.mode][0].toString().toUpperCase() + '   /   ' + timer,
    cx,
    small ? 30 : 35,
    small ? 13 : 17,
    lime,
  )
  label(info, cx, small ? 49 : 58, small ? 13 : 16)
  const agl = Math.max(0, Math.floor(p.y - v.land.ground(p.x, p.z)))
  if (!small) {
    label(Math.round(p.speed * 3.6) + ' KM/H', cx - w * 0.22, cy, 17)
    label(agl + ' M AGL', cx + w * 0.22, cy, 17)
  }
  const left = small ? 12 : 30,
    bottom = small ? 68 : h - 103
  const bw = small ? 134 : 212
  rect(left, bottom, bw, small ? 40 : 74, bg)
  label(
    'HULL  ' + Math.ceil((p.hp / p.full) * 100) + '%',
    left + 12,
    bottom + 19,
    14,
    p.hp < p.full * 0.35 ? red : white,
    'left',
  )
  rect(left + 12, bottom + 26, bw - 24, 5, '#556377')
  rect(left + 12, bottom + 26, ((bw - 24) * p.hp) / p.full, 5, lime)
  if (!small)
    label(
      p.boost ? 'AFTERBURNER' : 'THRUST  ' + Math.round(p.throttle * 100) + '%',
      left + 12,
      bottom + 58,
      15,
      lime,
      'left',
    )
  else label(Math.round(p.speed * 3.6) + ' km/h  ·  ' + agl + ' m', left, bottom + 58, 13, white, 'left')
  const noWeapons = [4, 6].includes(s.mode)
  const ammo = p.hot ? 'HOT' : p.reload ? Math.ceil(p.reload) + 's' : p.ammo
  if (!noWeapons) {
    const labels = [
      'GUN  ' + ammo,
      'MSL  ' + p.missiles,
      'BMB  ' + p.bombs,
      'FLR  ' + (p.flareCD ? Math.ceil(p.flareCD) + 's' : 'OK'),
    ]
    if (small) {
      rect(0, h - 24, w, 24, bg)
      label(labels.join('   '), cx, h - 7, 13)
    } else {
      const size = Math.min(104, w * 0.108)
      labels.forEach((l, i) => {
        const x = cx + (i - 2) * (size + 5)
        rect(x, h - 85, size, 55, bg)
        label(['SPACE', 'F', 'B', 'R'][i], x + size / 2, h - 65, 12, lime)
        label(l, x + size / 2, h - 43, 16)
      })
      rect(cx - 2 * (size + 5), h - 33, p.heat * size, 3, p.hot ? red : lime)
    }
  }
  const danger = s.shots.some((b) => b.aim === p.id && b.type === 'missile')
  const note = !p.hp
    ? s.mode === 3
      ? 'OUT OF ACTION'
      : 'REDEPLOYING  ' + Math.max(1, Math.ceil(p.dead))
    : p.grounded
      ? 'Hold SHIFT / BOOST to take off'
      : danger
        ? 'INCOMING MISSILE · R   FLARES'
        : Math.hypot(p.x, p.z) > 7000
          ? 'RETURN TO AIRSPACE'
          : agl < 80 && !p.gear
            ? 'PULL UP'
            : msg ||
              (!small && s.t < 9
                ? noWeapons
                  ? 'W / S  Pitch      A / D  Turn      SHIFT  Boost'
                  : 'W / S  Pitch     A / D  Turn     SPACE  Fire     F  Missile     T  Pursuit'
                : '')
  if (note) label(note, cx, small ? h * 0.28 : 115, small ? 14 : 18, danger || !p.hp ? red : lime)
  if (p.contact > 0) {
    line(cx - 10, cy - 10, cx + 10, cy + 10, lime, 3)
    line(cx + 10, cy - 10, cx - 10, cy + 10, lime, 3)
  }
}
