import React, { useEffect, useState } from 'react';
import { Clock, HelpCircle, LogOut, MessageSquare, Timer, Trophy, WifiOff } from 'lucide-react';
import { DIFFICULTY_LABELS, type ClientGameState } from '@naval-command/shared';
import { AudioControlPopover } from './AudioControlPopover';
import { NavalCrestIcon } from '../icons/TacticalIcons';

export interface BattleTopHudProps {
  gameState: ClientGameState;
  unreadLogCount?: number;
  onOpenComms?: () => void;
  onOpenGuide?: () => void;
  onOpenScoreHistory?: () => void;
  onLeaveRoom: () => void;
}

function formatMmSs(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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
  }, [gameState.phase, gameState.turnDeadlineMs, gameState.matchDeadlineMs]);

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

  const myDamage =
    gameState.mySlot === 0
      ? gameState.scoreSummary?.slot0Damage ?? 0
      : gameState.scoreSummary?.slot1Damage ?? 0;
  const enemyDamage =
    gameState.mySlot === 0
      ? gameState.scoreSummary?.slot1Damage ?? 0
      : gameState.scoreSummary?.slot0Damage ?? 0;

  const hasTurnTimer =
    gameState.phase === 'battle' &&
    gameState.turnDeadlineMs !== null &&
    gameState.config.turnTimerSeconds > 0;
  const turnRemainingSec = hasTurnTimer
    ? Math.max(0, Math.ceil(((gameState.turnDeadlineMs ?? 0) - nowMs) / 1000))
    : null;

  const hasMatchTimer = gameState.phase === 'battle' && gameState.matchDeadlineMs !== null;
  const matchRemainingSec = hasMatchTimer
    ? Math.max(0, Math.ceil(((gameState.matchDeadlineMs ?? 0) - nowMs) / 1000))
    : null;

  return (
    <header className="shrink-0 px-2.5 sm:px-5 py-1.5 sm:py-2 bg-navy-900/95 border-b border-navy-800 space-y-1.5">
      {/* Row 1: Match Clock, Room/Turn, Score & Utility Buttons — ALL visible on both Mobile & Desktop */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <NavalCrestIcon className="w-4 h-4 text-sky-400 hidden sm:block shrink-0" />

          {matchRemainingSec !== null && (
            <div
              title="Tổng thời gian hiệp đấu"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[11px] sm:text-xs font-bold ${
                matchRemainingSec <= 30
                  ? 'bg-rose-500/20 border-rose-400 text-rose-200 animate-pulse'
                  : 'bg-navy-950 border-navy-700 text-amber-300'
              }`}
            >
              <Timer className="w-3 h-3 shrink-0" />
              <span>{formatMmSs(matchRemainingSec)}</span>
            </div>
          )}

          <span className="px-2 py-0.5 rounded-md bg-navy-950 border border-navy-800 text-[11px] sm:text-xs font-medium text-slate-200">
            Lượt {gameState.turnNumber}
          </span>

          <span className="px-2 py-0.5 rounded-md bg-navy-950 border border-navy-800 text-[11px] sm:text-xs font-medium text-slate-300">
            Điểm: <strong className="text-teal-300">{myDamage}</strong>-
            <strong className="text-rose-300">{enemyDamage}</strong>
          </span>

          {onOpenScoreHistory && (
            <button
              type="button"
              onClick={onOpenScoreHistory}
              title="Bấm xem bảng tỉ số kèo đấu trong phòng & lịch sử"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-[11px] sm:text-xs font-bold text-amber-200 transition-colors"
            >
              <Trophy className="w-3 h-3 text-amber-400 shrink-0" />
              <span>
                Kèo{' '}
                {gameState.mySlot === 0
                  ? `${gameState.seriesScore.slot0Wins}-${gameState.seriesScore.slot1Wins}`
                  : `${gameState.seriesScore.slot1Wins}-${gameState.seriesScore.slot0Wins}`}
              </span>
            </button>
          )}

          <span className="hidden md:inline-block px-2 py-0.5 rounded-md bg-navy-850 border border-navy-700 text-[11px] text-slate-400">
            #{gameState.roomCode} • {DIFFICULTY_LABELS[gameState.config.difficulty].name}
          </span>
        </div>

        {/* Right Toolbar Icons */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex items-center gap-1 h-8 px-2 sm:px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-sky-300"
              title="Hướng dẫn chơi"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Hướng dẫn</span>
            </button>
          )}

          {onOpenComms && (
            <button
              type="button"
              onClick={onOpenComms}
              className="relative inline-flex items-center gap-1 h-8 px-2 sm:px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-slate-200"
              title="Nhật ký & Chat"
            >
              <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden md:inline">Nhật ký</span>
              {unreadLogCount > 0 && (
                <span className="px-1 py-0.1 rounded-full bg-sky-500 text-slate-950 font-mono text-[9px] font-bold">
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
            className={`inline-flex items-center gap-1 h-8 px-2 sm:px-2.5 rounded-lg border text-xs font-medium transition-colors ${
              confirmLeave
                ? 'bg-rose-500 text-white border-rose-400'
                : 'bg-navy-850 hover:bg-navy-800 border-navy-700/80 text-slate-300'
            }`}
            title="Rời trận đấu"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{confirmLeave ? 'Thoát?' : 'Thoát'}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Active Turn Pill + 60s Turn Clock + Live Fleet Counts (100% visible on phones!) */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div
          className={`inline-flex items-center gap-2 px-3 py-0.5 rounded-full border text-xs font-semibold ${
            isMyTurn
              ? 'bg-sky-500/15 border-sky-400/60 text-sky-100'
              : 'bg-navy-950 border-navy-800 text-slate-400'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isMyTurn ? 'bg-sky-400 animate-pulse' : 'bg-slate-500'
            }`}
          />
          <span className="truncate max-w-[140px] sm:max-w-none">
            {gameState.phase === 'game_over'
              ? 'Đã kết thúc'
              : isMyTurn
              ? 'Lượt bạn'
              : `${enemy?.name ?? 'Địch'} bắn`}
          </span>

          {gameState.phase === 'battle' && (
            <div className="flex items-center gap-1 pl-1.5 border-l border-navy-700">
              {[0, 1].map((idx) => (
                <span
                  key={idx}
                  className={`w-2 h-2 rounded-sm ${
                    idx < gameState.actionsRemaining
                      ? isMyTurn
                        ? 'bg-sky-400'
                        : 'bg-amber-400'
                      : 'bg-navy-800'
                  }`}
                />
              ))}
              <span className="font-mono text-[11px]">{gameState.actionsRemaining}/2</span>
            </div>
          )}

          {turnRemainingSec !== null && (
            <span
              className={`inline-flex items-center gap-0.5 pl-1.5 border-l border-navy-700 font-mono text-[11px] ${
                turnRemainingSec <= 10 ? 'text-rose-400 font-bold animate-pulse' : 'text-slate-200'
              }`}
            >
              <Clock className="w-3 h-3" />
              {turnRemainingSec}s
            </span>
          )}
        </div>

        {/* Fleet survival info visible on BOTH Mobile & Desktop */}
        <div className="flex items-center gap-2 text-[11px] text-slate-300">
          {enemy && !enemy.isAi && !enemy.connected && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300">
              <WifiOff className="w-3 h-3" />
              Mất mạng
            </span>
          )}
          <span>
            Tàu ta: <strong className="text-teal-300">{aliveOwn}/{totalOwn}</strong>
          </span>
          <span className="text-navy-700">•</span>
          <span>
            {gameState.config.difficulty === 'silent_sea' ? (
              <span>
                Địch: <strong className="text-amber-300">Ẩn ({gameState.enemyTotalShips})</strong>
              </span>
            ) : (
              <span>
                Hạ địch:{' '}
                <strong className="text-sky-300">
                  {gameState.enemySunkShips.length}/{gameState.enemyTotalShips}
                </strong>
              </span>
            )}
          </span>
        </div>
      </div>
    </header>
  );
};
