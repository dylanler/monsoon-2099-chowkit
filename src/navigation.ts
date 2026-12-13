import type { Block } from './street'
import { Vector3 } from 'three'
// A shared distance field routes the whole horde around vehicles and pillars.
const width = 35,
  depth = 161,
  n = width * depth
export class StreetMap {
  private field = new Int32Array(n)
  private wall = new Uint8Array(n)
  private queue = new Int32Array(n)
  private last = -1
  private neighbors = [1, -1, width, -width]
  constructor(public blocks: Block[]) {
    for (let i = 0; i < n; i++) {
      const x = this.x(i),
        z = this.z(i)
      this.wall[i] = Number(
        Math.abs(x) > 8 ||
          Math.abs(z) > 39.5 ||
          blocks.some((b) => Math.abs(x - b.x) < b.w + 0.33 && Math.abs(z - b.z) < b.d + 0.33),
      )
    }
  }
  private x(i: number) {
    return ((i % width) - 17) * 0.5
  }
  private z(i: number) {
    return (Math.floor(i / width) - 80) * 0.5
  }
  private index(p: Vector3) {
    return Math.round(p.x * 2) + 17 + width * (Math.round(p.z * 2) + 80)
  }
  follow(p: Vector3) {
    const start = this.index(p)
    if (start === this.last) return
    this.last = start
    this.field.fill(n)
    this.queue[0] = start
    this.field[start] = 0
    let count = 1
    for (let i = 0; i < count; i++) {
      const j = this.queue[i]
      for (const dir of this.neighbors) {
        const k = j + dir
        if (this.field[k] === n && (!this.wall[k] || i === 0)) {
          this.queue[count++] = k
          this.field[k] = this.field[j] + 1
        }
      }
    }
  }
  direction(from: Vector3, to: Vector3, out: Vector3) {
    out.subVectors(to, from).setY(0)
    const dist = out.length()
    out.normalize()
    if (dist < 1.2 || this.clearance(from, out, dist, 0.29) >= dist) return out
    let i = this.index(from),
      best = this.field[i]
    let dest = i
    for (const step of [1, -1, width, -width, width - 1, width + 1, -width + 1, -width - 1]) {
      const k = i + step
      if (this.field[k] < best) {
        dest = k
        best = this.field[k]
      }
    }
    if (i !== dest) out.set(this.x(dest) - from.x, 0, this.z(dest) - from.z).normalize()
    return out
  }
  clearance(p: Vector3, dir: Vector3, limit: number, pad = 0) {
    const dx = dir.x || 1e-8,
      dz = dir.z || 1e-8
    for (const b of this.blocks) {
      const x = (b.x - p.x) / dx,
        z = (b.z - p.z) / dz
      const w = (b.w + pad) / Math.abs(dx),
        d = (b.d + pad) / Math.abs(dz)
      const near = Math.max(x - w, z - d)
      if (near > 0 && near < limit && near < Math.min(x + w, z + d)) {
        if (pad === 0 && p.y + near * dir.y > (b.d > 4 ? 3.1 : b.d < 1 ? 2.1 : 1.44)) continue
        limit = near
      }
    }
    return limit
  }
  resolve(p: Vector3, r: number) {
    p.x = Math.min(8.03, Math.max(-8.03, p.x))
    p.z = Math.min(39.42, Math.max(-39.42, p.z))
    for (const b of this.blocks) {
      const x = p.x - b.x,
        z = p.z - b.z
      const w = b.w + r - Math.abs(x),
        d = b.d + r - Math.abs(z)
      if (w > 0 && d > 0) {
        if (w < d) p.x += w * (x >= 0 ? 1 : -1)
        else p.z += d * (z >= 0 ? 1 : -1)
      }
    }
  }
}
