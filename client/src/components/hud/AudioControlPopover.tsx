import React, { useEffect, useRef, useState } from 'react';
import { Disc3, Music, SkipForward, Volume2, VolumeX } from 'lucide-react';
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
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-slate-200 transition-colors"
        title="Tuỳ chỉnh nhạc nền & hiệu ứng âm thanh"
      >
        {muted ? (
          <VolumeX className="w-3.5 h-3.5 text-rose-400" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 text-sky-400" />
        )}
        <span className="hidden sm:inline">Âm thanh</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl bg-navy-900 border border-navy-700 shadow-2xl p-3.5 z-50 space-y-3.5">
          <div className="flex items-center justify-between pb-2 border-b border-navy-800">
            <span className="text-xs font-semibold text-slate-200">Đài nhạc & Hiệu ứng</span>
            <button
              type="button"
              onClick={() => soundEngine.toggleMute()}
              className={`text-[11px] px-2 py-0.5 rounded font-medium transition-colors ${
                muted
                  ? 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                  : 'bg-navy-800 text-slate-300 hover:bg-navy-700'
              }`}
            >
              {muted ? 'Đang tắt tiếng' : 'Tắt tất cả'}
            </button>
          </div>

          {/* Jukebox Track Switcher */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Disc3 className="w-3.5 h-3.5 text-amber-400" />
                Giai điệu nền
              </span>
              <button
                type="button"
                onClick={() => soundEngine.cycleNextBgmTrack()}
                className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 font-medium"
              >
                <SkipForward className="w-3 h-3" />
                Đổi bài
              </button>
            </div>
            <select
              value={bgmChoice}
              onChange={(e) => soundEngine.setBgmChoice(e.target.value as BgmChoiceId)}
              className="w-full h-8 px-2.5 rounded-lg bg-navy-950 border border-navy-700 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
            >
              {BGM_TRACK_LIST.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          {/* BGM Volume */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-sky-400" />
                Âm lượng nhạc nền
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {muted ? '0%' : `${Math.round(bgmVol * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : Math.round(bgmVol * 100)}
              onChange={(e) => soundEngine.setBgmVolume(Number(e.target.value) / 100)}
              className="w-full accent-sky-400 h-1.5 bg-navy-800 rounded-lg cursor-pointer"
            />
          </div>

          {/* SFX Volume */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-teal-400" />
                Hiệu ứng tương tác
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {muted ? '0%' : `${Math.round(sfxVol * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : Math.round(sfxVol * 100)}
              onChange={(e) => soundEngine.setSfxVolume(Number(e.target.value) / 100)}
              onMouseUp={() => soundEngine.play('click')}
              className="w-full accent-teal-400 h-1.5 bg-navy-800 rounded-lg cursor-pointer"
            />
          </div>
        </div>
      )}
    </div>
  );
};
