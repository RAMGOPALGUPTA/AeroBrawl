import './style.css'
import {
  home,
  hangar,
  career,
  chooseMode,
  settings,
  controls,
  dialog,
  lobby,
  friends,
  ui,
  overlay,
  el,
  flightConfig,
  save,
  profile as P,
  toast,
  esc,
  btn,
} from './menu'
import { Link } from './network'
import { sound, throttle, fx } from './audio'
import { drawHud, clearHud } from './hud'
import { terrain, maps, modes, clamp } from '../shared/world.js'
import { DT, pilot, makeWorld, step, cleanInput, victory, callsign } from '../shared/sim.js'

let canvas = el('scene') as HTMLCanvasElement
let view: any,
  page = 'home',
  s: any,
  land,
  id = 'p1',
  connection: Link,
  room: any,
  paused = false,
  cam = 0,
  serial = 0
let acc = 0,
  last = 0,
  transmitted = 0,
  msg = '',
  msgTime = 0,
  drag = null,
  stick = null,
  joy = [0, 0],
  pending: any,
  tickTime = 0,
  finished = false,
  allEvents = []
const keys = new Set<string>(),
  pointers = new Map()
const reset = () => {
  keys.clear()
  pointers.clear()
  joy = [0, 0]
  stick = null
  drag = null
}
const hide = () => overlay.replaceChildren()
function endScene() {
  serial++
  view?.dispose()
  view = null
  canvas.style.visibility = 'hidden'
  clearHud()
  throttle()
  reset()
  paused = false
  hide()
  s = null
  pending = null
  allEvents = []
  msg = ''
  cam = 0
  acc = 0
}
function back() {
  connection?.close()
  connection = null
  room = null
  endScene()
  page = 'home'
  home()
}
function fail(e) {
  console.error(e)
  back()
  dialog(
    'Graphics unavailable',
    '<p>Enable WebGL 2 and hardware acceleration, then reload. If memory is low, try the Performance preset.</p>' +
      btn('settings', 'Settings', 'ghost', 'Settings2'),
  )
}
async function showJet() {
  const prev = view?.angle ?? -0.82,
    tilt = view?.pitch ?? 0.34,
    zoom = view?.zoom ?? 1
  endScene()
  const number = serial
  page = 'hangar'
  hangar()
  try {
    const View = await renderer()
    if (number !== serial) return
    canvas.style.visibility = 'visible'
    view = new View(canvas, P.quality, true)
    view.angle = prev
    view.pitch = tilt
    view.zoom = zoom
    view.studio(pilot('display', P))
  } catch (e) {
    fail(e)
  }
}
function flightUI() {
  ui.innerHTML =
    '<div class="hudTop"><div>' +
    btn('pause', '', 'round', 'Pause', 'Pause flight') +
    btn('camera', '', 'round', 'Camera', 'Change camera') +
    '</div><div>' +
    btn('mute', '', 'round', P.volume ? 'Volume2' : 'VolumeX', 'Sound') +
    '</div></div><div class="touch"><div id="stick"><i></i></div><div>' +
    [
      ['Space', 'Fire'],
      ['KeyF', 'Missile'],
      ['KeyB', 'Bomb'],
      ['ShiftLeft', 'Boost'],
      ['ControlLeft', 'Brake'],
      ['KeyR', 'Flares'],
      ['KeyT', 'Track'],
    ]
      .filter(([key]) => ![4, 6].includes(s.mode) || ['ShiftLeft', 'ControlLeft'].includes(key))
      .map(([key, label]) => '<button data-key="' + key + '">' + label + '</button>')
      .join('') +
    '</div></div>'
}
async function start(initial = null) {
  endScene()
  const number = serial
  page = 'loading'
  finished = false
  try {
    sound(P.volume, true)
  } catch {}
  const cfg = initial ? room.cfg : flightConfig()
  ui.innerHTML =
    '<div class="loading"><div><h2>' +
    maps[cfg.map][0] +
    '</h2><small>Preparing airspace</small></div></div>'
  try {
    const View = await renderer()
    if (number !== serial) return
    id = initial ? room.id : 'p1'
    land = terrain(cfg.map, cfg.seed)
    s = initial || makeWorld(cfg, [pilot(id, P)], land)
    view = new View(canvas, P.quality)
    view.play(s, land, id)
    canvas.style.visibility = 'visible'
    view.render(
      s,
      s.planes.find((q) => q.id === id),
      0,
      cam,
      P.blur,
    )
    await Promise.race([view.scene.whenReadyAsync(), new Promise((r) => setTimeout(r, 5500))])
    if (number !== serial) return
    page = 'play'
    last = performance.now()
    flightUI()
  } catch (e) {
    fail(e)
  }
}
function report(manual = false) {
  if (finished) return
  finished = true
  page = 'end'
  throttle()
  reset()
  const p = s.planes.find((q) => q.id === id),
    won = victory(s, id)
  const xp = Math.round(p.score * 0.22) + p.kills * 65 + (won ? 400 : 0) + Math.min(150, Math.floor(s.t))
  if (!manual || s.t > 5) {
    P.xp += xp
    P.kills += Number(p.kills)
    P.flights++
    if (won) P.wins++
    P.best = Math.max(P.best, p.score)
    if (won && P.mode === 7 && !connection) P.stage = Math.min(6, P.stage + 1)
    P.history.unshift({ mode: s.mode, map: s.map, xp })
    P.history = P.history.slice(0, 8)
    save()
  }
  const results = s.planes
    .filter((q) => !q.bot || s.mode === 0)
    .sort((a, b) => b.kills - a.kills || b.score - a.score)
  const next = P.mode === 7 && won && P.stage < 6
  dialog(
    won ? 'Victory' : manual ? 'Flight log' : s.mode === 3 ? 'Survival over' : 'Mission ended',
    '<small>' +
      maps[s.map][0] +
      ' · ' +
      modes[s.mode][0] +
      '</small><p>' +
      esc(s.result || 'Returned to base') +
      ' · ' +
      Math.floor(s.t) +
      ' seconds</p><div class="keys">' +
      results
        .map(
          (a) =>
            '<label>' +
            esc(a.name) +
            (a.id === id ? ' (you)' : '') +
            '<kbd>' +
            Number(a.kills) +
            ' kills · ' +
            Number(a.score) +
            ' pts</kbd></label>',
        )
        .join('') +
      '</div><p>+' +
      (manual && s.t <= 5 ? 0 : xp) +
      ' XP</p>' +
      (connection
        ? room.host === id
          ? btn('rematch', 'Regroup', 'main', 'Users')
          : '<p>Waiting for the host to regroup…</p>'
        : btn('play', next ? 'Next operation' : 'Fly again', 'main', 'RefreshCw')) +
      btn('leave', 'Return to menu', 'link full'),
    false,
  )
}
function pause() {
  if (page !== 'play') return
  if (paused) {
    paused = false
    hide()
    reset()
    return
  }
  paused = true
  reset()
  throttle()
  dialog(
    connection ? 'Live match' : 'Flight paused',
    '<p>' +
      modes[s.mode][1] +
      '</p>' +
      (connection ? '<p>Online matches continue while this menu is open.</p>' : '') +
      btn('pause', 'Resume', 'main full', 'Play') +
      btn('help', 'Flight controls', 'ghost full', 'Keyboard') +
      btn('exit', connection ? 'Leave match' : 'End flight', 'link full'),
    false,
  )
}
function connect(action) {
  const code = (el('code') as HTMLInputElement).value.toUpperCase().trim()
  if (action === 'join' && !/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
    toast('Enter the six-character room code')
    return
  }
  P.name = callsign((el('name') as HTMLInputElement).value)
  save()
  try {
    sound(P.volume, true)
  } catch {}
  connection = new Link(
    (m) => {
      if (m.type === 'lobby') {
        if (page === 'end') endScene()
        room = m
        lobby(m, connection.method)
        page = 'lobby'
      } else if (m.type === 'start' && room) start(m.state)
      else if (m.type === 'frame' && (page === 'play' || page === 'loading')) {
        pending = m.state
        allEvents.push(...pending.events)
        if (allEvents.length > 80) allEvents.splice(0, allEvents.length - 80)
      }
    },
    (msg) => {
      back()
      toast(msg)
    },
  )
  dialog('Connecting', '<p>Establishing a room…</p>' + btn('leave', 'Cancel', 'ghost full'), false)
  connection.open({ type: action, code, ...pilot('', P), ...flightConfig() }).catch(() => {
    back()
    toast('Unable to connect')
  })
}
function act(value) {
  const [a, v] = value.split(':'),
    i = Number(v)
  switch (a) {
    case 'close':
      hide()
      if (paused) {
        paused = false
        pause()
      }
      return
    case 'home':
    case 'leave':
      back()
      break
    case 'modes':
      chooseMode()
      break
    case 'mode':
      P.mode = i
      hide()
      home()
      break
    case 'map':
      if (P.mode === 7) {
        toast('Campaign sectors follow mission progress. Choose another mode to select a map.')
        return
      }
      P.map = i
      home()
      break
    case 'seed':
      P.seed = 1000 + Math.floor(Math.random() * 9000)
      home()
      toast('New terrain seed · ' + P.seed)
      break
    case 'help':
      controls()
      break
    case 'settings':
      settings()
      break
    case 'save':
      for (const k of ['volume', 'assist', 'invert', 'runway', 'software'])
        P[k] = (el(k) as HTMLInputElement).checked
      for (const k of ['blur', 'quality']) P[k] = Number((el(k) as HTMLInputElement).value)
      sound(P.volume)
      hide()
      if (page === 'hangar') showJet()
      else if (page === 'career') career()
      else home()
      break
    case 'mute':
      P.volume = !P.volume
      sound(P.volume)
      if (page === 'play') flightUI()
      else if (page === 'hangar') hangar()
      else if (page === 'career') career()
      else home()
      break
    case 'hangar':
      showJet()
      break
    case 'career':
      endScene()
      page = 'career'
      career()
      break
    case 'rename':
      dialog(
        'Pilot callsign',
        '<label class="input">Name<input maxlength="14" id="name" value="' +
          esc(P.name) +
          '"></label>' +
          btn('name', 'Save', 'main full', 'Save'),
      )
      break
    case 'name':
      P.name = callsign((el('name') as HTMLInputElement).value)
      hide()
      career()
      break
    case 'jet':
      P.jet = i
      showJet()
      break
    case 'kit':
      P.kit = i
      showJet()
      break
    case 'paint':
      P.color = i
      showJet()
      break
    case 'play':
      if (P.mode === 7 && P.stage === 6) P.stage = 0
      start()
      break
    case 'friends':
      friends()
      break
    case 'create':
    case 'join':
      connect(a)
      break
    case 'copy':
      navigator.clipboard
        ?.writeText(room.code)
        .then(() => toast('Room code copied'))
        .catch(() => toast(room.code))
      break
    case 'start':
    case 'rematch':
      connection.send({ type: a })
      break
    case 'pause':
      pause()
      break
    case 'exit':
      if (connection) back()
      else report(true)
      break
    case 'camera':
      cam = (cam + 1) % 4
      toast(['Chase', 'Cockpit', 'Wide', 'Reverse'][cam])
      break
  }
  save()
}
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')
  if (b) act(b.dataset.do)
})
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (el('overlay').querySelector('[data-do="close"]')) act('close')
    else if (page === 'play') pause()
    else if (page === 'hangar' || page === 'career') back()
    return
  }
  if (page !== 'play' || paused) return
  if (
    ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ControlLeft', 'ControlRight'].includes(
      e.code,
    )
  )
    e.preventDefault()
  if (e.code === 'KeyC' && !e.repeat) act('camera')
  keys.add(e.code)
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => {
  reset()
  if (page === 'play' && !paused && !connection) pause()
})
addEventListener('resize', () => view?.resize())
addEventListener('contextmenu', (e) => {
  if (e.target === canvas) e.preventDefault()
})
addEventListener('pointerdown', (e) => {
  const t = e.target as HTMLElement
  if (t === canvas && page === 'hangar') drag = [e.clientX, e.clientY]
  if (page !== 'play' || paused) return
  const b = t.closest<HTMLElement>('[data-key]')
  if (b) {
    b.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, b.dataset.key)
  }
  if (t === canvas && e.pointerType === 'mouse')
    pointers.set(e.pointerId, e.button === 2 ? 'KeyF' : 'Space')
  const pad = t.closest<HTMLElement>('#stick')
  if (pad) {
    pad.setPointerCapture(e.pointerId)
    stick = e.pointerId
  }
})
addEventListener('pointermove', (e) => {
  if (drag && view && page === 'hangar') {
    view.angle -= (e.clientX - drag[0]) * 0.012
    view.pitch = clamp(view.pitch + (e.clientY - drag[1]) * 0.012, 0.05, 1.46)
    drag = [e.clientX, e.clientY]
  }
  if (e.pointerId === stick && el('stick')) {
    const b = el('stick').getBoundingClientRect()
    joy = [clamp((e.clientX - b.left - 59) / 42, -1, 1), clamp((b.top + 59 - e.clientY) / 42, -1, 1)]
    el('stick').firstElementChild.setAttribute(
      'style',
      'transform:translate(' + joy[0] * 38 + 'px,' + -joy[1] * 38 + 'px)',
    )
  }
})
for (const ev of ['pointerup', 'pointercancel'])
  addEventListener(ev, (e: PointerEvent) => {
    pointers.delete(e.pointerId)
    drag = null
    if (stick === e.pointerId) {
      stick = null
      joy = [0, 0]
      el('stick')?.firstElementChild.removeAttribute('style')
    }
  })
addEventListener('wheel', (e) => {
  if (e.target === canvas && view && page === 'hangar')
    view.zoom = clamp(view.zoom + e.deltaY * 0.001, 0.68, 1.48)
})
function input() {
  const down = (...list) => (list.some((k) => keys.has(k) || [...pointers.values()].includes(k)) ? 1 : 0)
  return cleanInput({
    turn: down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + joy[0],
    pitch: (down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') + joy[1]) * (P.invert ? -1 : 1),
    track: down('KeyT'),
    boost: down('ShiftLeft', 'ShiftRight'),
    brake: down('ControlLeft', 'ControlRight', 'KeyX'),
    roll: down('KeyQ') - down('KeyE'),
    fire: down('Space'),
    rocket: down('KeyF'),
    bomb: down('KeyB'),
    flare: down('KeyR'),
  })
}
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.15)
  last = now
  if (page === 'hangar' && view) view.sweep(drag ? 0 : dt)
  if (page !== 'play' || (paused && !connection)) return
  const c = paused ? cleanInput({}) : input()
  if (connection) {
    if (now - transmitted > 32) {
      connection.send({ type: 'input', ...c })
      transmitted = now
    }
    if (pending) {
      s = pending
      pending = null
      tickTime = now
    }
  } else {
    acc += dt
    while (acc >= DT) {
      step(s, land, { [id]: c })
      acc -= DT
    }
    allEvents = s.events
    s.events = []
  }
  let p = s.planes.find((q) => q.id === id)
  if (!p) {
    back()
    toast('Pilot disconnected')
    return
  }
  for (const event of allEvents) {
    view.event(event)
    if (event.type === 'blast' || event.who === id || event.type === 'impact') fx(event.type)
    if (event.type === 'blast' && event.by === id) {
      msg = 'DESTROYED · ' + event.victim
      msgTime = now + 1800
    }
    if (event.type === 'pickup' && event.who === id) {
      msg = 'RESUPPLIED · +150'
      msgTime = now + 1800
    }
    if (event.type === 'gate' && event.who === id) {
      msg = 'GATE CLEAR'
      msgTime = now + 1200
    }
  }
  allEvents = []
  if (!paused) throttle(p)
  if (connection && tickTime && !s.result) {
    const t = clamp((now - tickTime) / 1000, 0, connection.method === 'HTTPS relay' ? 0.28 : 0.065)
    const visual = {
      ...s,
      planes: s.planes.map((a) =>
        a.grounded || !a.hp
          ? a
          : {
              ...a,
              x: a.x + Math.sin(a.yaw) * Math.cos(a.pitch) * a.speed * t,
              z: a.z + Math.cos(a.yaw) * Math.cos(a.pitch) * a.speed * t,
              y: a.y + Math.sin(a.pitch) * a.speed * t,
            },
      ),
    }
    p = visual.planes.find((q) => q.id === id)
    view.render(visual, p, dt, cam, P.blur)
    drawHud(view, visual, p, cam, msgTime > now ? msg : '')
  } else {
    view.render(s, p, dt, cam, P.blur)
    drawHud(view, s, p, cam, msgTime > now ? msg : '')
  }
  if (s.result) report()
}
function loop(now) {
  try {
    frame(now)
  } catch (e) {
    fail(e)
  }
  requestAnimationFrame(loop)
}
back()
requestAnimationFrame(loop)

let webgl: boolean
async function renderer() {
  if (webgl === undefined) {
    const probe = document.createElement('canvas').getContext('webgl2')
    webgl = !!probe
    probe?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  const api = webgl && !P.software ? 'webgl' : 'software'
  if (canvas.dataset.api && canvas.dataset.api !== api) {
    const next = canvas.cloneNode() as HTMLCanvasElement
    canvas.replaceWith(next)
    canvas = next
  }
  canvas.dataset.api = api
  if (api === 'webgl') return (await import('./view')).View
  return (await import('./software')).Software as any
}
