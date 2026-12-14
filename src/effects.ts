import * as T from 'three'
import type { Graphics } from './graphics'
import { canvasMap, vec } from './assets'
import { Survivor, type Pose } from './survivor'
import { softDisc } from './contact'

const casingGeo = new T.CylinderGeometry(0.012, 0.012, 0.048, 7)
const casingMat = new T.MeshBasicMaterial({ color: 0xffb54e })
const box = new T.BoxGeometry()
const plastic = new T.MeshBasicMaterial({ color: 0x162032 })
const amber = new T.MeshBasicMaterial({ color: 0xffb22e })
const cyan = new T.MeshBasicMaterial({ color: 0x37ffff })
const white = new T.MeshBasicMaterial({ color: 0xfff4e2 })
function piece(
  group: T.Group,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const mesh = new T.Mesh(box, mat)
  mesh.position.set(x, y, z)
  mesh.scale.set(w, h, d)
  group.add(mesh)
}
type Shell = { mesh: T.Mesh; v: T.Vector3; lifetime: number }
type Pickup = { mesh: T.Group; med: boolean; time: number }
export class Effects {
  private item = new T.Group()
  private survivor: Survivor
  private guns: T.Mesh[]
  private sleeves: T.Mesh[]
  private rays: T.Sprite
  private bolts: T.InstancedMesh
  private traces: {start: T.Vector3, end: T.Vector3, age: number, wide: boolean}[] = []
  private randomAngle = 0
  private muzzle: T.Sprite
  private star: T.CanvasTexture
  private flare: T.Sprite
  private shell: Shell[] = []
  private bursts: T.InstancedMesh
  private sparks: { p: T.Vector3; v: T.Vector3; age: number; life: number; color: T.Color }[] = []
  private temp = new T.Object3D()
  private count = 0
  drops: Pickup[] = []
  flareTimer = 0
  flareVelocity = vec()
  smoke = 0
  constructor(private gfx: Graphics) {
    this.survivor = new Survivor(gfx)
    this.star = canvasMap(192, 192, (c) => {
      const gradient = c.createRadialGradient(96, 96, 0, 96, 96, 96)
      gradient.addColorStop(0, '#ffffff')
      gradient.addColorStop(0.07, '#fff9af')
      gradient.addColorStop(0.27, '#ff963598')
      gradient.addColorStop(1, '#ff1b0400')
      c.fillStyle = gradient
      c.fillRect(0, 0, 192, 192)
    })
    this.guns = ['pulse', 'scatter', 'flare'].map((name) => new T.Mesh(gfx.assets[name], gfx.propMat))
    this.sleeves = ['left', 'right'].map(name => new T.Mesh(gfx.assets['sleeves.' + name], gfx.propMat))
    const spokes = canvasMap(256, 256, (c) => {
      c.translate(128, 128)
      for (let i = 0; i < 15; i++) {
        c.rotate(Math.PI * 2 / 15)
        const size = i % 3 ? 46 + i * 2 : 124
        const grad = c.createLinearGradient(0, 0, size, 0)
        grad.addColorStop(0, 'white')
        grad.addColorStop(.27, '#ffffffbb')
        grad.addColorStop(1, '#ffffff00')
        c.fillStyle = grad
        c.beginPath()
        c.moveTo(-2, -10)
        c.lineTo(size, 0)
        c.lineTo(-2, 9)
        c.fill()
      }
    })
    const flash = (map: T.Texture) => new T.Sprite(new T.SpriteMaterial({
      map, blending: T.AdditiveBlending, depthWrite: false,
    }))
    this.rays = flash(spokes)
    this.muzzle = flash(softDisc)
    for (const sprite of [this.rays, this.muzzle]) {
      sprite.material.onBeforeCompile = shader => {
        shader.uniforms.screenSize = { value: gfx.resolution }
        shader.fragmentShader = 'uniform vec2 screenSize;\n' + shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `float radius = length(gl_FragCoord.xy - screenSize * .5) / screenSize.y;
           outgoingLight *= smoothstep(.085, .19, radius);
           #include <opaque_fragment>`
        )
      }
    }
    this.muzzle.renderOrder = this.rays.renderOrder = 20
    this.item.add(...this.guns, ...this.sleeves, this.muzzle, this.rays)
    this.bolts = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 5),
      new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false }), 48)
    this.bolts.frustumCulled = false
    gfx.scene.add(this.bolts)
    this.flare = new T.Sprite(
      new T.SpriteMaterial({ map: this.star, blending: T.AdditiveBlending, depthWrite: false }),
    )
    gfx.scene.add(this.flare)
    this.bursts = new T.InstancedMesh(box, white, 196)
    this.bursts.frustumCulled = false
    gfx.scene.add(this.bursts)
  }
  clear() {
    this.flareTimer = this.smoke = 0
    this.gfx.effects.flare.value.set(0, -100, 0)
    for (const obj of [...this.drops, ...this.shell]) this.gfx.scene.remove(obj.mesh)
    for (const d of this.drops) (d.mesh.children.at(-1) as T.Sprite).material.dispose()
    this.drops = []
    this.shell = []
    this.sparks = []
    this.traces = []
  }
  drop(at: T.Vector3, med: boolean) {
    const group = new T.Group()
    if (med) {
      piece(group, amber, 0, 0, 0, 0.27, 0.39, 0.27)
      piece(group, white, 0, 0.2, 0, 0.33, 0.046, 0.33)
      piece(group, cyan, -0.06, 0.28, 0, 0.027, 0.18, 0.027)
      for (const s of [-1, 1]) {
        piece(group, white, 0, 0, s * 0.14, 0.19, 0.062, 0.022)
        piece(group, white, 0, 0, s * 0.14, 0.063, 0.21, 0.022)
      }
    } else {
      piece(group, plastic, 0, 0, 0, 0.422, 0.28, 0.237)
      for (let i = -1; i <= 1; i++) piece(group, cyan, i * 0.094, 0, 0, 0.041, 0.176, 0.25)
      piece(group, cyan, 0, 0.15, 0, 0.43, 0.024, 0.25)
    }
    const glow = new T.Sprite(
      new T.SpriteMaterial({
        color: med ? 0xff8023 : 0x2dffff,
        opacity: 0.64,
        blending: T.AdditiveBlending,
        depthWrite: false,
        map: this.star,
      }),
    )
    glow.scale.set(2.5, 2.5, 1)
    group.add(glow)
    group.position.copy(at)
    this.drops.push({ med, mesh: group, time: 28 })
    this.gfx.scene.add(group)
  }
  burst(at: T.Vector3, color: number, count: number, force = 3) {
    for (let i = 0; i < count; i++) {
      this.sparks.push({
        p: at.clone(),
        color: new T.Color(i % 4 === 1 ? 0xffdf8d : color).multiplyScalar(3.9),
        v: vec(Math.random() - 0.5, Math.random() - 0.14, Math.random() - 0.5).multiplyScalar(force),
        age: 0,
        life: 0.22 + Math.random() * 0.43,
      })
    }
    if (this.sparks.length > 196) this.sparks.splice(0, this.sparks.length - 196)
  }
  trace(end: T.Vector3, wide: boolean) {
    if (this.traces.length < 24)
      this.traces.push({ start: this.gfx.effects.muzzle.value.clone(), end: end.clone(), age: 0, wide })
  }
  shoot(slot: number, dir: T.Vector3) {
    const { camera, scene, effects } = this.gfx
    this.smoke = 1
    this.randomAngle = Math.random() * Math.PI
    this.burst(effects.muzzle.value, slot === 0 ? 0x5cffff : 0xff851a, slot === 1 ? 11 : 5, 1.9)
    if (slot === 2) {
      this.flareTimer = 6.5
      effects.flare.value.copy(effects.muzzle.value)
      this.flareVelocity.copy(dir).multiplyScalar(17)
      this.flareVelocity.y += 1.55
      return
    }
    const mesh = new T.Mesh(casingGeo, casingMat)
    mesh.position.set(.09,.01,-.08).applyMatrix4(this.item.matrixWorld)
    const v = vec(1.17 + Math.random(), 1.26, 0.12).applyQuaternion(camera.quaternion)
    this.shell.push({ mesh, v, lifetime: 1.8 })
    scene.add(mesh)
  }
  update(dt: number, state: Pose) {
    const { camera, effects, scene, hands } = this.gfx, t = effects.clock.value
    const { moving, bob, reload, switching, slot, firstPerson, dodge } = state
    if (this.item.parent !== (firstPerson ? hands : scene)) (firstPerson ? hands : scene).add(this.item)
    this.survivor.pose(dt, state, this.item, this.smoke)
    if (firstPerson) {
      const vertical = moving ? Math.sin(2 * bob) * .014 : Math.sin(t * 2) * .004
      const lean = moving ? Math.cos(bob) * .021 : 0
      this.item.position.set(
        Math.min(.238, camera.aspect * .19) + lean,
        -.238 + vertical - .18 * reload - switching * .34 - dodge * .16,
        -.534 + this.smoke * .062,
      ).applyQuaternion(camera.quaternion).add(camera.position)
      this.item.rotation.set(
        .055 + .112 * this.smoke - .43 * reload,
        .174 + lean,
        -.048 - .62 * reload - dodge * .67, 'YXZ',
      )
      this.item.quaternion.premultiply(camera.quaternion)
    }
    this.guns.forEach((m, i) => (m.visible = i === slot))
    this.sleeves[0].visible = firstPerson && slot !== 2
    this.sleeves[1].visible = firstPerson
    const pulse = slot === 0
    const strength = slot === 2 ? (this.flareTimer <= 0 ? .46 : 0) : this.smoke ** 2
    if (pulse) effects.flashColor.value.set(.15, 1.23, 1.86)
    else effects.flashColor.value.set(1.97, .63, .15)
    this.muzzle.visible = this.rays.visible = strength > .012
    this.muzzle.position.set(0, slot === 2 ? .28 : .018, slot === 2 ? 0 : -.71)
    this.rays.position.copy(this.muzzle.position)
    this.muzzle.material.color.setFromVector3(effects.flashColor.value).multiplyScalar(1.6)
    this.rays.material.color.setFromVector3(effects.flashColor.value).multiplyScalar(4)
    this.rays.material.rotation = this.randomAngle + this.smoke * .9
    const size = slot === 2 ? .22 + Math.sin(32 * t) * .028 : (slot === 1 ? 1.05 : .69) * strength
    this.muzzle.scale.setScalar(size * .7)
    this.rays.scale.setScalar(size * 1.48)
    this.item.updateMatrixWorld()
    effects.muzzle.value.copy(this.muzzle.position).applyMatrix4(this.item.matrixWorld)
    effects.flash.value = strength * .82
    this.smoke = Math.max(0, this.smoke - dt * 7.5)
    this.bolts.count = 0
    this.traces = this.traces.filter((trace) => {
      const decay = Math.max(0, 1 - trace.age / .078)
      if (!decay) return false
      const { start, end, wide } = trace
      const a = this.temp
      const direction = end.clone().sub(start)
      const len = direction.length()
      a.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP, direction.normalize())
      a.position.lerpVectors(start, end, .5 + .5 * (1 - decay))
      for (const layer of [1, 3.5]) {
        const r = (wide ? .004 : .008) * layer * decay
        a.scale.set(r, len * decay, r)
        a.updateMatrix()
        const color = new T.Color(wide ? 0xff982f : 0x41eaff).multiplyScalar((layer === 1 ? 4.6 : .43) * decay)
        this.bolts.setColorAt(this.bolts.count, color)
        this.bolts.setMatrixAt(this.bolts.count++, a.matrix)
      }
      trace.age += dt
      return true
    })
    this.bolts.instanceMatrix.needsUpdate = true
    if (this.bolts.instanceColor) this.bolts.instanceColor.needsUpdate = true
    for (const s of this.shell) {
      s.v.y -= 9 * dt
      s.mesh.position.addScaledVector(s.v, dt)
      s.mesh.rotation.x += dt * 14
      s.mesh.rotation.z += dt * 9
      if (s.mesh.position.y < 0.012) {
        s.mesh.position.y = 0.015
        s.v.y *= -0.29
      }
      s.lifetime -= dt
      if (s.lifetime <= 0) scene.remove(s.mesh)
    }
    this.shell = this.shell.filter((s) => s.lifetime > 0)
    for (const d of this.drops) {
      d.mesh.rotation.y += dt * 2.22
      d.mesh.position.y = 0.43 + 0.076 * Math.sin(t * 3)
      d.time -= dt
      if (d.time <= 0) {
        scene.remove(d.mesh)
        ;(d.mesh.children.at(-1) as T.Sprite).material.dispose()
      }
    }
    this.drops = this.drops.filter((d) => d.time > 0)
    const flare = effects.flare.value
    this.flare.visible = this.flareTimer > 0
    if (this.flare.visible) {
      this.flareTimer -= dt
      if (flare.y > 0.1) {
        flare.addScaledVector(this.flareVelocity, dt)
        this.flareVelocity.y -= 12.3 * dt
      }
      flare.y = Math.max(0.1, flare.y)
      flare.x = T.MathUtils.clamp(flare.x, -8.5, 8.5)
      flare.z = T.MathUtils.clamp(flare.z, -40, 40)
      this.flare.position.copy(flare)
      this.flare.scale.setScalar(3.74 + Math.cos(t * 22) * 0.8)
      if (this.flareTimer > 0) this.burst(flare, 0xff7217, 3, 4)
      else flare.set(0, -100, 0)
    }
    this.count = 0
    this.sparks = this.sparks.filter((s) => {
      s.age += dt
      if (s.age >= s.life || s.p.y < 0) return false
      s.v.y -= dt * 6
      s.p.addScaledVector(s.v, dt)
      this.temp.position.copy(s.p)
      this.temp.scale.set(.012, .026 + s.v.length() * .032, .012).multiplyScalar(1 - s.age / s.life)
      this.temp.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP, s.v.clone().normalize())
      this.temp.updateMatrix()
      this.bursts.setMatrixAt(this.count, this.temp.matrix)
      this.bursts.setColorAt(this.count++, s.color)
      return true
    })
    this.bursts.count = this.count
    this.bursts.instanceMatrix.needsUpdate = true
    if (this.bursts.instanceColor) this.bursts.instanceColor.needsUpdate = true
  }
}
