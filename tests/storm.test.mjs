import test from 'node:test'
import assert from 'node:assert/strict'
import { Rescue, rescueRadius, holdSeconds, canCounter, coatBlocks, nextThreat, recovery, counterWindow } from '../src/storm.ts'

const spawn = { x: -.84, z: 18.5 }
test('the coat obscures hantu beyond the player, including oblique partial overlaps', () => {
  const camera = { x: 0, z: 21.5 }
  assert.ok(coatBlocks(camera, spawn, { x: -1.1, z: 17.5 }))
  assert.ok(coatBlocks(camera, spawn, { x: -.5, z: 17.5 }))
  assert.equal(coatBlocks(camera, spawn, { x: 1, z: 17.5 }), false)
  assert.equal(coatBlocks(camera, spawn, { x: -.5, z: 20 }), false)
  assert.equal(coatBlocks(camera, spawn, camera), false)
})

function start() {
  const rescue = new Rescue()
  rescue.begin(1, spawn, 0)
  return rescue
}

test('the gold counter window ends at contact and prioritizes the first living attacker', () => {
  const incoming = { attack: recovery + .06, dead: 0 }
  const group = [
    { attack: recovery + .01, dead: .1 },
    { attack: recovery + .51, dead: 0 },
    { attack: recovery, dead: 0 },
    incoming,
  ]
  assert.equal(nextThreat(group), incoming)
  assert.ok(canCounter(incoming.attack))
  assert.ok(canCounter(recovery + counterWindow))
  assert.equal(canCounter(recovery + counterWindow + .001), false)
  assert.equal(canCounter(recovery), false)
  assert.equal(nextThreat([{ attack: .56, dead: 0 }]), undefined)
})

test('time outside the ring has grace, then drains progress, with no free charge', () => {
  const rescue = start()
  rescue.update(holdSeconds / 2, rescueRadius)
  rescue.update(.34, rescueRadius + .1)
  assert.equal(rescue.progress, .5)
  rescue.update(.5, 20)
  assert.ok(rescue.progress > 0 && rescue.progress < .5)
  rescue.update(2, 20)
  assert.equal(rescue.progress, 0)
})

test('the last valid frame counts, independent of frame rate', () => {
  for (const rate of [10, 30, 60, 144]) {
    const rescue = start()
    rescue.update(18 - holdSeconds, 20)
    let result
    for (let i = 0; i < Math.ceil(rate * holdSeconds); i++) result = rescue.update(1 / rate, 1)
    assert.equal(result, 'saved')
    assert.equal(rescue.saved, 1)
    assert.equal(rescue.update(3, 1), undefined)
  }
})

test('an expired call cannot complete with leftover frame time', () => {
  const rescue = start()
  rescue.update(18 - holdSeconds + .02, 10)
  assert.equal(rescue.update(holdSeconds, 0), 'lost')
  assert.equal(rescue.update(3, 0), undefined)
  assert.equal(rescue.saved, 0)
  assert.equal(rescue.revive(), false)
})

test('the call changes each wave, lifelines carry over but never stack', () => {
  const rescue = start()
  assert.deepEqual(rescue.site, { x: -1.35, z: 6.5 })
  rescue.update(holdSeconds, 1)
  rescue.begin(2, rescue.site, 0)
  assert.equal(rescue.progress, 0)
  assert.equal(rescue.lifeline, true)
  rescue.update(holdSeconds, 0)
  assert.equal(rescue.saved, 2)
  assert.equal(rescue.revive(), true)
  assert.equal(rescue.revive(), false)
  assert.equal(start().saved, 0)
})

test('new rescue sites stay in the arena and require travel even at the ends', () => {
  const rescue = start()
  for (const yaw of [0, Math.PI]) {
    for (let z = -39; z <= 39; z++) {
      rescue.begin(2, { x: 0, z }, yaw)
      assert.ok(Math.abs(rescue.site.z) + rescueRadius < 39.42)
      assert.ok(Math.abs(rescue.site.z - z) > 7)
    }
  }
})
