import '@fontsource/anton/latin-400.css'
import { load } from '../src/assets'
import { Graphics } from '../src/graphics'
import { Horde, spawn } from '../src/horde'
import { Street } from '../src/street'
await document.fonts.load('400 32px Anton')
const g = new Graphics(document.querySelector('canvas')!, await load())
const s = new Street(g)
g.resize(2400, 1420)
const h = new Horde(g)
for (const [x, z, kind, t] of [
  [0.61, 13.62, 0, 4.86],
  [-0.83, 11.45, 0, 1.84],
  [2.1, 9.3, 1, 1.43],
  [-1.9, 6, 0, 5],
  [-2.9, 3.7, 1, 2],
  [0.1, 3, 0, 3],
  [2.1, 2, 0, 4.7],
  [1.18, -4, 0, 3],
  [-2, -2, 2, 5],
  [3.8, -6, 1, 1],
  [3.24, 11.31, 0, 1.23],
]) {
  const e = spawn(x, z, kind)
  e.angle = Math.atan2(-x, 18 - z)
  e.phase = t
  if (z === 13.62) {
    e.scale = 1.19
    e.angle = -0.26
  }
  h.list.push(e)
}
h.list[1].attack = 0.72
h.list[1].angle = 0.38
h.list[2].attack = 0.57
h.list[10].angle = -0.89
h.list[10].phase = 5.13
h.list[10].scale = 0.92
h.list[10].attack = 0.79
h.update()
g.rain.geometry.setDrawRange(0, 0)
g.camera.fov = 55
g.camera.updateProjectionMatrix()
g.camera.position.set(0, 0.92, 18)
g.camera.rotation.set(0.078, 0.204, 0, 'YXZ')
g.effects.clock.value = 8
g.effects.storm.value = 0.076
s.update()
await Promise.all([g.effects.clouds.ready, g.effects.roadTex.ready])
g.render(false)
document.title = 'Rendered'
