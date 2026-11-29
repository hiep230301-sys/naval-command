import React, { useState } from 'react';
import { Check, Copy, Link2, Loader2, LogOut } from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  MAP_PRESETS,
  type ClientGameState,
  type DifficultyMode,
  type MapSizeId,
  type RoomConfig,
  type TurnTimerSeconds,
} from '@naval-command/shared';
import { AudioControlPopover } from '../hud/AudioControlPopover';
import { NavalCrestIcon } from '../icons/TacticalIcons';

export interface WaitingRoomLobbyProps {
  gameState: ClientGameState;
  onUpdateConfig: (patch: Partial<RoomConfig>) => void;
  onLeaveRoom: () => void;
}

export const WaitingRoomLobby: React.FC<WaitingRoomLobbyProps> = ({
  gameState,
  onUpdateConfig,
  onLeaveRoom,
}) => {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const isHost = gameState.mySlot === 0;
  const inviteUrl = `${window.location.origin}?room=${gameState.roomCode}`;

  const copyText = async (type: 'code' | 'link', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 py-4 sm:px-8 sm:py-5">
      <header className="max-w-4xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300">
            <NavalCrestIcon className="w-4 h-4" />
          </div>
          <span className="font-bold text-sm text-white">NAVAL COMMAND</span>
        </div>

        <div className="flex items-center gap-2">
          <AudioControlPopover />
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-slate-300"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Huỷ phòng</span>
          </button>
        </div>
      </header>

      <main className="max-w-md w-full mx-auto my-auto py-6">
        <div className="bg-navy-900/95 border border-navy-700/80 rounded-2xl shadow-2xl p-6 space-y-5 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-400/30 text-xs text-sky-300 font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Đang chờ người chơi thứ 2 vào phòng</span>
          </div>

          <div className="space-y-2">
            <div className="text-xs text-slate-400">Mã phòng của bạn</div>
            <div className="py-3 px-4 rounded-xl bg-navy-950 border border-navy-800 font-mono text-3xl font-bold tracking-[0.25em] text-white select-all">
              {gameState.roomCode}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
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
              className="h-10 px-3 rounded-xl bg-navy-800 hover:bg-navy-700 border border-navy-600 text-slate-100 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {copied === 'code' ? <Check className="w-4 h-4 text-teal-400" /> : <Copy className="w-4 h-4" />}
              <span>{copied === 'code' ? 'Đã chép Mã!' : 'Chép Mã phòng'}</span>
            </button>
          </div>

          {isHost && (
            <div className="pt-4 border-t border-navy-800 space-y-3 text-left">
              <div className="text-xs font-medium text-slate-400">Tuỳ chỉnh nhanh trước trận</div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['12x12', '16x16', '20x20'] as MapSizeId[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdateConfig({ mapSize: m })}
                    className={`py-1.5 px-2 rounded-lg border text-xs font-medium ${
                      gameState.config.mapSize === m
                        ? 'bg-sky-500/15 border-sky-400 text-white'
                        : 'bg-navy-950 border-navy-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Map {m.replace('x', '×')} ({MAP_PRESETS[m].fleet.length} tàu)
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

              <div className="grid grid-cols-3 gap-1.5">
                {([15, 30, 0] as TurnTimerSeconds[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onUpdateConfig({ turnTimerSeconds: t })}
                    className={`py-1.5 px-2 rounded-lg border text-xs font-medium ${
                      gameState.config.turnTimerSeconds === t
                        ? 'bg-sky-500/15 border-sky-400 text-white'
                        : 'bg-navy-950 border-navy-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t === 0 ? 'Không giới hạn' : `${t}s / lượt`}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      <div className="h-4" />
    </div>
  );
};
