import {
  Swords,
  Shield,
  RadioTower,
  Infinity as InfinityIcon,
  Flag,
  Crown,
  Plane,
  Map,
  Play,
  Users,
  Settings2,
  Volume2,
  VolumeX,
  Gamepad2,
  Check,
  Shuffle,
  ChevronDown,
  ChevronsUp,
  X,
  Keyboard,
  SlidersHorizontal,
  Copy,
  Rotate3d,
  Focus,
  Pause,
  MapPin,
  Target,
  Medal,
  Wind,
  Globe,
  User,
  Save,
  House,
  RefreshCw,
  Flame,
  TriangleAlert,
  Crosshair,
  ArrowBigUpDash,
  Camera,
  MousePointer2,
  Layers,
  ChevronRight,
  Maximize,
  ArrowUpFromLine,
} from 'lucide'
import { maps, modes, jets, kits, colors, spec, guns } from '../shared/world.js'
import { campaign } from '../shared/sim.js'
const icons = {
  Swords,
  Shield,
  RadioTower,
  InfinityIcon,
  Flag,
  Crown,
  Plane,
  Map,
  Play,
  Users,
  Settings2,
  Volume2,
  VolumeX,
  Gamepad2,
  Check,
  Shuffle,
  ChevronDown,
  ChevronsUp,
  X,
  Keyboard,
  SlidersHorizontal,
  Copy,
  Rotate3d,
  Focus,
  Pause,
  MapPin,
  Target,
  Medal,
  Wind,
  Globe,
  User,
  Save,
  House,
  RefreshCw,
  Flame,
  TriangleAlert,
  Crosshair,
  ArrowBigUpDash,
  Camera,
  MousePointer2,
  Layers,
  ChevronRight,
  Maximize,
  ArrowUpFromLine,
}
export const icon = (name, size = 20) =>
  '<svg width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="' +
  (name === 'Play' ? 'currentColor' : 'none') +
  '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  icons[name]
    .map(
      ([tag, attrs]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('') +
  '</svg>'
export const modeIcons = ['Swords', 'RadioTower', 'Shield', 'InfinityIcon', 'Flag', 'Crown', 'Plane', 'Map']
export const el = (id) => document.getElementById(id)!
export const esc = (v) => String(v).replace(/[<>&"']/g, '')
export const ui = el('ui'),
  overlay = el('overlay')
export const defaults = {
  name: 'Maverick',
  map: 0,
  mode: 0,
  jet: 0,
  color: 0,
  kit: 0,
  quality: 1,
  volume: true,
  blur: 0.62,
  assist: true,
  runway: false,
  software: false,
  seed: 8457,
  xp: 0,
  kills: 0,
  wins: 0,
  flights: 0,
  best: 0,
  stage: 0,
  history: [],
  invert: false,
}
export const profile = { ...defaults }
try {
  Object.assign(profile, JSON.parse(localStorage.getItem('aerobrawl:pilot') || '{}'))
} catch {}
export function save() {
  try {
    localStorage.setItem('aerobrawl:pilot', JSON.stringify(profile))
  } catch {
    toast('Storage unavailable. Progress lasts for this session.')
  }
}
export function btn(action, label, cls = '', i = '', title = '') {
  return (
    '<button data-do="' +
    action +
    '" class="' +
    cls +
    '" ' +
    (title ? 'aria-label="' + title + '" title="' + title + '"' : '') +
    '>' +
    (i ? icon(i) : '') +
    label +
    '</button>'
  )
}
export const level = () => Math.floor(profile.xp / 1400) + 1
let notice
export const toast = (msg) => {
  clearTimeout(notice)
  el('toast').textContent = msg
  el('toast').classList.add('active')
  notice = setTimeout(() => el('toast').classList.remove('active'), 3300)
}
export function header(active) {
  const p = profile
  return (
    '<header><button class="logo" data-do="home"><img src="/mark.svg" alt="">AERO<b>BRAWL</b></button><nav>' +
    ['Play', 'Hangar', 'Career']
      .map((label, i) => btn(['home', 'hangar', 'career'][i], label, active === i ? 'selected' : ''))
      .join('') +
    '</nav><div class="right"><button class="pilot" data-do="career"><span class="rank">' +
    icon('ChevronsUp', 25) +
    '</span><span>' +
    esc(p.name) +
    '<small>LVL ' +
    level() +
    '<i><b style="width:' +
    (p.xp % 1400) / 14 +
    '%"></b></i></small></span></button>' +
    btn('mute', '', 'round', p.volume ? 'Volume2' : 'VolumeX', 'Sound') +
    btn('settings', '', 'round', 'Settings2', 'Settings') +
    '</div></header>'
  )
}
const thumbs = (m) => 'background-position:' + (m % 2) * 100 + '% ' + Math.floor(m / 2) * 50 + '%'
export const flightConfig = () => {
  const p = profile
  return {
    mode: p.mode === 7 ? campaign[p.stage % 6] : p.mode,
    map: p.mode === 7 ? p.stage % 6 : p.map,
    seed: p.seed,
    runway: p.runway,
  }
}
export function home() {
  const p = profile,
    m = modes[p.mode],
    cfg = flightConfig(),
    a = jets[p.jet]
  ui.innerHTML =
    '<div class="home backdrop">' +
    header(0) +
    '<section class="brief"><div><button class="modeBtn" data-do="modes">' +
    icon(modeIcons[p.mode], 18) +
    ' Game mode ' +
    icon('ChevronDown', 16) +
    '</button><h1 style="--length:' +
    String(m[0]).length +
    '">' +
    m[0] +
    '</h1><p>' +
    (p.mode === 7
      ? 'Operation ' + (cfg.map + 1) + ' / 6 · ' + modes[cfg.mode][0] + ' over ' + maps[cfg.map][0]
      : m[1]) +
    '</p><div class="actions">' +
    btn('play', 'Launch', 'main', 'Play') +
    btn('friends', 'Multiplayer', 'ghost', 'Users') +
    '</div></div><button class="aircraft" data-do="hangar"><span>' +
    icon('Plane', 24) +
    '</span><div><small>Aircraft</small><strong>' +
    a.code +
    ' ' +
    a.name +
    '</strong></div>' +
    icon('SlidersHorizontal', 18) +
    '</button></section><section class="maps"><div class="row"><h3>' +
    icon('Map', 18) +
    ' Select map</h3><div class="aux">' +
    btn('seed', 'Terrain ' + p.seed, 'link', 'Shuffle', 'Regenerate terrain') +
    btn('help', 'Controls', 'link', 'Keyboard') +
    '</div></div><div class="strip">' +
    maps
      .map(
        ([name], i) =>
          '<button class="tile ' +
          (cfg.map === i ? 'chosen' : '') +
          '" data-do="map:' +
          i +
          '"><div style="' +
          thumbs(i) +
          '"></div><span>' +
          name +
          '</span>' +
          (cfg.map === i ? '<b>' + icon('Check', 16) + '</b>' : '') +
          '</button>',
      )
      .join('') +
    '</div></section></div>'
  ui.querySelector('.chosen')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
export function dialog(title, html, withClose = true, wide = false) {
  overlay.innerHTML =
    '<div class="veil"><section role="dialog" aria-label="' +
    title +
    '" class="dialog ' +
    (wide ? 'wide' : '') +
    '"><div class="row"><h2>' +
    title +
    '</h2>' +
    (withClose ? btn('close', '', 'round', 'X', 'Close') : '') +
    '</div>' +
    html +
    '</section></div>'
}
export function chooseMode() {
  dialog(
    'Game mode',
    '<div class="grid">' +
      modes
        .map(([name, desc], i) =>
          btn(
            'mode:' + i,
            '<span>' + name + '<small>' + desc + '</small></span>',
            'option ' + (profile.mode === i ? 'on' : ''),
            modeIcons[i],
          ),
        )
        .join('') +
      '</div>',
    true,
    true,
  )
}
export function settings() {
  const p = profile
  dialog(
    'Settings',
    '<div class="options"><label>Graphics<select id="quality">' +
      ['Performance', 'Balanced', 'Ultra']
        .map(
          (name, i) =>
            '<option value="' + i + '" ' + (i === p.quality ? 'selected' : '') + '>' + name + '</option>',
        )
        .join('') +
      '</select></label><label>Motion blur<input id="blur" type="range" min="0" max="1.5" step=".05" value="' +
      p.blur +
      '"></label>' +
      [
        ['assist', 'Terrain assistance'],
        ['software', 'Force software renderer'],
        ['invert', 'Invert pitch'],
        ['runway', 'Start solo missions on runway'],
        ['volume', 'Sound effects'],
      ]
        .map(
          ([id, label]) =>
            '<label>' +
            label +
            '<input type="checkbox" id="' +
            id +
            '" ' +
            (p[id] ? 'checked' : '') +
            '></label>',
        )
        .join('') +
      '</div>' +
      btn('save', 'Apply settings', 'main full', 'Check'),
  )
}
export function controls() {
  dialog(
    'Flight controls',
    '<div class="keys">' +
      [
        ['A D / ← →', 'Bank and turn'],
        ['W S / ↑ ↓', 'Climb and dive'],
        ['Q E', 'Barrel roll'],
        ['T', 'Hold for pursuit steering'],
        ['Shift / Ctrl', 'Boost / airbrake'],
        ['Space / Click', 'Fire guns'],
        ['F / Right click', 'Fire locked missile'],
        ['B / R', 'Drop bomb / flares'],
        ['C / Esc', 'Camera / pause'],
      ]
        .map(([a, b]) => '<label><kbd>' + a + '</kbd>' + b + '</label>')
        .join('') +
      '</div><p>Fly through cyan resupply markers to repair and reload. Hold Shift to take off. Aim at a target until the lock turns green. Brake and descend gently along the runway below 146 m/s to repair and rearm.</p><p>On touchscreens, drag the left pad and use the right action buttons.</p>',
  )
}
export function friends() {
  const p = profile,
    cfg = flightConfig()
  dialog(
    'Multiplayer',
    '<label class="input">Pilot callsign<input maxlength="14" id="name" value="' +
      esc(p.name) +
      '"></label><div class="match"><strong>' +
      modes[cfg.mode][0] +
      '</strong><span>' +
      maps[cfg.map][0] +
      ' · ' +
      (cfg.mode === 0 ? 'PvP' : cfg.mode === 4 ? 'Race' : 'Co-op') +
      ' · 2–6 pilots</span></div>' +
      (p.mode > 5
        ? '<p>Choose a combat mode or Sky Race to host a match.</p>'
        : btn('create', 'Create room', 'main full', 'Users')) +
      '<div class="or">OR</div><div class="actions"><input id="code" autocomplete="off" placeholder="Room code" maxlength="6">' +
      btn('join', 'Join', 'ghost', 'Globe') +
      '</div><p class="note">Direct rooms may share network addresses. A relay can carry game data if needed. Invite trusted pilots and keep the host tab open.</p>',
  )
}
export function lobby(room, method) {
  dialog(
    'Squadron',
    '<small>Share room code</small><div class="row"><strong class="code">' +
      esc(room.code) +
      '</strong>' +
      btn('copy', 'Copy', 'ghost', 'Copy') +
      '</div><p>' +
      modes[room.cfg.mode][0] +
      ' · ' +
      maps[room.cfg.map][0] +
      ' · ' +
      method +
      '</p><div class="keys">' +
      room.players
        .map(
          (p) =>
            '<label>' +
            esc(p.name) +
            (p.id === room.id ? ' (you)' : '') +
            ' <span>' +
            jets[p.jet].name +
            (room.host === p.id ? ' · Host' : '') +
            '</span></label>',
        )
        .join('') +
      '</div>' +
      (room.host === room.id && room.players.length >= 2
        ? btn('start', 'Start match', 'main full', 'Play')
        : '<p>' +
          (room.players.length === 1 ? 'Waiting for another pilot…' : 'Waiting for the host…') +
          '</p>') +
      btn('leave', 'Leave room', 'link full'),
    false,
  )
}
export function career() {
  const p = profile
  ui.innerHTML =
    '<div class="backdrop sub">' +
    header(2) +
    '<div class="record"><small>Flight record · Level ' +
    level() +
    '</small><h2>' +
    esc(p.name) +
    '</h2><div class="numbers">' +
    [
      [p.xp, 'Total XP'],
      [p.kills, 'Kills'],
      [p.wins, 'Wins'],
      [p.flights, 'Sorties'],
      [p.best, 'Best score'],
    ]
      .map(([n, l]) => '<div><strong>' + n + '</strong><small>' + l + '</small></div>')
      .join('') +
    '</div><h3>Campaign · ' +
    Math.min(6, p.stage) +
    ' / 6 sectors</h3><div class="progress">' +
    maps.map(([m], i) => '<i class="' + (i < p.stage ? 'done' : '') + '" title="' + m + '"></i>').join('') +
    '</div><h3>Recent sorties</h3><div class="keys">' +
    (p.history.length
      ? p.history
          .slice(0, 5)
          .map(
            (h) =>
              '<label>' + modes[h.mode][0] + ' · ' + maps[h.map][0] + '<kbd>+' + h.xp + ' XP</kbd></label>',
          )
          .join('')
      : '<p>Finish a flight to start your record on this device.</p>') +
    '</div>' +
    btn('rename', 'Edit callsign', 'ghost', 'User') +
    '</div></div>'
}
export function hangar() {
  const p = profile,
    a: any = spec(p.jet, p.kit)
  ui.innerHTML =
    '<div class="bay">' +
    header(1) +
    '<div class="config"><small>' +
    a.code +
    ' &nbsp; / &nbsp; ' +
    a.level +
    '</small><h2>' +
    a.name +
    '</h2><p>' +
    a.role +
    ' · ' +
    guns[a.gun][0] +
    '</p><div class="stats">' +
    [
      ['Thrust', a.thrust + ' kN', a.thrust / 200],
      ['Agility', Math.round(a.agility * 100), a.agility / 1.55],
      ['Armor', a.hp, a.hp / 240],
    ]
      .map(
        ([n, v, f]) =>
          '<div><div class="row">' +
          n +
          '<b>' +
          v +
          '</b></div><i><b style="width:' +
          Number(f) * 100 +
          '%"></b></i></div>',
      )
      .join('') +
    '</div><p>' +
    a.ammo +
    ' rounds · ' +
    a.missiles +
    ' missiles · ' +
    a.bombs +
    ' bombs</p><h3>Body kit</h3><div class="kits">' +
    kits.map(([name], i) => btn('kit:' + i, name, i === p.kit ? 'on' : '')).join('') +
    '</div><p class="hint">' +
    kits[p.kit][1] +
    '</p><h3>Livery</h3><div class="swatches">' +
    colors
      .map(
        (c, i) =>
          '<button data-do="paint:' +
          i +
          '" aria-label="Livery ' +
          (i + 1) +
          '" style="background:' +
          c +
          '">' +
          (p.color === i ? icon('Check', 16) : '') +
          '</button>',
      )
      .join('') +
    '</div>' +
    btn('home', 'Equip aircraft', 'main full', 'Check') +
    '</div><div class="browse"><small>' +
    icon('Rotate3d', 19) +
    ' Drag to rotate · Scroll to zoom</small><div class="strip">' +
    jets
      .map((j, i) => btn('jet:' + i, '<small>' + j.code + '</small>' + j.name, i === p.jet ? 'on' : ''))
      .join('') +
    '</div></div></div>'
  ui.querySelector('.browse .on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
}
