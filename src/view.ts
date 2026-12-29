import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator'
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent'
import '@babylonjs/core/Materials/Textures/baseTexture.polynomial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Vector3 as V, Matrix } from '@babylonjs/core/Maths/math.vector'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import { rgb, pv, box, tube, oval, set, solid, geo, environment, jetModel } from './parts'
import { finish, weather } from './sky'
import { direction } from '../shared/sim.js'
import { clamp, maps, pads, SIDE, STEP, HALF, rng } from '../shared/world.js'

function merge(group) {
  const byMat = new Map()
  for (const m of group.getChildMeshes()) {
    const list = byMat.get(m.material) || []
    list.push(m)
    byMat.set(m.material, list)
  }
  for (const a of byMat.values())
    if (a.length > 1) {
      const m = Mesh.MergeMeshes(a, true, true)
      if (m) m.receiveShadows = true
    }
}
export function landscape(scene, land, map, seed, software = false) {
  const { H } = land,
    scheme = maps[map],
    pos = [],
    ind = [],
    uv = [],
    cols = [],
    r = rng(seed),
    N = SIDE + 1
  const pick = (idx) => rgb(Number(scheme[idx]))
  for (let i = 0; i < H.length; i++) {
    const x = i % N,
      z = Math.floor(i / N),
      h = H[i],
      slope = (Math.abs(h - H[i - 1]) + Math.abs(h - H[i - N])) / STEP || 0
    pos.push(x * STEP - HALF, h, z * STEP - HALF)
    uv.push(x / 4, z / 4)
    if (x < SIDE && z < SIDE) ind.push(i, i + 1, i + N, i + 1, i + N + 1, i + N)
    const gradient = 0.5 + 0.4 * Math.sin(h * 0.029 + x * 0.18 + z * 0.3)
    let c = pick(7)
      .scale(gradient)
      .add(pick(8).scale(1 - gradient))
    const rock = clamp(slope * 0.9 - 0.22)
    c = c.scale(1 - rock).add(pick(9).scale(rock))
    if ((map === 2 && h > 280) || h < 22) c = pick(10)
    if (map === 4 && h < 40) c = rgb(0xff5a15)
    const light = 0.83 + r() * 0.24 + sinBand(h, map)
    cols.push(c.r * light, c.g * light, c.b * light, 1)
  }
  const ground = geo(scene, pos, ind, uv, cols),
    mat = solid(scene, 0xffffff)
  if (!software) {
    const t = new DynamicTexture('rock grain', 256, scene, true),
      ctx = t.getContext() as CanvasRenderingContext2D
    ctx.fillStyle = '#ddd'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 17000; i++) {
      const v = r() * 115 + 140
      ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',.4)'
      ctx.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 2)
    }
    t.wrapU = t.wrapV = 1
    t.update()
    mat.diffuseTexture = t
  }
  mat.backFaceCulling = false
  ground.material = mat
  ground.receiveShadows = true
  const fixed = new TransformNode('airfield', scene)
  const concrete = solid(scene, 0x69747a),
    tar = solid(scene, 0x292f33),
    white = solid(scene, 0xe5e6d4),
    black = solid(scene, 0x273943),
    orange = solid(scene, 0xff7526, false),
    blue = solid(scene, 0x58faff, false)
  box(fixed, tar, 132, 1.3, 1880, 0, 39.42, -3200)
  for (let z = -4100; z < -2280; z += 52) {
    box(fixed, white, 2, 0.05, 27, 0, 40.13, z)
    for (let x of [-62, 62]) {
      box(fixed, white, 1.4, 0.06, 53, x, 40.12, z)
      box(fixed, blue, 1.7, 1.1, 3, x, 40.7, z)
    }
  }
  for (let i = -5; i <= 5; i++)
    for (const z of [-4000, -2400]) box(fixed, white, 4, 0.05, 44, i * 9, 40.16, z)
  const stations = []
  for (const [i, p] of pads.entries()) {
    const { x, y, z } = p
    box(fixed, concrete, 145, 1.45, i ? 260 : 1340, x + 152, y - 0.6, z)
    for (let n = 0; n < (i ? 3 : 8); n++) {
      const Z = z + (i ? -90 + n * 89 : -490 + n * 130)
      box(fixed, black, 78, 26, 65, x + 161, y + 13, Z)
      box(fixed, concrete, 83, 4, 70, x + 161, y + 27, Z)
      box(fixed, tar, 1, 20, 54, x + 121, y + 10, Z)
      box(fixed, i ? orange : blue, 1, 1.3, 54, x + 120, y + 22, Z)
    }
    const hub = new TransformNode('station', scene)
    hub.position.set(x - (i ? 0 : 185), y, z)
    tube(hub, black, 28, 73, 40, 0, 36, 0)
    tube(hub, concrete, 42, 11, 48, 0, 73, 0)
    tube(hub, i ? orange : blue, 46, 4, 46, 0, 80, 0)
    oval(hub, white, 35, 31, 35, 0, 96, 0)
    stations.push(hub)
  }
  for (const b of land.city || []) {
    box(fixed, black, b.w, b.h, b.w, b.x, b.y + b.h / 2, b.z)
    box(fixed, b.light ? orange : blue, b.w + 1, 3, b.w + 1, b.x, b.h + b.y, b.z)
    for (let j = 25; j < b.h; j += 33) box(fixed, concrete, b.w + 1, 5, b.w + 1, b.x, b.y + j, b.z)
  }
  if (map === 0 || map === 2 || map === 5) {
    const leaves = solid(scene, map === 2 ? 0x527577 : 0x254435)
    for (let i = 0; i < 1300; i++) {
      const x = r() * 13000 - 6500,
        z = r() * 12000 - 6000,
        y = land.ground(x, z)
      if (y > 80 && y < 760 && Math.abs(x) > 240) {
        const h = r() * 30 + 14
        set(CreateTree(scene, h), fixed, leaves, x, y + h * 0.35, z)
      }
    }
  }
  merge(fixed)
  return stations
}
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
const CreateTree = (scene, h) =>
  CreateCylinder('fir', { height: h, diameterTop: 0.4, diameterBottom: h * 0.44, tessellation: 5 }, scene)
const sinBand = (h, m) => (m === 1 ? Math.sin(h * 0.105) * 0.16 : 0)

let engine: Engine
export class View {
  scene: Scene
  camera: FreeCamera
  shadow: ShadowGenerator
  sun: DirectionalLight
  models = new Map<string, any>()
  shots = new Map<number, any>()
  fx: any[] = []
  gates: any[] = []
  stations: any[] = []
  effects: any
  sky: any
  grade: any
  land: any
  angle = -0.78
  zoom = 1
  pitch = 0.34
  last = 0
  constructor(
    public canvas: HTMLCanvasElement,
    public quality: number,
    public hangar = false,
  ) {
    if (engine && engine.getRenderingCanvas() !== canvas) {
      engine.dispose()
      engine = null
    }
    if (!engine)
      engine = new Engine(
        canvas,
        true,
        { preserveDrawingBuffer: false, stencil: true, antialias: true },
        false,
      )
    this.resize()
    const s = (this.scene = new Scene(engine))
    s.clearColor = new Color4(0.037, 0.076, 0.11, 1)
    this.camera = new FreeCamera('pilot', new V(0, 6, 20), s)
    this.camera.minZ = 0.38
    this.camera.maxZ = 27000
    this.camera.inputs.clear()
    const ambient = new HemisphericLight('bounce', new V(0.2, 1, 0), s)
    ambient.intensity = hangar ? 0.78 : 0.68
    ambient.groundColor = rgb(0x898079)
    this.sun = new DirectionalLight('sun', new V(-0.6, -0.55, -0.68).normalize(), s)
    this.sun.intensity = hangar ? 2.2 : 1.28
    this.sun.diffuse = rgb(0xffefd7)
    this.sun.position.set(60, 55, 68)
    this.sun.shadowMinZ = 1
    this.sun.shadowMaxZ = 270
    this.sun.shadowFrustumSize = hangar ? 29 : 56
    if (quality || hangar) {
      this.shadow = new ShadowGenerator(quality === 2 ? 2048 : 1024, this.sun)
      this.shadow.usePercentageCloserFiltering = true
      this.shadow.bias = 0.00018
      this.shadow.normalBias = 0.024
      this.shadow.darkness = 0.29
    }
    environment(s, hangar)
    this.grade = finish(this.camera)
  }
  resize() {
    engine.setHardwareScalingLevel(
      Math.max(
        [1.55, 1, 0.78][this.quality],
        Math.sqrt((innerWidth * innerHeight) / [850000, 1850000, 3400000][this.quality]),
      ),
    )
    engine.resize()
  }
  dispose() {
    this.scene.dispose()
  }
  add(p, detail) {
    const model = jetModel(this.scene, p.jet, p.kit, p.color, detail)
    this.models.set(p.id, model)
    if (detail) for (const m of model.root.getChildMeshes()) this.shadow?.addShadowCaster(m, false)
    if (p.boss) model.root.scaling.setAll(6)
    return model
  }
  studio(p) {
    const s = this.scene,
      model = this.add(p, true)
    model.root.position.y = 2.08
    const group = new TransformNode('studio', s)
    const floor = solid(s, 0x293544),
      edge = solid(s, 0x415267),
      lights = solid(s, 0x8ab5c8, false),
      lime = solid(s, 0xc1fa60, false)
    tube(group, floor, 120, 0.4, 120, 0, -0.32, 0)
    tube(group, edge, 22, 0.1, 22, 0, -0.085, 0)
    tube(group, floor, 21, 0.06, 21, 0, -0.03, 0)
    for (let n = 0; n < 48; n++) {
      const a = (n * Math.PI) / 24
      const tick = box(
        group,
        n % 6 ? lights : lime,
        0.09,
        0.025,
        n % 6 ? 0.48 : 0.96,
        9.82 * Math.sin(a),
        0.01,
        9.82 * Math.cos(a),
      )
      tick.rotation.y = a
      const wall = box(group, edge, 3.98, 27, 0.17, 31 * Math.sin(a), 9, 31 * Math.cos(a))
      wall.rotation.y = a
      const beam = box(group, floor, 0.44, 27, 0.82, 30.6 * Math.sin(a), 9, 30.6 * Math.cos(a))
      beam.rotation.y = a
      if (n % 3 === 0) {
        const light = box(group, lights, 3.35, 0.17, 0.27, 30.25 * Math.sin(a), 4, 30.25 * Math.cos(a))
        light.rotation.y = a
      }
    }
    s.fogMode = Scene.FOGMODE_EXP2
    s.fogDensity = 0.022
    s.fogColor = rgb(0x0c1823)
    merge(group)
    this.sweep(0)
  }
  sweep(dt) {
    this.angle += dt * 0.094
    const c = this.camera,
      r = (innerWidth / innerHeight < 0.95 ? 32 : 23) * this.zoom
    const v = new V(
      Math.sin(this.angle) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.angle) * Math.cos(this.pitch),
    )
    c.position.copyFrom(v.scale(r))
    c.position.y += 2.2
    c.setTarget(new V(0, 2, 0))
    c.fov = 0.81
    if (innerWidth > 820) c.rotation.y -= 0.19
    else if (innerWidth < 721 && innerHeight > 570) c.rotation.x += 0.15
    this.scene.render()
  }
  play(s, land, id) {
    this.land = land
    const scene = this.scene
    scene.fogMode = Scene.FOGMODE_EXP2
    scene.fogDensity = s.map === 5 ? 0.000245 : 0.000145
    scene.fogColor = rgb(maps[s.map][4] as number)
    this.sky = weather(scene, s.map, this.quality)
    this.stations = landscape(scene, land, s.map, s.seed)
    for (const p of s.planes) this.add(p, p.id === id)
    const lime = solid(scene, 0xc0ff42, false),
      next = solid(scene, 0x53dbff, false)
    this.effects = {
      gun: solid(scene, 0xffe68a, false),
      missile: solid(scene, 0xff8330, false),
      bomb: solid(scene, 0x414450),
      flash: solid(scene, 0xffae44, false),
      smoke: solid(scene, 0x383f48, false),
      lime,
      next,
    }
    if (s.mode === 4)
      for (const g of s.gates) {
        const m = set(
          CreateTorus('gate', { diameter: 360, thickness: 10, tessellation: 56 }, scene),
          null,
          lime,
          g.x,
          g.y,
          g.z,
        )
        m.rotation.x = Math.PI / 2
        this.gates.push(m)
      }
  }
  puff(pos, color, size, life, vel) {
    if (this.fx.length > 125) return
    const m = oval(this.scene, null as any, size, size, size, pos.x, pos.y, pos.z)
    m.material = this.effects[color].clone('vapor')
    m.material.alpha = 0.8
    this.fx.push({ m, life, left: life, vel })
  }
  event(e) {
    if (['blast', 'impact', 'flare'].includes(e.type)) {
      const v = pv(e)
      for (let n = 0; n < (this.quality ? 16 : 7); n++) {
        const dir = new V(Math.random() - 0.5, Math.random() - 0.25, Math.random() - 0.5)
        const flare = e.type === 'flare'
        this.puff(
          v,
          flare || n % 2 ? 'flash' : 'smoke',
          flare ? 3 : e.type === 'blast' ? 34 : 18,
          flare ? 1.2 : n % 2 ? 0.66 : 2.2,
          dir.scale(flare ? 125 : 95),
        )
      }
    }
  }
  render(s, p, dt, cam, blur) {
    const scene = this.scene,
      c = this.camera,
      at = pv(p),
      f = pv(direction(p))
    this.sun.position.copyFrom(at.add(new V(60, 55, 68)))
    this.gates.forEach((g, i) => {
      g.setEnabled(i >= p.gate)
      g.material = i === p.gate ? this.effects.lime : this.effects.next
    })
    this.stations.forEach((b, i) => b.setEnabled(s.pads[i].hp > 0))
    for (const [id, m] of this.models)
      if (!s.planes.some((q) => q.id === id)) {
        m.root.dispose(false, true)
        this.models.delete(id)
      }
    for (const q of s.planes) {
      const model = this.models.get(q.id) || this.add(q, q.id === p.id)
      const { root, wheels, flames } = model
      root.setEnabled(q.hp > 0 && !(p === q && cam === 1))
      root.position.copyFrom(pv(q))
      root.rotation.set(-q.pitch, q.yaw, q.bank + q.spin)
      wheels.setEnabled(q.gear)
      wheels.position.y = 0.38 * q.compression
      for (const t of flames) {
        t.scaling.y = (q.boost ? 6.4 : 1.4) * (0.83 + Math.random() * 0.25)
        t.position.z = -6.91 - t.scaling.y / 2
      }
      if (q.hp > 0 && q.hp < q.full * 0.35 && Math.random() < dt * 12)
        this.puff(root.position, 'smoke', 6, 1.64, new V(0, 5, 0))
    }
    for (const [id, m] of this.shots)
      if (!s.shots.some((q) => q.id === id)) {
        m.dispose()
        this.shots.delete(id)
      }
    for (const a of s.shots) {
      let m = this.shots.get(a.id)
      if (!m) {
        const big = a.type !== 'gun'
        m = box(scene, this.effects[a.type], big ? 1.55 : 0.5, big ? 1.55 : 0.5, big ? 6 : 16)
        this.shots.set(a.id, m)
      }
      m.position.copyFrom(pv(a))
      m.lookAt(m.position.add(new V(a.vx, a.vy, a.vz)))
      if (a.type === 'missile' && Math.random() < dt * 23)
        this.puff(m.position, 'smoke', 4, 0.72, new V(0, 2, 0))
    }
    this.fx = this.fx.filter((q) => {
      q.left -= dt
      if (q.left <= 0) {
        q.m.dispose(false, true)
        return false
      }
      q.m.position.addInPlace(q.vel.scale(dt))
      q.m.scaling.setAll(1 + 2 * (1 - q.left / q.life))
      q.m.material.alpha = 0.63 * (q.left / q.life)
      return true
    })
    const up = new V(
      -Math.sin(p.pitch) * Math.sin(p.yaw),
      Math.cos(p.pitch),
      -Math.sin(p.pitch) * Math.cos(p.yaw),
    )
    const k = cam === 2 ? 1.7 : 1,
      back = cam === 1 ? -3.8 : 29 * k
    const view = at.subtract(f.scale(back)).add(up.scale(cam === 1 ? 1.45 : 7 * k))
    if (cam === 3) view.copyFrom(at.add(f.scale(25)).add(up.scale(6)))
    if (!p.hp) view.copyFrom(at.add(new V(Math.cos(s.t) * 68, 48, Math.sin(s.t) * 68)))
    view.y = Math.max(view.y, 3 + this.land.ground(view.x, view.z))
    c.position.copyFrom(view)
    c.setTarget(p.hp ? (cam === 3 ? at : at.add(f.scale(cam === 1 ? 1500 : 75))) : at)
    c.rotation.z = cam === 3 ? 0 : p.bank * 0.34
    c.fov += ((p.boost ? 1.29 : 1.08) - c.fov) * clamp(dt * 4)
    this.sky(s.t, c.position)
    this.grade((blur * (p.boost ? 0.99 : 0.16) * p.speed) / 305, p.hit * 8)
    if (s.map === 5) this.sun.intensity = Math.sin(s.t * 1.1) > 0.998 ? 3.3 : 0.8
    scene.render()
  }
  project(p) {
    const vp = this.camera.viewport.toGlobal(innerWidth, innerHeight)
    return V.Project(pv(p), Matrix.IdentityReadOnly as Matrix, this.scene.getTransformMatrix(), vp)
  }
}
