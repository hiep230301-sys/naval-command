export type ThemeMode = 'light' | 'dark';
export type ThemePaletteId = 'linen' | 'citron' | 'mint' | 'peach' | 'lavender';

export interface ThemePreferences {
  mode: ThemeMode;
  palette: ThemePaletteId;
}

export interface PaletteOptionMeta {
  id: ThemePaletteId;
  name: string;
  desc: string;
  swatches: [string, string, string];
}

export const PALETTE_OPTIONS: readonly PaletteOptionMeta[] = [
  {
    id: 'linen',
    name: 'Kem Giấy & Ngọc Bích',
    desc: 'Giấy nhám ấm áp & biển xanh ngọc dịu mắt',
    swatches: ['#F7F4EB', '#E4EFEA', '#E5C146'],
  },
  {
    id: 'citron',
    name: 'Bơ Citron & Lam Phấn',
    desc: 'Vàng chanh Citron tươi sáng & mây xanh phấn',
    swatches: ['#FAF6E8', '#E3EDF4', '#E8C547'],
  },
  {
    id: 'mint',
    name: 'Sương Bạc Hà & Cát Ấm',
    desc: 'Xanh lá bạc hà thanh mát & cát trắng mịn',
    swatches: ['#EEF4F0', '#DAEBE3', '#72AD93'],
  },
  {
    id: 'peach',
    name: 'Đào Phấn & Đá Sỏi',
    desc: 'Hồng cam đất ấm cúng & xanh biển nhạt',
    swatches: ['#FAF3EE', '#E6EFF2', '#E49676'],
  },
  {
    id: 'lavender',
    name: 'Oải Hương & Sương Mây',
    desc: 'Tím phấn nhẹ nhàng thư giãn',
    swatches: ['#F4F2F8', '#E3EBF5', '#A495D1'],
  },
] as const;

const THEME_STORAGE_KEY = 'citron_theme_prefs_v1';

const VALID_PALETTES = new Set<string>(PALETTE_OPTIONS.map((p) => p.id));

let currentTheme: ThemePreferences = loadInitialTheme();
const listeners = new Set<(prefs: ThemePreferences) => void>();

function loadInitialTheme(): ThemePreferences {
  let prefs: ThemePreferences = { mode: 'light', palette: 'linen' };
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
        if (parsed.mode === 'light' || parsed.mode === 'dark') {
          prefs.mode = parsed.mode;
        }
        if (parsed.palette && VALID_PALETTES.has(parsed.palette)) {
          prefs.palette = parsed.palette;
        }
      }
    } catch {
      // ignore
    }
    applyDomTheme(prefs);
  }
  return prefs;
}

function applyDomTheme(prefs: ThemePreferences): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.mode = prefs.mode;
  document.documentElement.dataset.palette = prefs.palette;
}

export function getThemePreferences(): ThemePreferences {
  return currentTheme;
}

export function updateThemePreferences(patch: Partial<ThemePreferences>): ThemePreferences {
  currentTheme = {
    ...currentTheme,
    ...patch,
  };
  applyDomTheme(currentTheme);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(currentTheme));
    } catch {
      // ignore
    }
  }
  for (const fn of listeners) {
    fn(currentTheme);
  }
  return currentTheme;
}

export function subscribeThemePreferences(
  listener: (prefs: ThemePreferences) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
