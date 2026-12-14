export const recovery = .75
export const windup = [.52, .43, .65]
export const rescueRadius = 2.25
export const holdSeconds = 1.65
export const dashCost = .28
export const sprintThreshold = .89
export const dashBuffer = .15
export const counterWindow = .32

export function canCounter(attack: number) {
  return attack > recovery && attack <= recovery + counterWindow
}

export function nextThreat<T extends { attack: number; dead: number }>(list: T[]) {
  let first: T | undefined
  for (const enemy of list) {
    if (enemy.dead || enemy.attack <= recovery) continue
    if (!first || enemy.attack < first.attack) first = enemy
  }
  return first
}

// Open stretches of the central lane, between the Myvis and roadblocks.
const sites = [-35, -25, -16, -5, 1, 6.5, 12, 19, 26, 36]
const names = ['Aina', 'Ravi', 'Mei', 'Irfan', 'Devi', 'Wei']
type Point = { x: number; z: number }

// Project the coat onto the camera-to-hantu sightline in the street plane.
// Include shoulder width and part of the enemy torso for partial overlaps.
export function coatBlocks(camera: Point, player: Point, enemy: Point) {
  const dx = enemy.x - camera.x, dz = enemy.z - camera.z
  const px = player.x - camera.x, pz = player.z - camera.z
  const along = px * dx + pz * dz
  const lengthSq = dx * dx + dz * dz
  if (along <= 0 || along >= lengthSq) return false
  const cross = px * dz - pz * dx
  return cross * cross < .74 ** 2 * lengthSq
}

export class Rescue {
  site = { x: 0, z: 0 }
  name = ''
  left = 0
  progress = 0
  inside = false
  saved = 0
  lifeline = false
  private grace = 0

  begin(wave: number, player: Point, yaw: number) {
    const heading = Math.cos(yaw) >= 0 ? -1 : 1
    const direction = Math.abs(player.z + heading * 13) > 36 ? -heading : heading
    const goal = player.z + direction * 13
    const z = sites.reduce((a, b) => Math.abs(b - goal) < Math.abs(a - goal) ? b : a)
    this.site = { x: wave % 2 ? -1.35 : 1.35, z }
    this.name = names[(wave - 1) % names.length]
    this.left = 18
    this.progress = this.grace = 0
    this.inside = false
  }

  update(dt: number, distance: number) {
    if (!this.left) return
    const step = Math.min(dt, this.left)
    this.left -= step
    this.inside = distance <= rescueRadius
    if (this.inside) {
      this.grace = .35
      this.progress = Math.min(1, this.progress + step / holdSeconds)
    } else {
      // A dodge or a shove across the line shouldn't erase the whole rescue.
      this.progress = Math.max(0, this.progress - Math.max(0, step - this.grace) * .4)
      this.grace = Math.max(0, this.grace - step)
    }
    if (this.progress >= 1 - 1e-8) {
      this.progress = 1
      this.left = 0
      this.saved++
      this.lifeline = true
      return 'saved'
    }
    if (!this.left) return 'lost'
  }

  revive() {
    if (!this.lifeline) return false
    this.lifeline = false
    return true
  }
}
