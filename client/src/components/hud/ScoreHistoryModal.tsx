import React, { useEffect, useState } from 'react';
import { Crown, History, Loader2, LogIn, RotateCcw, Trash2, Trophy, X } from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  type AccountMatchRecord,
  type ClientGameState,
  type LeaderboardEntry,
  type UserAccountPublic,
} from '@naval-command/shared';
import { apiFetchLeaderboard } from '../../auth/authClient';
import {
  computePersonalStats,
  type PersonalMatchEntry,
} from '../../storage/matchHistoryStore';

interface ScoreHistoryModalProps {
  open: boolean;
  onClose: () => void;
  gameState: ClientGameState | null;
  authUser: UserAccountPublic | null;
  accountMatches: AccountMatchRecord[];
  personalHistory: PersonalMatchEntry[];
  onClearPersonalHistory: () => void;
  onResetRoomScore?: () => void;
  onOpenAccount?: () => void;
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
      return 'Hoà';
  }
}

function computeCloudStats(entries: AccountMatchRecord[]) {
  const total = entries.length;
  let wins = 0;
  let losses = 0;
  let draws = 0;
  for (const e of entries) {
    if (e.result === 'win') wins += 1;
    else if (e.result === 'loss') losses += 1;
    else draws += 1;
  }
  let bestStreak = 0;
  let run = 0;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].result === 'win') {
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else {
      run = 0;
    }
  }
  const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
  return { total, wins, losses, draws, winRate, bestStreak };
}

export const ScoreHistoryModal: React.FC<ScoreHistoryModalProps> = ({
  open,
  onClose,
  gameState,
  authUser,
  accountMatches,
  personalHistory,
  onClearPersonalHistory,
  onResetRoomScore,
  onOpenAccount,
}) => {
  const [tab, setTab] = useState<'room' | 'personal' | 'leaderboard'>(() =>
    gameState ? 'room' : 'personal'
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmResetRoom, setConfirmResetRoom] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingLb, setLoadingLb] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(gameState ? 'room' : 'personal');
      setConfirmClear(false);
      setConfirmResetRoom(false);
    }
  }, [open, gameState !== null]);

  useEffect(() => {
    if (!open || tab !== 'leaderboard') return;
    let active = true;
    setLoadingLb(true);
    void apiFetchLeaderboard(50).then((res) => {
      if (!active) return;
      setLoadingLb(false);
      if (res.ok) setLeaderboard(res.leaderboard);
    });
    return () => {
      active = false;
    };
  }, [open, tab]);

  if (!open) return null;

  const stats = authUser
    ? computeCloudStats(accountMatches)
    : computePersonalStats(personalHistory);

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
  const matchCountLabel = authUser ? accountMatches.length : personalHistory.length;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-navy-900 border border-navy-700 rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-navy-800 shrink-0">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            <h2 className="text-sm sm:text-base font-bold text-white">
              Tỉ Số, Lịch Sử Đấu & Bảng Xếp Hạng ELO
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

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-5 pt-3 shrink-0">
          <div
            className={`grid ${
              gameState ? 'grid-cols-3' : 'grid-cols-2'
            } gap-1 p-1 rounded-xl bg-navy-950 border border-navy-800`}
          >
            {gameState && (
              <button
                type="button"
                onClick={() => setTab('room')}
                className={`py-2 px-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors truncate ${
                  tab === 'room'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Phòng #{gameState.roomCode}
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('personal')}
              className={`py-2 px-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors truncate ${
                tab === 'personal'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Lịch sử ({matchCountLabel})
            </button>
            <button
              type="button"
              onClick={() => setTab('leaderboard')}
              className={`py-2 px-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors truncate ${
                tab === 'leaderboard'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              BXH Rank ELO
            </button>
          </div>
        </div>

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
                    <div className="text-[11px] text-slate-500">
                      Bạn
                      {gameState.players[mySlot]?.elo !== undefined
                        ? ` • ${gameState.players[mySlot]?.elo} ELO`
                        : ''}
                    </div>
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
                    <div className="text-[11px] text-slate-500">
                      Đối thủ
                      {gameState.players[enemySlot]?.elo !== undefined
                        ? ` • ${gameState.players[enemySlot]?.elo} ELO`
                        : ''}
                    </div>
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
              {isHost &&
                onResetRoomScore &&
                (myRoomWins > 0 || enemyRoomWins > 0 || roomDraws > 0) && (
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
                        {confirmResetRoom
                          ? 'Bấm lần nữa xác nhận về 0-0'
                          : 'Đặt lại tỉ số phòng về 0-0'}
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
                      const myDelta =
                        mySlot === 0 ? r.slot0EloDelta : r.slot1EloDelta;

                      return (
                        <div
                          key={`${r.roundNumber}-${r.finishedAt}`}
                          className="p-3 rounded-xl bg-navy-950 border border-navy-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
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
                              {myDelta !== undefined && myDelta !== 0 && (
                                <span
                                  className={`font-mono font-bold text-[11px] ${
                                    myDelta > 0 ? 'text-teal-300' : 'text-rose-300'
                                  }`}
                                >
                                  ({myDelta > 0 ? `+${myDelta}` : myDelta} ELO)
                                </span>
                              )}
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
          ) : tab === 'personal' ? (
            <>
              {/* Account Cloud Sync Status Banner */}
              {authUser ? (
                <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-400/35 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-teal-200">
                      Đã đồng bộ Cloud: {authUser.displayName} (@{authUser.username})
                    </span>
                    <div className="text-[11px] text-slate-300">
                      Quân hàm: <strong>{authUser.rankTitle}</strong> • Điểm xếp hạng:{' '}
                      <strong className="text-amber-300">{authUser.elo} ELO</strong>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-teal-500/20 text-[11px] font-semibold text-teal-200">
                    Lưu vĩnh viễn đa thiết bị
                  </span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-400/35 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-200">
                    Đang xem lịch sử tạm trên trình duyệt (Chế độ Khách). Đăng nhập để lưu vĩnh viễn & tính điểm ELO!
                  </span>
                  {onOpenAccount && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAccount();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1 shrink-0"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Đăng nhập / Tạo TK</span>
                    </button>
                  )}
                </div>
              )}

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
                  <div className="text-[11px] text-slate-400">
                    {authUser ? 'Điểm Rank ELO' : 'Chuỗi thắng kỷ lục'}
                  </div>
                  <div className="text-lg font-bold text-amber-300 mt-0.5 font-mono">
                    {authUser ? authUser.elo : `${stats.bestStreak} trận`}
                  </div>
                </div>
              </div>

              {authUser ? (
                /* Cloud Account Matches */
                accountMatches.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500 bg-navy-950/60 rounded-xl border border-navy-800">
                    Tài khoản của bạn chưa có trận đấu nào. Hãy vào phòng khai hoả ngay!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {accountMatches.map((item) => (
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
                            {item.mode === 'online' && item.eloDelta !== 0 && (
                              <span
                                className={`font-mono font-bold text-[11px] ${
                                  item.eloDelta > 0 ? 'text-teal-300' : 'text-rose-300'
                                }`}
                              >
                                ({item.eloDelta > 0 ? `+${item.eloDelta}` : item.eloDelta} ELO)
                              </span>
                            )}
                            <span className="px-1.5 py-0.5 rounded bg-navy-800 text-[10px] text-slate-300">
                              {item.gameName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Phòng #{item.roomCode} (Ván {item.roundNumber}) • Map{' '}
                            {item.mapSize.replace('x', '×')} • {item.turns} lượt •{' '}
                            {reasonLabel(item.reason)} • {formatDateTime(item.playedAt)}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="font-mono font-bold text-slate-200">
                            Điểm: <span className="text-teal-300">{item.myScore}</span> -{' '}
                            <span className="text-rose-300">{item.enemyScore}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            ELO: {item.eloAfter}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                /* Local Guest Matches */
                <>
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
            </>
          ) : (
            /* Competitive ELO Leaderboard Tab */
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-navy-950 border border-navy-800 text-xs text-slate-300 flex items-center justify-between gap-2">
                <span>
                  Điểm khởi điểm: <strong className="text-white">1000 ELO</strong> • Chỉ tính các trận{' '}
                  <strong className="text-sky-300">Đấu Online 2 Người (PvP)</strong> công bằng.
                </span>
              </div>

              {loadingLb ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                  <span>Đang tải Bảng xếp hạng Đô Đốc...</span>
                </div>
              ) : leaderboard.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 bg-navy-950/60 rounded-xl border border-navy-800">
                  Chưa có Đô đốc nào ghi danh trên Bảng xếp hạng. Hãy tạo tài khoản để chiếm Top #1!
                </div>
              ) : (
                <div className="space-y-2">
                  {leaderboard.map((entry) => {
                    const isMe = authUser?.id === entry.userId;
                    return (
                      <div
                        key={entry.userId}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                          isMe
                            ? 'bg-sky-500/15 border-sky-400/60'
                            : 'bg-navy-950 border-navy-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-lg font-mono font-bold flex items-center justify-center shrink-0 ${
                              entry.rank === 1
                                ? 'bg-amber-400 text-slate-950'
                                : entry.rank === 2
                                ? 'bg-slate-300 text-slate-950'
                                : entry.rank === 3
                                ? 'bg-amber-700 text-white'
                                : 'bg-navy-800 text-slate-300'
                            }`}
                          >
                            {entry.rank === 1 ? <Crown className="w-4 h-4" /> : `#${entry.rank}`}
                          </div>

                          <div
                            style={{ backgroundColor: entry.avatarColor }}
                            className="w-7 h-7 rounded-lg text-slate-950 font-bold text-[11px] flex items-center justify-center shrink-0"
                          >
                            {entry.displayName.slice(0, 2).toUpperCase()}
                          </div>

                          <div className="min-w-0">
                            <div className="font-bold text-white truncate flex items-center gap-1.5">
                              <span>{entry.displayName}</span>
                              {isMe && (
                                <span className="px-1.5 py-0.2 rounded bg-sky-400 text-slate-950 text-[10px] font-bold">
                                  BẠN
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              @{entry.username} • {entry.rankTitle}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono text-sm font-bold text-amber-300">
                            {entry.elo} ELO
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            PvP: <span className="text-teal-300">{entry.pvpWins}T</span> -{' '}
                            <span className="text-rose-300">{entry.pvpLosses}B</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
