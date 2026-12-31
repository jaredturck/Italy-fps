export const DEFAULT_SENSITIVITY = 1;
export const SENSITIVITY_RANGE = Object.freeze({ min: 0.25, max: 2.5, step: 0.05 });
export const DEFAULT_BOT_DIFFICULTY = 50;
export const BOT_DIFFICULTY_RANGE = Object.freeze({ min: 0, max: 100, step: 5 });

const SETTINGS_KEY = "italy-fps.settings.v1";

export type Settings = {
  sensitivity: number;
  botsEnabled: boolean;
  botDifficulty: number;
};

export type SettingsStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

export function normalizeSensitivity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SENSITIVITY;
  return Math.round(Math.max(SENSITIVITY_RANGE.min, Math.min(SENSITIVITY_RANGE.max, value)) * 100) / 100;
}

// The slider runs 0 (easiest) to 100 (hardest); 50 is medium, the game
// as it was originally tuned.
export function normalizeBotDifficulty(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BOT_DIFFICULTY;
  return Math.round(Math.max(BOT_DIFFICULTY_RANGE.min, Math.min(BOT_DIFFICULTY_RANGE.max, value)));
}

export function readSettings(storage?: SettingsStorage | null): Settings {
  try {
    const data: { sensitivity?: number; botsEnabled?: boolean; botDifficulty?: number } = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? "{}");
    return { sensitivity: normalizeSensitivity(data.sensitivity as number), botsEnabled: data.botsEnabled !== false, botDifficulty: normalizeBotDifficulty(data.botDifficulty as number) };
  } catch {
    return { sensitivity: DEFAULT_SENSITIVITY, botsEnabled: true, botDifficulty: DEFAULT_BOT_DIFFICULTY };
  }
}

export function saveSettings(storage: SettingsStorage | null | undefined, settings: Settings): void {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify({ sensitivity: normalizeSensitivity(settings.sensitivity), botsEnabled: settings.botsEnabled !== false, botDifficulty: normalizeBotDifficulty(settings.botDifficulty) }));
  } catch { /* Storage may be unavailable in private sessions. */ }
}
