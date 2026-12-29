export const DEFAULT_SENSITIVITY = 1
export const SENSITIVITY_RANGE = Object.freeze({ min: 0.25, max: 2.5, step: 0.05 })
const KEY = 'italy-fps.settings.v1'

export function normalizeSensitivity(value) {
  if (!Number.isFinite(value)) return DEFAULT_SENSITIVITY
  return Math.round(Math.max(SENSITIVITY_RANGE.min, Math.min(SENSITIVITY_RANGE.max, value)) * 100) / 100
}

export function readSettings(storage) {
  try {
    const data = JSON.parse(storage?.getItem(KEY) ?? '{}')
    return { sensitivity: normalizeSensitivity(data.sensitivity) }
  } catch {
    return { sensitivity: DEFAULT_SENSITIVITY }
  }
}

export function saveSettings(storage, settings) {
  try {
    storage?.setItem(KEY, JSON.stringify({ sensitivity: normalizeSensitivity(settings.sensitivity) }))
  } catch { /* Storage may be unavailable in private sessions. */ }
}
