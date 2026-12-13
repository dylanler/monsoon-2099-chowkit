// All sounds start as oscillators or locally generated noise. No audio files.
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
  private dim = false
  start() {
    if (!window.AudioContext) return
    if (this.ctx) {
      this.ctx.resume()
      return
    }
    const c = (this.ctx = new AudioContext())
    const comp = c.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.ratio.value = 5
    comp.connect(c.destination)
    this.out = c.createGain()
    this.out.connect(comp)
    this.sync()
    this.noise = c.createBuffer(1, c.sampleRate * 5, c.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let j = 0; j < data.length; j++) data[j] = Math.random() * 2 - 1
    this.bed(9500, 0.055, 'highpass')
    this.bed(2100, 0.11, 'bandpass')
    this.bed(320, 0.21, 'lowpass')
    this.fires = this.bed(128, 0.06, 'lowpass')
    for (const f of [46, 68.4, 69.1, 91.7]) {
      const tone = c.createOscillator()
      const vol = c.createGain()
      tone.frequency.value = f
      vol.gain.value = 0.029
      tone.connect(vol).connect(this.out)
      tone.start()
    }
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
  sync(dim = this.dim) {
    this.dim = dim
    if (this.ctx)
      this.out.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * (dim ? 0.27 : 1),
        this.ctx.currentTime,
        0.035,
      )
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
    if (!c || this.muted) return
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
