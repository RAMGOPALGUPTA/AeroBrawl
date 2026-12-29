import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Vector3 as V } from '@babylonjs/core/Maths/math.vector'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture'
import { ToHalfFloat } from '@babylonjs/core/Misc/halfFloat'
import { colors, jets, rng } from '../shared/world.js'
export const rgb = (n: number) => Color3.FromInts(n >> 16, (n >> 8) & 255, n & 255)
export const pv = (p: any) => new V(p.x, p.y, p.z)
export function solid(scene, c, lit = true) {
  const m = new StandardMaterial('finish', scene)
  m.diffuseColor = rgb(c)
  m.specularColor = Color3.Black()
  if (!lit) {
    m.disableLighting = true
    m.emissiveColor = rgb(c)
  }
  return m
}
export function set(mesh, parent, m, x = 0, y = 0, z = 0) {
  mesh.position.set(x, y, z)
  mesh.parent = parent
  mesh.material = m
  mesh.isPickable = false
  mesh.receiveShadows = true
  return mesh
}
export function box(parent, m, w, h, d, x = 0, y = 0, z = 0) {
  return set(CreateBox('panel', { width: w, height: h, depth: d }, parent.getScene()), parent, m, x, y, z)
}
export function oval(parent, m, w, h, d, x, y, z) {
  return set(
    CreateSphere('oval', { diameterX: w, diameterY: h, diameterZ: d, segments: 12 }, parent.getScene()),
    parent,
    m,
    x,
    y,
    z,
  )
}
export function tube(parent, m, w, h, d, x, y, z) {
  return set(
    CreateCylinder(
      'tube',
      { diameterTop: w, diameterBottom: d, height: h, tessellation: 20 },
      parent.getScene(),
    ),
    parent,
    m,
    x,
    y,
    z,
  )
}
export function geo(scene, positions, indices, uvs, colors = null) {
  const mesh = new Mesh('geometry', scene),
    data = new VertexData(),
    normals = []
  VertexData.ComputeNormals(positions, indices, normals)
  Object.assign(data, { positions, indices, normals, uvs })
  if (colors) data.colors = colors
  data.applyToMesh(mesh)
  mesh.isPickable = false
  return mesh
}
// Radiance cubemap in linear light. The sun and softbox highlights exceed display white.
export function environment(scene, studio) {
  const size = 64,
    faces = [],
    hdr =
      scene.getEngine().getCaps().textureHalfFloatRender &&
      scene.getEngine().getCaps().textureHalfFloatLinearFiltering
  for (let face = 0; face < 6; face++) {
    const pix = hdr ? new Uint16Array(size * size * 4) : new Uint8Array(size * size * 4)
    for (let i = 0; i < size * size; i++) {
      const u = ((i % size) / size) * 2 - 1,
        v = (Math.floor(i / size) / size) * 2 - 1
      const d = [
        new V(1, -v, -u),
        new V(-1, -v, u),
        new V(u, 1, v),
        new V(u, -1, -v),
        new V(u, -v, 1),
        new V(-u, -v, -1),
      ][face].normalize()
      let val = Math.max(0, V.Dot(d, new V(0.56, 0.6, 0.57))) ** 60 * 8
      if (studio && d.y > 0.22 && (Math.abs(d.z) < 0.08 || Math.abs(d.x + 0.36) < 0.07)) val += 5
      const y = Math.max(0, d.y),
        h = Math.exp(-Math.abs(d.y) * 5)
      let bands = [
        0.08 + y * 0.22 + h * 0.66 + val,
        0.12 + y * 0.38 + h * 0.68 + val,
        0.17 + y * 0.62 + h * 0.68 + val,
        1,
      ]
      if (studio) bands = [0.08 + h * 0.35 + val, 0.125 + h * 0.42 + val, 0.17 + h * 0.52 + val, 1]
      bands.forEach((b, j) => (pix[i * 4 + j] = hdr ? ToHalfFloat(b) : Math.min(255, Math.round(b * 255))))
    }
    faces.push(pix)
  }
  const texture = new RawCubeTexture(scene, faces, size, 5, hdr ? 2 : 0, true, false, 3)
  texture.gammaSpace = false
  scene.environmentTexture = texture
  scene.environmentIntensity = 0.75
}
function panels(scene, normal = false) {
  const t = new DynamicTexture('panel engraving', 512, scene, true),
    ctx = t.getContext() as CanvasRenderingContext2D
  const r = rng(424)
  ctx.fillStyle = normal ? '#8080ff' : '#e4e5e5'
  ctx.fillRect(0, 0, 512, 512)
  for (let x = 0; x < 512; x += 128)
    for (let y = 0; y < 512; y += 128) {
      ctx.fillStyle = normal ? '#7283ff' : 'rgba(10,24,36,' + r() * 0.14 + ')'
      ctx.fillRect(x, y, 128, 128)
      ctx.strokeStyle = normal ? '#5796fe' : '#68727e'
      ctx.lineWidth = 2
      ctx.strokeRect(x, y, 128, 128)
      ctx.fillStyle = normal ? '#9c89ff' : '#667789'
      for (let n = 0; n < 8; n++) {
        ctx.fillRect(x + n * 16 + 7, y + 5, 2, 2)
        ctx.fillRect(x + 5, y + n * 16 + 7, 2, 2)
      }
      if (!normal && r() < 0.3) {
        ctx.strokeStyle = '#888d92'
        ctx.strokeRect(x + 33, y + 45, 60, 33)
        ctx.fillStyle = '#838a91'
        ctx.fillRect(x + 40, y + 51, 17, 5)
      }
    }
  t.update()
  return t
}
function metal(scene, c, rough = 0.38, metallic = 0.66) {
  const m = new PBRMaterial('airframe', scene)
  m.albedoColor = rgb(c)
  m.metallic = metallic
  m.roughness = rough
  m.backFaceCulling = false
  m.twoSidedLighting = true
  return m
}
export function jetModel(scene, j, k, paint, detail = true, software = false) {
  const a: any = jets[j],
    root = new TransformNode('airframe', scene),
    frame = new TransformNode('body', scene)
  frame.parent = root
  const cm = parseInt(colors[paint].slice(1), 16)
  const paintM = metal(scene, cm, 0.31, 0.19)
  paintM.emissiveColor = rgb(cm).scale(0.19)
  const grey = metal(scene, [0x97a4af, 0xc5d0da, 0x414c5f, 0x78877e, 0xe2e0d6, 0x535d74][j]),
    trim = metal(scene, 0x323b49),
    dark = metal(scene, 0x121a23),
    glass = metal(scene, 0x203044, 0.11, 0.54),
    ring = metal(scene, 0x787c7e, 0.26)
  const glow = solid(scene, cm, false),
    hot = solid(scene, 0xffb65e, false),
    flames = [],
    wheels = new TransformNode('gear', scene)
  wheels.parent = root
  if (detail && !software) {
    grey.albedoTexture = panels(scene)
    grey.bumpTexture = panels(scene, true)
    grey.bumpTexture.level = 0.27
  }
  const axis = (part) => {
    part.rotation.x = Math.PI / 2
    return part
  }
  function shell(m, sections, n = 16) {
    const p = [],
      f = [],
      u = []
    sections.forEach(([z, x, y, w, h], l) => {
      for (let i = 0; i <= n; i++) {
        const theta = (i / n) * 2 * Math.PI
        p.push(x + w * Math.sin(theta), y + h * Math.cos(theta), z)
        u.push(i / n, (z + 8) / 14)
        const a = l * (n + 1) + i
        if (l && i < n) f.push(a, a + 1, a - n - 1, a + 1, a - n, a - n - 1)
      }
    })
    return set(geo(scene, p, f, u), frame, m)
  }
  function foil(m, points, t = 0.12) {
    const p = [],
      f = [],
      u = [],
      n = points.length
    for (const h of [t / 2, -t / 2])
      for (const [x, y, z] of points) {
        p.push(x, y + h, z)
        u.push(x / 8, z / 9)
      }
    for (let i = 1; i < n - 1; i++) f.push(0, i, i + 1, n, n + i + 1, n + i)
    for (let i = 0; i < n; i++) {
      const b = (i + 1) % n
      f.push(i, b, n + i, b, b + n, n + i)
    }
    return set(geo(scene, p, f, u), frame, m)
  }
  const w = j === 3 ? 1.5 : j === 2 ? 1.9 : 1.04
  shell(grey, [
    [-6, 0, 0.1, w * 0.75, 0.43],
    [-3, 0, 0.12, w * 1.35, 0.8],
    [0.9, 0, 0.12, w * 1.25, 0.92],
    [3.4, 0, 0.05, 0.92, 0.84],
    [5.7, 0, -0.04, 0.66, 0.58],
    [7.2, 0, -0.12, 0.31, 0.32],
    [8.6, 0, -0.18, 0.01, 0.01],
  ])
  shell(trim, [
    [5.45, 0, -0.04, 0.72, 0.64],
    [6.6, 0, -0.09, 0.51, 0.46],
    [8.72, 0, -0.18, 0.01, 0.01],
  ])
  axis(tube(frame, ring, 0.018, 0.94, 0.06, 0, -0.18, 8.83))
  shell(dark, [
    [-0.86, 0, 0.82, 0.18, 0.12],
    [0.9, 0, 0.8, 0.81, 0.56],
    [2.9, 0, 0.69, 0.76, 0.57],
    [4.8, 0, 0.55, 0.08, 0.05],
  ])
  shell(
    glass,
    [
      [-0.65, 0, 0.98, 0.08, 0.04],
      [0.8, 0, 1, 0.62, 0.47],
      [2.35, 0, 0.93, 0.69, 0.73],
      [3.37, 0, 0.87, 0.54, 0.6],
      [4.61, 0, 0.6, 0.02, 0.02],
    ],
    24,
  )
  for (const z of [1.12, 3.23])
    shell(trim, [
      [z, 0, 0.95, z > 2 ? 0.6 : 0.67, z > 2 ? 0.6 : 0.58],
      [z + 0.075, 0, 0.95, z > 2 ? 0.59 : 0.67, z > 2 ? 0.6 : 0.6],
    ])
  const single = j === 1 || j === 4,
    eng = single ? [0] : [-1.07, 1.07]
  for (const x of eng) {
    const d = single ? 1.7 : 1.26
    axis(tube(frame, grey, d * 0.83, 6.95, d * 1.18, x, 0, -2.44))
    for (let i = 0; i < 5; i++)
      axis(
        tube(
          frame,
          i % 2 ? trim : ring,
          d * (1.2 - i * 0.055),
          0.218,
          d * (1.16 - i * 0.055),
          x,
          0,
          -5.78 - i * 0.21,
        ),
      )
    axis(tube(frame, dark, d, 0.1, d, x, 0, -6.8))
    axis(tube(frame, hot, d * 0.76, 0.09, d * 0.76, x, 0, -6.86))
    const flame = axis(tube(root, hot, d * 0.7, 1, 0.025, x, 0, -7.4))
    flames.push(flame)
  }
  for (const side of [-1, 1]) {
    const X = a.span * side,
      Z = (j === 5 ? -2 : 1.5) - a.sweep
    const front = j === 5 ? -1 : j === 2 ? 4 : 2.5
    foil(
      grey,
      [
        [side, 0.15, front],
        [X, 0.08, Z],
        [X * 0.96, 0.08, Z - 1.42],
        [side * 1.22, 0.2, -5.16],
      ],
      0.28,
    )
    foil(
      paintM,
      [
        [X * 0.73, 0.25, Z + (front - Z) * 0.27 - 0.24],
        [X, 0.23, Z],
        [X * 0.96, 0.23, Z - 1.4],
        [X * 0.89, 0.23, Z - 1.51],
      ],
      0.04,
    )
    foil(
      trim,
      [
        [X * 0.64, 0.26, Z - 1.6],
        [X * 0.95, 0.25, Z - 1.16],
        [X * 0.955, 0.25, Z - 1.41],
        [side * 1.55, 0.36, -5],
      ],
      0.04,
    )
    box(frame, glow, 0.1, 0.14, 0.92, X, 0.15, Z - 0.5)
    if (j !== 2) {
      const fx = side * (single ? 0.08 : 0.99),
        tx = side * (single ? 0.12 : 2),
        top = j === 3 ? 2.15 : 3.08
      if (!single || side === 1) {
        foil(
          grey,
          [
            [fx, 0.22, -2],
            [tx, top, -4.45],
            [tx, top, -5.9],
            [fx, 0.23, -6.14],
          ],
          0.2,
        )
        foil(
          paintM,
          [
            [tx, 0.01 + top, -4.4],
            [tx, top, -5.9],
            [tx * 0.94, top - 0.34, -5.97],
            [tx * 0.93, top - 0.38, -4.21],
          ],
          0.22,
        )
      }
      if (j !== 4)
        foil(
          grey,
          [
            [side * 0.7, 0.05, -3.3],
            [side * 3.7, 0.04, -5.42],
            [side * 3.5, 0.04, -6.45],
            [side * 0.77, 0.02, -6.17],
          ],
          0.15,
        )
    }
    if (j === 4 || k === 1)
      foil(paintM, [
        [side * 0.84, 0, 3.81],
        [side * 3.44, 0.28, 2.23],
        [side * 3.41, 0.27, 1.66],
        [side, 0.04, 1.48],
      ])
    const sx = side * 1.22
    shell(
      grey,
      [
        [-4, sx, -0.12, 0.83, 0.74],
        [0.22, sx, -0.12, 0.75, 0.8],
        [2.44, sx, -0.24, 0.46, 0.51],
      ],
      10,
    )
    axis(tube(frame, dark, 0.94, 0.22, 0.97, sx, -0.21, 2.46))
    if (k === 2) box(frame, trim, 0.37, 0.9, 4.8, side * 1.91, -0.12, -0.6)
    if (k === 3 || detail) {
      for (let i = 0; i < (k === 3 ? 3 : 1); i++) {
        const px = side * (2.48 + i * 0.77)
        const z = j === 5 ? -1 : front + (Z - front) * (px / X) - 1.4
        box(frame, trim, 0.19, 0.52, 1.5, px, -0.25, z)
        axis(tube(frame, ring, 0.33, 2.58, 0.32, px, -0.54, z))
        axis(tube(frame, paintM, 0.02, 0.69, 0.33, px, -0.54, z + 1.61))
        box(frame, trim, 0.65, 0.06, 0.4, px, -0.54, z - 1.15)
      }
    }
    if (detail)
      for (let i = 0; i < 7; i++) box(frame, trim, 0.47, 0.06, 0.065, side * 1.27, 0.68, -0.15 - i * 0.19)
  }
  for (const [x, z] of [
    [0, 3.85],
    [-1.24, -1.74],
    [1.24, -1.74],
  ]) {
    tube(wheels, ring, 0.14, 1.4, 0.17, x, -1.09, z)
    tube(wheels, glow, 0.19, 0.17, 0.19, x, -1.2, z)
    tube(wheels, dark, 0.8, 0.36, 0.8, x, -1.68, z).rotation.z = Math.PI / 2
    tube(wheels, ring, 0.44, 0.4, 0.44, x, -1.68, z).rotation.z = Math.PI / 2
  }
  const groups = new Map()
  for (const child of frame.getChildMeshes()) {
    const list = groups.get(child.material) || []
    list.push(child)
    groups.set(child.material, list)
  }
  for (const list of groups.values())
    if (list.length > 1) {
      const merged = Mesh.MergeMeshes(list, true, true)
      if (merged) {
        merged.parent = frame
        merged.receiveShadows = true
      }
    }
  return { root, flames, wheels, frame }
}
