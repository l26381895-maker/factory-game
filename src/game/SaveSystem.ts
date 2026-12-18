// SaveSystem: сохранения и настройки в LocalStorage.
const KEY = 'motiva_factory_save_v1';
const SKEY = 'motiva_factory_settings_v1';

export interface Settings {
  quality: 'low' | 'medium' | 'high';
  drawDistance: number; shadows: boolean; resolution: number;
  master: number; sfx: number; ambient: number; music: number;
  sensitivity: number; fov: number; bob: number; autosave: boolean;
}
export const DEFAULT_SETTINGS: Settings = {
  quality: 'medium', drawDistance: 120, shadows: true, resolution: 1,
  master: 0.8, sfx: 0.9, ambient: 0.7, music: 0.4, sensitivity: 1, fov: 72, bob: 1, autosave: true,
};

export const SaveSystem = {
  has(): boolean { try { return !!localStorage.getItem(KEY); } catch { return false; } },
  save(data: unknown): boolean { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; } },
  load<T>(): T | null { try { const s = localStorage.getItem(KEY); return s ? (JSON.parse(s) as T) : null; } catch { return null; } },
  clear() { try { localStorage.removeItem(KEY); } catch { /* */ } },
  info(): { day: number; money: number } | null {
    const d = SaveSystem.load<{ time: number; economy: { money: number } }>(); if (!d) return null;
    return { day: Math.floor(d.time / 1440) + 1, money: d.economy?.money ?? 0 };
  },
  loadSettings(): Settings { try { const s = localStorage.getItem(SKEY); return s ? { ...DEFAULT_SETTINGS, ...JSON.parse(s) } : { ...DEFAULT_SETTINGS }; } catch { return { ...DEFAULT_SETTINGS }; } },
  saveSettings(s: Settings) { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch { /* */ } },
};
