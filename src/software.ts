// CPU fallback for devices where WebGL creation is blocked. Reuse the actual
// Babylon meshes, with a reciprocal-depth buffer and per-triangle lighting.
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Vector3 as V } from '@babylonjs/core/Maths/math.vector'
import { jetModel, pv } from './parts'
import { landscape } from './view'
import { maps, clamp } from '../shared/world.js'
import { direction } from '../shared/sim.js'

const pack = (r, g, b) => 0xff000000 | (Math.min(255, b) << 16) | (Math.min(255, g) << 8) | Math.min(255, r)
const css = (c) => '#' + Number(c).toString(16).padStart(6, '0')
export class Software {
  engine = new NullEngine()
  world = new Scene(this.engine)
  scene = { whenReadyAsync: async () => {} }
  angle = -0.82
  zoom = 1
  pitch = 0.34
  land: any
  w: number
  h: number
  image: ImageData
  depth: Float32Array
  pixels: Uint32Array
  ctx: CanvasRenderingContext2D
  scale = 1
  eye = new V()
  side = new V()
  up = new V()
  dir = new V()
  cx = 0
  cy = 0
  lens = 0
  models = new Map<string, any>()
  fx: any[] = []
  stations: any[] = []
  cache = new WeakMap()
  map = 0
  constructor(
    public canvas: HTMLCanvasElement,
    quality: number,
    public hangar = false,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
    this.resize()
  }
  resize() {
    this.scale = Math.min(
      this.hangar ? 1.2 : 1,
      Math.sqrt((this.hangar ? 1480000 : 530000) / (innerWidth * innerHeight)),
    )
    this.w = this.canvas.width = Math.floor(innerWidth * this.scale)
    this.h = this.canvas.height = Math.floor(innerHeight * this.scale)
    this.image = this.ctx.createImageData(this.w, this.h)
    this.depth = new Float32Array(this.w * this.h)
    this.pixels = new Uint32Array(this.image.data.buffer)
  }
  dispose() {
    this.world.dispose()
    this.engine.dispose()
  }
  studio(p) {
    const m = jetModel(this.world, p.jet, p.kit, p.color, true, true)
    m.root.position.y = 2.08
    this.models.set('studio', m)
    this.sweep(0)
  }
  play(s, land, id) {
    this.map = s.map
    this.land = land
    this.stations = landscape(this.world, land, s.map, s.seed, true)
  }
  camera(eye, look, fov, roll = 0) {
    this.eye = eye
    this.dir = look.subtract(eye).normalize()
    const side = V.Cross(V.Up(), this.dir).normalize(),
      up = V.Cross(this.dir, side)
    this.up = up.scale(Math.cos(roll)).subtract(side.scale(Math.sin(roll)))
    this.side = side.scale(Math.cos(roll)).add(up.scale(Math.sin(roll)))
    this.cx = this.w * (this.hangar && innerWidth > 720 ? 0.64 : 0.5)
    this.cy = this.h * (this.hangar && innerWidth <= 720 && innerHeight > 570 ? 0.315 : 0.5)
    this.lens = this.h / (2 * Math.tan(fov / 2))
    this.depth.fill(0)
    this.pixels.fill(0)
  }
  project(pt) {
    const p = pv(pt).subtract(this.eye),
      d = V.Dot(p, this.dir),
      k = this.lens / (Math.abs(d) > 0.001 ? d : 0.001)
    return {
      x: (this.cx + k * V.Dot(p, this.side)) / this.scale,
      y: (this.cy - k * V.Dot(p, this.up)) / this.scale,
      z: d > 0.35 ? 0.5 : -1,
    }
  }
  triangle(a, b, c, u, v, w, za, zb, zc, col) {
    const x0 = Math.max(0, Math.ceil(Math.min(a, b, c))),
      x1 = Math.min(this.w - 1, Math.floor(Math.max(a, b, c)))
    const y0 = Math.max(0, Math.ceil(Math.min(u, v, w))),
      y1 = Math.min(this.h - 1, Math.floor(Math.max(u, v, w)))
    if (x0 > x1 || y0 > y1) return
    const det = (v - w) * (a - c) + (c - b) * (u - w)
    if (Math.abs(det) < 0.0001) return
    const ia = (v - w) / det,
      ib = (w - u) / det,
      ja = (c - b) / det,
      jb = (a - c) / det
    for (let y = y0; y <= y1; y++) {
      let pa = ia * (x0 - c) + ja * (y - w),
        pb = ib * (x0 - c) + jb * (y - w),
        idx = y * this.w + x0
      for (let x = x0; x <= x1; x++, pa += ia, pb += ib, idx++) {
        if (pa < -0.00001 || pb < -0.00001 || pa + pb > 1.00001) continue
        const d = pa * za + pb * zb + (1 - pa - pb) * zc
        if (d > this.depth[idx]) {
          this.depth[idx] = d
          this.pixels[idx] = col
        }
      }
    }
  }
  draw(m) {
    let d = this.cache.get(m)
    if (!d) {
      const xyz = m.getVerticesData('position')
      if (!xyz) return
      const mat = m.material,
        albedo = mat.albedoColor || mat.diffuseColor || mat.emissiveColor
      d = {
        xyz,
        indices: m.getIndices(),
        colors: m.getVerticesData('color'),
        screen: new Float32Array(xyz.length),
        base: albedo || { r: 0.4, g: 0.4, b: 0.4 },
        lit: mat.disableLighting,
        shine: mat.metallic || 0,
      }
      this.cache.set(m, d)
    }
    const { xyz, indices, screen: q, colors, base } = d
    const M = m.computeWorldMatrix(true).m
    const L = this.lens,
      S = this.side,
      U = this.up,
      F = this.dir
    const tx = M[12] - this.eye.x,
      ty = M[13] - this.eye.y,
      tz = M[14] - this.eye.z
    for (let i = 0; i < xyz.length; i += 3) {
      const x = xyz[i],
        y = xyz[i + 1],
        z = xyz[i + 2]
      const a = x * M[0] + y * M[4] + z * M[8] + tx,
        b = x * M[1] + y * M[5] + z * M[9] + ty,
        c = x * M[2] + y * M[6] + z * M[10] + tz
      const dz = a * F.x + b * F.y + c * F.z
      q[i + 2] = dz
      if (dz > 0.25) {
        q[i] = this.cx + (L * (a * S.x + b * S.y + c * S.z)) / dz
        q[i + 1] = this.cy - (L * (a * U.x + b * U.y + c * U.z)) / dz
      }
    }
    const fog = Number(maps[this.map][4])
    const lightX = M[0] * 0.5 + M[1] * 0.81 + M[2] * 0.28,
      lightY = M[4] * 0.5 + M[5] * 0.81 + M[6] * 0.28,
      lightZ = M[8] * 0.5 + M[9] * 0.81 + M[10] * 0.28
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3,
        b = indices[i + 1] * 3,
        c = indices[i + 2] * 3,
        da = q[a + 2],
        db = q[b + 2],
        dc = q[c + 2]
      if (da < 0.25 || db < 0.25 || dc < 0.25 || da > 11000) continue
      const x = q[a],
        y = q[b],
        z = q[c],
        u = q[a + 1],
        v = q[b + 1],
        w = q[c + 1]
      if (
        (x < 0 && y < 0 && z < 0) ||
        (x > this.w && y > this.w && z > this.w) ||
        (u < 0 && v < 0 && w < 0) ||
        (u > this.h && v > this.h && w > this.h)
      )
        continue
      const dx = xyz[b] - xyz[a],
        dy = xyz[b + 1] - xyz[a + 1],
        dz = xyz[b + 2] - xyz[a + 2],
        ex = xyz[c] - xyz[a],
        ey = xyz[c + 1] - xyz[a + 1],
        ez = xyz[c + 2] - xyz[a + 2]
      const nx = dy * ez - dz * ey,
        ny = dz * ex - dx * ez,
        nz = dx * ey - dy * ex
      const incidence =
        (nx * lightX + ny * lightY + nz * lightZ) / Math.sqrt(nx * nx + ny * ny + nz * nz + 0.00000001)
      const bright = d.lit ? 1 : 0.52 + 0.66 * clamp(colors ? -incidence : Math.abs(incidence))
      let R = base.r,
        G = base.g,
        B = base.b
      if (colors) {
        if (xyz[a + 1] <= 0 && xyz[b + 1] <= 0 && xyz[c + 1] <= 0) continue
        const j = indices[i] * 4
        R = colors[j]
        G = colors[j + 1]
        B = colors[j + 2]
        if (Math.max(xyz[a + 1], xyz[b + 1], xyz[c + 1]) < 15) {
          R = 0.19
          G = 0.49
          B = 0.55
        }
      }
      const haze = clamp(da / 10500),
        k = 255 * bright * (1 - haze),
        glint = d.shine * Math.pow(clamp(Math.abs(incidence)), 15) * 107
      const col = pack(
        R * k + glint + (fog >> 16) * haze,
        G * k + glint + ((fog >> 8) & 255) * haze,
        B * k + glint + (fog & 255) * haze,
      )
      this.triangle(x, y, z, u, v, w, 1 / da, 1 / db, 1 / dc, col)
    }
  }
  backdrop() {
    const c = this.ctx,
      W = this.w,
      H = this.h,
      scheme = maps[this.map]
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalAlpha = 1
    const bg = c.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, this.hangar ? '#0a1624' : css(scheme[3]))
    bg.addColorStop(0.52, this.hangar ? '#425263' : css(scheme[4]))
    bg.addColorStop(1, this.hangar ? '#101a28' : css(scheme[6]))
    c.fillStyle = bg
    c.fillRect(0, 0, W, H)
    if (this.hangar) {
      for (let i = 0; i < 24; i++) {
        c.fillStyle = '#d5e3ff10'
        c.fillRect((W * i) / 22, 0, 2, H * 0.44)
        c.fillStyle = '#96dcfc90'
        c.fillRect((W * i) / 22, H * 0.416, W * 0.038, 2)
      }
      const radius = (this.lens / this.eye.length()) * 10.2,
        horizon = this.cy + radius * 0.19
      c.fillStyle = '#223141'
      c.beginPath()
      c.ellipse(this.cx, horizon, radius, radius * Math.sin(this.pitch), 0, 0, Math.PI * 2)
      c.fill()
      c.strokeStyle = '#8cafca80'
      c.lineWidth = 3
      c.stroke()
      c.setLineDash([6, 18])
      c.lineWidth = 7
      c.stroke()
      c.setLineDash([])
      const shade = c.createRadialGradient(this.cx, horizon, 1, this.cx, horizon, radius * 0.82)
      shade.addColorStop(0, '#000c')
      shade.addColorStop(1, '#0000')
      c.fillStyle = shade
      c.fillRect(0, 0, W, H)
    } else {
      const horizon = this.cy + (this.dir.y * this.lens) / Math.max(0.1, this.up.y)
      c.save()
      c.translate(this.cx, horizon)
      c.rotate(Math.atan2(this.side.y, this.up.y) * -1)
      const ocean = c.createLinearGradient(0, 0, 0, H * 0.62)
      ocean.addColorStop(0, css(scheme[4]))
      ocean.addColorStop(0.38, css(scheme[6]))
      ocean.addColorStop(1, css(scheme[5]))
      c.fillStyle = ocean
      c.fillRect(-W * 2, 0, W * 4, H * 8)
      c.globalAlpha = 0.15
      c.fillStyle = 'white'
      for (let i = 0; i < 380; i++) c.fillRect(Math.sin(i * 37) * W, (i * H) / 365, 8 + (i % 12) * 2, 0.8)
      c.restore()
    }
    const bgData = new Uint32Array(c.getImageData(0, 0, W, H).data.buffer)
    for (let i = 0; i < this.pixels.length; i++) if (!this.pixels[i]) this.pixels[i] = bgData[i]
    c.putImageData(this.image, 0, 0)
  }
  sweep(dt) {
    this.angle += dt * 0.102
    const r = (innerWidth / innerHeight < 0.92 ? 43 : 22) * this.zoom
    const at = new V(0, 2, 0),
      eye = at.add(
        new V(
          Math.sin(this.angle) * Math.cos(this.pitch),
          Math.sin(this.pitch),
          Math.cos(this.angle) * Math.cos(this.pitch),
        ).scale(r),
      )
    this.camera(eye, at, 0.81)
    for (const mesh of this.world.meshes) if (mesh.isEnabled()) this.draw(mesh)
    this.backdrop()
  }
  event(e) {
    if (['blast', 'impact', 'flare'].includes(e.type)) this.fx.push({ ...e, life: 1 })
  }
  render(s, p, dt, cam) {
    const at = pv(p),
      f = pv(direction(p)),
      up = new V(
        -Math.sin(p.pitch) * Math.sin(p.yaw),
        Math.cos(p.pitch),
        -Math.sin(p.pitch) * Math.cos(p.yaw),
      )
    const scale = cam === 2 ? 1.7 : 1
    let eye = at.subtract(f.scale(cam === 1 ? -3 : 29 * scale)).add(up.scale(cam === 1 ? 1.3 : 7 * scale))
    if (cam === 3) eye = at.add(f.scale(25)).add(up.scale(7))
    if (!p.hp) eye = at.add(new V(40, 55, 50))
    eye.y = Math.max(eye.y, this.land.ground(eye.x, eye.z) + 3)
    this.camera(
      eye,
      !p.hp || cam === 3 ? at : at.add(f.scale(cam === 1 ? 1200 : 75)),
      p.boost ? 1.22 : 1.08,
      p.bank * 0.26,
    )
    this.stations.forEach((a, i) => a.setEnabled(s.pads[i].hp > 0))
    for (const [key, m] of this.models)
      if (!s.planes.find((q) => q.id === key)) {
        m.root.dispose(false, true)
        this.models.delete(key)
      }
    for (const a of s.planes) {
      if (!this.models.has(a.id))
        this.models.set(a.id, jetModel(this.world, a.jet, a.kit, a.color, p === a, true))
      const m = this.models.get(a.id)
      m.root.setEnabled(a.hp > 0 && !(a === p && cam === 1))
      m.root.position.copyFrom(pv(a))
      m.root.rotation.set(-a.pitch, a.yaw, a.bank + a.spin)
      if (a.boss) m.root.scaling.setAll(6)
      m.wheels.setEnabled(a.gear)
      m.wheels.position.y = a.compression * 0.38
      for (const t of m.flames) {
        t.scaling.y = a.boost ? 7 : 1.5
        t.position.z = -6.9 - t.scaling.y * 0.5
      }
    }
    for (const mesh of this.world.meshes) if (mesh.isEnabled()) this.draw(mesh)
    this.backdrop()
    const c = this.ctx
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0)
    if (s.mode === 4)
      for (const g of s.gates.slice(p.gate, p.gate + 3)) {
        const pt = this.project(g),
          d = V.Distance(pv(g), eye)
        if (pt.z < 0) continue
        c.beginPath()
        c.arc(pt.x, pt.y, (180 * this.lens) / this.scale / d, 0, 2 * Math.PI)
        c.strokeStyle = g === s.gates[p.gate] ? '#b8ff3d' : '#9de7fe'
        c.lineWidth = 4
        c.stroke()
      }
    for (const a of s.shots) {
      const pt = this.project(a)
      if (pt.z < 0) continue
      const tail = this.project({ x: a.x - a.vx * 0.033, y: a.y - a.vy * 0.033, z: a.z - a.vz * 0.033 })
      c.beginPath()
      c.moveTo(pt.x, pt.y)
      c.lineTo(tail.x, tail.y)
      c.strokeStyle = a.type === 'gun' ? '#fff8a0' : '#ff863c'
      c.lineWidth = a.type === 'gun' ? 2 : 5
      c.stroke()
    }
    this.fx = this.fx.filter((e) => {
      const pt = this.project(e)
      e.life -= dt * 0.75
      if (pt.z > 0 && e.life > 0) {
        const r = Math.max(
          2,
          ((1.2 - e.life) * 125 * this.lens) / this.scale / Math.max(20, V.Distance(pv(e), eye)),
        )
        const grad = c.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, r)
        grad.addColorStop(0, '#fff4b9')
        grad.addColorStop(0.44, '#ff8732')
        grad.addColorStop(1, '#3e3a3800')
        c.globalAlpha = e.life
        c.fillStyle = grad
        c.fillRect(pt.x - r, pt.y - r, r * 2, r * 2)
        c.globalAlpha = 1
      }
      return e.life > 0
    })
  }
}
