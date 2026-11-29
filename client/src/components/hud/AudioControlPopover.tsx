import React, { useEffect, useRef, useState } from 'react';
import { Disc3, Music, Volume2, VolumeX, X } from 'lucide-react';
import {
  BGM_TRACK_LIST,
  soundEngine,
  type BgmChoiceId,
} from '../../audio/soundEngine';

export const AudioControlPopover: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [bgmVol, setBgmVol] = useState(() => soundEngine.getBgmVolume());
  const [sfxVol, setSfxVol] = useState(() => soundEngine.getSfxVolume());
  const [bgmChoice, setBgmChoice] = useState<BgmChoiceId>(() => soundEngine.getBgmChoice());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return soundEngine.subscribe(() => {
      setMuted(soundEngine.isMuted());
      setBgmVol(soundEngine.getBgmVolume());
      setSfxVol(soundEngine.getSfxVolume());
      setBgmChoice(soundEngine.getBgmChoice());
    });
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
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-slate-200 transition-colors"
        title="Tuỳ chỉnh nhạc nền & âm lượng"
      >
        {muted ? (
          <VolumeX className="w-3.5 h-3.5 text-rose-400" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 text-sky-400" />
        )}
        <span className="hidden sm:inline">Âm thanh</span>
      </button>

      {open && (
        <>
          {/* Subtle mobile backdrop so tapping outside feels instant and clean */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px] z-40 sm:hidden"
            onClick={() => setOpen(false)}
          />

          <div className="fixed inset-x-3 top-14 sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 rounded-2xl bg-navy-900 border border-navy-600 shadow-2xl p-4 z-50 space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-navy-800">
              <span className="text-sm font-bold text-white">Cài đặt Âm thanh & Nhạc nền</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => soundEngine.toggleMute()}
                  className={`text-xs px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                    muted
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : 'bg-navy-800 text-slate-200 hover:bg-navy-700'
                  }`}
                >
                  {muted ? 'Bật tiếng lại' : 'Tắt tất cả'}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1 rounded-lg hover:bg-navy-800 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* BGM Volume — Large smooth touch slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-200 font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Music className="w-4 h-4 text-sky-400" />
                  Âm lượng Nhạc nền
                </span>
                <span className="font-mono text-xs font-bold text-sky-300">
                  {muted ? '0%' : `${Math.round(bgmVol * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={muted ? 0 : Math.round(bgmVol * 100)}
                onChange={(e) => soundEngine.setBgmVolume(Number(e.target.value) / 100)}
                className="w-full h-2.5 accent-sky-400 bg-navy-800 rounded-lg cursor-pointer touch-none"
              />
            </div>

            {/* SFX Volume — Large smooth touch slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-200 font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-teal-400" />
                  Âm lượng Tiếng pháo & Nổ
                </span>
                <span className="font-mono text-xs font-bold text-teal-300">
                  {muted ? '0%' : `${Math.round(sfxVol * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={muted ? 0 : Math.round(sfxVol * 100)}
                onChange={(e) => soundEngine.setSfxVolume(Number(e.target.value) / 100)}
                onPointerUp={() => soundEngine.play('click')}
                className="w-full h-2.5 accent-teal-400 bg-navy-800 rounded-lg cursor-pointer touch-none"
              />
            </div>

            {/* Clean Touch-Friendly Jukebox Track Buttons (replaces clunky mobile <select>) */}
            <div className="space-y-2 pt-1 border-t border-navy-800">
              <div className="flex items-center gap-1.5 text-xs text-slate-200 font-medium">
                <Disc3 className="w-4 h-4 text-amber-400" />
                <span>Chọn bài nhạc nền</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {BGM_TRACK_LIST.map((t) => {
                  const active = bgmChoice === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        soundEngine.setBgmChoice(t.id);
                        soundEngine.play('click');
                      }}
                      className={`w-full px-3 py-2 rounded-xl border text-left text-xs font-medium flex items-center justify-between transition-colors ${
                        active
                          ? 'bg-sky-500/20 border-sky-400 text-white font-semibold'
                          : 'bg-navy-950 border-navy-800 text-slate-300 hover:border-navy-700'
                      }`}
                    >
                      <span>{t.label}</span>
                      {active && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500 text-slate-950 font-bold">
                          Đang chọn
                        </span>
                      )}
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
