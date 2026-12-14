import * as T from 'three'
import { Graphics } from './graphics'
import { vec } from './assets'
import { Contacts, softDisc } from './contact'
import { recovery, windup, canCounter } from './storm'

export type Enemy = {
  pos: T.Vector3
  angle: number
  kind: number
  scale: number
  phase: number
  hit: number
  attack: number
  dead: number
  hp: number
  speed: number
  fallen: number
  impulse: T.Vector3
  head: T.Vector3
  torso: T.Vector3
}
export function spawn(x: number, z: number, kind = 0, wave = 1): Enemy {
  const size = [1, 0.92, 1.27][kind]
  return {
    pos: vec(x, 0, z),
    impulse: vec(),
    head: vec(x, 1.62 * size, z),
    torso: vec(x, 1.2 * size, z),
    kind,
    scale: size,
    phase: Math.random() * 10,
    angle: 0,
    dead: 0,
    attack: 0,
    hit: 0,
    fallen: Math.random() < 0.5 ? -1 : 1,
    hp: [68, 54, 179][kind] + 4 * wave,
    speed: [0.95, 2.68, 0.83][kind] + Math.min(1.35, wave * 0.074),
  }
}

const capacity = 48
export class Horde {
  list: Enemy[] = []
  private pieces: Record<string, T.InstancedMesh> = {}
  private joints: Record<string, T.Bone> = {}
  private base = new T.Bone()
  private eyes: T.InstancedMesh
  private shade = new Contacts(capacity)
  private temp = new T.Object3D()
  private col = new T.Color()
  constructor(g: Graphics) {
    const mat = g.material({})
    mat.defines = { HANTU: 1 }
    mat.side = T.DoubleSide
    const joint = (name: string, parent: T.Bone, x: number, y: number, z: number) => {
      const pivot = new T.Bone()
      pivot.position.set(x, y, z)
      parent.add(pivot)
      this.joints[name] = pivot
      const mesh = new T.InstancedMesh(g.assets['hantu.' + name], mat, capacity)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      g.scene.add(mesh)
      this.pieces[name] = mesh
      return pivot
    }
    const chest = joint('chest', this.base, 0, 0, 0)
    const skull = joint('skull', chest, 0, 0.559, 0.108)
    joint('cowl', skull, 0, 0, 0)
    for (const s of [-1, 1]) {
      const side = s === 1 ? 'R' : 'L'
      const upper = joint('upper' + side, chest, s * 0.233, 0.45, 0)
      joint('plate' + side, upper, 0, 0, 0).scale.set(1.23, 1.18, 1.18)
      joint('fin' + side, upper, 0, 0, 0).scale.set(1.3, 1.45, 1.18)
      joint('coat' + side, this.base, 0, 0, 0)
      joint('arm' + side, upper, 0, -0.32, 0)
      const leg = joint('thigh' + side, this.base, s * 0.104, 0, 0)
      joint('shin' + side, leg, 0, -0.437, 0)
    }
    this.eyes = new T.InstancedMesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({
        map: softDisc,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
      capacity * 2,
    )
    this.eyes.frustumCulled = this.shade.frustumCulled = false
    g.scene.add(this.eyes, this.shade)
  }
  update() {
    const bones = this.joints,
      root = this.base,
      tmp = this.temp,
      col = this.col
    const parts = Object.entries(this.pieces)
    for (const [, mesh] of parts) mesh.count = 0
    this.list.forEach((e, i) => {
      const { kind, phase: t, scale, dead, angle, hit } = e
      const stride = Math.sin(t),
        sway = Math.cos(t * 0.5),
        run = kind === 1
      const remaining = Math.max(0, e.attack - recovery)
      const wind = Math.sin(Math.PI * (remaining / windup[kind]))
      const lunge = Math.max(0, 1 - Math.abs(e.attack - recovery) * 4.7)
      const charged = !dead && canCounter(e.attack)
      const dodge = run ? Math.sin(t * .68) : 0
      const flop = Math.min(dead * 2.18, 1)
      root.position.copy(e.pos)
      root.position.y += scale * (0.879 + 0.034 * Math.cos(t * 2) - 0.71 * flop ** 2 - .082 * wind)
      root.rotation.set(-1.52 * flop ** 2, angle, sway * 0.054 + flop * e.fallen * 0.31, 'YXZ')
      root.scale.setScalar(scale)
      if (kind === 2) root.scale.x *= 1.31
      bones.chest.rotation.set(
        (run ? 0.36 : 0.21) + 0.07 * stride - 0.49 * hit + lunge * 0.36 - wind * .19,
        0.19 * stride + e.fallen * (wind * .62 - lunge * .43),
        sway * 0.086 - hit * 0.23 + dodge * .21,
      )
      bones.skull.rotation.set(-0.062 + 0.14 * Math.cos(t) - hit * 0.36, -0.14 * stride, sway * 0.24)
      for (const s of [-1, 1]) {
        const side = s === 1 ? 'R' : 'L'
        bones['coat' + side].rotation.set(
          .16 + .1 * Math.sin(t + s) + (run ? .37 : 0) + hit * .52 - flop * .34, .023 * stride, s * .048)
        bones['thigh' + side].rotation.set((run ? 0.72 : 0.48) * stride * s - 0.13, 0, s * 0.113)
        bones['shin' + side].rotation.x = 0.21 + Math.max(0, Math.cos(t) * s) * (run ? 1.13 : 0.57)
        bones['upper' + side].rotation.set(
          -0.246 - s * stride * (run ? 0.74 : 0.41) - lunge * (1.25 + .38 * s * e.fallen) + .65 * wind + dead,
          0.13 * s,
          s * (0.24 + 0.18 * Math.cos(t) + dead * 0.51 + wind * .91),
        )
        bones['arm' + side].rotation.set(
          (run ? -1.1 : -0.39) + s * 0.23 * Math.sin(t * 0.5) - wind * .72 + lunge * (run ? .71 : .06),
          0.22,
          -s * 0.21,
        )
      }
      root.updateMatrixWorld()
      e.head.set(0, .122, .018).applyMatrix4(bones.skull.matrixWorld)
      e.torso.set(0, .32, 0).applyMatrix4(bones.chest.matrixWorld)
      for (const [name, m] of parts) {
        if (name === 'cowl' && kind !== 0) continue
        if (name.startsWith('fin') && kind !== 1) continue
        if (name.startsWith('plate') && kind !== 2) continue
        m.setMatrixAt(m.count, bones[name].matrixWorld)
        col.setRGB(1, 1, 1)
        if (name === 'chest' || name.startsWith('upper') || name.startsWith('coat')) {
          if (kind === 1) col.setRGB(1.24, .53, .38)
          if (kind === 2) col.setRGB(.62, .84, 1.35)
        }
        col.r += hit * 2.8
        // Encode the attack stage outside the palette range for the rim shader.
        if (!dead && remaining > 0) col.b += charged ? 6 : 3
        m.setColorAt(m.count++, col)
      }
      for (let j = 0; j < 2; j++) {
        tmp.position.set((j - 0.5) * 0.104, 0.137, 0.15)
        tmp.rotation.set(0, 0, (j - 0.5) * 0.19)
        tmp.scale.set(charged ? .48 : .172, charged ? .21 : .12, 1)
        tmp.updateMatrix()
        this.eyes.setMatrixAt(2 * i + j, tmp.matrix.premultiply(bones.skull.matrixWorld))
        this.eyes.setColorAt(2 * i + j, charged ? col.setRGB(8, 3, .46) : col.setRGB(3.7 + 6 * wind, kind === 2 ? .75 : .094, .017))
      }
      this.shade.place(i, e.pos, scale, bones.shinL, bones.shinR)
    })
    this.eyes.count = this.list.length * 2
    this.shade.count = this.list.length * 3
    for (const m of [...Object.values(this.pieces), this.eyes]) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
}
