import * as T from 'three'
import { vec } from './assets'
import { Contacts } from './contact'
import type { Graphics } from './graphics'

export type Pose = {
  eye: T.Vector3
  yaw: number
  pitch: number
  bob: number
  moving: boolean
  sprint: boolean
  dodge: number
  injury: number
  reload: number
  switching: number
  slot: number
  firstPerson: boolean
  reveal: boolean
}

const down = vec(0, -1, 0)
export class Survivor {
  private root = new T.Group()
  private joints: Record<string, T.Mesh> = {}
  private shade = new Contacts(1)
  private grip = vec()
  private axis = vec()
  private elbow = vec()
  private gait = 0
  private fade = { value: 0 }
  constructor(private gfx: Graphics) {
    const mat = gfx.material({ coatFade: this.fade })
    mat.defines.SURVIVOR = 1
    mat.defines.PLAYER = 1
    mat.side = T.DoubleSide
    const joint = (name: string, parent: T.Object3D, x = 0, y = 0, z = 0) => {
      const part = new T.Mesh(gfx.assets['survivor.' + name], mat)
      part.castShadow = part.receiveShadow = true
      part.position.set(x, y, z)
      this.joints[name] = part
      parent.add(part)
      return part
    }
    const chest = joint('chest', this.root)
    joint('skull', chest, 0, .55, .043)
    for (const s of [-1, 1]) {
      const side = s === 1 ? 'R' : 'L'
      joint('coat' + side, this.root)
      joint('upper' + side, chest, s * .235, .45, 0)
      joint('arm' + side, chest)
      const thigh = joint('thigh' + side, this.root, s * .104)
      joint('shin' + side, thigh, 0, -.437)
    }
    gfx.scene.add(this.root, this.shade)
  }
  // Two-bone solve in torso space. The elbow pole stays outboard while
  // both wrists follow their grips through recoil and magazine changes.
  private reach(side: string, sign: number) {
    const upper = this.joints['upper' + side], lower = this.joints['arm' + side]
    const axis = this.axis.subVectors(this.grip, upper.position)
    const len = Math.min(.65, axis.length())
    axis.normalize()
    const pole = this.elbow.set(sign * .56, -1, -.14)
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    lower.position.copy(upper.position).addScaledVector(axis, len * .5)
      .addScaledVector(pole, Math.sqrt(Math.max(0, .325 ** 2 - len ** 2 * .25)))
    upper.quaternion.setFromUnitVectors(down, axis.subVectors(lower.position, upper.position).normalize())
    lower.quaternion.setFromUnitVectors(down, axis.subVectors(this.grip, lower.position).normalize())
  }
  pose(dt: number, state: Pose, item: T.Group, recoil: number) {
    const { eye, yaw, pitch, moving, sprint, bob, dodge, injury, reload, switching, slot } = state
    const b = this.joints, t = this.gfx.effects.clock.value
    if (state.firstPerson || !t) this.fade.value = 0
    else this.fade.value = state.reveal ? .8 : this.fade.value * Math.exp(-18 * dt)
    this.root.visible = this.shade.visible = !state.firstPerson
    if (state.firstPerson) return
    this.gait = dt === 0 && t === 0 ? 0 : T.MathUtils.damp(this.gait, +moving, 14, dt)
    const gait = this.gait, stride = Math.sin(bob) * gait
    const lean = sprint ? .24 : .09
    this.root.position.set(eye.x, .895 - .046 * stride ** 2 - dodge * .308, eye.z)
    this.root.rotation.y = yaw + Math.PI
    b.chest.rotation.set(lean - pitch * .44 - .16 * injury - .076 * recoil + dodge * .61,
      .21 + stride * .087 - reload * .33, .03 * stride + .17 * injury + dodge * .34)
    b.skull.rotation.set(-lean - pitch * .49 + reload * .23, -.21, .045 * Math.sin(t * 2))
    item.position.set(-.106, .489 + .013 * Math.cos(t * 2.8) - .19 * reload - switching * .21,
      .222 - recoil * .073)
    item.rotation.set(pitch * .51 + lean + .127 * recoil - reload * .49 - switching * .72,
      Math.PI - .21 + .18 * reload, -.055 - .61 * reload, 'YXZ')
    item.updateMatrix()
    for (const s of [-1, 1]) {
      const side = s === 1 ? 'R' : 'L'
      b['coat' + side].rotation.set(.08 + .31 * gait + dodge * .62 + .089 * Math.sin(t * 5 + s + bob),
        .024 * stride, s * (.041 + .064 * gait))
      b['thigh' + side].rotation.set(.62 * stride * s - .19 - .89 * dodge, 0, s * (.17 + .29 * dodge))
      b['shin' + side].rotation.x = .33 + Math.max(0, Math.cos(bob) * s) * gait * .78 + 1.1 * dodge
      if (s < 0) this.grip.set(0, -.124, .046)
      else if (slot === 2) this.grip.set(-.18, -.398, .029)
      else this.grip.set(-.05, -.122 - .06 * reload, -.32 + reload * .34)
      this.grip.applyMatrix4(item.matrix)
      this.reach(side, s)
    }
    this.root.updateMatrixWorld()
    this.shade.place(0, eye, 1, b.shinL, b.shinR)
    item.position.applyMatrix4(b.chest.matrixWorld)
    item.quaternion.premultiply(b.chest.getWorldQuaternion(new T.Quaternion()))
  }
}
