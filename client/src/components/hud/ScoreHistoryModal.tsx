import React, { useEffect, useState } from 'react';
import { History, RotateCcw, Trash2, Trophy, X } from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  type ClientGameState,
} from '@naval-command/shared';
import {
  computePersonalStats,
  type PersonalMatchEntry,
} from '../../storage/matchHistoryStore';

interface ScoreHistoryModalProps {
  open: boolean;
  onClose: () => void;
  gameState: ClientGameState | null;
  personalHistory: PersonalMatchEntry[];
  onClearPersonalHistory: () => void;
  onResetRoomScore?: () => void;
}

function formatDateTime(ts: number): string {
  try {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    return `${hh}:${mm} ${dd}/${mo}`;
  } catch {
    return '';
  }
}

function reasonLabel(reason: 'elimination' | 'forfeit' | 'time_up' | 'draw'): string {
  switch (reason) {
    case 'elimination':
      return 'Hạ sạch tàu';
    case 'time_up':
      return 'Thắng điểm giờ';
    case 'forfeit':
      return 'Đối thủ thoát';
    case 'draw':
      return 'Hoà điểm giờ';
  }
}

export const ScoreHistoryModal: React.FC<ScoreHistoryModalProps> = ({
  open,
  onClose,
  gameState,
  personalHistory,
  onClearPersonalHistory,
  onResetRoomScore,
}) => {
  const [tab, setTab] = useState<'room' | 'personal'>(() =>
    gameState ? 'room' : 'personal'
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmResetRoom, setConfirmResetRoom] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(gameState ? 'room' : 'personal');
      setConfirmClear(false);
      setConfirmResetRoom(false);
    }
  }, [open, gameState !== null]);

  if (!open) return null;

  const stats = computePersonalStats(personalHistory);

  const mySlot = gameState?.mySlot ?? 0;
  const enemySlot: 0 | 1 = mySlot === 0 ? 1 : 0;
  const myName = gameState?.players[mySlot]?.name ?? 'Bạn';
  const enemyName = gameState?.players[enemySlot]?.name ?? 'Đối phương';
  const myRoomWins = gameState
    ? mySlot === 0
      ? gameState.seriesScore.slot0Wins
      : gameState.seriesScore.slot1Wins
    : 0;
  const enemyRoomWins = gameState
    ? mySlot === 0
      ? gameState.seriesScore.slot1Wins
      : gameState.seriesScore.slot0Wins
    : 0;
  const roomDraws = gameState?.seriesScore.draws ?? 0;
  const roomRounds = gameState ? [...gameState.seriesScore.rounds].reverse() : [];
  const isHost = gameState?.mySlot === 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-navy-900 border border-navy-700 rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-navy-800 shrink-0">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            <h2 className="text-sm sm:text-base font-bold text-white">
              Bảng Tỉ Số & Lịch Sử Trận Đấu
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-navy-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs if inside a room */}
        {gameState && (
          <div className="px-4 sm:px-5 pt-3 shrink-0">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-navy-950 border border-navy-800">
              <button
                type="button"
                onClick={() => setTab('room')}
                className={`py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                  tab === 'room'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Tỉ số Phòng #{gameState.roomCode}
              </button>
              <button
                type="button"
                onClick={() => setTab('personal')}
                className={`py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                  tab === 'personal'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Lịch sử cá nhân ({personalHistory.length})
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 min-h-0 space-y-4">
          {tab === 'room' && gameState ? (
            <>
              {/* Big Room Series Score Banner */}
              <div className="p-4 rounded-2xl bg-navy-950 border border-navy-800 text-center space-y-2">
                <div className="text-[11px] font-medium text-slate-400">
                  Kèo đối đầu trực tiếp • Đang ở Ván #{gameState.seriesScore.roundNumber}
                </div>

                <div className="grid grid-cols-3 items-center gap-2">
                  <div className="space-y-0.5">
                    <div className="text-xs sm:text-sm font-semibold text-teal-300 truncate">
                      {myName}
                    </div>
                    <div className="text-[11px] text-slate-500">Bạn</div>
                  </div>

                  <div className="font-mono text-2xl sm:text-3xl font-bold text-white">
                    <span className="text-teal-300">{myRoomWins}</span>
                    <span className="mx-2 text-slate-500">-</span>
                    <span className="text-rose-300">{enemyRoomWins}</span>
                  </div>

                  <div className="space-y-0.5">
                    <div className="text-xs sm:text-sm font-semibold text-rose-300 truncate">
                      {enemyName}
                    </div>
                    <div className="text-[11px] text-slate-500">Đối thủ</div>
                  </div>
                </div>

                {roomDraws > 0 && (
                  <div className="text-xs text-amber-300">Hoà: {roomDraws} ván</div>
                )}

                <div className="text-[11px] text-slate-400 pt-1">
                  Quy tắc công bằng: Người thua ván trước sẽ được quyền khai hoả trước ở ván tiếp theo!
                </div>
              </div>

              {/* Host Reset Score Option */}
              {isHost && onResetRoomScore && (myRoomWins > 0 || enemyRoomWins > 0 || roomDraws > 0) && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmResetRoom) {
                        setConfirmResetRoom(true);
                        return;
                      }
                      onResetRoomScore();
                      setConfirmResetRoom(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      confirmResetRoom
                        ? 'bg-rose-500 text-white border-rose-400'
                        : 'bg-navy-850 hover:bg-navy-800 border-navy-700 text-slate-300'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>
                      {confirmResetRoom ? 'Bấm lần nữa xác nhận về 0-0' : 'Đặt lại tỉ số phòng về 0-0'}
                    </span>
                  </button>
                </div>
              )}

              {/* List of Rounds Played in this Room */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300">
                  Chi tiết các ván trong phòng ({roomRounds.length})
                </div>

                {roomRounds.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 bg-navy-950/60 rounded-xl border border-navy-800">
                    Chưa có ván đấu nào hoàn tất trong phòng này.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {roomRounds.map((r) => {
                      const iWon = r.winnerSlot === mySlot;
                      const isDraw = r.winnerSlot === null || r.winReason === 'draw';
                      const myDmg = mySlot === 0 ? r.slot0Damage : r.slot1Damage;
                      const enDmg = mySlot === 0 ? r.slot1Damage : r.slot0Damage;
                      const mySk = mySlot === 0 ? r.slot0Sunk : r.slot1Sunk;
                      const enSk = mySlot === 0 ? r.slot1Sunk : r.slot0Sunk;

                      return (
                        <div
                          key={`${r.roundNumber}-${r.finishedAt}`}
                          className="p-3 rounded-xl bg-navy-950 border border-navy-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-200">
                                Ván #{r.roundNumber}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                                  isDraw
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : iWon
                                    ? 'bg-teal-500/20 text-teal-300'
                                    : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {isDraw ? 'HOÀ' : iWon ? 'THẮNG' : 'THUA'}
                              </span>
                              <span className="text-slate-400 text-[11px]">
                                {reasonLabel(r.winReason)}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Map {r.mapSize.replace('x', '×')} • {r.turnsPlayed} lượt •{' '}
                              {formatDateTime(r.finishedAt)}
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="font-mono font-bold text-slate-200">
                              Điểm nổ: <span className="text-teal-300">{myDmg}</span> -{' '}
                              <span className="text-rose-300">{enDmg}</span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Tàu hạ: {mySk} - {enSk}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Personal Match History Tab */
            <>
              {/* 4 Summary Stat Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-3 rounded-xl bg-navy-950 border border-navy-800 text-center">
                  <div className="text-[11px] text-slate-400">Tổng số trận</div>
                  <div className="text-lg font-bold text-white mt-0.5">{stats.total}</div>
                </div>
                <div className="p-3 rounded-xl bg-navy-950 border border-navy-800 text-center">
                  <div className="text-[11px] text-slate-400">Tỷ lệ thắng</div>
                  <div className="text-lg font-bold text-sky-300 mt-0.5">{stats.winRate}%</div>
                </div>
                <div className="p-3 rounded-xl bg-navy-950 border border-navy-800 text-center">
                  <div className="text-[11px] text-slate-400">Thắng / Thua / Hoà</div>
                  <div className="text-sm font-bold text-white mt-1 font-mono">
                    <span className="text-teal-300">{stats.wins}</span> /{' '}
                    <span className="text-rose-300">{stats.losses}</span> /{' '}
                    <span className="text-amber-300">{stats.draws}</span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-navy-950 border border-navy-800 text-center">
                  <div className="text-[11px] text-slate-400">Chuỗi thắng kỷ lục</div>
                  <div className="text-lg font-bold text-amber-300 mt-0.5">
                    {stats.bestStreak} trận
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-sky-400" />
                  50 Trận gần nhất trên thiết bị này
                </span>

                {personalHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmClear) {
                        setConfirmClear(true);
                        return;
                      }
                      onClearPersonalHistory();
                      setConfirmClear(false);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                      confirmClear
                        ? 'bg-rose-500 text-white border-rose-400'
                        : 'bg-navy-850 hover:bg-navy-800 border-navy-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{confirmClear ? 'Xác nhận xoá hết?' : 'Xoá lịch sử'}</span>
                  </button>
                )}
              </div>

              {personalHistory.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 bg-navy-950/60 rounded-xl border border-navy-800">
                  Chưa có lịch sử trận đấu nào được ghi nhận trên thiết bị này.
                </div>
              ) : (
                <div className="space-y-2">
                  {personalHistory.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-navy-950 border border-navy-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                              item.result === 'win'
                                ? 'bg-teal-500/20 text-teal-300'
                                : item.result === 'loss'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {item.result === 'win'
                              ? 'THẮNG'
                              : item.result === 'loss'
                              ? 'THUA'
                              : 'HOÀ'}
                          </span>
                          <span className="font-semibold text-white">
                            vs {item.opponentName}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            ({reasonLabel(item.winReason)})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Phòng #{item.roomCode} (Ván {item.roundNumber}) • Map{' '}
                          {item.mapSize.replace('x', '×')} •{' '}
                          {DIFFICULTY_LABELS[item.difficulty].name} • {item.turnsPlayed} lượt •{' '}
                          {formatDateTime(item.finishedAt)}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-mono font-bold text-slate-200">
                          Điểm nổ: <span className="text-teal-300">{item.myDamage}</span> -{' '}
                          <span className="text-rose-300">{item.enemyDamage}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Tàu hạ: {item.mySunk} - {item.enemySunk}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
