import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { RoundAudio } from '../src/audio.ts'

function setup(t, ok = true) {
  const played = []
  const gains = []
  const ctx = {
    currentTime: 0,
    createGain() {
      const gain = {
        value: 0,
        setTargetAtTime(level) { this.value = level },
        cancelScheduledValues() {},
      }
      gains.push(gain)
      return { gain, connect() {} }
    },
    createOscillator: () => ({ frequency: {}, connect() {}, start() {} }),
    createBufferSource: () => ({
      connect() {},
      start() { played.push(this) },
      stop() { this.stopped = true },
    }),
    decodeAudioData: async data => data,
  }
  t.mock.method(globalThis, 'fetch', async path => ({ ok, arrayBuffer: async () => path }))
  return { audio: new RoundAudio(ctx, {}), played, fallback: gains[2] }
}

test('intro and payoff serialize and the score loops alone', async t => {
  const { audio, played, fallback } = setup(t)
  audio.start(true)
  audio.payoff(true)
  audio.payoff(true)
  await setImmediate()
  const score = played.find(s => s.loop)
  assert.equal(score.buffer, '/score.mp3')
  assert.equal(fallback.value, 0)
  assert.equal(played.length, 2)
  played.find(s => s.buffer === '/intro.mp3').onended()
  await setImmediate()
  assert.equal(played[2].buffer, '/payoff.mp3')
  audio.payoff(true)
  await setImmediate()
  assert.equal(played.length, 3)
  audio.stop()
  assert.ok(score.stopped && played[2].stopped)
})

test('restart invalidates stale loads and a muted start skips voice', async t => {
  const { audio, played } = setup(t)
  audio.start(true)
  audio.payoff(true)
  audio.start(false)
  audio.payoff(false)
  await setImmediate()
  assert.deepEqual(played.map(s => s.buffer), ['/score.mp3'])
  audio.start(true)
  await setImmediate()
  assert.equal(played[0].stopped, true)
  assert.equal(played.filter(s => s.buffer === '/intro.mp3').length, 1)
})

test('missing optional clips only enable the fallback for this run', async t => {
  const { audio, played, fallback } = setup(t, false)
  audio.start(true)
  audio.payoff(true)
  await setImmediate()
  assert.equal(played.length, 0)
  assert.ok(fallback.value > 0)
  audio.stop()
  assert.equal(fallback.value, 0)
})
