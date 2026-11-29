import React, { useEffect, useState } from 'react';
import { Clock, HelpCircle, LogOut, MessageSquare, Trophy, WifiOff } from 'lucide-react';
import type { ClientGameState } from '@naval-command/shared';
import { AudioControlPopover } from './AudioControlPopover';
import { ThemePickerPopover } from './ThemePickerPopover';
import { NavalCrestIcon } from '../icons/TacticalIcons';

export interface BattleTopHudProps {
  gameState: ClientGameState;
  unreadLogCount?: number;
  onOpenComms?: () => void;
  onOpenGuide?: () => void;
  onOpenScoreHistory?: () => void;
  onLeaveRoom: () => void;
}

export const BattleTopHud: React.FC<BattleTopHudProps> = ({
  gameState,
  unreadLogCount = 0,
  onOpenComms,
  onOpenGuide,
  onOpenScoreHistory,
  onLeaveRoom,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [confirmLeave, setConfirmLeave] = useState<boolean>(false);

  useEffect(() => {
    if (gameState.phase !== 'battle') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [gameState.phase, gameState.turnDeadlineMs]);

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

  const hasTurnTimer =
    gameState.phase === 'battle' &&
    gameState.turnDeadlineMs !== null &&
    gameState.config.turnTimerSeconds > 0;
  const turnRemainingSec = hasTurnTimer
    ? Math.max(0, Math.ceil(((gameState.turnDeadlineMs ?? 0) - nowMs) / 1000))
    : null;

  return (
    <header className="shrink-0 px-2.5 sm:px-5 py-2 bg-navy-900 border-b border-navy-800 flex items-center justify-between gap-2">
      {/* Left: Single-Row Minimal Status */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-wrap">
        <NavalCrestIcon className="w-4 h-4 text-sky-400 hidden sm:block shrink-0" />

        <div
          className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border text-xs font-semibold ${
            isMyTurn
              ? 'bg-sky-500/15 border-sky-400/60 text-white'
              : 'bg-navy-950 border-navy-800 text-slate-300'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isMyTurn ? 'bg-sky-400 animate-pulse' : 'bg-slate-500'
            }`}
          />
          <span className="truncate max-w-[105px] sm:max-w-none">
            {gameState.phase === 'game_over'
              ? 'Kết thúc'
              : isMyTurn
              ? 'Lượt bạn'
              : `${enemy?.name ?? 'Địch'}`}
          </span>

          {gameState.phase === 'battle' && (
            <span className="font-mono text-[11px] pl-1.5 border-l border-navy-700 text-slate-300">
              {gameState.actionsRemaining}/2
            </span>
          )}

          {turnRemainingSec !== null && (
            <span
              className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-bold pl-1 ${
                turnRemainingSec <= 10 ? 'text-rose-300 animate-pulse' : 'text-amber-300'
              }`}
            >
              <Clock className="w-3 h-3" />
              {turnRemainingSec}s
            </span>
          )}
        </div>

        {onOpenScoreHistory && (
          <button
            type="button"
            onClick={onOpenScoreHistory}
            title="Bảng tỉ số & Lịch sử"
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-bold text-amber-300 transition-colors"
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span className="font-mono">
              {gameState.mySlot === 0
                ? `${gameState.seriesScore.slot0Wins}-${gameState.seriesScore.slot1Wins}`
                : `${gameState.seriesScore.slot1Wins}-${gameState.seriesScore.slot0Wins}`}
            </span>
          </button>
        )}

        <div className="hidden md:flex items-center gap-2.5 pl-1 text-xs text-slate-400">
          <span>
            Tàu ta: <strong className="text-teal-300">{aliveOwn}/{totalOwn}</strong>
          </span>
          {gameState.config.difficulty !== 'silent_sea' && (
            <span>
              Hạ địch:{' '}
              <strong className="text-rose-300">
                {gameState.enemySunkShips.length}/{gameState.enemyTotalShips}
              </strong>
            </span>
          )}
        </div>

        {enemy && !enemy.connected && !enemy.isAi && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-[11px] text-amber-300">
            <WifiOff className="w-3 h-3" />
            <span>Mất tín hiệu</span>
          </span>
        )}
      </div>

      {/* Right: Clean Icon-Only Toolbar */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {onOpenComms && (
          <button
            type="button"
            onClick={onOpenComms}
            className="relative w-8 h-8 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 flex items-center justify-center text-slate-200"
            title="Nhật ký & Chat nhanh"
          >
            <MessageSquare className="w-4 h-4 text-sky-400" />
            {unreadLogCount > 0 && (
              <span className="absolute -top-1 -right-1 px-1 rounded-full bg-sky-500 text-slate-950 font-mono text-[9px] font-bold">
                {unreadLogCount > 9 ? '9+' : unreadLogCount}
              </span>
            )}
          </button>
        )}

        <ThemePickerPopover />
        <AudioControlPopover />

        {onOpenGuide && (
          <button
            type="button"
            onClick={onOpenGuide}
            className="w-8 h-8 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 flex items-center justify-center text-slate-300 hover:text-white"
            title="Hướng dẫn & Chú thích ký hiệu"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (!confirmLeave && gameState.phase === 'battle') {
              setConfirmLeave(true);
              return;
            }
            onLeaveRoom();
          }}
          className={`h-8 px-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors ${
            confirmLeave
              ? 'bg-rose-500 text-white border-rose-400'
              : 'bg-navy-850 hover:bg-navy-800 border-navy-700/80 text-slate-300'
          }`}
          title="Rời phòng"
        >
          <LogOut className="w-4 h-4" />
          {confirmLeave && <span>Thoát?</span>}
        </button>
      </div>
    </header>
  );
};
