import type { ThemeMode } from '../types/dashboard'

export const themes: Record<ThemeMode, string> = {
  'cyber-dark': '赛博暗色',
  'clean-light': '简洁浅色',
  'emerald-ops': '翡翠运维',
  'amber-industrial': '琥珀工业'
}

export const paletteTokens = {
  '--accent-primary': '主强调色',
  '--accent-secondary': '次强调色',
  '--accent-success': '正常状态色',
  '--accent-warning': '警告状态色',
  '--accent-danger': '严重状态色',
  '--bg-stage': '舞台背景色'
}
export type PaletteToken = keyof typeof paletteTokens
export type Palette = Partial<Record<PaletteToken, string>>
