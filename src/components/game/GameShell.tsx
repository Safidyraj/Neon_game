'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Bomb,
  Crosshair,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Send,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NeonVoidGame } from '@/lib/game/engine'
import { SoundEngine } from '@/lib/game/audio'
import { EMPTY_HUD } from '@/lib/game/types'
import type { GameOverData, HudState, PublicPhase } from '@/lib/game/types'

interface ScoreRow {
  id: string
  name: string
  score: number
  wave: number
  createdAt: string
}

type UiPhase = PublicPhase | 'over'

export default function GameShell() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const gameRef = useRef<NeonVoidGame | null>(null)
  const soundRef = useRef<SoundEngine | null>(null)

  const [phase, setPhase] = useState<UiPhase>('menu')
  const [hud, setHud] = useState<HudState>(EMPTY_HUD)
  const [banner, setBanner] = useState<{ title: string; sub: string; k: number } | null>(null)
  const [over, setOver] = useState<GameOverData | null>(null)
  const [scores, setScores] = useState<ScoreRow[]>([])
  const [playerName, setPlayerName] = useState('')
  const [submitState, setSubmitState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle')
  const [rank, setRank] = useState<number | null>(null)
  const [muted, setMuted] = useState(false)
  const [touch, setTouch] = useState(false)

  // --- Initialisation du moteur ---
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const sound = new SoundEngine()
    soundRef.current = sound

    const game = new NeonVoidGame(canvas, {
      onHud: (h) => setHud(h),
      onBanner: (title, sub) => setBanner({ title, sub, k: Date.now() }),
      onGameOver: (data) => {
        setOver(data)
        setPhase('over')
      },
      onPhaseChange: (p) => setPhase(p),
    })
    gameRef.current = game

    const ro = new ResizeObserver(() => game.resize())
    ro.observe(canvas)

    setTouch(window.matchMedia('(pointer: coarse)').matches)
    try {
      const saved = localStorage.getItem('neonvoid.name')
      if (saved) setPlayerName(saved)
    } catch {
      /* stockage indisponible */
    }

    return () => {
      ro.disconnect()
      game.destroy()
    }
  }, [])

  // --- Bannière : disparition automatique ---
  useEffect(() => {
    if (!banner) return
    const id = setTimeout(() => setBanner(null), 2100)
    return () => clearTimeout(id)
  }, [banner])

  // --- Chargement du tableau des scores ---
  const loadScores = useCallback(async () => {
    try {
      const res = await fetch('/api/scores')
      if (!res.ok) return
      const json: { scores?: ScoreRow[] } = await res.json()
      setScores(json.scores ?? [])
    } catch {
      /* hors ligne : on ignore */
    }
  }, [])

  useEffect(() => {
    void loadScores()
  }, [loadScores])

  // --- Raccourci son (M) ---
  const toggleMute = useCallback(() => {
    const s = soundRef.current
    if (!s) return
    s.setMuted(!s.muted)
    setMuted(s.muted)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.code === 'KeyM') toggleMute()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleMute])

  // --- Actions ---
  const startGame = useCallback(() => {
    soundRef.current?.resume()
    setOver(null)
    setSubmitState('idle')
    setRank(null)
    gameRef.current?.start()
    document.activeElement?.blur()
  }, [])

  const resumeGame = useCallback(() => {
    gameRef.current?.resume()
    document.activeElement?.blur()
  }, [])

  const backToMenu = useCallback(() => {
    gameRef.current?.goMenu()
    setOver(null)
    void loadScores()
  }, [loadScores])

  const submitScore = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      if (!over || submitState === 'sending' || submitState === 'ok') return
      const name = playerName.trim().toUpperCase()
      if (!name) return
      setSubmitState('sending')
      try {
        localStorage.setItem('neonvoid.name', name)
      } catch {
        /* stockage indisponible */
      }
      try {
        const res = await fetch('/api/scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, score: over.score, wave: over.wave }),
        })
        if (!res.ok) throw new Error('Erreur serveur')
        const json: { rank: number; scores: ScoreRow[] } = await res.json()
        setRank(json.rank)
        setScores(json.scores)
        setSubmitState('ok')
      } catch {
        setSubmitState('error')
      }
    },
    [over, playerName, submitState],
  )

  const best = Math.max(over?.best ?? 0, gameRef.current?.bestScore ?? 0)
  const playing = phase === 'playing' || phase === 'paused'

  return (
    <main className="relative flex h-[100dvh] w-full select-none flex-col items-center justify-center overflow-hidden bg-[#030609] text-cyan-50">
      {/* Halo d'ambiance */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background:
            'radial-gradient(60% 50% at 50% 0%, rgba(0,240,255,0.07), transparent 70%), radial-gradient(55% 45% at 50% 100%, rgba(255,47,214,0.06), transparent 70%)',
        }}
      />

      {/* Cadre de jeu */}
      <div className="relative h-full w-full max-w-[600px] overflow-hidden border-x border-cyan-400/20 shadow-[0_0_90px_rgba(0,240,255,0.10)]">
        <canvas ref={canvasRef} className="absolute inset-0 z-0 h-full w-full touch-none" />

        {/* Scanlines rétro */}
        <div aria-hidden className="scanlines pointer-events-none absolute inset-0 z-10" />

        {/* Coins néon décoratifs */}
        <Corner className="left-2 top-2 border-l-2 border-t-2" />
        <Corner className="right-2 top-2 border-r-2 border-t-2" />
        <Corner className="bottom-2 left-2 border-b-2 border-l-2" />
        <Corner className="bottom-2 right-2 border-b-2 border-r-2" />

        {/* ---------------- HUD ---------------- */}
        {playing ? (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2 p-3 pt-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-display text-[10px] tracking-[0.3em] text-cyan-100/60">
                  SCORE
                </div>
                <div className="neon-cyan font-mono text-2xl font-bold leading-none text-cyan-300">
                  {hud.score.toLocaleString('fr-FR')}
                </div>
                {hud.multiplier > 1 ? (
                  <span className="mt-1 inline-block rounded-full border border-yellow-400/50 bg-yellow-400/10 px-2 py-0.5 font-mono text-xs font-bold text-yellow-300">
                    ×{hud.multiplier} COMBO
                  </span>
                ) : null}
              </div>

              <div className="text-center">
                <div className="font-display text-[10px] tracking-[0.3em] text-cyan-100/60">
                  VAGUE
                </div>
                <div className="font-mono text-xl font-bold text-fuchsia-300">
                  {hud.wave > 0 ? hud.wave : '—'}
                </div>
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={muted ? 'Activer le son' : 'Couper le son'}
                  onClick={toggleMute}
                  className="rounded-md border border-cyan-400/30 bg-black/40 p-2 text-cyan-300 transition hover:bg-cyan-400/10"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  aria-label={phase === 'paused' ? 'Reprendre la partie' : 'Mettre en pause'}
                  onClick={() => {
                    if (phase === 'paused') resumeGame()
                    else gameRef.current?.pause()
                    document.activeElement?.blur()
                  }}
                  className="rounded-md border border-cyan-400/30 bg-black/40 p-2 text-cyan-300 transition hover:bg-cyan-400/10"
                >
                  {phase === 'paused' ? (
                    <Play className="h-4 w-4" />
                  ) : (
                    <Pause className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Puces d'état */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Chip color="cyan" icon={<Heart className="h-3.5 w-3.5 fill-pink-500 text-pink-400" />}>
                ×{hud.lives}
              </Chip>
              <Chip color="cyan" icon={<Crosshair className="h-3.5 w-3.5 text-cyan-300" />}>
                TIR ×{hud.weapon}
              </Chip>
              <Chip color="orange" icon={<Bomb className="h-3.5 w-3.5 text-orange-300" />}>
                ×{hud.bombs}
              </Chip>
              {hud.shield ? (
                <Chip color="lime" icon={<Shield className="h-3.5 w-3.5 text-lime-300" />}>
                  BOUCLIER
                </Chip>
              ) : null}
              {hud.rapid > 0 ? (
                <Chip color="gold" icon={<Zap className="h-3.5 w-3.5 text-yellow-300" />}>
                  RAPIDE {hud.rapid}s
                </Chip>
              ) : null}
            </div>

            {/* Barre de vie du boss */}
            {hud.bossRatio !== null ? (
              <div className="mx-auto w-full max-w-xs">
                <div className="mb-1 flex justify-between font-display text-[10px] tracking-[0.2em] text-rose-300">
                  <span>BOSS · NÉMÉSIS</span>
                  <span>{Math.round(hud.bossRatio * 100)}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full border border-rose-400/40 bg-black/60">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-600 to-pink-400 transition-[width] duration-150"
                    style={{ width: `${hud.bossRatio * 100}%` }}
                  />
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ---------------- Bannière de vague ---------------- */}
        {banner && playing ? (
          <div
            key={banner.k}
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-1/3 z-20 flex -translate-y-1/2 flex-col items-center"
          >
            <div className="banner-pop font-display text-4xl font-black tracking-widest text-cyan-300 neon-cyan">
              {banner.title}
            </div>
            {banner.sub ? (
              <div className="banner-pop mt-2 text-sm tracking-wide text-cyan-100/80">
                {banner.sub}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ---------------- Overlay : menu ---------------- */}
        {phase === 'menu' ? (
          <Overlay>
            <p className="font-display text-[11px] tracking-[0.5em] text-fuchsia-300/90">
              SECTEUR 7 · ANNÉE 2087
            </p>
            <h1 className="title-flicker font-display text-5xl font-black tracking-[0.15em] text-cyan-300 neon-cyan sm:text-6xl">
              NÉON&nbsp;VOID
            </h1>
            <p className="max-w-xs text-center text-sm leading-relaxed text-cyan-100/70">
              Les drones de la Némésis envahissent le secteur. Pilote le dernier
              intercepteur, survis aux vagues et inscris ton nom au panthéon.
            </p>

            <Button
              size="lg"
              onClick={startGame}
              className="neon-cyan mt-1 h-14 cursor-pointer border border-cyan-400/60 bg-cyan-400/10 px-10 font-display text-lg font-bold tracking-[0.3em] text-cyan-200 hover:bg-cyan-400/20 hover:text-white"
            >
              JOUER
            </Button>

            {best > 0 ? (
              <p className="font-mono text-xs text-yellow-300/90">
                RECORD LOCAL : {best.toLocaleString('fr-FR')}
              </p>
            ) : null}

            <div className="mt-1 w-full max-w-sm rounded-lg border border-cyan-400/20 bg-black/40 p-3">
              <div className="font-display text-[10px] tracking-[0.25em] text-cyan-100/60">
                COMMANDES
              </div>
              {touch ? (
                <ul className="mt-1.5 space-y-1 text-xs text-cyan-100/80">
                  <li>• Glisse ton doigt sur l&apos;écran pour piloter</li>
                  <li>• Le tir est automatique</li>
                  <li>• Bouton onde de choc : détruit tout à l&apos;écran</li>
                </ul>
              ) : (
                <ul className="mt-1.5 space-y-1 text-xs text-cyan-100/80">
                  <li>• <Kbd>ZQSD</Kbd> / <Kbd>Flèches</Kbd> piloter · tir automatique</li>
                  <li>• <Kbd>Espace</Kbd> onde de choc (dégâts de zone)</li>
                  <li>• <Kbd>P</Kbd> pause · <Kbd>M</Kbd> son</li>
                </ul>
              )}
            </div>

            <Leaderboard scores={scores} />
          </Overlay>
        ) : null}

        {/* ---------------- Overlay : pause ---------------- */}
        {phase === 'paused' ? (
          <Overlay>
            <h2 className="font-display text-4xl font-black tracking-[0.3em] text-cyan-300 neon-cyan">
              PAUSE
            </h2>
            <div className="flex flex-col items-center gap-3">
              <Button
                onClick={resumeGame}
                className="neon-cyan h-12 cursor-pointer border border-cyan-400/60 bg-cyan-400/10 px-8 font-display tracking-[0.25em] text-cyan-200 hover:bg-cyan-400/20"
              >
                REPRENDRE
              </Button>
              <Button
                variant="ghost"
                onClick={startGame}
                className="cursor-pointer font-display tracking-[0.25em] text-cyan-100/70 hover:text-cyan-200"
              >
                <RotateCcw className="mr-2 h-4 w-4" /> RECOMMENCER
              </Button>
              <Button
                variant="ghost"
                onClick={backToMenu}
                className="cursor-pointer font-display tracking-[0.25em] text-cyan-100/50 hover:text-cyan-200"
              >
                QUITTER AU MENU
              </Button>
            </div>
            <p className="text-xs text-cyan-100/50">
              Score en cours : <span className="font-mono text-cyan-300">{hud.score.toLocaleString('fr-FR')}</span>
            </p>
          </Overlay>
        ) : null}

        {/* ---------------- Overlay : game over ---------------- */}
        {phase === 'over' && over ? (
          <Overlay>
            <h2 className="font-display text-3xl font-black tracking-[0.2em] text-rose-400 neon-rose sm:text-4xl">
              VAISSEAU DÉTRUIT
            </h2>

            {over.newBest ? (
              <span className="rounded-full border border-yellow-400/60 bg-yellow-400/10 px-4 py-1 font-display text-sm tracking-[0.2em] text-yellow-300 neon-gold">
                NOUVEAU RECORD !
              </span>
            ) : null}

            <div className="grid w-full max-w-xs grid-cols-3 gap-2 text-center">
              <Stat label="SCORE" value={over.score.toLocaleString('fr-FR')} accent />
              <Stat label="VAGUE" value={String(over.wave)} />
              <Stat label="RECORD" value={over.best.toLocaleString('fr-FR')} />
            </div>

            {submitState !== 'ok' ? (
              <form onSubmit={submitScore} className="flex w-full max-w-xs gap-2">
                <Input
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value.slice(0, 16))}
                  placeholder="TON PSEUDO"
                  aria-label="Pseudo pour le tableau des scores"
                  maxLength={16}
                  className="border-cyan-400/30 bg-black/50 font-mono uppercase text-cyan-200 placeholder:text-cyan-100/30 focus-visible:ring-cyan-400/60"
                />
                <Button
                  type="submit"
                  disabled={submitState === 'sending' || playerName.trim().length === 0}
                  className="cursor-pointer border border-cyan-400/60 bg-cyan-400/15 font-display tracking-widest text-cyan-200 hover:bg-cyan-400/25"
                >
                  <Send className="mr-1 h-4 w-4" />
                  {submitState === 'sending' ? '…' : 'OK'}
                </Button>
              </form>
            ) : (
              <p className="text-sm text-lime-300">
                Score enregistré — rang #{rank ?? '?'} du classement
              </p>
            )}
            {submitState === 'error' ? (
              <p className="text-xs text-rose-400">Échec de l&apos;envoi — réessaie.</p>
            ) : null}

            <div className="flex items-center gap-3">
              <Button
                onClick={startGame}
                className="neon-cyan h-12 cursor-pointer border border-cyan-400/60 bg-cyan-400/10 px-8 font-display tracking-[0.25em] text-cyan-200 hover:bg-cyan-400/20"
              >
                <Play className="mr-2 h-4 w-4" /> REJOUER
              </Button>
              <Button
                variant="ghost"
                onClick={backToMenu}
                className="cursor-pointer font-display tracking-[0.2em] text-cyan-100/50 hover:text-cyan-200"
              >
                MENU
              </Button>
            </div>

            <Leaderboard scores={scores} />
          </Overlay>
        ) : null}
      </div>
    </main>
  )
}

/* ---------- Sous-composants ---------- */

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-[#030609]/82 px-4 py-8 backdrop-blur-[3px] custom-scroll">
      {children}
    </div>
  )
}

function Corner({ className }: { className: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute z-20 h-7 w-7 border-cyan-400/50 ${className}`}
    />
  )
}

const CHIP_COLORS: Record<string, string> = {
  cyan: 'border-cyan-400/40 text-cyan-200 bg-cyan-400/10',
  orange: 'border-orange-400/40 text-orange-200 bg-orange-400/10',
  lime: 'border-lime-400/40 text-lime-200 bg-lime-400/10',
  gold: 'border-yellow-400/40 text-yellow-200 bg-yellow-400/10',
}

function Chip({
  children,
  color,
  icon,
}: {
  children: React.ReactNode
  color: 'cyan' | 'orange' | 'lime' | 'gold'
  icon: React.ReactNode
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${CHIP_COLORS[color]}`}
    >
      {icon}
      {children}
    </span>
  )
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-cyan-400/25 bg-black/40 px-2 py-2">
      <div className="font-display text-[9px] tracking-[0.2em] text-cyan-100/60">{label}</div>
      <div
        className={`font-mono text-lg font-bold ${accent ? 'text-cyan-300 neon-cyan' : 'text-cyan-100'}`}
      >
        {value}
      </div>
    </div>
  )
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
      {children}
    </kbd>
  )
}

function Leaderboard({ scores }: { scores: ScoreRow[] }) {
  return (
    <section aria-label="Tableau des meilleurs scores" className="w-full max-w-sm">
      <h3 className="mb-1.5 flex items-center justify-center gap-2 font-display text-[11px] tracking-[0.3em] text-yellow-300/90">
        <Trophy className="h-4 w-4" /> MEILLEURS PILOTES
      </h3>
      {scores.length === 0 ? (
        <p className="text-center text-xs text-cyan-100/50">
          Aucun score enregistré — sois le premier à entrer dans la légende.
        </p>
      ) : (
        <ol className="custom-scroll max-h-44 space-y-1 overflow-y-auto pr-1">
          {scores.map((s, i) => (
            <li
              key={s.id}
              className="flex items-center gap-2 rounded border border-cyan-400/15 bg-cyan-400/5 px-2.5 py-1 text-sm"
            >
              <span
                className={`w-7 font-mono text-xs font-bold ${
                  i === 0
                    ? 'text-yellow-300'
                    : i === 1
                      ? 'text-cyan-200'
                      : i === 2
                        ? 'text-orange-300'
                        : 'text-cyan-100/50'
                }`}
              >
                #{i + 1}
              </span>
              <span className="flex-1 truncate font-medium tracking-wide text-cyan-100">
                {s.name}
              </span>
              <span className="font-mono text-cyan-300">{s.score.toLocaleString('fr-FR')}</span>
              <span className="w-9 text-right font-mono text-[11px] text-cyan-100/40">
                V{s.wave}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
