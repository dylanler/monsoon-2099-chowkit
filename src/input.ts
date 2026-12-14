import { $ } from './menu'
import { Vector2 } from 'three'
import { sprintThreshold } from './storm'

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
  private drags = new Map<number, Vector2>()
  private firePointer?: number
  private stickPointer?: number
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
    const startDrag = (e: PointerEvent, surface: HTMLElement) => {
      surface.setPointerCapture(e.pointerId)
      this.drags.set(e.pointerId, new Vector2(e.clientX, e.clientY))
    }
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return
      if (e.pointerType === 'touch') {
        this.touch = true
        startDrag(e, this.canvas)
      } else if (e.button === 0 && this.firePointer === undefined) {
        if (!this.locked) this.setAim((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
        this.firePointer = e.pointerId
        this.firing = this.tapped = true
      }
    })
    window.addEventListener('pointermove', (e) => {
      const last = this.drags.get(e.pointerId)
      if (!last) return
      move((e.clientX - last.x) * 1.84, (e.clientY - last.y) * 1.84)
      last.set(e.clientX, e.clientY)
    })
    const stop = (e: PointerEvent) => {
      this.drags.delete(e.pointerId)
      if (e.pointerId === this.firePointer) {
        this.firePointer = undefined
        this.firing = false
      }
      if (e.pointerId === this.stickPointer) this.resetStick()
    }
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('lostpointercapture', stop)
    this.canvas.addEventListener('wheel', (e) => {
      if (this.enabled) action(e.deltaY > 0 ? 'next' : 'previous')
    })
    const stick = $('stick')
    stick.style.setProperty('--sprint-threshold', sprintThreshold * 100 + '%')
    const setStick = (e: PointerEvent) => {
      if (e.pointerId !== this.stickPointer) return
      const rect = stick.getBoundingClientRect()
      this.stick
        .set(((e.clientX - rect.left) * 2) / rect.width - 1, ((e.clientY - rect.top) * 2) / rect.height - 1)
        .clampLength(0, 1)
      stick.classList.toggle('extended', this.stick.length() > sprintThreshold)
      // 125% of the knob's 40% width is one pad radius.
      ;(stick.firstElementChild as HTMLElement).style.transform =
        'translate(' + this.stick.x * 125 + '%,' + this.stick.y * 125 + '%)'
    }
    stick.onpointerdown = (e) => {
      if (!this.enabled || this.stickPointer !== undefined) return
      stick.setPointerCapture(e.pointerId)
      this.stickPointer = e.pointerId
      setStick(e)
    }
    stick.onpointermove = setStick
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
    const fire = $('fire')
    fire.onpointerdown = (e) => {
      if (!this.enabled || this.firePointer !== undefined) return
      startDrag(e, fire)
      this.firePointer = e.pointerId
      this.tapped = this.firing = true
    }
    $('pause').onclick = pause
  }
  private resetStick() {
    this.stickPointer = undefined
    this.stick.set(0, 0)
    $('stick').classList.remove('extended')
    $('stick').children[0].removeAttribute('style')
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
    this.resetStick()
    this.drags.clear()
    this.firePointer = undefined
    if (document.pointerLockElement) document.exitPointerLock()
    this.canvas.style.cursor = 'default'
  }
  turn(dt: number) {
    this.yaw += dt * 1.95 * (+this.keys.has('ArrowLeft') - +this.keys.has('ArrowRight'))
    if (this.free)
      this.yaw -= dt * 2.35 * Math.sign(this.aim.x) * Math.max(0, (Math.abs(this.aim.x) - 0.79) / 0.21)
  }
}
