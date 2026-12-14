import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasMap, rgb, tint, vec, type Assets } from './assets'
import type { Graphics } from './graphics'
import { rescueRadius, type Rescue } from './storm'

// Re-pose the street survivor in a reflective rescue vest. Only the raised
// arm needs its own draw call. All geometry is shared between waves.
function passenger(assets: Assets, mat: T.Material) {
  const pieces: T.BufferGeometry[] = []
  const part = (key: string, x = 0, y = 0, z = 0, roll = 0) =>
    assets['survivor.' + key].clone().rotateZ(roll).translate(x, y, z)
  pieces.push(part('chest'), part('skull', 0, .55, .043))
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R'
    pieces.push(part('coat' + side), part('thigh' + side, .104 * s), part('shin' + side, .104 * s, -.437))
    pieces.push(tint(new T.BoxGeometry(.114, .46, .38).translate(.119 * s, .26, 0), rgb('#ff9c0c'), .63))
    for (const y of [.18, .36])
      pieces.push(tint(new T.BoxGeometry(.12, .044, .394).translate(.119 * s, y, 0), rgb('#fffed3'), 1))
  }
  pieces.push(part('upperL', -.235, .45, 0, -.26), part('armL', -.317, .14, 0, -.07))
  const body = new T.Mesh(mergeGeometries(pieces), mat)
  const arm = new T.Mesh(mergeGeometries([part('upperR'), part('armR', 0, -.32, 0, .42)]), mat)
  arm.position.set(.235, .45, 0)
  body.add(arm)
  body.castShadow = true
  return { body, arm }
}

function signal() {
  const map = canvasMap(256, 192, c => {
    c.fillStyle = '#00050e'
    c.strokeStyle = '#ffdf79'
    c.lineWidth = 7
    c.fillRect(12, 8, 232, 113)
    c.strokeRect(12, 8, 232, 113)
    c.fillStyle = '#ffdf79'
    c.textAlign = 'center'
    c.font = '94px Anton'
    c.fillText('SOS', 128, 105)
    c.beginPath()
    c.moveTo(82, 142)
    c.lineTo(128, 180)
    c.lineTo(174, 142)
    c.stroke()
  })
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false }))
  sprite.scale.set(1.36, 1.02, 1)
  return sprite
}

function waveRing(color: number) {
  const map = canvasMap(512, 512, c => {
    c.translate(256, 256)
    c.strokeStyle = c.shadowColor = '#ffffff'
    c.shadowBlur = 12
    for (const [r, w] of [[238, 6], [218, 3], [202, 10]]) {
      c.lineWidth = w
      c.beginPath()
      c.arc(0, 0, r, 0, 2 * Math.PI)
      c.stroke()
      c.setLineDash(r === 238 ? [64, 12] : [3, 17])
    }
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(2.15, 2.15), new T.MeshBasicMaterial({
    map, color, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  }))
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

export class StormEffects {
  private zone = waveRing(0xffb72c)
  private wave = waveRing(0x45dcff)
  private marker = signal()
  private body: T.Mesh
  private arm: T.Mesh
  private line = new T.Mesh(new T.CylinderGeometry(.014, .014, 30, 5), new T.MeshBasicMaterial({ color: 0xffba3d }))
  private liftTime = 0
  private age = 1
  private radius = 0
  private origin = vec()
  private segment = new T.Object3D()
  private arcs = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 4),
    new T.MeshBasicMaterial({ color: new T.Color(1.4, 4, 6), transparent: true, depthWrite: false,
      blending: T.AdditiveBlending }), 320,
  )
  constructor(g: Graphics) {
    const raincoat = g.material({ injury: { value: 0 } })
    raincoat.defines.SURVIVOR = 1
    raincoat.side = T.DoubleSide
    const person = passenger(g.assets, raincoat)
    this.body = person.body
    this.arm = person.arm
    this.arcs.frustumCulled = false
    g.scene.add(this.zone, this.body, this.marker, this.line, this.wave, this.arcs)
    this.reset()
  }
  reset() {
    this.arcs.count = 0
    this.age = 1
    this.wave.visible = this.line.visible = this.body.visible = this.marker.visible = this.zone.visible = false
  }
  deploy(site: T.Vector3) {
    this.liftTime = 0
    this.zone.position.copy(site).setY(.039)
    this.zone.scale.setScalar(rescueRadius)
    this.body.position.copy(site)
    this.body.position.x += Math.sign(site.x) * .98
    this.marker.position.copy(this.body.position)
    this.line.position.copy(this.body.position)
  }
  lift() {
    this.liftTime = .001
  }
  strike(center: T.Vector3, radius: number) {
    this.age = 0
    this.radius = radius
    this.origin.copy(center).setY(.18)
    this.wave.position.copy(center).setY(.05)
    this.arcs.count = 0
    this.arc(this.origin.clone().add(vec(1.7, 19, -.7)), 28, .041)
    this.arc(this.origin.clone().add(vec(-3, 12, 1)), 17, .019)
  }
  arc(end: T.Vector3, count = 8, width = .021, origin = this.origin) {
    const start = origin.clone()
    const point = vec(), axis = vec()
    const tmp = this.segment
    for (let i = 1; i <= count; i++) {
      point.lerpVectors(origin, end, i / count)
      if (i < count) {
        const spread = count > 8 ? 1.6 : .65
        point.x += (Math.random() - .5) * spread
        point.y += (Math.random() - .5) * spread * .55
        point.z += (Math.random() - .5) * spread
      }
      axis.subVectors(point, start)
      tmp.position.lerpVectors(start, point, .5)
      tmp.scale.set(width, axis.length() + width, width)
      tmp.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP, axis.normalize())
      tmp.updateMatrix()
      this.arcs.setMatrixAt(this.arcs.count++, tmp.matrix)
      // Branch at the lower bends so the forks stay in the camera frustum.
      // The two sky bolts, four forks and 32 possible targets fit 320 segments.
      if (count > 8 && (i === 3 || i === 6)) {
        const branch = point.clone().add(vec(Math.sign(end.x - origin.x) * 2.6, .96, -.45))
        this.arc(branch, 4, width * .36, point)
      }
      start.copy(point)
    }
    this.arcs.instanceMatrix.needsUpdate = true
  }
  update(dt: number, time: number, rescue: Rescue, player: T.Vector3) {
    this.age += dt
    this.arcs.visible = this.age < .34
    this.arcs.material.opacity = Math.max(0, 1 - this.age / .34) * (.68 + .32 * Math.cos(this.age * 56))
    this.wave.visible = this.age < .62
    const fade = Math.max(0, 1 - this.age / .62)
    this.wave.scale.setScalar((1 - fade * fade) * this.radius)
    this.wave.material.opacity = fade

    if (this.liftTime) this.liftTime += dt
    this.zone.visible = rescue.left > 0
    this.zone.rotation.z = time * .47
    this.zone.material.opacity = rescue.inside ? 1 : .76 + .23 * Math.sin(time * 6)
    this.marker.visible = this.zone.visible && !rescue.inside
    this.marker.position.y = 2.67 + Math.sin(time * 4) * .09
    const pos = this.body.position
    pos.y = .9 + .018 * Math.sin(time * 4) + this.liftTime ** 2 * 5
    const distance = Math.hypot(player.x - pos.x, player.z - pos.z)
    this.body.visible = (this.zone.visible || this.liftTime > 0 && this.liftTime < 2) && (distance > .62 || pos.y > 2.5)
    this.body.rotation.y = Math.atan2(player.x - pos.x, player.z - pos.z)
    this.arm.rotation.z = this.liftTime ? 2.95 : 2.39 + .33 * Math.sin(time * 8)
    this.line.visible = this.body.visible && (rescue.progress > 0 || this.liftTime > 0)
    this.line.position.y = pos.y + 15.43 + (this.liftTime ? 0 : 5 * (1 - rescue.progress))
    return Math.max(0, .66 - this.age * 2.7)
  }
}
