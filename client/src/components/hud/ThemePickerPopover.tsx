import React, { useEffect, useRef, useState } from 'react';
import { Check, Moon, Palette, Sun, X } from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import {
  PALETTE_OPTIONS,
  getThemePreferences,
  subscribeThemePreferences,
  updateThemePreferences,
  type ThemePreferences,
} from '../../theme/themeStore';

export const ThemePickerPopover: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<ThemePreferences>(() => getThemePreferences());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return subscribeThemePreferences(setPrefs);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          soundEngine.play('click');
          setOpen((v) => !v);
        }}
        title="Chọn chế độ Sáng/Tối & Bảng màu Pastel"
        className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-slate-200 transition-colors"
      >
        <Palette className="w-3.5 h-3.5 text-sky-300 shrink-0" />
        <span className="hidden sm:inline">Màu sắc</span>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/35 sm:hidden"
            onClick={() => setOpen(false)}
          />
          <div className="fixed left-3 right-3 top-14 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 z-50 rounded-2xl bg-navy-900 border border-navy-700 p-4 shadow-2xl space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-white">
                <Palette className="w-4 h-4 text-sky-300" />
                <span>Giao diện & Bảng màu Pastel</span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg hover:bg-navy-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Light / Dark Mode Switch */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-navy-950 border border-navy-800">
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  updateThemePreferences({ mode: 'light' });
                }}
                className={`py-2 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  prefs.mode === 'light'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Chế độ Sáng</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  updateThemePreferences({ mode: 'dark' });
                }}
                className={`py-2 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  prefs.mode === 'dark'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Chế độ Tối</span>
              </button>
            </div>

            {/* 5 Handcrafted Pastel Palettes */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-400">
                Chọn tông màu Pastel thủ công ({PALETTE_OPTIONS.length} bảng màu)
              </div>

              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                {PALETTE_OPTIONS.map((opt) => {
                  const active = prefs.palette === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        updateThemePreferences({ palette: opt.id });
                      }}
                      className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-2.5 transition-colors ${
                        active
                          ? 'bg-sky-500/15 border-sky-400'
                          : 'bg-navy-950 border-navy-800 hover:border-navy-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span className="truncate">{opt.name}</span>
                          {active && <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">{opt.desc}</div>
                      </div>

                      <div className="flex items-center -space-x-1 shrink-0">
                        {opt.swatches.map((hex, idx) => (
                          <span
                            key={idx}
                            style={{ backgroundColor: hex }}
                            className="w-5 h-5 rounded-full border border-black/15 inline-block"
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
