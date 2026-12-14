import { $ } from './menu'
import { Vector2 } from 'three'

export class Input {
  keys = new Set<string>()
  aim = new Vector2()
  stick = new Vector2()
  firing = false
  tapped = false
  yaw = 0
  pitch = 0
  enabled = false
  sensitivity = 1
  touch = matchMedia('(pointer: coarse)').matches
  private drag?: { id: number; x: number; y: number }
  private locked = false
  private canvas = $<HTMLCanvasElement>('game')
  get free() {
    return !this.touch && !this.locked
  }
  constructor(action: (code: string) => void, pause: () => void) {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault()
        pause()
        return
      }
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) this.tapped = true
      }
      this.keys.add(e.code)
      if (!e.repeat) action(e.code)
    })
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
    const move = (x: number, y: number) => {
      this.yaw -= x * 0.00215 * this.sensitivity
      this.pitch = Math.max(-1.24, Math.min(1.26, this.pitch - y * 0.00215 * this.sensitivity))
    }
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked
      this.locked = document.pointerLockElement === this.canvas
      if (this.locked) this.setAim(0, 0)
      if (was && !this.locked && this.enabled) pause()
    })
    window.addEventListener('blur', () => {
      if (this.enabled) pause()
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.enabled) pause()
    })
    document.addEventListener('mousemove', (e) => {
      if (!this.enabled || this.touch) return
      if (this.locked || e.buttons & 2) move(e.movementX, e.movementY)
      else this.setAim((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
    })
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return
      if (e.pointerType === 'touch') {
        this.touch = true
        this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
        this.canvas.setPointerCapture(e.pointerId)
      } else if (e.button === 0) {
        if (!this.locked) this.setAim((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
        this.firing = this.tapped = true
      }
    })
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.drag?.id === e.pointerId) {
        move((e.clientX - this.drag.x) * 1.84, (e.clientY - this.drag.y) * 1.84)
        this.drag.x = e.clientX
        this.drag.y = e.clientY
      }
    })
    const stop = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && e.button === 0) this.firing = false
      if (this.drag?.id === e.pointerId) this.drag = undefined
    }
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    this.canvas.addEventListener('wheel', (e) => {
      if (this.enabled) action(e.deltaY > 0 ? 'next' : 'previous')
    })
    const stick = $('stick')
    const resetStick = () => {
      this.stick.set(0, 0)
      stick.children[0].removeAttribute('style')
    }
    const setStick = (e: PointerEvent) => {
      if (!this.enabled || !stick.hasPointerCapture(e.pointerId)) return
      const rect = stick.getBoundingClientRect()
      this.stick
        .set(((e.clientX - rect.left) * 2) / rect.width - 1, ((e.clientY - rect.top) * 2) / rect.height - 1)
        .clampLength(0, 1)
      ;(stick.firstElementChild as HTMLElement).style.transform =
        'translate(' + this.stick.x * 75 + '%,' + this.stick.y * 75 + '%)'
    }
    stick.onpointerdown = (e) => {
      stick.setPointerCapture(e.pointerId)
      setStick(e)
    }
    stick.onpointermove = setStick
    stick.onlostpointercapture = resetStick
    for (const [id, key] of [
      ['load', 'KeyR'],
      ['dodge', 'KeyQ'],
      ['view', 'KeyV'],
      ['beam', 'KeyF'],
      ['next', 'next'],
    ]) {
      $(id).onpointerdown = () => {
        if (this.enabled) action(key)
      }
    }
    $('fire').onpointerdown = (e) => {
      if (!this.enabled) return
      $('fire').setPointerCapture(e.pointerId)
      this.tapped = this.firing = true
    }
    $('fire').onlostpointercapture = () => {
      this.firing = false
    }
    $('pause').onclick = pause
  }
  private setAim(x: number, y: number) {
    this.aim.set(x, y)
    $('aim').style.left = 50 + 50 * x + '%'
    $('aim').style.top = 50 - 50 * y + '%'
  }
  enable() {
    this.enabled = true
    this.setAim(0, 0)
    this.canvas.style.cursor = 'none'
    if (!this.touch) {
      try {
        this.canvas.requestPointerLock?.()?.catch(() => {
          /* The unlocked cursor is an independent aim mode. */
        })
      } catch {}
    }
  }
  disable() {
    this.enabled = false
    this.keys.clear()
    this.firing = this.tapped = false
    this.stick.set(0, 0)
    $('stick').children[0].removeAttribute('style')
    this.drag = undefined
    if (document.pointerLockElement) document.exitPointerLock()
    this.canvas.style.cursor = 'default'
  }
  turn(dt: number) {
    this.yaw += dt * 1.95 * (+this.keys.has('ArrowLeft') - +this.keys.has('ArrowRight'))
    if (this.free)
      this.yaw -= dt * 2.35 * Math.sign(this.aim.x) * Math.max(0, (Math.abs(this.aim.x) - 0.79) / 0.21)
  }
}
