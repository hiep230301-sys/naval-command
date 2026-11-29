import React, { useState } from 'react';
import { Check, Copy, HelpCircle, Link2, Loader2, LogOut } from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  MAP_PRESETS,
  type ClientGameState,
  type DifficultyMode,
  type MapSizeId,
  type RoomConfig,
} from '@naval-command/shared';
import { AudioControlPopover } from '../hud/AudioControlPopover';
import { ThemePickerPopover } from '../hud/ThemePickerPopover';
import { NavalCrestIcon } from '../icons/TacticalIcons';

export interface WaitingRoomLobbyProps {
  gameState: ClientGameState;
  onUpdateConfig: (patch: Partial<RoomConfig>) => void;
  onLeaveRoom: () => void;
  onOpenGuide?: () => void;
}

export const WaitingRoomLobby: React.FC<WaitingRoomLobbyProps> = ({
  gameState,
  onUpdateConfig,
  onLeaveRoom,
  onOpenGuide,
}) => {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const isHost = gameState.mySlot === 0;
  const inviteUrl = `${window.location.origin}?room=${gameState.roomCode}`;

  const copyText = async (kind: 'code' | 'link', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-3 py-4 sm:px-6">
      <div className="max-w-md w-full space-y-3">
        <header className="bg-navy-900 border border-navy-700/80 rounded-2xl px-3.5 py-2.5 shadow-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
              <NavalCrestIcon className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm text-white truncate">Naval Command with Citron</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ThemePickerPopover />
            <AudioControlPopover />
            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                title="Hướng dẫn"
                className="w-8 h-8 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 flex items-center justify-center text-slate-300 hover:text-white"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onLeaveRoom}
              title="Huỷ phòng"
              className="w-8 h-8 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 flex items-center justify-center text-slate-300 hover:text-rose-300"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="bg-navy-900 border border-navy-700/80 rounded-2xl shadow-2xl p-5 space-y-4 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-400/30 text-xs text-sky-300 font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Đang chờ đồng đội vào phòng</span>
          </div>

          <div className="py-3 px-4 rounded-xl bg-navy-950 border border-navy-800 font-mono text-3xl font-bold tracking-[0.25em] text-white select-all">
            {gameState.roomCode}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => copyText('link', inviteUrl)}
              className="h-10 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {copied === 'link' ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
              <span>{copied === 'link' ? 'Đã chép Link!' : 'Chép Link mời'}</span>
            </button>

            <button
              type="button"
              onClick={() => copyText('code', gameState.roomCode)}
              className="h-10 px-3 rounded-xl bg-navy-850 hover:bg-navy-800 border border-navy-700 text-slate-100 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {copied === 'code' ? <Check className="w-4 h-4 text-teal-400" /> : <Copy className="w-4 h-4" />}
              <span>{copied === 'code' ? 'Đã chép Mã!' : 'Chép Mã phòng'}</span>
            </button>
          </div>

          {isHost && (
            <div className="pt-3 border-t border-navy-800 space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                {(['12x12', '16x16', '20x20'] as MapSizeId[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdateConfig({ mapSize: m, turnTimerSeconds: 60 })}
                    className={`py-1.5 px-2 rounded-lg border text-xs font-medium ${
                      gameState.config.mapSize === m
                        ? 'bg-sky-500/15 border-sky-400 text-white'
                        : 'bg-navy-950 border-navy-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m.replace('x', '×')} ({MAP_PRESETS[m].fleet.length})
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['standard', 'encrypted', 'silent_sea'] as DifficultyMode[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onUpdateConfig({ difficulty: d })}
                    className={`py-1.5 px-2 rounded-lg border text-xs font-medium ${
                      gameState.config.difficulty === d
                        ? 'bg-sky-500/15 border-sky-400 text-white'
                        : 'bg-navy-950 border-navy-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {DIFFICULTY_LABELS[d].name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
