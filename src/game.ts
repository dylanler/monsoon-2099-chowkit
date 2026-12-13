import * as T from 'three'
import { load, vec } from './assets'
import { ChaseCamera } from './camera'
import { Graphics } from './graphics'
import { Street } from './street'
import { Horde, spawn, type Enemy } from './horde'
import { Effects } from './effects'
import { StreetMap } from './navigation'
import type { Input } from './input'
import type { AudioEngine } from './audio'
import { $ } from './menu'

const guns = [
  { name: 'Tactical Pulse Rifle', size: 30, cooldown: 0.112, reload: 1.34, damage: 37 },
  { name: 'Shotgun', size: 8, cooldown: 0.69, reload: 1.72, damage: 32 },
  { name: 'Incendiary Flare', size: 1, cooldown: 0.64, reload: 1.22, damage: 80 },
]
const from = (a: T.Vector3, b: T.Vector3) => Math.hypot(a.x - b.x, a.z - b.z)
const pad = (n: number) => String(n).padStart(2, '0')
const radar = $<HTMLCanvasElement>('radar').getContext('2d')!
const p2 = Math.PI * 2
const impact = vec(),
  dir = vec(),
  motion = vec(),
  target = vec()
const ray = new T.Raycaster()
const tick = (n: number, dt: number) => Math.max(0, n - dt)

export class Game {
  private street: Street
  private horde: Horde
  private fx: Effects
  private map: StreetMap
  private input: Input
  private audio: AudioEngine
  private g: Graphics
  private position = vec()
  private view: ChaseCamera
  private freeze = 0
  private evade = 0
  private dashWait = 0
  private dashDir = vec()
  private sprint = false
  private knockback = vec()
  private timer = 0
  private nextWave = 0
  private remaining = 0
  private nextEnemy = 0
  private hp = 100
  private stamina = 1
  private bob = 0
  private slot = 0
  private mag = [30, 8, 1]
  private reserve = [120, 32, 3]
  private cooldown = 0
  private reloading = 0
  private switching = 0
  private hurt = 0
  private hitmark = 0
  private streak = 0
  private lastKill = 0
  private message = 0
  private loot = 0
  private flash = false
  private done = false
  wave = 0
  kills = 0
  onDeath = () => {}
  onRecord = () => {}
  static async create(input: Input, audio: AudioEngine, high: boolean) {
    const assets = await load()
    await document.fonts.load('400 32px Anton')
    const g = new Graphics($<HTMLCanvasElement>('game'), assets)
    g.high = high
    g.resize()
    const game = new Game(g, input, audio)
    await Promise.all([g.effects.clouds.ready, g.effects.roadTex.ready])
    return game
  }
  private constructor(g: Graphics, input: Input, audio: AudioEngine) {
    this.g = g
    this.input = input
    this.audio = audio
    this.street = new Street(g)
    this.map = new StreetMap(this.street.blocks)
    this.view = new ChaseCamera(g.camera, this.map)
    this.fx = new Effects(g)
    this.horde = new Horde(g)
  }
  get software() {
    return this.g.software
  }
  resize(high: boolean) {
    this.g.high = high
    this.g.resize()
  }
  reset() {
    this.view.reset()
    this.position.set(this.view.shoulder ? -Math.min(.84, this.g.camera.aspect * .78) : 0, 1.59, 18.5)
    this.freeze = this.evade = this.dashWait = 0
    this.knockback.setScalar(0)
    this.input.yaw = 0
    this.input.pitch = this.view.shoulder ? -.068 : -.041
    this.done = false
    this.flash = false
    this.horde.list = []
    this.fx.clear()
    this.hp = 100
    this.stamina = 1
    this.slot = 0
    this.mag = [30, 8, 1]
    this.reserve = [120, 32, 3]
    this.wave = this.kills = this.nextWave = this.streak = this.cooldown = this.reloading = this.switching = 0
    this.timer = this.hurt = this.hitmark = this.loot = this.bob = 0
    this.newWave()
  }
  private announce(text: string, duration = 1.45, color = 'white') {
    this.message = duration
    $('message').textContent = text
    $('message').style.color = color
  }
  private reward(text: string) {
    this.loot = 1.92
    $('pickup').textContent = text
    this.audio.reward()
  }
  private newWave() {
    this.wave++
    this.announce('WAVE ' + pad(this.wave), 2)
    this.remaining = 5 + this.wave * 2
    this.nextEnemy = 1.8
    if (this.wave === 1) {
      this.horde.list.push(spawn(0, 9.3), spawn(2.7, 5.7), spawn(-2.6, 4.9))
      this.remaining -= 3
    } else {
      this.reserve[0] += 36
      this.reserve[1] += 6
      this.reserve[2] = Math.min(6, this.reserve[2] + 1)
      this.hp = Math.min(100, this.hp + 15)
      this.reward('Resupplied  +15 HP')
    }
    this.onRecord()
  }
  private addEnemy() {
    const p = this.position
    let side = Math.cos(this.input.yaw) > 0 ? -1 : 1
    if (this.wave > 1 && Math.random() < 0.31) side = -side
    const range = 16 + Math.random() * 14
    if (Math.abs(p.z + side * range) > 39) side = -side
    const kind = this.wave > 1 && this.remaining % 6 === 0 ? 2 : this.remaining % 3 === 0 ? 1 : 0
    const e = spawn((Math.random() - 0.5) * 14, p.z + side * range, kind, this.wave)
    this.map.resolve(e.pos, 0.32)
    this.horde.list.push(e)
    this.remaining--
    this.nextEnemy = Math.max(0.38, 1.48 - this.wave * 0.113)
  }
  action(code: string) {
    if (code === 'KeyF') {
      this.flash = !this.flash
      this.audio.click()
    }
    if (code === 'KeyR') this.reload()
    if (code === 'KeyV') {
      this.view.shoulder = !this.view.shoulder
      this.audio.click()
    }
    if (code === 'KeyQ' && !this.dashWait && this.stamina >= .28) {
      this.direction(this.dashDir)
      if (this.dashDir.lengthSq() < .02) this.dashDir.set(0, 0, 1).applyAxisAngle(T.Object3D.DEFAULT_UP, this.input.yaw)
      this.dashDir.normalize()
      this.evade = .34
      this.dashWait = .86
      this.stamina -= .28
      this.audio.dodge()
    }
    let slot = -1
    if (['Digit1', 'Digit2', 'Digit3'].includes(code)) slot = Number(code.at(-1)) - 1
    if (code === 'next' || code === 'previous') slot = (this.slot + (code === 'next' ? 1 : 2)) % 3
    if (slot >= 0 && slot !== this.slot) {
      this.slot = slot
      this.reloading = 0
      this.switching = 1
      this.cooldown = 0.13
      this.audio.click()
    }
  }
  private reload() {
    const s = this.slot
    if (this.reloading > 0 || this.mag[s] >= guns[s].size || !this.reserve[s]) return
    this.reloading = guns[s].reload
    this.audio.reload()
  }
  private direction(out: T.Vector3) {
    const a = this.input
    const down = (key: string) => Number(a.keys.has(key))
    out.set(down('KeyD') - down('KeyA') + a.stick.x, 0, down('KeyS') - down('KeyW') + a.stick.y)
      .clampLength(0, 1).applyAxisAngle(T.Object3D.DEFAULT_UP, a.yaw)
  }
  private move(dt: number) {
    const { input: a, position: p } = this
    a.turn(dt)
    this.direction(motion)
    const moving = motion.lengthSq() > .02
    this.sprint = moving && !this.evade && this.stamina > .01 &&
      (a.keys.has('ShiftLeft') || a.keys.has('ShiftRight') || a.stick.length() > .89)
    const run = this.evade > 0 ? Math.min(dt, this.evade) : 0
    this.evade = tick(this.evade, dt)
    this.dashWait = tick(this.dashWait, dt)
    this.stamina = T.MathUtils.clamp(this.stamina + (dt - run) * (this.sprint ? -.26 : .15), 0, 1)
    const distance = (dt - run) * (this.sprint ? 7.44 : 4.3)
    const dodge = Math.sin(Math.PI * this.evade / .34)
    motion.multiplyScalar(distance)
      .addScaledVector(this.dashDir, run * (6.5 + 6 * dodge))
      .addScaledVector(this.knockback, (1 - Math.exp(-10 * dt)) / 10)
    this.knockback.multiplyScalar(Math.exp(-10 * dt))
    const steps = Math.max(1, Math.ceil(motion.length() / .24))
    for (let step = 0; step < steps; step++) {
      p.addScaledVector(motion, 1 / steps)
      this.map.resolve(p, .345)
    }
    if (moving) this.bob += distance * 2.54
    p.y = 1.59 + (moving ? Math.sin(2 * this.bob) * .026 : Math.sin(this.timer * 2) * .008) - dodge * .28
    this.view.update(dt, a, p, this.horde.list, this.sprint, dodge, this.fx.smoke)
    return { moving, dodge }
  }
  private damage(e: Enemy, amount: number, at: T.Vector3, burn = false) {
    if (e.dead) return
    e.hp -= amount
    if (!burn) {
      this.hitmark = 0.132
      e.hit = 1
      const force = (this.slot === 1 ? 2.7 : 3.7) / e.scale
      e.impulse.addScaledVector(dir, force).setY(0).clampLength(0, 9)
      this.freeze = Math.max(this.freeze, e.hp <= 0 ? .058 : .025)
      this.fx.burst(at, 0xff2751, 8, 4.7)
    }
    if (e.hp > 0) return
    e.dead = 0.001
    this.kills++
    this.streak = this.timer - this.lastKill < 3.25 ? this.streak + 1 : 1
    this.lastKill = this.timer
    this.onRecord()
    if (this.streak >= 2) {
      const cry = this.streak >= 5 ? 'TAHAN KL!' : this.streak >= 3 ? 'PADU!' : 'MANTAP!'
      this.announce(cry + '  ×' + this.streak, 1.11, 'var(--ice)')
    }
    this.fx.burst(at, 0xff3352, 16, 4.5)
    if (this.kills % 3 === 0) this.fx.drop(e.pos, false)
    else if (this.kills % 4 === 0 || (this.hp < 50 && Math.random() < 0.25)) this.fx.drop(e.pos, true)
  }
  private shoot() {
    const s = this.slot,
      gun = guns[s]
    if (this.cooldown > 0 || this.reloading > 0) return
    if (!this.mag[s]) {
      this.reload()
      if (!this.reloading) {
        this.cooldown = 0.35
        this.audio.click()
      }
      return
    }
    ray.setFromCamera(this.input.aim, this.g.camera)
    this.mag[s]--
    this.cooldown = gun.cooldown + (this.input.firing ? this.cooldown : 0)
    this.audio.shot(s)
    this.view.kick([.31, .81, .2][s])
    this.fx.shoot(s, ray.ray.direction)
    const p = ray.ray.origin
    if (s === 2) return
    let hit = false
    const count = s === 1 ? 9 : 1
    for (let i = 0; i < count; i++) {
      dir.copy(ray.ray.direction)
      if (i !== 0)
        dir
          .add(vec(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.154))
          .normalize()
      const ground = dir.y < 0 ? -p.y / dir.y : 72
      let distance = this.map.clearance(p, dir, Math.min(72, ground)),
        victim: Enemy | undefined,
        critical = false
      // Test the moving head, torso, and lower body separately.
      for (const e of this.horde.list) {
        if (e.dead) continue
        for (let j = 0; j < 3; j++) {
          const radius = [0.224, 0.383, 0.321][j] * e.scale
          if (j === 2) target.copy(e.pos).setY(.53 * e.scale)
          else target.copy(j === 0 ? e.head : e.torso)
          target.sub(p)
          const along = target.dot(dir)
          if (along < 0 || along > distance || target.lengthSq() - along * along > radius * radius) continue
          distance = along
          victim = e
          critical = j === 0
          break
        }
      }
      impact.copy(p).addScaledVector(dir, distance)
      // Verify the path from the survivor as well as the reticle so
      // looking past a pillar from the shoulder cannot bypass cover.
      if (!this.view.firstPerson) {
        const sight = target.subVectors(impact, this.position)
        const range = sight.length()
        const clear = this.map.clearance(this.position, sight.normalize(), range)
        if (clear < range) {
          victim = undefined
          distance = clear
          impact.copy(this.position).addScaledVector(sight, clear)
        }
        dir.copy(sight)
      }
      this.fx.trace(impact, s === 1)
      if (victim) {
        hit = true
        this.damage(victim, gun.damage * (critical ? 2.32 : 1), impact)
      } else if (distance < 72) this.fx.burst(impact, 0xffc449, 4)
    }
    if (hit) this.audio.impact()
  }
  private enemies(dt: number) {
    const { horde, position: p } = this
    this.map.follow(p)
    let nearest = 100
    if (this.nextWave > 0) {
      this.nextWave = tick(this.nextWave, dt)
      if (!this.nextWave) this.newWave()
    } else if (this.remaining > 0) {
      this.nextEnemy = tick(this.nextEnemy, dt)
      if (!this.nextEnemy && horde.list.length < 32) this.addEnemy()
    } else if (!horde.list.length) {
      this.nextWave = 4
      this.announce('WAVE CLEARED', 2.1, 'var(--ice)')
    }
    for (const e of horde.list) {
      if (e.impulse.lengthSq() > .001) {
        const drag = Math.exp(-dt * 8)
        e.pos.addScaledVector(e.impulse, (1 - drag) / 8)
        this.map.resolve(e.pos, .31)
        e.impulse.multiplyScalar(drag)
      }
      e.hit = tick(e.hit, dt * 5.8)
      if (e.dead) {
        e.dead += dt
        continue
      }
      const range = from(e.pos, p)
      nearest = Math.min(nearest, range)
      const before = e.attack
      e.attack = tick(e.attack, dt)
      const flare = this.g.effects.flare.value
      if (this.fx.flareTimer > 0 && flare.y < 2.4 && from(e.pos, flare) < 4.16) {
        this.damage(e, dt * 106, e.pos, true)
        if (e.dead) continue
      }
      this.map.direction(e.pos, p, dir)
      e.angle = Math.atan2(dir.x, dir.z)
      const pace = e.speed * (1 - e.hit * .92) * (e.attack > .75 ? .29 : 1)
      e.phase += dt * (range > 1.22 ? 2.98 * pace : 2.3)
      if (range > 0.95 * e.scale) e.pos.addScaledVector(dir, dt * pace)
      if (range < 1.38 * e.scale && e.attack === 0) e.attack = 1.05
      if (before > .75 && e.attack <= .75 && range < 1.58 * e.scale &&
        this.hurt < .18 && this.evade <= .04 && e.hit < .42) {
        this.hp = Math.max(0, this.hp - [11, 8, 22][e.kind])
        this.hurt = 1
        this.knockback.subVectors(p, e.pos).setY(0).normalize().multiplyScalar(e.kind === 2 ? 7 : 4)
        this.view.kick(.95)
        this.audio.hurt()
      }
      for (const other of horde.list) {
        if (other === e || other.dead) continue
        const d = from(e.pos, other.pos),
          radius = 0.345 * (other.scale + e.scale)
        if (d < radius && d > 0.0001) {
          dir.subVectors(e.pos, other.pos).setY(0).normalize()
          e.pos.addScaledVector(dir, (radius - d) * 0.39)
        }
      }
      if (range < 0.85) {
        dir.subVectors(e.pos, p).setY(0).normalize()
        e.pos.addScaledVector(dir, 0.85 - range)
      }
      this.map.resolve(e.pos, 0.3)
    }
    horde.list = horde.list.filter((e) => e.dead < 1.12)
    this.audio.update(
      Math.min(Math.hypot(p.x - 5, p.z - 5), Math.hypot(p.x + 5, p.z + 7), Math.hypot(p.x + 4, p.z - 29)),
      nearest,
    )
    for (const drop of this.fx.drops) {
      if (from(p, drop.mesh.position) > 1.72) continue
      if (drop.med) {
        if (this.hp >= 100) continue
        const healed = Math.min(100 - this.hp, 40)
        this.hp += healed
        this.reward('Teh Tarik Medkit  +' + healed + ' HP')
      } else {
        this.reserve[0] += 45
        this.reserve[1] += 9
        this.reserve[2] += 1
        this.reward('Ammo collected')
      }
      drop.time = 0
    }
  }
  private drawRadar() {
    const p = this.position
    radar.setTransform(1, 0, 0, 1, 134, 134)
    radar.clearRect(-134, -134, 268, 268)
    radar.fillStyle = '#040d19c9'
    radar.strokeStyle = '#74f8ff66'
    radar.lineWidth = 2
    radar.beginPath()
    radar.arc(0, 0, 130, 0, p2)
    radar.fill()
    radar.stroke()
    radar.save()
    radar.clip()
    radar.strokeStyle = '#74f8ff38'
    radar.beginPath()
    radar.arc(0, 0, 66, 0, p2)
    radar.stroke()
    radar.beginPath()
    radar.moveTo(-132, 0)
    radar.lineTo(132, 0)
    radar.moveTo(0, 132)
    radar.lineTo(0, -132)
    radar.stroke()
    radar.fillStyle = '#5df5ff21'
    radar.beginPath()
    radar.moveTo(0, 0)
    radar.lineTo(-90, -130)
    radar.lineTo(90, -130)
    radar.fill()
    radar.rotate(this.input.yaw)
    radar.fillStyle = '#9baac336'
    for (const b of this.map.blocks)
      radar.fillRect((b.x - b.w - p.x) * 6, (b.z - b.d - p.z) * 6, b.w * 12, b.d * 12)
    for (const e of this.horde.list) {
      if (e.dead) continue
      radar.fillStyle = e.kind === 2 ? '#ff972c' : '#ff2454'
      radar.beginPath()
      radar.arc((e.pos.x - p.x) * 6, (e.pos.z - p.z) * 6, e.kind === 2 ? 10 : 6, 0, p2)
      radar.fill()
    }
    for (const drop of this.fx.drops) {
      radar.fillStyle = drop.med ? '#ffe287' : '#53faff'
      radar.fillRect((drop.mesh.position.x - p.x) * 6 - 5, (drop.mesh.position.z - p.z) * 6 - 5, 10, 10)
    }
    radar.restore()
    radar.fillStyle = 'white'
    radar.beginPath()
    radar.moveTo(0, -13)
    radar.lineTo(-10, 10)
    radar.lineTo(10, 10)
    radar.fill()
  }
  private hud() {
    const s = this.slot
    const ready = this.dashWait === 0 && this.stamina >= .28
    $('dash').classList.toggle('spent', !ready)
    $('dodge').classList.toggle('spent', !ready)
    $('hp').textContent = String(this.hp)
    $('fill').style.transform = 'scaleX(' + this.hp / 100 + ')'
    $('sprint').style.transform = 'scaleX(' + this.stamina + ')'
    $('lightStatus').hidden = !this.flash
    $('wave').textContent = pad(this.wave)
    $('kills').textContent = String(this.kills)
    $('weaponName').textContent = guns[s].name
    $('mag').textContent = pad(this.mag[s])
    $('reserve').textContent = pad(this.reserve[s])
    $('weaponAction').textContent = this.reloading
      ? 'Reloading'
      : !this.mag[s]
        ? this.reserve[s]
          ? 'R  /  Reload'
          : 'Out of ammo'
        : ''
    $('damage').style.opacity = String(this.hurt)
    $('hud').classList.toggle('evading', this.evade > .05)
    $('aim').classList.toggle('hit', this.hitmark > 0)
    $('message').style.opacity = String(Math.min(1, this.message * 3))
    $('pickup').style.opacity = String(Math.min(1, this.loot * 4))
    $('hint').textContent =
      this.nextWave > 0
        ? 'Next wave in ' + Math.ceil(this.nextWave)
        : this.timer < 6
          ? this.input.free
            ? 'Click to shoot  •  Right-drag to turn  •  Q dodge'
            : this.input.touch
              ? 'Drag to aim  •  Tap target to fire'
              : 'WASD move  •  Q dodge  •  V camera  •  R reload'
          : ''
    Array.from($('slots').children).forEach((el, i) => el.classList.toggle('active', i === s))
    this.drawRadar()
  }
  frame(dt: number, lightning: number) {
    if (this.done) return
    // Spend the freeze only on simulation time. Input events stay buffered.
    const stopped = Math.min(dt, this.freeze)
    this.freeze -= stopped
    dt -= stopped
    if (stopped && !dt) return
    this.timer += dt
    this.message = tick(this.message, dt)
    this.loot = tick(this.loot, dt)
    this.hitmark = tick(this.hitmark, dt)
    this.hurt = tick(this.hurt, dt * 1.76)
    this.cooldown = Math.max(-0.04, this.cooldown - dt)
    this.switching = tick(this.switching, dt * 5)
    if (this.reloading > 0) {
      this.reloading = tick(this.reloading, dt)
      if (!this.reloading) {
        const s = this.slot,
          n = Math.min(guns[s].size - this.mag[s], this.reserve[s])
        this.reserve[s] -= n
        this.mag[s] += n
      }
    }
    const { moving, dodge } = this.move(dt)
    const a = this.input
    if (a.firing || a.tapped || a.keys.has('Space')) this.shoot()
    else this.cooldown = Math.max(0, this.cooldown)
    a.tapped = false
    this.enemies(this.freeze > 0 ? 0 : dt)
    const env = this.g.effects
    env.clock.value = this.timer
    env.storm.value = lightning
    env.injury.value = this.hurt ** 4
    env.lamp.value = +this.flash
    this.street.update()
    this.horde.update()
    this.fx.update(dt, {
      slot: this.slot, eye: this.position, yaw: a.yaw, pitch: a.pitch, bob: this.bob,
      moving, sprint: this.sprint, dodge, injury: this.hurt, firstPerson: this.view.firstPerson,
      reload: Math.sin((Math.PI * this.reloading) / guns[this.slot].reload),
      switching: this.switching,
    })
    this.hud()
    this.g.render(this.view.firstPerson)
    if (!this.hp) {
      this.done = true
      this.onDeath()
    }
  }
}
