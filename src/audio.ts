const tracks = { score: '/score.mp3', intro: '/intro.mp3', payoff: '/payoff.mp3' }
type Clip = keyof typeof tracks

// Decoded clips share the gesture-unlocked context and master gain with the
// scene. Scheduling voice lines serially keeps a fast rescue from talking
// over the intro. Ignore stale fetch completions after restarting.
export class RoundAudio {
  private clips = new Map<Clip, Promise<AudioBuffer | undefined>>()
  private music: GainNode
  private radio: GainNode
  private fallback: GainNode
  private score?: AudioBufferSourceNode
  private voice?: AudioBufferSourceNode
  private queue: Clip[] = []
  private generation = 0
  private payoffPlayed = false
  private active = false
  private ctx: AudioContext
  constructor(ctx: AudioContext, out: GainNode) {
    this.ctx = ctx
    this.music = ctx.createGain()
    this.radio = ctx.createGain()
    this.fallback = ctx.createGain()
    this.music.gain.value = .19
    this.radio.gain.value = .86
    this.fallback.gain.value = 0
    for (const gain of [this.music, this.radio, this.fallback]) gain.connect(out)
    for (const f of [46, 68.4, 69.1, 91.7]) {
      const tone = ctx.createOscillator()
      tone.frequency.value = f
      tone.connect(this.fallback)
      tone.start()
    }
  }
  private load(clip: Clip) {
    let pending = this.clips.get(clip)
    if (!pending) {
      pending = fetch(tracks[clip]).then(async response => {
        if (response.ok) return this.ctx.decodeAudioData(await response.arrayBuffer())
      }).catch(() => undefined)
      this.clips.set(clip, pending)
    }
    return pending
  }
  start(audible: boolean) {
    this.stop()
    this.active = true
    const generation = this.generation
    this.load('score').then(buffer => {
      if (generation !== this.generation) return
      if (!buffer) {
        this.fallback.gain.setTargetAtTime(.029, this.ctx.currentTime, .08)
        return
      }
      const src = this.score = this.ctx.createBufferSource()
      src.buffer = buffer
      src.loop = true
      src.connect(this.music)
      src.start()
    })
    if (audible) this.say('intro')
    this.load('payoff')
  }
  payoff(audible: boolean) {
    if (!this.active || this.payoffPlayed || !audible) return
    this.payoffPlayed = true
    this.say('payoff')
  }
  private say(clip: Clip) {
    this.queue.push(clip)
    if (this.queue.length === 1) this.next()
  }
  private async next() {
    const generation = this.generation
    const buffer = await this.load(this.queue[0])
    if (generation !== this.generation) return
    const advance = () => {
      if (generation !== this.generation) return
      this.voice = undefined
      this.queue.shift()
      if (this.queue.length) this.next()
      else this.music.gain.setTargetAtTime(.19, this.ctx.currentTime, .18)
    }
    if (!buffer) return advance()
    this.music.gain.setTargetAtTime(.085, this.ctx.currentTime, .03)
    const src = this.voice = this.ctx.createBufferSource()
    src.buffer = buffer
    src.connect(this.radio)
    src.onended = advance
    src.start()
  }
  stop() {
    this.generation++
    this.active = this.payoffPlayed = false
    this.queue = []
    this.score?.stop()
    this.voice?.stop()
    this.score = this.voice = undefined
    const now = this.ctx.currentTime
    this.fallback.gain.cancelScheduledValues(now)
    this.fallback.gain.value = 0
    this.music.gain.cancelScheduledValues(now)
    this.music.gain.value = .19
  }
}

export class AudioEngine {
  private ctx?: AudioContext
  private out!: GainNode
  private noise!: AudioBuffer
  private fires!: GainNode
  private nextCrackle = 0
  private nextDrop = 0
  private nextMoan = 0
  volume = 0.7
  muted = false
  private paused = false
  private round?: RoundAudio
  private cues = new Set<AudioScheduledSourceNode>()
  begin() {
    this.round?.start(!this.muted && this.volume > 0)
  }
  payoff() {
    this.round?.payoff(!this.muted && this.volume > 0)
  }
  end() {
    this.round?.stop()
    for (const cue of this.cues) cue.stop()
    this.cues.clear()
  }
  start() {
    if (!window.AudioContext) return
    if (this.ctx) {
      this.sync()
      return
    }
    const c = (this.ctx = new AudioContext())
    const comp = c.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.ratio.value = 5
    comp.connect(c.destination)
    this.out = c.createGain()
    this.out.connect(comp)
    this.round = new RoundAudio(c, this.out)
    this.sync()
    this.noise = c.createBuffer(1, c.sampleRate * 5, c.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let j = 0; j < data.length; j++) data[j] = Math.random() * 2 - 1
    this.bed(9500, 0.055, 'highpass')
    this.bed(2100, 0.11, 'bandpass')
    this.bed(320, 0.21, 'lowpass')
    this.fires = this.bed(128, 0.06, 'lowpass')
    const siren = c.createOscillator()
    const amp = c.createGain()
    siren.frequency.value = 473
    amp.gain.value = 0.004
    const lfo = c.createOscillator(),
      depth = c.createGain()
    depth.gain.value = 79
    lfo.frequency.value = 0.18
    lfo.connect(depth).connect(siren.frequency)
    const sweep = c.createOscillator(),
      distance = c.createGain()
    sweep.frequency.value = 0.047
    distance.gain.value = 0.004
    sweep.connect(distance).connect(amp.gain)
    siren.connect(amp).connect(this.out)
    lfo.start()
    siren.start()
    sweep.start()
  }
  sync(paused = this.paused) {
    this.paused = paused
    const c = this.ctx
    if (!c) return
    const suspended = paused || document.hidden
    const level = suspended || this.muted ? 0 : this.volume
    this.out.gain.cancelScheduledValues(c.currentTime)
    if (level) this.out.gain.setTargetAtTime(level, c.currentTime, .035)
    else this.out.gain.setValueAtTime(0, c.currentTime)
    // Suspend the audio clock too, preserving loop position and queued dialogue.
    if (suspended) void c.suspend()
    else void c.resume()
  }
  private bed(f: number, v: number, type: BiquadFilterType) {
    const c = this.ctx!
    const src = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain()
    src.buffer = this.noise
    src.loop = true
    filter.type = type
    filter.frequency.value = f
    gain.gain.value = v
    src.connect(filter).connect(gain).connect(this.out)
    src.start(0, Math.random() * 4)
    return gain
  }
  private sound(
    pitch: number,
    end: number,
    duration: number,
    volume: number,
    wave: OscillatorType | 'noise' = 'noise',
    delay = 0,
    pan = 0,
  ) {
    const c = this.ctx
    if (!c || this.muted || this.paused || document.hidden) return
    const at = c.currentTime + delay
    const gain = c.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    if (pan) {
      const stereo = c.createStereoPanner()
      stereo.pan.value = pan
      gain.connect(stereo).connect(this.out)
    } else gain.connect(this.out)
    let node: AudioScheduledSourceNode, param: AudioParam
    if (wave === 'noise') {
      const src = c.createBufferSource()
      src.buffer = this.noise
      src.loop = true
      const filter = c.createBiquadFilter()
      filter.type = 'lowpass'
      src.connect(filter).connect(gain)
      node = src
      param = filter.frequency
      src.start(at, Math.random() * 4)
    } else {
      const osc = c.createOscillator()
      osc.type = wave
      osc.connect(gain)
      osc.start(at)
      node = osc
      param = osc.frequency
    }
    param.setValueAtTime(pitch, at)
    param.exponentialRampToValueAtTime(end, at + duration * 0.8)
    node.stop(at + duration + 0.02)
    this.cues.add(node)
    node.onended = () => this.cues.delete(node)
  }
  shot(id: number) {
    if (id === 2) {
      this.sound(770, 85, 0.72, 0.49)
      this.sound(420, 45, 0.41, 0.35, 'sine')
      return
    }
    const wide = id === 1
    this.sound(145, 31, wide ? 0.49 : 0.31, 0.87, 'sine')
    this.sound(10200, 920, wide ? 0.42 : 0.23, 0.98)
    this.sound(813, 65, wide ? 0.78 : 0.49, 1.22, 'noise', 0.023)
    this.sound(115, 33, 0.25, 0.22, 'triangle', 0.017)
    if (!wide) this.sound(928, 82, 0.13, 0.19, 'sawtooth')
    this.sound(2200, 153, 0.39, 0.21, 'noise', 0.136, 0.43)
    this.sound(4720, 2400, 0.12, 0.045, 'triangle', 0.31, 0.79)
  }
  click(delay = 0) {
    this.sound(4900, 590, 0.107, 0.27, 'noise', delay)
    this.sound(880, 256, 0.09, 0.106, 'square', delay)
  }
  reload() {
    this.click()
    this.click(0.31)
    this.click(0.82)
    this.click(0.94)
  }
  dodge() {
    this.sound(340, 98, .35, .32)
    this.sound(3800, 250, .27, .22, 'noise', .04)
  }
  warn(pan: number, kind: number) {
    // A rising, directional mask scrape. Lower and slower for the plated hantu.
    const base = [187, 296, 112][kind]
    this.sound(base, base * 3.6, .29, .11, 'sawtooth', 0, pan)
    this.sound(730, 6100, .4, .32, 'noise', .02, pan)
  }
  kilat() {
    this.sound(12400, 380, .34, .81)
    this.sound(158, 26, .84, .66, 'sine')
    for (const side of [-1, 1]) {
      this.sound(8900, 210, .48, .46, 'noise', .055 + side * .03, side * .8)
      this.sound(1510, 74, .29, .12, 'triangle', .115, side * .74)
    }
  }
  winch() {
    this.sound(170, 550, 1.25, .082, 'triangle')
    this.sound(940, 2820, 1.13, .12, 'noise')
    this.sound(1046, 1046, .32, .087, 'sine', .24)
  }
  thunder() {
    this.sound(3500, 111, 1.32, 0.74)
    this.sound(1700, 93, 0.78, 0.48, 'noise', 0.14, -0.51)
    this.sound(80, 24, 2.7, 0.29, 'sine', 0.079)
    for (let i = 0; i < 7; i++) this.sound(290, 59, 2.68, 0.64, 'noise', 0.12 + i * 0.318, Math.sin(i) * 0.61)
  }
  hurt() {
    this.sound(237, 31, 0.38, 0.4, 'triangle')
    this.sound(1301, 216, 0.41, 0.67)
  }
  impact() {
    this.sound(2350, 93, 0.25, 0.38)
    this.sound(345, 81, 0.12, 0.18, 'sine')
  }
  reward() {
    this.sound(523, 523, 0.28, 0.086, 'sine')
    this.sound(784, 784, 0.27, 0.084, 'sine', 0.1)
  }
  update(fireDistance: number, enemyDistance: number) {
    const c = this.ctx
    if (!c || this.muted) return
    const t = c.currentTime
    const heat = 1 / (1 + fireDistance * 0.17)
    this.fires.gain.setTargetAtTime(heat * 0.63, t, 0.14)
    if (t > this.nextCrackle) {
      this.sound(840 + Math.random() * 4400, 203, 0.06 + Math.random() * 0.14, heat * 0.163, 'noise', 0, 0.43)
      this.nextCrackle = t + 0.05 + Math.random() * 0.2
    }
    if (t > this.nextDrop) {
      for (let i = 0; i < 4; i++) {
        this.sound(6200, 1800, 0.062, 0.047, 'noise', i * 0.042, Math.random() * 2 - 1)
        this.sound(1300 + Math.random() * 1700, 390, 0.068, 0.012, 'sine', i * 0.041, Math.random() * 2 - 1)
      }
      this.nextDrop = t + 0.18 + Math.random() * 0.12
    }
    if (t > this.nextMoan && enemyDistance < 13) {
      this.sound(107, 46, 1.2, 0.027, 'sawtooth')
      this.sound(135, 52, 1.33, 0.064, 'triangle', 0.076)
      this.nextMoan = t + 1.6 + Math.random() * 2.7
    }
  }
}
