import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
export const modelNames = [
  'shophouse0',
  'shophouse1',
  'shophouse2',
  'lamp',
  'mamak',
  'barricade',
  'myvi',
  'rapidkl',
  'hantu',
  'survivor',
  'sleeves',
  'pulse',
  'scatter',
  'flare',
] as const
export type Model = (typeof modelNames)[number]
export type Assets = Record<Model | string, T.BufferGeometry>
export function rgb(hex: string) {
  return new T.Color(hex).convertLinearToSRGB()
}
// Keep Blender's material palette in vertex attributes so each repeated prop
// or joint can be drawn for the entire street in a single instanced call.
export function tint(g: T.BufferGeometry, color: T.Color, lit = 0) {
  const n = g.attributes.position.count
  const cols = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) color.toArray(cols, 3 * i)
  g.setAttribute('tint', new T.BufferAttribute(cols, 3))
  g.setAttribute('emit', new T.BufferAttribute(new Float32Array(n).fill(lit), 1))
  g.deleteAttribute('uv')
  return g
}
export async function load() {
  const models: Assets = {}
  const loader = new GLTFLoader()
  await Promise.all(
    modelNames.map(async (name) => {
      const { scene } = await loader.loadAsync('/models/' + name + '.glb')
      scene.updateMatrixWorld()
      for (const part of scene.children) {
        const shapes: T.BufferGeometry[] = []
        part.traverse((mesh) => {
          if (!(mesh instanceof T.Mesh)) return
          const col = mesh.material.color.clone().convertLinearToSRGB()
          const g = mesh.geometry.applyMatrix4(mesh.matrixWorld)
          shapes.push(
            tint(
              g.index ? g : g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)),
              col,
              Number(mesh.material.name.startsWith('lit')),
            ),
          )
        })
        models[scene.children.length > 1 ? name + '.' + part.name : name] = mergeGeometries(shapes)
      }
    }),
  )
  return models
}
export function texture(path: string) {
  let map!: T.Texture
  const ready = new Promise<void>((resolve, reject) => {
    map = new T.TextureLoader().load(path, () => resolve(), undefined, reject)
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return { value: map, ready }
}
export function canvasMap(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const t = new T.CanvasTexture(canvas)
  t.anisotropy = 4
  return t
}
export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export function transform(
  x: number,
  y: number,
  z: number,
  yaw = 0,
  sx = 1,
  sy = sx,
  sz = sx,
  rx = 0,
  rz = 0,
) {
  const q = new T.Quaternion().setFromEuler(new T.Euler(rx, yaw, rz, 'YXZ'))
  return new T.Matrix4().compose(vec(x, y, z), q, vec(sx, sy, sz))
}
export function seeded(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
