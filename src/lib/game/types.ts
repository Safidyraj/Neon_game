// Types partagés du jeu NÉON VOID

export type WeaponLevel = 1 | 2 | 3

export interface HudState {
  score: number
  lives: number
  bombs: number
  wave: number
  multiplier: number
  comboChain: number
  weapon: WeaponLevel
  shield: boolean
  rapid: number
  bossRatio: number | null
}

export interface GameOverData {
  score: number
  wave: number
  best: number
  newBest: boolean
}

export type PublicPhase = 'menu' | 'playing' | 'paused'

export interface EngineCallbacks {
  onHud: (hud: HudState) => void
  onBanner: (title: string, sub: string) => void
  onGameOver: (data: GameOverData) => void
  onPhaseChange: (phase: PublicPhase) => void
}

export const EMPTY_HUD: HudState = {
  score: 0,
  lives: 3,
  bombs: 2,
  wave: 0,
  multiplier: 1,
  comboChain: 0,
  weapon: 1,
  shield: false,
  rapid: 0,
  bossRatio: null,
}
