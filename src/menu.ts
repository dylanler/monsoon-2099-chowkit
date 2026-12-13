import {
  createElement,
  MapPin,
  Volume2,
  VolumeX,
  Settings,
  Maximize,
  Minimize,
  Keyboard,
  Play,
  Skull,
  Trophy,
  Plus,
  Pause,
  X,
  Crosshair,
  Repeat2,
  Flashlight,
  ChevronsRight,
  Camera,
} from 'lucide'
const icons = {
  pin: MapPin,
  volume: Volume2,
  mute: VolumeX,
  settings: Settings,
  expand: Maximize,
  shrink: Minimize,
  keyboard: Keyboard,
  play: Play,
  skull: Skull,
  trophy: Trophy,
  plus: Plus,
  pause: Pause,
  close: X,
  cross: Crosshair,
  next: Repeat2,
  sun: Flashlight,
  dash: ChevronsRight,
  view: Camera,
}
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as T
export function icon(name: keyof typeof icons) {
  return createElement(icons[name], {
    'stroke-width': name === 'plus' ? 4.3 : 2,
    fill: name === 'play' ? 'currentColor' : 'none',
  }).outerHTML
}
export function setup() {
  document
    .querySelectorAll<HTMLElement>('[data-icon]')
    .forEach((i) => (i.innerHTML = icon(i.dataset.icon as keyof typeof icons)))
  const rain = $<HTMLCanvasElement>('weather')
  const ctx = rain.getContext('2d')!
  const particles = Array.from({ length: 490 }, () => [
    Math.random(),
    Math.random(),
    Math.random(),
    Math.random(),
  ])
  function resize() {
    rain.width = innerWidth
    rain.height = innerHeight
  }
  resize()
  window.addEventListener('resize', resize)
  return (now: number, storm: number) => {
    const { width: w, height: h } = rain
    const t = now / 1000
    ctx.clearRect(0, 0, w, h)
    if (storm > 0.02) {
      const grad = ctx.createRadialGradient(w * 0.59, 0, 0, w * 0.59, 0, h * 0.9)
      grad.addColorStop(0, 'rgba(153,231,255,' + storm * 0.64 + ')')
      grad.addColorStop(1, 'rgba(51,101,220,0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)
    }
    for (const [u, v, k, r] of particles) {
      const y = ((t * (0.5 + k * 0.72) + v) % 1) * h
      const x = (u * w - y * 0.36 + w) % w
      const l = (0.011 + k * k * 0.049) * h
      ctx.strokeStyle = 'rgba(172,222,255,' + (x < w * 0.44 ? 0.095 : 0.25) * r + ')'
      ctx.lineWidth = k + 0.4
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + 0.36 * l, y - l)
      ctx.stroke()
      if (k < 0.24) {
        const age = (t * 0.3 + r) % 1
        ctx.fillStyle = 'rgba(255,' + (100 + v * 90) + ',40,' + (1 - age) + ')'
        ctx.fillRect(
          (0.9 - 0.15 * age + u * 0.14 - 0.08 + Math.cos(t * 3 + v * 30) * 0.009) * w,
          (0.62 - 0.4 * age - v * 0.12) * h,
          1 + r,
          1 + u * 2,
        )
      }
    }
  }
}
