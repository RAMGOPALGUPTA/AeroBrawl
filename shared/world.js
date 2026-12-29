export const maps = [
  [
    'Pacific Eclipse',
    'Tropical islands',
    'Clear',
    0x3686ac,
    0x94cde3,
    0x053355,
    0x319182,
    0x455f3a,
    0x899454,
    0x706c62,
    0xcab880,
  ],
  [
    'Crimson Dunes',
    'River canyons',
    'Dust haze',
    0x56798a,
    0xffbf81,
    0x204651,
    0x57908b,
    0xb26436,
    0xd8914e,
    0x8a4029,
    0xf5b868,
  ],
  [
    'Frozen Frontier',
    'Glacial fjords',
    'Snow',
    0x315c87,
    0xbbd7ed,
    0x102b4b,
    0x4280ac,
    0x788e99,
    0xd1ebf8,
    0x506478,
    0xd7ebff,
  ],
  [
    'Metro Phantom',
    'Coastal city',
    'Twilight',
    0x1d2051,
    0xec8e89,
    0x101535,
    0x334572,
    0x3b484d,
    0x484744,
    0x4a4757,
    0x977d72,
  ],
  [
    'Inferno Valley',
    'Volcanic range',
    'Ashfall',
    0x372833,
    0xd7754b,
    0x210f12,
    0xab3223,
    0x372d30,
    0x645455,
    0x2c2424,
    0x9f4a32,
  ],
  [
    'Stormbreaker',
    'Ocean ridges',
    'Thunder',
    0x112336,
    0x728e9c,
    0x05162b,
    0x175572,
    0x244543,
    0x566358,
    0x343b40,
    0x8b937c,
  ],
]
export const modes = [
  ['Dogfight', 'Own the skies. Be the first pilot to score six kills.', 240],
  ['Base strike', 'Break three enemy relay stations before time runs out.', 270],
  ['Air defense', 'Protect the airfield through three incoming waves.', 300],
  ['Survival', 'Fight endless waves with a single life. Beat your best score.', 0],
  ['Sky race', 'Fly the canyon gates in order. Race the clock or your friends.', 210],
  ['Titan hunt', 'Take down the airborne fortress and evade its escorts.', 270],
  ['Free flight', 'Take off, explore and land. Fly at your own pace.', 0],
  ['Campaign', 'Win six linked operations and reclaim the archipelago.', 0],
]
export const jets = [
  // designation, model, role, flight experience, mass kg, thrust kN, area m², control, armor, rounds, pods, bombs, gun, span, sweep
  ['SF-01', 'Striker', 'Multirole', 'Rookie', 9800, 120, 38, 1, 120, 280, 8, 5, 0, 6.3, 3.9],
  ['SF-12', 'Vortex', 'Interceptor', 'Intermediate', 8100, 134, 32, 1.18, 90, 200, 6, 2, 1, 5.1, 5.3],
  ['SF-27', 'Specter', 'Flying wing', 'Advanced', 10400, 148, 52, 0.91, 115, 240, 10, 4, 2, 8.2, 7.4],
  ['SF-44', 'Titan', 'Heavy assault', 'Advanced', 16000, 172, 61, 0.77, 190, 440, 6, 12, 2, 9.2, 1.6],
  ['SF-56', 'Kestrel', 'Canard fighter', 'Expert', 7600, 121, 36, 1.32, 80, 220, 5, 3, 1, 5.8, 4.8],
  ['SF-X', 'Nova', 'Experimental', 'Elite', 11200, 190, 42, 1.08, 106, 180, 12, 6, 3, 7.4, -1.5],
].map(
  ([
    code,
    name,
    role,
    level,
    mass,
    thrust,
    area,
    agility,
    hp,
    ammo,
    missiles,
    bombs,
    gun,
    span,
    sweep,
  ]) => ({
    code,
    name,
    role,
    level,
    mass,
    thrust,
    area,
    agility,
    hp,
    ammo,
    missiles,
    bombs,
    gun,
    span,
    sweep,
  }),
)
export const guns = [
  ['Rotary', 0.074, 8, 1],
  ['Twin cannon', 0.12, 8, 2],
  ['Heavy cannon', 0.175, 23, 1],
  ['Pulse burst', 0.23, 11, 3],
]
export const kits = [
  ['Factory', 'Balanced flight'],
  ['Vector fins', '+15% handling · −15 armor'],
  ['Armor plates', '+45 armor · +15% mass'],
  ['Strike pods', '+4 missiles · +4 bombs · +10% mass'],
]
export const colors = ['#baff39', '#ff763e', '#46dcff', '#f3f5fa', '#f24664', '#b58aff']
export const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n))
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export function rng(s) {
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}
export function spec(j, k) {
  const a = { ...jets[j] }
  if (k === 1) {
    a.agility *= 1.15
    a.hp -= 15
  }
  if (k === 2) {
    a.hp += 45
    a.mass *= 1.15
  }
  if (k === 3) {
    a.mass *= 1.1
    a.missiles += 4
    a.bombs += 4
  }
  a.speed = Math.round(Math.sqrt((a.thrust * 2000) / (1.225 * a.area * 0.047)))
  return a
}
export const pads = [
  { x: 0, z: -3200, y: 40 },
  { x: 250, z: 700, y: 65 },
  { x: -2650, z: 2800, y: 125 },
  { x: 2880, z: 2450, y: 80 },
]
export const SIDE = 224,
  STEP = 80,
  HALF = (SIDE * STEP) / 2
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
export function terrain(map, seed) {
  const r = rng(seed + map * 3141),
    field = Float32Array.from({ length: 65536 }, r)
  function noise(x, z) {
    const i = Math.floor(x),
      j = Math.floor(z),
      a = smooth(x - i),
      b = smooth(z - j)
    const at = (x, z) => field[(x & 255) + ((z & 255) << 8)]
    return (
      ((1 - a) * at(i, j) + a * at(i + 1, j)) * (1 - b) +
      ((1 - a) * at(i, j + 1) + a * at(i + 1, j + 1)) * b
    )
  }
  const N = SIDE + 1,
    H = new Float32Array(N * N),
    river = (z) => 1600 + 800 * Math.sin(z / 1190 + seed) + 430 * Math.cos(z / 625)
  for (let row = 0; row < N; row++)
    for (let col = 0; col < N; col++) {
      const x = col * STEP - HALF,
        z = row * STEP - HALF
      const u = x / 2280 + noise(x / 1600, z / 1600) * 0.42,
        v = z / 2100 + noise(x / 1950, z / 2000) * 0.5
      let amp = 1,
        fr = 1,
        ridge = 0
      for (let j = 0; j < 6; j++) {
        ridge += (1 - Math.abs(2 * noise(u * fr, v * fr) - 1)) ** 2 * amp
        fr *= 2.13
        amp *= 0.49
      }
      const f = noise(u * 0.69 + 45, v * 0.8 + 33),
        d = Math.abs(x - river(z))
      let h = (f - 0.47) * 1280 + ridge * 550 - 245
      if (map === 1) h = 65 + Math.floor((ridge + 0.38 * f) * 6) * 78 + f * 240 + ridge * 40
      if (map === 2) h = h * 1.62 + 120
      if (map === 3) h = h * 0.43 - 50
      if (map === 4) {
        const radial = Math.hypot(x + 2500, z - 300)
        h =
          h * 0.65 + 100 + 1280 * Math.exp(-Math.abs(radial - 840) / 1450) - 1000 * Math.exp(-radial / 570)
      }
      if (map === 5) h = h * 1.1 - 200
      h = h * smooth((d - 95) / 560) - 38 * (1 - smooth((d - 95) / 560))
      H[col + row * N] = h
    }
  // Thermal erosion. Move excess material from steep cells into their lowest neighbor.
  for (let pass = 0; pass < 4; pass++)
    for (let i = N + 1; i < H.length - N - 1; i++) {
      if (i % N === 0 || i % N === SIDE) continue
      let low = i
      for (const k of [i - 1, i + 1, i - N, i + N]) if (H[k] < H[low]) low = k
      const flow = Math.max(0, H[i] - H[low] - (map === 1 ? 122 : 64)) * 0.29
      H[low] += flow
      H[i] -= flow
    }
  for (let i = 0; i < H.length; i++) {
    const x = (i % N) * STEP - HALF,
      z = Math.floor(i / N) * STEP - HALF
    for (const [idx, p] of pads.entries()) {
      const a = smooth(
        (Math.hypot(
          Math.max(0, Math.abs(x - p.x) - 240),
          Math.max(0, Math.abs(z - p.z) - (idx ? 260 : 930)),
        ) -
          90) /
          650,
      )
      H[i] = H[i] * a + p.y * (1 - a)
    }
  }
  // Use precisely the two triangles drawn by the client, including on ridgelines.
  function ground(x, z) {
    const u = clamp((x + HALF) / STEP, 0, SIDE - 0.001),
      v = clamp((z + HALF) / STEP, 0, SIDE - 0.001)
    const i = Math.floor(u) + Math.floor(v) * N,
      dx = u % 1,
      dz = v % 1
    return Math.max(
      0,
      dx + dz <= 1
        ? H[i] * (1 - dx - dz) + H[i + 1] * dx + H[i + N] * dz
        : H[i + N + 1] * (dx + dz - 1) + H[i + N] * (1 - dx) + H[i + 1] * (1 - dz),
    )
  }
  const city = []
  if (map === 3)
    for (let i = 0; i < 460; i++) {
      const x = (Math.floor(r() * 47) - 23) * 145,
        z = (Math.floor(r() * 45) - 22) * 145,
        y = ground(x, z)
      if (y > 8 && Math.abs(x) > 330 && pads.every((b) => Math.hypot(b.x - x, b.z - z) > 380))
        city.push({ x, y, z, w: 56 + r() * 45, h: 45 + r() ** 3 * 315, light: r() > 0.66 })
    }
  return { H, ground, river, city }
}
