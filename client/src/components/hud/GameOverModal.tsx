import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, History, LogOut, RotateCcw, Trophy } from 'lucide-react';
import type { ClientGameState } from '@naval-command/shared';
import { soundEngine } from '../../audio/soundEngine';

export interface GameOverModalProps {
  gameState: ClientGameState;
  onRequestRematch: () => void;
  onOpenScoreHistory?: () => void;
  onLeaveRoom: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  gameState,
  onRequestRematch,
  onOpenScoreHistory,
  onLeaveRoom,
}) => {
  const [minimized, setMinimized] = useState(false);
  const playedRef = useRef(false);

  const isDraw = gameState.winnerSlot === null || gameState.winReason === 'draw';
  const won = !isDraw && gameState.winnerSlot === gameState.mySlot;
  const myPlayer = gameState.players[gameState.mySlot];
  const enemy = gameState.players[gameState.mySlot === 0 ? 1 : 0];

  const myDamage =
    gameState.mySlot === 0
      ? gameState.scoreSummary?.slot0Damage ?? 0
      : gameState.scoreSummary?.slot1Damage ?? 0;
  const enemyDamage =
    gameState.mySlot === 0
      ? gameState.scoreSummary?.slot1Damage ?? 0
      : gameState.scoreSummary?.slot0Damage ?? 0;
  const mySunk =
    gameState.mySlot === 0
      ? gameState.scoreSummary?.slot0Sunk ?? 0
      : gameState.scoreSummary?.slot1Sunk ?? 0;
  const enemySunk =
    gameState.mySlot === 0
      ? gameState.scoreSummary?.slot1Sunk ?? 0
      : gameState.scoreSummary?.slot0Sunk ?? 0;

  const latestRound =
    gameState.seriesScore.rounds[gameState.seriesScore.rounds.length - 1];
  const myEloDelta =
    latestRound && gameState.mySlot === 0
      ? latestRound.slot0EloDelta
      : latestRound?.slot1EloDelta;
  const myEloAfter =
    latestRound && gameState.mySlot === 0
      ? latestRound.slot0EloAfter
      : latestRound?.slot1EloAfter;

  useEffect(() => {
    if (playedRef.current) return;
    playedRef.current = true;
    soundEngine.play(won || isDraw ? 'victory' : 'defeat');
  }, [won, isDraw]);

  if (minimized) {
    return (
      <div className="fixed bottom-4 left-4 z-40">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-900 border border-sky-400/50 shadow-2xl text-xs font-semibold text-white"
        >
          <Eye className="w-4 h-4 text-sky-400" />
          <span>Hiện bảng tổng kết trận đấu</span>
        </button>
      </div>
    );
  }

  let subtitle = '';
  if (gameState.winReason === 'forfeit') {
    subtitle = won
      ? 'Đối phương đã rời trận đấu.'
      : 'Bạn đã mất kết nối quá thời gian quy định.';
  } else if (gameState.winReason === 'time_up') {
    subtitle = won
      ? 'Hết giờ hiệp đấu — Bạn giành chiến thắng nhờ gây nhiều sát thương hơn!'
      : 'Hết giờ hiệp đấu — Đối phương dẫn trước điểm sát thương!';
  } else if (isDraw) {
    subtitle = 'Hết giờ hiệp đấu — Hai bên cân tài cân sức bất phân thắng bại!';
  } else {
    subtitle = won
      ? `Bạn đã tiêu diệt toàn bộ hạm đội của ${enemy?.name ?? 'đối phương'} sau ${gameState.turnNumber} lượt!`
      : `${enemy?.name ?? 'Đối phương'} đã đánh chìm toàn bộ hạm đội của bạn sau ${gameState.turnNumber} lượt.`;
  }

  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-navy-900 border border-navy-700 rounded-2xl max-w-md w-full p-6 shadow-2xl text-center space-y-4">
        <div
          className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border ${
            isDraw
              ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
              : won
              ? 'bg-teal-500/15 border-teal-400/40 text-teal-300'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
          }`}
        >
          <Trophy className="w-6 h-6" />
        </div>

        <div className="space-y-1">
          <h2 className="text-xl font-bold text-white">
            {isDraw ? 'Hoà kịch tính!' : won ? 'Chiến thắng!' : 'Hạm đội thất thủ'}
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">{subtitle}</p>
          {myEloDelta !== undefined && myEloAfter !== undefined && !gameState.config.vsAi && (
            <div className="pt-1">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-mono text-xs font-bold ${
                  myEloDelta > 0
                    ? 'bg-teal-500/15 border-teal-400/50 text-teal-300'
                    : myEloDelta < 0
                    ? 'bg-rose-500/15 border-rose-400/50 text-rose-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <span>Rank ELO: {myEloAfter}</span>
                <span>({myEloDelta >= 0 ? `+${myEloDelta}` : myEloDelta})</span>
              </span>
            </div>
          )}
        </div>

        {/* Room Series Score Banner */}
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 flex items-center justify-between gap-2 text-xs">
          <div className="text-left">
            <div className="font-bold text-amber-200">
              Tỉ số Phòng (Sau {gameState.seriesScore.rounds.length} ván):{' '}
              <span className="font-mono text-sm text-white ml-1">
                {gameState.mySlot === 0
                  ? `${gameState.seriesScore.slot0Wins} - ${gameState.seriesScore.slot1Wins}`
                  : `${gameState.seriesScore.slot1Wins} - ${gameState.seriesScore.slot0Wins}`}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              Ván sau người thua được bắn trước
            </div>
          </div>
          {onOpenScoreHistory && (
            <button
              type="button"
              onClick={onOpenScoreHistory}
              className="px-2.5 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 border border-navy-700 text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1 shrink-0"
            >
              <History className="w-3.5 h-3.5" />
              <span>Lịch sử</span>
            </button>
          )}
        </div>

        {/* Score Breakdown Table */}
        <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-navy-950 border border-navy-800 text-xs">
          <div className="space-y-1">
            <div className="text-slate-400 truncate">{myPlayer?.name ?? 'Bạn'}</div>
            <div className="text-base font-bold text-teal-300">{myDamage} đốt nổ</div>
            <div className="text-[11px] text-slate-400">Hạ chìm: {mySunk} tàu</div>
          </div>
          <div className="space-y-1 border-l border-navy-800">
            <div className="text-slate-400 truncate">{enemy?.name ?? 'Đối phương'}</div>
            <div className="text-base font-bold text-rose-300">{enemyDamage} đốt nổ</div>
            <div className="text-[11px] text-slate-400">Hạ chìm: {enemySunk} tàu</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={Boolean(myPlayer?.rematchRequested)}
            onClick={onRequestRematch}
            className="h-10 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              {myPlayer?.rematchRequested ? 'Đang chờ đối thủ...' : 'Đấu lại ván mới'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="h-10 px-3 rounded-xl bg-navy-850 hover:bg-navy-800 border border-navy-700 text-slate-200 font-medium text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>Soi toàn bộ bản đồ</span>
          </button>
        </div>

        {enemy?.rematchRequested && !myPlayer?.rematchRequested && (
          <div className="text-xs text-sky-300">
            {enemy.name} đang mời bạn đấu lại ván mới!
          </div>
        )}

        <button
          type="button"
          onClick={onLeaveRoom}
          className="w-full h-9 rounded-xl bg-navy-950 hover:bg-navy-850 border border-navy-800 text-xs text-slate-400 hover:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Về sảnh chính</span>
        </button>
      </div>
    </div>
  );
};
