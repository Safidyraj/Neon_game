// Moteur audio : tous les sons sont synthétisés via la Web Audio API (aucun fichier externe)

export class SoundEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noiseBuf: AudioBuffer | null = null
  private _muted = false

  get muted(): boolean {
    return this._muted
  }

  // À appeler lors d'une interaction utilisateur (politique navigateur)
  resume(): void {
    if (typeof window === 'undefined') return
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (!AC) return
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = this._muted ? 0 : 0.85
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }

  setMuted(m: boolean): void {
    this._muted = m
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.02)
    }
  }

  private get t(): number {
    return this.ctx ? this.ctx.currentTime : 0
  }

  private ensureNoise(): AudioBuffer | null {
    if (!this.ctx) return null
    if (!this.noiseBuf) {
      const buf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate)
      const data = buf.getChannelData(0)
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1
      }
      this.noiseBuf = buf
    }
    return this.noiseBuf
  }

  private tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    delay = 0,
  ): void {
    if (!this.ctx || !this.master) return
    const t0 = this.t + delay
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(Math.max(1, f0), t0)
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t0 + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    o.connect(g)
    g.connect(this.master)
    o.start(t0)
    o.stop(t0 + dur + 0.05)
  }

  private noiseBurst(
    dur: number,
    vol: number,
    f0: number,
    f1: number,
    delay = 0,
  ): void {
    if (!this.ctx || !this.master) return
    const buf = this.ensureNoise()
    if (!buf) return
    const t0 = this.t + delay
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(Math.max(20, f0), t0)
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t0 + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    src.connect(filter)
    filter.connect(g)
    g.connect(this.master)
    src.start(t0)
    src.stop(t0 + dur + 0.05)
  }

  laser(): void {
    this.tone('square', 880, 160, 0.1, 0.09)
  }

  enemyShot(): void {
    this.tone('sawtooth', 300, 130, 0.09, 0.04)
  }

  explosion(big = false): void {
    if (big) {
      this.noiseBurst(0.7, 0.5, 900, 50)
      this.tone('sine', 150, 35, 0.55, 0.4)
    } else {
      this.noiseBurst(0.3, 0.26, 750, 70)
      this.tone('sine', 120, 45, 0.28, 0.2)
    }
  }

  hit(): void {
    this.noiseBurst(0.25, 0.3, 1400, 180)
    this.tone('sawtooth', 240, 55, 0.28, 0.2)
  }

  shieldBreak(): void {
    this.tone('triangle', 700, 180, 0.3, 0.2)
    this.noiseBurst(0.2, 0.18, 1800, 300)
  }

  powerup(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((f, i) => this.tone('square', f, f, 0.09, 0.11, i * 0.065))
  }

  bomb(): void {
    this.tone('sine', 70, 28, 0.6, 0.5)
    this.noiseBurst(0.55, 0.34, 2200, 90)
  }

  waveStart(): void {
    this.tone('square', 392, 392, 0.12, 0.11)
    this.tone('square', 523.25, 523.25, 0.16, 0.11, 0.14)
  }

  bossAlarm(): void {
    for (let i = 0; i < 4; i++) {
      this.tone('square', i % 2 === 0 ? 233 : 311, i % 2 === 0 ? 233 : 311, 0.18, 0.13, i * 0.24)
    }
  }

  gameOver(): void {
    const notes = [440, 349.23, 293.66, 220]
    notes.forEach((f, i) => this.tone('triangle', f, f * 0.92, 0.32, 0.15, i * 0.3))
  }

  record(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
    notes.forEach((f, i) => this.tone('triangle', f, f, 0.14, 0.13, i * 0.1))
  }
}
