import type { ThemeMode } from '../types/dashboard'

export const themes: Record<ThemeMode, string> = {
  'cyber-dark': 'Cyber Dark',
  'clean-light': 'Clean Light',
  'emerald-ops': 'Emerald Ops',
  'amber-industrial': 'Amber Industrial'
}

export const paletteTokens = {
  '--accent-primary': 'Primary accent',
  '--accent-secondary': 'Secondary accent',
  '--accent-success': 'Healthy',
  '--accent-warning': 'Warning',
  '--accent-danger': 'Critical',
  '--bg-stage': 'Stage background'
}
export type PaletteToken = keyof typeof paletteTokens
export type Palette = Partial<Record<PaletteToken, string>>
