export const DEFAULT_SENSITIVITY = 1;
export const SENSITIVITY_RANGE = Object.freeze({ min: 0.25, max: 2.5, step: 0.05 });

const SETTINGS_KEY = "italy-fps.settings.v1";

export type Settings = {
  sensitivity: number;
  botsEnabled: boolean;
};

export type SettingsStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

export function normalizeSensitivity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SENSITIVITY;
  return Math.round(Math.max(SENSITIVITY_RANGE.min, Math.min(SENSITIVITY_RANGE.max, value)) * 100) / 100;
}

export function readSettings(storage?: SettingsStorage | null): Settings {
  try {
    const data: { sensitivity?: number; botsEnabled?: boolean } = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? "{}");
    return { sensitivity: normalizeSensitivity(data.sensitivity as number), botsEnabled: data.botsEnabled !== false };
  } catch {
    return { sensitivity: DEFAULT_SENSITIVITY, botsEnabled: true };
  }
}

export function saveSettings(storage: SettingsStorage | null | undefined, settings: Settings): void {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify({ sensitivity: normalizeSensitivity(settings.sensitivity), botsEnabled: settings.botsEnabled !== false }));
  } catch { /* Storage may be unavailable in private sessions. */ }
}
