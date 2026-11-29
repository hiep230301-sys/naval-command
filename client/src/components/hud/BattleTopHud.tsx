import React, { useEffect, useState } from 'react';
import { Clock, HelpCircle, LogOut, MessageSquare, Timer, WifiOff } from 'lucide-react';
import { DIFFICULTY_LABELS, type ClientGameState } from '@naval-command/shared';
import { AudioControlPopover } from './AudioControlPopover';
import { NavalCrestIcon } from '../icons/TacticalIcons';

export interface BattleTopHudProps {
  gameState: ClientGameState;
  unreadLogCount?: number;
  onOpenComms?: () => void;
  onOpenGuide?: () => void;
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
    <header className="shrink-0 px-3 sm:px-5 py-2 bg-navy-900/95 border-b border-navy-800 flex flex-wrap items-center justify-between gap-2">
      {/* Left: Match Timer + Room + Score */}
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5 text-white font-bold text-sm mr-1">
          <NavalCrestIcon className="w-4 h-4 text-sky-400" />
          <span className="hidden xl:inline">NAVAL COMMAND</span>
        </div>

        {matchRemainingSec !== null && (
          <div
            title="Tổng thời gian hiệp đấu — Hết giờ bên nào bắn trúng nhiều đốt tàu hơn sẽ thắng!"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-xs font-bold ${
              matchRemainingSec <= 30
                ? 'bg-rose-500/20 border-rose-400 text-rose-200 animate-pulse'
                : 'bg-navy-950 border-navy-700 text-amber-300'
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            <span>Hiệp: {formatMmSs(matchRemainingSec)}</span>
          </div>
        )}

        <div
          title="Điểm sát thương (Số đốt tàu đã bắn nổ — dùng để phân thắng bại nếu hết giờ hiệp đấu)"
          className="px-2.5 py-1 rounded-lg bg-navy-950 border border-navy-800 text-xs font-medium text-slate-300"
        >
          Điểm nổ: <strong className="text-teal-300">{myDamage}</strong>
          <span className="mx-1 text-slate-500">-</span>
          <strong className="text-rose-300">{enemyDamage}</strong>
        </div>

        <span
          title={DIFFICULTY_LABELS[gameState.config.difficulty].desc}
          className="hidden md:inline-block px-2 py-0.5 rounded bg-navy-850 border border-navy-700 text-[11px] text-slate-400"
        >
          Lượt {gameState.turnNumber} • {DIFFICULTY_LABELS[gameState.config.difficulty].name}
        </span>
      </div>

      {/* Center: Active Turn & 60s Idle Timer */}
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
              ? 'Hiệp đấu đã kết thúc'
              : isMyTurn
              ? 'Lượt của bạn'
              : `${enemy?.name ?? 'Đối phương'} đang bắn`}
          </span>

          {gameState.phase === 'battle' && (
            <div
              className="flex items-center gap-1 pl-2 border-l border-navy-700"
              title="Mỗi lượt có 2 hành động bắn — Bắn trúng tàu địch không bị trừ hành động!"
            >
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

          {turnRemainingSec !== null && (
            <span
              title="Quá 60 giây không thao tác sẽ bị tự động bỏ qua lượt!"
              className={`inline-flex items-center gap-1 pl-2 border-l border-navy-700 font-mono text-xs ${
                turnRemainingSec <= 10 ? 'text-rose-400 font-bold animate-pulse' : 'text-slate-200'
              }`}
            >
              <Clock className="w-3 h-3" />
              {turnRemainingSec}s
            </span>
          )}
        </div>

        {enemy && !enemy.isAi && !enemy.connected && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-[11px] text-rose-300">
            <WifiOff className="w-3 h-3" />
            Rớt mạng
          </span>
        )}
      </div>

      {/* Right: Guide + Comms + Audio + Leave */}
      <div className="flex items-center gap-1.5">
        {onOpenGuide && (
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-sky-300 transition-colors"
            title="Xem hướng dẫn cách dùng đạn & thuỷ lôi"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Hướng dẫn</span>
          </button>
        )}

        {onOpenComms && (
          <button
            type="button"
            onClick={onOpenComms}
            className="relative inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-slate-200 transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden md:inline">Nhật ký & Chat</span>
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
          className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
            confirmLeave
              ? 'bg-rose-500 text-white border-rose-400'
              : 'bg-navy-850 hover:bg-navy-800 border-navy-700/80 text-slate-300'
          }`}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{confirmLeave ? 'Xác nhận?' : 'Thoát'}</span>
        </button>
      </div>
    </header>
  );
};
