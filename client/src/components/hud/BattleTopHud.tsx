import React, { useEffect, useState } from 'react';
import { Clock, LogOut, MessageSquare, WifiOff } from 'lucide-react';
import { DIFFICULTY_LABELS, type ClientGameState } from '@naval-command/shared';
import { AudioControlPopover } from './AudioControlPopover';
import { NavalCrestIcon } from '../icons/TacticalIcons';

export interface BattleTopHudProps {
  gameState: ClientGameState;
  unreadLogCount?: number;
  onOpenComms?: () => void;
  onLeaveRoom: () => void;
}

export const BattleTopHud: React.FC<BattleTopHudProps> = ({
  gameState,
  unreadLogCount = 0,
  onOpenComms,
  onLeaveRoom,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [confirmLeave, setConfirmLeave] = useState<boolean>(false);

  useEffect(() => {
    if (!gameState.turnDeadlineMs) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [gameState.turnDeadlineMs]);

  useEffect(() => {
    if (!confirmLeave) return;
    const t = window.setTimeout(() => setConfirmLeave(false), 3000);
    return () => window.clearTimeout(t);
  }, [confirmLeave]);

  const isMyTurn = gameState.phase === 'battle' && gameState.activeSlot === gameState.mySlot;
  const enemySlot: 0 | 1 = gameState.mySlot === 0 ? 1 : 0;
  const enemy = gameState.players[enemySlot];

  const aliveOwn = gameState.myShips.filter((s) => !s.sunk).length;
  const totalOwn = gameState.myShips.length;

  const hasTimer =
    gameState.phase === 'battle' &&
    gameState.turnDeadlineMs !== null &&
    gameState.config.turnTimerSeconds > 0;
  const remainingSec = hasTimer
    ? Math.max(0, Math.ceil(((gameState.turnDeadlineMs ?? 0) - nowMs) / 1000))
    : null;

  return (
    <header className="shrink-0 px-3 sm:px-5 py-2 bg-navy-900/95 border-b border-navy-800 flex flex-wrap items-center justify-between gap-2">
      {/* Left: Room & Turn */}
      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-1.5 text-white font-bold text-sm">
          <NavalCrestIcon className="w-4 h-4 text-sky-400" />
          <span className="hidden md:inline">NAVAL COMMAND</span>
        </div>

        <span className="px-2 py-0.5 rounded bg-navy-850 border border-navy-700 font-mono text-xs text-slate-300">
          #{gameState.roomCode}
        </span>

        <span className="px-2 py-0.5 rounded bg-navy-850 border border-navy-700 text-xs font-medium text-slate-200">
          Lượt {gameState.turnNumber}
        </span>

        <span
          title={DIFFICULTY_LABELS[gameState.config.difficulty].desc}
          className="hidden sm:inline-block px-2 py-0.5 rounded bg-navy-850 border border-navy-700 text-[11px] text-slate-400"
        >
          {DIFFICULTY_LABELS[gameState.config.difficulty].name}
        </span>
      </div>

      {/* Center: Turn Banner & Actions */}
      <div className="flex items-center gap-2">
        <div
          className={`inline-flex items-center gap-2.5 px-3.5 py-1 rounded-full border text-xs font-semibold transition-all ${
            isMyTurn
              ? 'bg-sky-500/15 border-sky-400/60 text-sky-100'
              : 'bg-navy-950 border-navy-800 text-slate-400'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isMyTurn ? 'bg-sky-400 animate-pulse' : 'bg-slate-500'
            }`}
          />
          <span>
            {gameState.phase === 'game_over'
              ? 'Trận đấu đã kết thúc'
              : isMyTurn
              ? 'Lượt của bạn'
              : `${enemy?.name ?? 'Đối phương'} đang ngắm bắn`}
          </span>

          {gameState.phase === 'battle' && (
            <div className="flex items-center gap-1 pl-2 border-l border-navy-700" title="Số hành động bắn còn lại trong lượt (Bắn trúng không mất lượt)">
              {[0, 1].map((idx) => (
                <span
                  key={idx}
                  className={`w-2.5 h-2.5 rounded-sm transition-colors ${
                    idx < gameState.actionsRemaining
                      ? isMyTurn
                        ? 'bg-sky-400'
                        : 'bg-amber-400'
                      : 'bg-navy-800'
                  }`}
                />
              ))}
              <span className="font-mono text-[11px] ml-0.5">
                {gameState.actionsRemaining}/2
              </span>
            </div>
          )}

          {remainingSec !== null && (
            <span
              className={`inline-flex items-center gap-1 pl-2 border-l border-navy-700 font-mono text-xs ${
                remainingSec <= 5 ? 'text-rose-400 font-bold' : 'text-slate-300'
              }`}
            >
              <Clock className="w-3 h-3" />
              {remainingSec}s
            </span>
          )}
        </div>

        {enemy && !enemy.isAi && !enemy.connected && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-[11px] text-rose-300">
            <WifiOff className="w-3 h-3" />
            Đối thủ rớt mạng
          </span>
        )}
      </div>

      {/* Right: Fleet Summary + Comms + Audio + Leave */}
      <div className="flex items-center gap-2">
        <div className="hidden lg:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-navy-950 border border-navy-800 text-xs">
          <span className="text-slate-300">
            Tàu ta: <strong className="text-teal-300">{aliveOwn}/{totalOwn}</strong>
          </span>
          <span className="text-navy-700">•</span>
          <span className="text-slate-300">
            {gameState.config.difficulty === 'silent_sea' ? (
              <span>Địch: <strong className="text-amber-300">Ẩn ({gameState.enemyTotalShips} tàu)</strong></span>
            ) : (
              <span>
                Đã hạ: <strong className="text-sky-300">{gameState.enemySunkShips.length}/{gameState.enemyTotalShips}</strong>
              </span>
            )}
          </span>
        </div>

        {onOpenComms && (
          <button
            type="button"
            onClick={onOpenComms}
            className="relative inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-slate-200 transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">Nhật ký & Chat</span>
            {unreadLogCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-sky-500 text-slate-950 font-mono text-[10px] font-bold">
                {unreadLogCount > 9 ? '9+' : unreadLogCount}
              </span>
            )}
          </button>
        )}

        <AudioControlPopover />

        <button
          type="button"
          onClick={() => {
            if (!confirmLeave && gameState.phase === 'battle') {
              setConfirmLeave(true);
              return;
            }
            onLeaveRoom();
          }}
          className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
            confirmLeave
              ? 'bg-rose-500 text-white border-rose-400'
              : 'bg-navy-850 hover:bg-navy-800 border-navy-700/80 text-slate-300'
          }`}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{confirmLeave ? 'Xác nhận thoát?' : 'Rời trận'}</span>
        </button>
      </div>
    </header>
  );
};
