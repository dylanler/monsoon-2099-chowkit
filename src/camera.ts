import * as T from 'three'
import { vec } from './assets'
import type { Enemy } from './horde'
import type { StreetMap } from './navigation'
import type { Input } from './input'

const damp = T.MathUtils.damp
export class ChaseCamera {
  shoulder = true
  firstPerson = false
  private reach = 1
  private offset = vec()
  private focus = vec()
  private arm = vec()
  private shake = 0
  private time = 0
  constructor(
    private camera: T.PerspectiveCamera,
    private map: StreetMap,
  ) {}
  kick(strength: number) {
    this.shake = Math.min(1, this.shake + strength)
  }
  reset() {
    this.shake = this.time = 0
    this.reach = 1
  }
  update(dt: number, input: Input, eye: T.Vector3, enemies: Enemy[], sprint: boolean, dodge: number, recoil: number) {
    const c = this.camera
    const { yaw, pitch } = input
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    let close = 0
    for (const e of enemies) {
      const dx = e.pos.x - eye.x, dz = e.pos.z - eye.z
      if (e.dead || dx * sin + dz * cos > 0) continue
      close = Math.max(close, 1 - T.MathUtils.smoothstep(Math.hypot(dx, dz), 1.5, 6))
    }
    const snap = this.time === 0
    this.time += dt
    this.shake *= Math.exp(-dt * 14)
    const kick = this.shake, t = this.time
    // Leave look input direct. Only damp the boom, gait, and action framing.
    const fov = (this.shoulder ? 60 + close * 7 : 67) + (sprint ? 4 : 0) + dodge * 6
    c.fov = snap ? fov : damp(c.fov, fov, 9, dt)
    c.updateProjectionMatrix()
    c.rotation.set(
      pitch + recoil * .008 + Math.sin(t * 97) * kick * .023,
      yaw + Math.sin(t * 79) * kick * .016,
      Math.cos(t * 69) * kick * .028 - dodge * .039, 'YXZ',
    )
    this.focus.copy(eye)
    if (this.shoulder) {
      this.focus.y = 1.79 - dodge * .24
      const side = Math.min(.84, c.aspect * .78) - close * .13
      this.arm.set(side, .06, 2.72 + close * .29 + (sprint ? .25 : 0))
      if (snap) this.offset.copy(this.arm)
      else this.offset.lerp(this.arm, 1 - Math.exp(-dt * 8))
      this.arm.copy(this.offset).applyQuaternion(c.quaternion)
      const length = this.arm.length()
      this.arm.normalize()
      const room = this.map.clearance(this.focus, this.arm, length, .19)
      const floor = this.arm.y < 0 ? (this.focus.y - .36) / -this.arm.y : length
      const free = Math.min(room, floor, length) / length
      this.reach = Math.min(free, damp(this.reach, free, 7, dt))
      this.firstPerson = this.reach < (this.firstPerson ? .5 : .38)
      c.position.copy(this.focus).addScaledVector(this.arm, length * this.reach)
    } else this.firstPerson = true
    if (this.firstPerson) c.position.copy(eye)
    c.updateMatrixWorld()
  }
}
