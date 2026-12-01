// NÉON VOID — moteur de jeu Canvas 2D (shoot'em up spatial futuriste)
import { SoundEngine } from './audio'
import type { EngineCallbacks, HudState, WeaponLevel } from './types'

type Phase = 'idle' | 'playing' | 'paused' | 'dying' | 'over'
type EnemyKind = 'drone' | 'chaser' | 'tank' | 'boss'
type PowerKind = 'weapon' | 'shield' | 'rapid' | 'life' | 'bomb'

const CLR = {
  cyan: '#00F0FF',
  magenta: '#FF2FD6',
  orange: '#FF7A1A',
  yellow: '#FFE14D',
  boss: '#FF3B6B',
  lime: '#A6FF3D',
  gold: '#FFD60A',
  pink: '#FF5CA8',
  white: '#FFFFFF',
}

interface Bullet {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  color: string
}

interface Enemy {
  kind: EnemyKind
  x: number
  y: number
  vx: number
  vy: number
  r: number
  hp: number
  maxHp: number
  points: number
  t: number
  fireT: number
  flash: number
  baseX: number
  amp: number
  freq: number
  angle: number
  bossIdx: number
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
  drag: number
}

interface FloatText {
  x: number
  y: number
  life: number
  max: number
  text: string
  color: string
  size: number
}

interface PowerUp {
  x: number
  y: number
  vy: number
  t: number
  kind: PowerKind
}

interface Star {
  x: number
  y: number
  layer: number
}

interface Nebula {
  x: number
  y: number
  r: number
  color: string
  vx: number
  vy: number
}

const POWER_META: Record<PowerKind, { color: string; label: string; glyph: string }> = {
  weapon: { color: CLR.cyan, label: 'ARME +', glyph: 'W' },
  shield: { color: CLR.lime, label: 'BOUCLIER', glyph: 'S' },
  rapid: { color: CLR.gold, label: 'TIR RAPIDE', glyph: 'R' },
  life: { color: CLR.pink, label: 'VIE +1', glyph: '+' },
  bomb: { color: CLR.orange, label: 'BOMBE +1', glyph: 'B' },
}

const BOSS_NAME = 'NÉMÉSIS'

export class NeonVoidGame {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private cb: EngineCallbacks
  sound: SoundEngine

  W = 420
  H = 720
  phase: Phase = 'idle'

  private raf = 0
  private last = 0
  private time = 0
  private hudT = 0

  // Entrées
  private keys = new Set<string>()
  private dragging = false
  private dragOffX = 0
  private dragOffY = 0
  private trailT = 0

  // Monde
  private stars: Star[] = []
  private nebulae: Nebula[] = []
  private bullets: Bullet[] = []
  private eBullets: Bullet[] = []
  private enemies: Enemy[] = []
  private particles: Particle[] = []
  private floats: FloatText[] = []
  private powerups: PowerUp[] = []
  private gridScroll = 0

  // Joueur
  private px = 210
  private py = 600
  private lives = 3
  private bombs = 2
  private weapon: WeaponLevel = 1
  private shield = false
  private rapidT = 0
  private invT = 0
  private fireT = 0
  private dead = false

  // Progression
  private score = 0
  private wave = 0
  private chain = 0
  private chainT = 0
  bestScore = 0

  // Vagues
  private spawnQueue: EnemyKind[] = []
  private spawnT = 0
  private spawnGap = 0.9
  private breakT = 0
  private waveActive = false
  private ambientT = 0
  private bossRef: Enemy | null = null
  private bossReinforceT = 4.5

  // Effets
  private shake = 0
  private flash = 0
  private bombFx: { x: number; y: number; t: number; max: number } | null = null
  private dieT = 0

  constructor(canvas: HTMLCanvasElement, cb: EngineCallbacks) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D indisponible')
    this.ctx = ctx
    this.cb = cb
    this.sound = new SoundEngine()
    this.bestScore = this.readBest()
    this.resize()
    this.initNebulae()
    this.bindEvents()
    this.last = performance.now()
    this.raf = requestAnimationFrame((n) => this.tick(n))
  }

  // ---------- Initialisation ----------

  private readBest(): number {
    try {
      return Number(localStorage.getItem('neonvoid.best')) || 0
    } catch {
      return 0
    }
  }

  private initNebulae(): void {
    this.nebulae = [
      { x: this.W * 0.3, y: this.H * 0.25, r: 260, color: '0,240,255', vx: 4, vy: 2 },
      { x: this.W * 0.75, y: this.H * 0.55, r: 300, color: '255,47,214', vx: -3, vy: -2 },
      { x: this.W * 0.5, y: this.H * 0.85, r: 240, color: '166,255,61', vx: 2, vy: -3 },
    ]
  }

  private initStars(): void {
    const count = Math.round((this.W * this.H) / 6500)
    this.stars = []
    for (let i = 0; i < count; i++) {
      const r = Math.random()
      const layer = r < 0.5 ? 0 : r < 0.82 ? 1 : 2
      this.stars.push({
        x: Math.random() * this.W,
        y: Math.random() * this.H,
        layer,
      })
    }
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect()
    this.W = Math.max(300, rect.width || 420)
    this.H = Math.max(460, rect.height || 720)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = Math.round(this.W * dpr)
    this.canvas.height = Math.round(this.H * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.initStars()
    this.px = Math.min(Math.max(this.px, 18), this.W - 18)
    this.py = Math.min(Math.max(this.py, 80), this.H - 26)
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    this.canvas.addEventListener('pointermove', this.onPointerMove)
    this.canvas.addEventListener('pointerup', this.onPointerUp)
    this.canvas.addEventListener('pointercancel', this.onPointerUp)
  }

  destroy(): void {
    cancelAnimationFrame(this.raf)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('pointercancel', this.onPointerUp)
  }

  // ---------- Événements ----------

  private onKeyDown = (e: KeyboardEvent): void => {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
    if (typing) return
    const code = e.code
    if (
      code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' ||
      code === 'ArrowRight' || code === 'Space'
    ) {
      e.preventDefault()
    }
    if (code === 'KeyP' || code === 'Escape') {
      this.togglePause()
      return
    }
    if (code === 'Space' || code === 'KeyX') {
      if (this.phase === 'playing') this.useBomb()
      return
    }
    this.keys.add(code)
  }

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code)
  }

  private onVisibility = (): void => {
    if (document.hidden && this.phase === 'playing') this.pause()
  }

  private canvasPos(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return
    this.canvas.setPointerCapture(e.pointerId)
    const p = this.canvasPos(e)
    this.dragging = true
    this.dragOffX = this.px - p.x
    this.dragOffY = this.py - p.y
    e.preventDefault()
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging || this.phase !== 'playing') return
    const p = this.canvasPos(e)
    this.px = Math.min(Math.max(p.x + this.dragOffX, 18), this.W - 18)
    this.py = Math.min(Math.max(p.y + this.dragOffY, 80), this.H - 26)
  }

  private onPointerUp = (e: PointerEvent): void => {
    this.dragging = false
    try {
      this.canvas.releasePointerCapture(e.pointerId)
    } catch {
      /* le pointeur était déjà relâché */
    }
  }

  // ---------- API publique ----------

  start(): void {
    this.score = 0
    this.lives = 3
    this.bombs = 2
    this.wave = 0
    this.chain = 0
    this.chainT = 0
    this.weapon = 1
    this.shield = false
    this.rapidT = 0
    this.invT = 1.5
    this.fireT = 0.3
    this.dead = false
    this.px = this.W / 2
    this.py = this.H - 90
    this.bullets = []
    this.eBullets = []
    this.enemies = []
    this.powerups = []
    this.floats = []
    this.particles = []
    this.spawnQueue = []
    this.waveActive = false
    this.breakT = 0.9
    this.bossRef = null
    this.bombFx = null
    this.shake = 0
    this.flash = 0
    this.phase = 'playing'
    this.cb.onPhaseChange('playing')
    this.emitHud(true)
  }

  pause(): void {
    if (this.phase !== 'playing') return
    this.phase = 'paused'
    this.cb.onPhaseChange('paused')
  }

  resume(): void {
    if (this.phase !== 'paused') return
    this.phase = 'playing'
    this.cb.onPhaseChange('playing')
  }

  togglePause(): void {
    if (this.phase === 'playing') this.pause()
    else if (this.phase === 'paused') this.resume()
  }

  goMenu(): void {
    this.phase = 'idle'
    this.enemies = []
    this.bullets = []
    this.eBullets = []
    this.powerups = []
    this.floats = []
    this.particles = []
    this.dead = false
    this.cb.onPhaseChange('menu')
  }

  // ---------- Boucle principale ----------

  private tick(now: number): void {
    const dt = Math.min((now - this.last) / 1000, 0.05)
    this.last = now
    this.time += dt
    this.updateBackground(dt)
    if (this.phase === 'playing') this.updatePlaying(dt)
    else if (this.phase === 'idle' || this.phase === 'over') this.updateIdle(dt)
    else if (this.phase === 'dying') this.updateDying(dt)
    this.render()
    this.raf = requestAnimationFrame((n) => this.tick(n))
  }

  private updateBackground(dt: number): void {
    const speeds = [20, 50, 105]
    for (const s of this.stars) {
      s.y += speeds[s.layer] * dt
      if (s.y > this.H + 2) {
        s.y = -2
        s.x = Math.random() * this.W
      }
    }
    for (const n of this.nebulae) {
      n.x += n.vx * dt
      n.y += n.vy * dt
      if (n.x < -n.r) n.x = this.W + n.r
      if (n.x > this.W + n.r) n.x = -n.r
      if (n.y < -n.r) n.y = this.H + n.r
      if (n.y > this.H + n.r) n.y = -n.r
    }
    this.gridScroll = (this.gridScroll + 42 * dt) % 48
    this.shake = Math.max(0, this.shake - 40 * dt)
    this.flash = Math.max(0, this.flash - dt * 1.4)
  }

  private updateIdle(dt: number): void {
    this.ambientT -= dt
    if (this.ambientT <= 0 && this.phase === 'idle') {
      this.ambientT = 1.6 + Math.random() * 1.6
      this.enemies.push(
        this.makeEnemy('drone', 40 + Math.random() * (this.W - 80), -30, 40 + Math.random() * 60),
      )
    }
    this.updateEnemies(dt, true)
    this.updateParticles(dt)
    this.updateFloats(dt)
  }

  private updateDying(dt: number): void {
    this.updateEnemies(dt, true)
    this.updateParticles(dt)
    this.updateFloats(dt)
    this.dieT -= dt
    if (this.dieT <= 0) {
      this.phase = 'over'
      const newBest = this.score > this.bestScore
      if (newBest) {
        this.bestScore = this.score
        try {
          localStorage.setItem('neonvoid.best', String(this.bestScore))
        } catch {
          /* stockage indisponible */
        }
        this.sound.record()
      }
      this.sound.gameOver()
      this.cb.onGameOver({
        score: this.score,
        wave: Math.max(1, this.wave),
        best: this.bestScore,
        newBest,
      })
    }
  }

  private updatePlaying(dt: number): void {
    this.updatePlayer(dt)
    this.updateBullets(dt)
    this.updateEnemies(dt, false)
    this.updateEBullets(dt)
    this.updatePowerups(dt)
    this.updateParticles(dt)
    this.updateFloats(dt)
    this.checkCollisions()
    this.updateWave(dt)
    this.bossRef = this.enemies.find((e) => e.kind === 'boss') ?? null

    if (this.rapidT > 0) this.rapidT = Math.max(0, this.rapidT - dt)
    if (this.invT > 0) this.invT = Math.max(0, this.invT - dt)
    if (this.chainT > 0) {
      this.chainT -= dt
      if (this.chainT <= 0) this.chain = 0
    }

    this.hudT -= dt
    if (this.hudT <= 0) this.emitHud()
  }

  // ---------- Joueur ----------

  private updatePlayer(dt: number): void {
    const speed = 430
    let dx = 0
    let dy = 0
    const k = this.keys
    if (k.has('ArrowLeft') || k.has('KeyA')) dx -= 1
    if (k.has('ArrowRight') || k.has('KeyD')) dx += 1
    if (k.has('ArrowUp') || k.has('KeyW')) dy -= 1
    if (k.has('ArrowDown') || k.has('KeyS')) dy += 1
    if (dx !== 0 && dy !== 0) {
      dx *= Math.SQRT1_2
      dy *= Math.SQRT1_2
    }
    this.px = Math.min(Math.max(this.px + dx * speed * dt, 18), this.W - 18)
    this.py = Math.min(Math.max(this.py + dy * speed * dt, 80), this.H - 26)

    // Traînée de réacteur
    this.trailT -= dt
    if (this.trailT <= 0 && !this.dead) {
      this.trailT = 0.022
      this.particles.push({
        x: this.px + (Math.random() * 8 - 4),
        y: this.py + 14,
        vx: 0,
        vy: 90 + Math.random() * 50,
        life: 0.3,
        max: 0.3,
        size: 2.2,
        color: CLR.cyan,
        drag: 0.92,
      })
    }

    // Tir automatique
    this.fireT -= dt
    if (this.fireT <= 0) {
      this.shoot()
      this.fireT = this.rapidT > 0 ? 0.085 : 0.15
    }
  }

  private shoot(): void {
    const bs = 640
    const mk = (ox: number, ang: number): void => {
      this.bullets.push({
        x: this.px + ox,
        y: this.py - 14,
        vx: Math.sin(ang) * bs,
        vy: -Math.cos(ang) * bs,
        r: 3.5,
        color: CLR.cyan,
      })
    }
    if (this.weapon === 1) mk(0, 0)
    else if (this.weapon === 2) {
      mk(-7, 0)
      mk(7, 0)
    } else {
      mk(0, 0)
      mk(-8, -0.17)
      mk(8, 0.17)
    }
    this.sound.laser()
  }

  private useBomb(): void {
    if (this.bombs <= 0 || this.bombFx) return
    this.bombs--
    this.bombFx = { x: this.px, y: this.py, t: 0, max: 0.55 }
    this.shake += 12
    this.sound.bomb()

    // Efface les projectiles ennemis
    for (const b of this.eBullets) {
      this.spawnSparks(b.x, b.y, 2, CLR.magenta, 120)
    }
    this.eBullets = []

    // Dégâts de zone
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      e.hp -= e.kind === 'boss' ? 8 : 6
      e.flash = 0.1
      if (e.hp <= 0) {
        this.enemies.splice(i, 1)
        this.killEnemy(e)
      }
    }
    this.emitHud(true)
  }

  private playerHit(): void {
    if (this.invT > 0 || this.dead) return
    if (this.shield) {
      this.shield = false
      this.invT = 1.1
      this.sound.shieldBreak()
      this.spawnSparks(this.px, this.py, 22, CLR.lime, 240)
      this.addFloat(this.px, this.py - 26, 'BOUCLIER DÉTRUIT', CLR.lime, 12)
      this.emitHud(true)
      return
    }
    this.lives--
    this.chain = 0
    this.chainT = 0
    if (this.weapon > 1) this.weapon = (this.weapon - 1) as WeaponLevel
    this.rapidT = 0
    this.shake += 16
    this.flash = 0.55
    this.sound.hit()
    this.spawnSparks(this.px, this.py, 30, CLR.cyan, 300)
    if (this.lives <= 0) {
      this.dead = true
      this.phase = 'dying'
      this.dieT = 1.4
      this.shake += 24
      this.spawnExplosion(this.px, this.py, CLR.cyan, 60, true)
      this.sound.explosion(true)
    } else {
      this.invT = 2.2
    }
    this.emitHud(true)
  }

  // ---------- Projectiles ----------

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i]
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (b.y < -20 || b.x < -20 || b.x > this.W + 20) this.bullets.splice(i, 1)
    }
  }

  private updateEBullets(dt: number): void {
    for (let i = this.eBullets.length - 1; i >= 0; i--) {
      const b = this.eBullets[i]
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (b.y > this.H + 20 || b.y < -20 || b.x < -20 || b.x > this.W + 20) {
        this.eBullets.splice(i, 1)
      }
    }
  }

  private spawnEBullet(x: number, y: number, angle: number, speed: number): void {
    this.eBullets.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 4.5,
      color: CLR.magenta,
    })
  }

  private aimAtPlayer(x: number, y: number): number {
    return Math.atan2(this.py - y, this.px - x)
  }

  // ---------- Ennemis ----------

  private makeEnemy(kind: EnemyKind, x: number, y: number, vy: number, bossIdx = 0): Enemy {
    const wave = this.wave
    if (kind === 'drone') {
      return {
        kind, x, y, vx: 0, vy,
        r: 13, hp: 1, maxHp: 1, points: 100,
        t: Math.random() * 10, fireT: 2.5 + Math.random() * 2, flash: 0,
        baseX: x, amp: 35 + Math.random() * 45, freq: 1.4 + Math.random() * 1.4,
        angle: 0, bossIdx: 0,
      }
    }
    if (kind === 'chaser') {
      return {
        kind, x, y, vx: 0, vy: 120,
        r: 12, hp: 1, maxHp: 1, points: 150,
        t: 0, fireT: 0, flash: 0,
        baseX: x, amp: 0, freq: 0, angle: Math.PI / 2, bossIdx: 0,
      }
    }
    if (kind === 'tank') {
      const hp = 4 + Math.floor(wave / 2.5)
      return {
        kind, x, y, vx: 0, vy,
        r: 21, hp, maxHp: hp, points: 300,
        t: 0, fireT: 1.4, flash: 0,
        baseX: x, amp: 26, freq: 0.8, angle: 0, bossIdx: 0,
      }
    }
    const hp = 26 + bossIdx * 14
    return {
      kind: 'boss', x, y, vx: 0, vy: 60,
      r: 48, hp, maxHp: hp, points: 2500 + (bossIdx - 1) * 500,
      t: 0, fireT: 1.6, flash: 0,
      baseX: x, amp: 0, freq: 0, angle: 0, bossIdx,
    }
  }

  private updateEnemies(dt: number, ambient: boolean): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      e.t += dt
      if (e.flash > 0) e.flash -= dt

      if (e.kind === 'drone') {
        e.y += e.vy * dt
        e.x = e.baseX + Math.sin(e.t * e.freq) * e.amp
        e.angle = Math.sin(e.t * e.freq) * 0.4
        if (!ambient && this.wave >= 4 && e.y < this.H * 0.65) {
          e.fireT -= dt
          if (e.fireT <= 0) {
            e.fireT = 3 + Math.random() * 2
            this.spawnEBullet(e.x, e.y + 12, Math.PI / 2, 200 + this.wave * 4)
            this.sound.enemyShot()
          }
        }
      } else if (e.kind === 'chaser') {
        const spd = Math.min(150 + this.wave * 8, 290)
        const dx = this.px - e.x
        const dy = this.py - e.y
        const d = Math.hypot(dx, dy) || 1
        e.vx += ((dx / d) * spd - e.vx) * 2.6 * dt
        e.vy += ((dy / d) * spd - e.vy) * 2.6 * dt
        e.x += e.vx * dt
        e.y += e.vy * dt
        e.angle = Math.atan2(e.vy, e.vx)
      } else if (e.kind === 'tank') {
        e.y += e.vy * dt
        e.x = e.baseX + Math.sin(e.t * e.freq) * e.amp
        if (!ambient && e.y < this.H * 0.7) {
          e.fireT -= dt
          if (e.fireT <= 0) {
            e.fireT = Math.max(1.6, 2.6 - this.wave * 0.05)
            this.spawnEBullet(e.x, e.y + 16, this.aimAtPlayer(e.x, e.y), 230 + this.wave * 4)
            if (this.wave >= 9) {
              this.spawnEBullet(e.x, e.y + 16, this.aimAtPlayer(e.x, e.y) - 0.28, 210 + this.wave * 4)
              this.spawnEBullet(e.x, e.y + 16, this.aimAtPlayer(e.x, e.y) + 0.28, 210 + this.wave * 4)
            }
            this.sound.enemyShot()
          }
        }
      } else {
        this.updateBoss(e, dt)
      }

      if (e.y > this.H + 60 || e.x < -80 || e.x > this.W + 80) {
        this.enemies.splice(i, 1)
      }
    }
  }

  private updateBoss(e: Enemy, dt: number): void {
    // Entrée en scène puis va-et-vient
    if (e.y < 130) {
      e.y += e.vy * dt
    } else {
      e.x = this.W / 2 + Math.sin(e.t * 0.55) * (this.W * 0.26)
      e.y = 130 + Math.sin(e.t * 0.85) * 20
    }
    if (e.y < 120) return

    this.bossReinforceT -= dt
    if (this.bossReinforceT <= 0 && this.enemies.length < 9) {
      this.bossReinforceT = 4.5
      this.enemies.push(this.makeEnemy('drone', e.x - 70, e.y + 10, 90))
      this.enemies.push(this.makeEnemy('drone', e.x + 70, e.y + 10, 90))
    }

    e.fireT -= dt
    if (e.fireT <= 0) {
      const ratio = e.hp / e.maxHp
      if (ratio < 0.55 && Math.random() < 0.4) {
        // Anneau radial
        const n = 16
        const off = Math.random() * Math.PI
        for (let k = 0; k < n; k++) {
          this.spawnEBullet(e.x, e.y + 10, off + (k * Math.PI * 2) / n, 180 + e.bossIdx * 15)
        }
        e.fireT = 2.6
      } else {
        // Éventail visé
        const base = this.aimAtPlayer(e.x, e.y + 20)
        for (let k = -2; k <= 2; k++) {
          this.spawnEBullet(e.x, e.y + 22, base + k * 0.16, 250 + e.bossIdx * 18)
        }
        e.fireT = 1.7
      }
      this.sound.enemyShot()
    }
  }

  // ---------- Vagues ----------

  private updateWave(dt: number): void {
    if (!this.waveActive) {
      this.breakT -= dt
      if (this.breakT <= 0) this.startWave(this.wave + 1)
      return
    }
    if (this.spawnQueue.length > 0) {
      this.spawnT -= dt
      if (this.spawnT <= 0) {
        const kind = this.spawnQueue.shift()
        if (kind) {
          this.enemies.push(this.makeEnemy(kind, 40 + Math.random() * (this.W - 80), -30, this.baseSpeed()))
        }
        this.spawnT = this.spawnGap * (0.7 + Math.random() * 0.6)
      }
    } else if (this.enemies.length === 0) {
      this.waveActive = false
      this.breakT = 1.7
    }
  }

  private baseSpeed(): number {
    return Math.min(90 + this.wave * 7, 230)
  }

  private startWave(n: number): void {
    this.wave = n
    this.waveActive = true
    this.spawnT = 0.5

    if (n % 5 === 0) {
      const bossIdx = Math.floor(n / 5)
      this.spawnGap = 0
      this.spawnQueue = []
      this.enemies.push(this.makeEnemy('boss', this.W / 2, -70, 60, bossIdx))
      this.cb.onBanner('BOSS — ' + BOSS_NAME, 'Croiseur lourd détecté · vague ' + n)
      this.sound.bossAlarm()
    } else {
      const count = Math.min(6 + n * 2, 36)
      this.spawnGap = Math.max(0.34, 0.95 - n * 0.045)
      for (let i = 0; i < count; i++) {
        const r = Math.random()
        if (n === 1) this.spawnQueue.push('drone')
        else if (n === 2) this.spawnQueue.push(r < 0.7 ? 'drone' : 'chaser')
        else if (r < 0.5) this.spawnQueue.push('drone')
        else if (r < 0.78) this.spawnQueue.push('chaser')
        else this.spawnQueue.push('tank')
      }
      this.cb.onBanner('VAGUE ' + n, n === 1 ? 'Tir automatique activé — esquive !' : '')
      this.sound.waveStart()
    }
    this.emitHud(true)
  }

  // ---------- Collisions ----------

  private checkCollisions(): void {
    // Projectiles joueur → ennemis
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i]
      let hit = false
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j]
        const dx = e.x - b.x
        const dy = e.y - b.y
        if (dx * dx + dy * dy < (e.r + b.r) * (e.r + b.r)) {
          hit = true
          e.hp -= 1
          e.flash = 0.08
          this.spawnSparks(b.x, b.y - 4, 3, e.kind === 'boss' ? CLR.boss : CLR.cyan, 160)
          if (e.hp <= 0) {
            this.enemies.splice(j, 1)
            this.killEnemy(e)
          }
          break
        }
      }
      if (hit) this.bullets.splice(i, 1)
    }

    const vulnerable = !this.dead && this.invT <= 0
    if (vulnerable) {
      // Projectiles ennemis → joueur
      for (let i = this.eBullets.length - 1; i >= 0; i--) {
        const b = this.eBullets[i]
        const dx = this.px - b.x
        const dy = this.py - b.y
        if (dx * dx + dy * dy < (13 + b.r) * (13 + b.r)) {
          this.eBullets.splice(i, 1)
          this.playerHit()
          break
        }
      }
      // Ennemis → joueur (collision physique)
      {
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j]
          const dx = this.px - e.x
          const dy = this.py - e.y
          const rr = e.kind === 'boss' ? e.r + 6 : e.r + 10
          if (dx * dx + dy * dy < rr * rr) {
            if (e.kind !== 'boss') {
              e.hp -= 4
              e.flash = 0.1
              if (e.hp <= 0) {
                this.enemies.splice(j, 1)
                this.killEnemy(e)
              }
            }
            this.playerHit()
            break
          }
        }
      }
    }

    // Bonus → joueur
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i]
      const dx = this.px - p.x
      const dy = this.py - p.y
      if (dx * dx + dy * dy < 26 * 26) {
        this.powerups.splice(i, 1)
        this.applyPower(p.kind)
      }
    }
  }

  // ---------- Récompenses ----------

  private killEnemy(e: Enemy): void {
    const big = e.kind === 'boss' || e.kind === 'tank'
    this.spawnExplosion(e.x, e.y, e.kind === 'drone' ? CLR.magenta : e.kind === 'chaser' ? CLR.orange : e.kind === 'tank' ? CLR.yellow : CLR.boss, big ? 30 : 16, big)
    this.sound.explosion(big)
    this.shake += e.kind === 'boss' ? 22 : e.kind === 'tank' ? 7 : 3

    this.chain++
    this.chainT = 2.2
    const mult = this.multiplier()
    const pts = e.points * mult
    this.score += pts
    this.addFloat(e.x, e.y, '+' + pts, mult > 1 ? CLR.gold : CLR.white, mult > 1 ? 15 : 13)

    // Butin
    if (e.kind === 'boss') {
      this.bombs = Math.min(4, this.bombs + 1)
      this.spawnPower(e.x - 40, e.y, 'weapon')
      this.spawnPower(e.x + 40, e.y, Math.random() < 0.5 ? 'life' : 'bomb')
      this.addFloat(this.W / 2, e.y + 40, 'CIBLE DÉTRUITE', CLR.boss, 16)
    } else {
      const chance = e.kind === 'tank' ? 0.3 : e.kind === 'chaser' ? 0.12 : 0.1
      if (Math.random() < chance) this.spawnPower(e.x, e.y, this.rollPower())
    }
    this.emitHud(true)
  }

  private multiplier(): number {
    return Math.min(5, 1 + Math.floor(this.chain / 4))
  }

  private rollPower(): PowerKind {
    const r = Math.random()
    if (r < 0.3) return 'weapon'
    if (r < 0.52) return 'rapid'
    if (r < 0.72) return 'shield'
    if (r < 0.88) return 'bomb'
    return 'life'
  }

  private spawnPower(x: number, y: number, kind: PowerKind): void {
    this.powerups.push({
      x: Math.min(Math.max(x, 24), this.W - 24),
      y,
      vy: 75,
      t: 0,
      kind,
    })
  }

  private applyPower(kind: PowerKind): void {
    this.sound.powerup()
    const meta = POWER_META[kind]
    if (kind === 'weapon') {
      if (this.weapon < 3) {
        this.weapon = (this.weapon + 1) as WeaponLevel
      } else {
        this.score += 500
        this.addFloat(this.px, this.py - 26, '+500', CLR.gold, 14)
      }
    } else if (kind === 'shield') {
      this.shield = true
    } else if (kind === 'rapid') {
      this.rapidT = 8
    } else if (kind === 'life') {
      this.lives = Math.min(5, this.lives + 1)
    } else {
      this.bombs = Math.min(4, this.bombs + 1)
    }
    this.addFloat(this.px, this.py - 44, meta.label, meta.color, 13)
    this.emitHud(true)
  }

  // ---------- Particules & textes ----------

  private spawnSparks(x: number, y: number, n: number, color: string, spd: number): void {
    if (this.particles.length > 420) return
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const v = spd * (0.4 + Math.random() * 0.8)
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.25 + Math.random() * 0.3,
        max: 0.55,
        size: 1.5 + Math.random() * 2,
        color,
        drag: 0.9,
      })
    }
  }

  private spawnExplosion(x: number, y: number, color: string, n: number, big: boolean): void {
    if (this.particles.length > 460) return
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const v = (big ? 320 : 180) * (0.3 + Math.random() * 1)
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.4 + Math.random() * (big ? 0.6 : 0.35),
        max: big ? 1 : 0.75,
        size: (big ? 3 : 2) + Math.random() * (big ? 4 : 2.5),
        color: Math.random() < 0.25 ? CLR.white : color,
        drag: 0.88,
      })
    }
    this.particles.push({
      x, y, vx: 0, vy: 0,
      life: big ? 0.5 : 0.3, max: big ? 0.5 : 0.3,
      size: big ? 46 : 22, color, drag: 1,
    })
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.life -= dt
      if (p.life <= 0) {
        this.particles.splice(i, 1)
        continue
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= p.drag
      p.vy *= p.drag
    }
  }

  private addFloat(x: number, y: number, text: string, color: string, size: number): void {
    this.floats.push({ x, y, life: 0.9, max: 0.9, text, color, size })
  }

  private updateFloats(dt: number): void {
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i]
      f.life -= dt
      f.y -= 34 * dt
      if (f.life <= 0) this.floats.splice(i, 1)
    }
  }

  private updatePowerups(dt: number): void {
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i]
      p.t += dt
      p.y += p.vy * dt
      p.x += Math.sin(p.t * 2.2) * 12 * dt
      if (p.y > this.H + 30) this.powerups.splice(i, 1)
    }
  }

  // ---------- HUD ----------

  private emitHud(force = false): void {
    if (!force && this.hudT > 0) return
    this.hudT = 0.1
    const boss = this.bossRef
    const hud: HudState = {
      score: this.score,
      lives: this.lives,
      bombs: this.bombs,
      wave: this.wave,
      multiplier: this.multiplier(),
      comboChain: this.chain,
      weapon: this.weapon,
      shield: this.shield,
      rapid: Math.ceil(this.rapidT),
      bossRatio: boss ? Math.max(0, boss.hp / boss.maxHp) : null,
    }
    this.cb.onHud(hud)
  }

  // ---------- Rendu ----------

  private render(): void {
    const ctx = this.ctx
    const W = this.W
    const H = this.H

    // Fond
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#030608')
    bg.addColorStop(0.5, '#05101a')
    bg.addColorStop(1, '#070a14')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    ctx.save()

    // Nébuleuses
    ctx.globalCompositeOperation = 'lighter'
    for (const n of this.nebulae) {
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r)
      g.addColorStop(0, `rgba(${n.color},0.07)`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2)
    }
    ctx.globalCompositeOperation = 'source-over'

    // Tremblement d'écran
    if (this.shake > 0) {
      ctx.translate((Math.random() * 2 - 1) * this.shake * 0.5, (Math.random() * 2 - 1) * this.shake * 0.5)
    }

    // Grille défilante
    ctx.strokeStyle = 'rgba(0,240,255,0.045)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = 0; x <= W; x += 48) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, H)
    }
    for (let y = this.gridScroll - 48; y <= H; y += 48) {
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
    }
    ctx.stroke()

    // Étoiles
    const starCfg: Array<[number, string, string]> = [
      [1, 0.32, 'rgba(190,225,255,0.55)'],
      [1.5, 0.55, 'rgba(210,235,255,0.75)'],
      [2.2, 0.85, 'rgba(255,255,255,0.9)'],
    ]
    for (const s of this.stars) {
      const cfg = starCfg[s.layer]
      ctx.fillStyle = cfg[2]
      ctx.globalAlpha = cfg[1]
      ctx.fillRect(s.x, s.y, cfg[0], cfg[0] + (s.layer === 2 ? 4 : 1))
    }
    ctx.globalAlpha = 1

    // Bonus
    for (const p of this.powerups) this.drawPowerup(p)

    // Projectiles ennemis
    ctx.shadowColor = CLR.magenta
    ctx.shadowBlur = 10
    for (const b of this.eBullets) {
      ctx.fillStyle = CLR.magenta
      ctx.beginPath()
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.beginPath()
      ctx.arc(b.x, b.y, b.r * 0.42, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.shadowBlur = 0

    // Ennemis
    for (const e of this.enemies) this.drawEnemy(e)

    // Projectiles joueur
    ctx.shadowColor = CLR.cyan
    ctx.shadowBlur = 12
    ctx.fillStyle = CLR.cyan
    for (const b of this.bullets) {
      ctx.fillRect(b.x - 1.6, b.y - 8, 3.2, 14)
      ctx.fillStyle = 'rgba(255,255,255,0.9)'
      ctx.fillRect(b.x - 0.7, b.y - 6, 1.4, 7)
      ctx.fillStyle = CLR.cyan
    }
    ctx.shadowBlur = 0

    // Joueur
    if (!this.dead && (this.phase === 'playing' || this.phase === 'paused')) this.drawPlayer()

    // Particules
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.max)
      ctx.globalAlpha = a
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1

    // Onde de choc
    if (this.bombFx) {
      const fx = this.bombFx
      const prog = fx.t / fx.max
      const r = prog * Math.max(W, H) * 0.85
      ctx.strokeStyle = `rgba(0,240,255,${0.75 * (1 - prog)})`
      ctx.lineWidth = 5 * (1 - prog) + 1
      ctx.beginPath()
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - prog)})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(fx.x, fx.y, r * 0.82, 0, Math.PI * 2)
      ctx.stroke()
    }

    // Textes flottants
    ctx.textAlign = 'center'
    for (const f of this.floats) {
      const a = Math.max(0, f.life / f.max)
      ctx.globalAlpha = a
      ctx.font = `bold ${f.size}px ui-monospace, 'Cascadia Mono', monospace`
      ctx.fillStyle = f.color
      ctx.shadowColor = f.color
      ctx.shadowBlur = 8
      ctx.fillText(f.text, f.x, f.y)
      ctx.shadowBlur = 0
    }
    ctx.globalAlpha = 1

    ctx.restore()

    // Flash de dégâts
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,60,80,${this.flash * 0.32})`
      ctx.fillRect(0, 0, W, H)
    }

    // Vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.75)
    vg.addColorStop(0, 'rgba(0,0,0,0)')
    vg.addColorStop(1, 'rgba(0,0,0,0.42)')
    ctx.fillStyle = vg
    ctx.fillRect(0, 0, W, H)
  }

  private drawPlayer(): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(this.px, this.py)

    // Clignotement pendant l'invulnérabilité
    if (this.invT > 0 && Math.sin(this.time * 28) > 0) ctx.globalAlpha = 0.3

    // Flammes du réacteur
    const fl = 9 + Math.sin(this.time * 42) * 4
    const fg = ctx.createLinearGradient(0, 12, 0, 14 + fl)
    fg.addColorStop(0, 'rgba(0,240,255,0.9)')
    fg.addColorStop(1, 'rgba(0,240,255,0)')
    ctx.fillStyle = fg
    ctx.beginPath()
    ctx.moveTo(-4, 12)
    ctx.lineTo(4, 12)
    ctx.lineTo(0, 14 + fl)
    ctx.closePath()
    ctx.fill()

    // Coque
    ctx.shadowColor = CLR.cyan
    ctx.shadowBlur = 14
    ctx.beginPath()
    ctx.moveTo(0, -17)
    ctx.lineTo(12, 10)
    ctx.lineTo(0, 4)
    ctx.lineTo(-12, 10)
    ctx.closePath()
    ctx.fillStyle = 'rgba(0,240,255,0.16)'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = CLR.cyan
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.fillStyle = '#EAFDFF'
    ctx.beginPath()
    ctx.arc(0, -5, 2.4, 0, Math.PI * 2)
    ctx.fill()

    // Bouclier
    if (this.shield) {
      ctx.strokeStyle = `rgba(166,255,61,${0.5 + Math.sin(this.time * 6) * 0.25})`
      ctx.lineWidth = 2
      ctx.shadowColor = CLR.lime
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.arc(0, -2, 22, 0, Math.PI * 2)
      ctx.stroke()
      ctx.shadowBlur = 0
    }
    ctx.restore()
  }

  private drawEnemy(e: Enemy): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(e.x, e.y)

    const color = e.kind === 'drone' ? CLR.magenta : e.kind === 'chaser' ? CLR.orange : e.kind === 'tank' ? CLR.yellow : CLR.boss
    const stroke = e.flash > 0 ? '#FFFFFF' : color
    ctx.shadowColor = color
    ctx.shadowBlur = 12
    ctx.strokeStyle = stroke
    ctx.fillStyle = e.flash > 0 ? 'rgba(255,255,255,0.45)' : this.hexFill(color)
    ctx.lineWidth = 2

    if (e.kind === 'drone') {
      ctx.rotate(e.angle)
      ctx.beginPath()
      ctx.moveTo(0, -13)
      ctx.lineTo(9, 0)
      ctx.lineTo(0, 13)
      ctx.lineTo(-9, 0)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.shadowBlur = 0
      ctx.fillStyle = '#FFD9F6'
      ctx.beginPath()
      ctx.arc(0, 0, 3, 0, Math.PI * 2)
      ctx.fill()
    } else if (e.kind === 'chaser') {
      ctx.rotate(e.angle)
      ctx.beginPath()
      ctx.moveTo(13, 0)
      ctx.lineTo(-9, 8)
      ctx.lineTo(-4, 0)
      ctx.lineTo(-9, -8)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    } else if (e.kind === 'tank') {
      ctx.beginPath()
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6
        const x = Math.cos(a) * 20
        const y = Math.sin(a) * 20
        if (k === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.shadowBlur = 0
      // Barre de vie du tank
      const w = 30
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(-w / 2, -30, w, 4)
      ctx.fillStyle = CLR.yellow
      ctx.fillRect(-w / 2, -30, (w * e.hp) / e.maxHp, 4)
    } else {
      // Boss
      ctx.beginPath()
      ctx.moveTo(0, -34)
      ctx.lineTo(30, -12)
      ctx.lineTo(58, 6)
      ctx.lineTo(34, 26)
      ctx.lineTo(0, 18)
      ctx.lineTo(-34, 26)
      ctx.lineTo(-58, 6)
      ctx.lineTo(-30, -12)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, -20)
      ctx.lineTo(14, 4)
      ctx.lineTo(0, 12)
      ctx.lineTo(-14, 4)
      ctx.closePath()
      ctx.strokeStyle = '#FFD1DC'
      ctx.stroke()
      ctx.shadowBlur = 0
      ctx.fillStyle = `rgba(255,59,107,${0.5 + Math.sin(this.time * 5) * 0.3})`
      ctx.beginPath()
      ctx.arc(0, 0, 7, 0, Math.PI * 2)
      ctx.fill()
      // Barre de vie
      const w = 96
      ctx.fillStyle = 'rgba(0,0,0,0.6)'
      ctx.fillRect(-w / 2, -46, w, 6)
      ctx.fillStyle = CLR.boss
      ctx.fillRect(-w / 2, -46, (w * Math.max(0, e.hp)) / e.maxHp, 6)
    }
    ctx.restore()
  }

  private hexFill(hex: string): string {
    const r = parseInt(hex.slice(1, 3), 16)
    const g = parseInt(hex.slice(3, 5), 16)
    const b = parseInt(hex.slice(5, 7), 16)
    return `rgba(${r},${g},${b},0.16)`
  }

  private drawPowerup(p: PowerUp): void {
    const ctx = this.ctx
    const meta = POWER_META[p.kind]
    const pulse = 1 + Math.sin(p.t * 5) * 0.08
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(Math.sin(p.t * 1.8) * 0.18)
    ctx.scale(pulse, pulse)
    ctx.shadowColor = meta.color
    ctx.shadowBlur = 14
    ctx.strokeStyle = meta.color
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(-11, -11, 22, 22, 5)
    ctx.fill()
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.fillStyle = meta.color
    ctx.font = 'bold 12px ui-monospace, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(meta.glyph, 0, 1)
    ctx.restore()
  }
}
