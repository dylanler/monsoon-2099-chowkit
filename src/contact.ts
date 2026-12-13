import * as T from 'three'
import { canvasMap } from './assets'

export const softDisc = canvasMap(96, 96, (c) => {
  const p = c.createRadialGradient(48, 48, 0, 48, 48, 48)
  p.addColorStop(0, 'white')
  p.addColorStop(0.25, 'rgba(255,255,255,.82)')
  p.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = p
  c.fillRect(0, 0, 96, 96)
})

// A broad pool under the hips and a tight contact at each boot stay
// visible in overcast weather and on devices with reduced shadows.
export class Contacts extends T.InstancedMesh {
  private temp = new T.Object3D()
  constructor(count: number) {
    super(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({ map: softDisc, color: 0x010308, transparent: true, depthWrite: false }),
      count * 3,
    )
    this.frustumCulled = false
    this.temp.rotation.x = -Math.PI / 2
  }
  place(i: number, pos: T.Vector3, size: number, left: T.Object3D, right: T.Object3D) {
    const t = this.temp
    t.position.set(pos.x, .012, pos.z)
    t.scale.set(1.33 * size, 1.02 * size, 1)
    t.updateMatrix()
    this.setMatrixAt(i * 3, t.matrix)
    for (let foot = 0; foot < 2; foot++) {
      t.position.set(0, -.47, .048).applyMatrix4((foot ? right : left).matrixWorld)
      const strength = size * T.MathUtils.clamp(1 - t.position.y * 2.2, .01, 1)
      t.position.y = .014
      t.scale.set(.46 * strength, .57 * strength, 1)
      t.updateMatrix()
      this.setMatrixAt(i * 3 + 1 + foot, t.matrix)
    }
    this.instanceMatrix.needsUpdate = true
  }
}
