import React, { useEffect, useState } from 'react';
import {
  Bot,
  HelpCircle,
  Loader2,
  LogIn,
  ShieldCheck,
  Swords,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import {
  DEFAULT_ROOM_CONFIG,
  DIFFICULTY_LABELS,
  MAP_PRESETS,
  type AiDifficulty,
  type DifficultyMode,
  type MapSizeId,
  type RoomConfig,
  type UserAccountPublic,
} from '@naval-command/shared';
import { soundEngine } from '../../audio/soundEngine';
import { AudioControlPopover } from '../hud/AudioControlPopover';
import { ThemePickerPopover } from '../hud/ThemePickerPopover';
import { NavalCrestIcon } from '../icons/TacticalIcons';

export interface CommandLobbyProps {
  initialJoinCode?: string;
  isQuickMatching: boolean;
  onCreateRoom: (playerName: string, config: RoomConfig) => Promise<{ ok: boolean; error?: string }>;
  onJoinRoom: (roomCode: string, playerName: string) => Promise<{ ok: boolean; error?: string }>;
  onQuickMatch: (playerName: string, preferredMapSize: MapSizeId) => Promise<{ ok: boolean; error?: string }>;
  onCancelQuickMatch: () => void;
  onOpenGuide?: () => void;
  onOpenHistory?: () => void;
  onOpenAccount?: () => void;
  authUser?: UserAccountPublic | null;
  historyCount?: number;
}

type LobbyMode = 'vs_ai' | 'create_2p' | 'join';

const CALLSIGN_KEY = 'naval_command_callsign';

function loadCallsign(): string {
  try {
    const saved = localStorage.getItem(CALLSIGN_KEY);
    if (saved && saved.trim()) return saved.trim().slice(0, 20);
  } catch {
    // ignore
  }
  const fallback = `Chỉ Huy ${Math.floor(10 + Math.random() * 89)}`;
  try {
    localStorage.setItem(CALLSIGN_KEY, fallback);
  } catch {
    // ignore
  }
  return fallback;
}

export const CommandLobby: React.FC<CommandLobbyProps> = ({
  initialJoinCode,
  isQuickMatching,
  onCreateRoom,
  onJoinRoom,
  onQuickMatch,
  onCancelQuickMatch,
  onOpenGuide,
  onOpenHistory,
  onOpenAccount,
  authUser = null,
  historyCount = 0,
}) => {
  const [mode, setMode] = useState<LobbyMode>(() => (initialJoinCode ? 'join' : 'vs_ai'));
  const [callsign, setCallsign] = useState<string>(loadCallsign);
  const [mapSize, setMapSize] = useState<MapSizeId>(DEFAULT_ROOM_CONFIG.mapSize);
  const [difficulty, setDifficulty] = useState<DifficultyMode>(DEFAULT_ROOM_CONFIG.difficulty);
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('medium');
  const [roomCode, setRoomCode] = useState<string>(initialJoinCode ?? '');
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialJoinCode) {
      setMode('join');
      setRoomCode(initialJoinCode);
    }
  }, [initialJoinCode]);

  const saveName = (val: string) => {
    setCallsign(val);
    try {
      if (val.trim()) localStorage.setItem(CALLSIGN_KEY, val.trim().slice(0, 20));
    } catch {
      // ignore
    }
  };

  const validName = authUser ? authUser.displayName : callsign.trim() || 'Chỉ Huy';

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMsg(null);
    setBusy(true);

    try {
      if (mode === 'vs_ai') {
        const res = await onCreateRoom(validName, {
          mapSize,
          difficulty,
          turnTimerSeconds: 60,
          vsAi: true,
          aiDifficulty,
        });
        if (!res.ok) setErrorMsg(res.error ?? 'Không thể bắt đầu ván đấu.');
      } else if (mode === 'create_2p') {
        const res = await onCreateRoom(validName, {
          mapSize,
          difficulty,
          turnTimerSeconds: 60,
          vsAi: false,
          aiDifficulty: 'medium',
        });
        if (!res.ok) setErrorMsg(res.error ?? 'Không thể tạo phòng.');
      } else {
        if (!roomCode.trim()) {
          setErrorMsg('Vui lòng nhập mã phòng 6 ký tự.');
          return;
        }
        const res = await onJoinRoom(roomCode.trim().toUpperCase(), validName);
        if (!res.ok) setErrorMsg(res.error ?? 'Không tìm thấy phòng.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleQuick = async () => {
    if (busy) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await onQuickMatch(validName, mapSize);
      if (!res.ok) setErrorMsg(res.error ?? 'Không thể tìm trận lúc này.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-3 py-4 sm:px-6">
      <div className="max-w-md w-full space-y-3">
        {/* Minimal Top Header Card */}
        <header className="bg-navy-900 border border-navy-700/80 rounded-2xl px-3.5 py-2.5 shadow-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
              <NavalCrestIcon className="w-4 h-4" />
            </div>
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
              Naval Command with Citron
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenHistory && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onOpenHistory();
                }}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-semibold text-amber-300 transition-colors"
                title="Lịch sử đấu & Bảng xếp hạng ELO"
              >
                <Trophy className="w-3.5 h-3.5" />
                {historyCount > 0 ? <span>{historyCount}</span> : null}
              </button>
            )}

            <ThemePickerPopover />
            <AudioControlPopover />

            {onOpenGuide && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onOpenGuide();
                }}
                title="Hướng dẫn luật chơi & loại đạn"
                className="w-8 h-8 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 flex items-center justify-center text-slate-300 hover:text-white transition-colors"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Main Minimalist Card */}
        <main className="bg-navy-900 border border-navy-700/80 rounded-2xl shadow-2xl p-4 sm:p-5 space-y-4">
          <p className="text-xs text-center text-slate-300 leading-relaxed pb-2 border-b border-navy-800">
            Hãy có những phút giây thú vị và vui vẻ cùng với đồng đội của bạn!{' '}
            <strong className="text-sky-300">Merci</strong>
          </p>

          {/* Commander Account / Guest Bar */}
          {authUser ? (
            <div className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-navy-950 border border-teal-500/35">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  style={{ backgroundColor: authUser.avatarColor }}
                  className="w-8 h-8 rounded-lg text-slate-950 font-bold text-xs flex items-center justify-center shrink-0"
                >
                  {authUser.displayName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs sm:text-sm font-bold text-white truncate">
                      {authUser.displayName}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-[10px] font-mono font-bold text-amber-300 shrink-0">
                      {authUser.elo} ELO
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    @{authUser.username} • {authUser.rankTitle}
                  </div>
                </div>
              </div>

              {onOpenAccount && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onOpenAccount();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700 text-[11px] font-semibold text-sky-300 shrink-0 transition-colors inline-flex items-center gap-1"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Hồ sơ</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2 px-3 h-10 rounded-xl bg-navy-950 border border-navy-800 min-w-0">
                <User className="w-4 h-4 text-sky-400 shrink-0" />
                <input
                  type="text"
                  maxLength={20}
                  value={callsign}
                  onChange={(e) => saveName(e.target.value)}
                  placeholder="Tên của bạn"
                  className="bg-transparent text-xs sm:text-sm font-semibold text-white placeholder:text-slate-500 focus:outline-none w-full"
                />
              </div>
              {onOpenAccount && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onOpenAccount();
                  }}
                  className="h-10 px-3 rounded-xl bg-navy-850 hover:bg-navy-800 border border-navy-700 text-xs font-semibold text-sky-300 shrink-0 inline-flex items-center gap-1.5 transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Đăng nhập</span>
                </button>
              )}
            </div>
          )}

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-navy-950 border border-navy-800">
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                setMode('vs_ai');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                mode === 'vs_ai'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-navy-900'
              }`}
            >
              <Bot className="w-4 h-4 shrink-0" />
              <span>Đấu Máy</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                setMode('create_2p');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                mode === 'create_2p'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-navy-900'
              }`}
            >
              <Swords className="w-4 h-4 shrink-0" />
              <span>Tạo phòng</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                setMode('join');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                mode === 'join'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-navy-900'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Vào phòng</span>
            </button>
          </div>

          <form onSubmit={handleStart} className="space-y-3.5">
            {mode !== 'join' ? (
              <>
                {/* Map Size */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-400">Bản đồ</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['12x12', '16x16', '20x20'] as MapSizeId[]).map((size) => {
                      const active = mapSize === size;
                      const p = MAP_PRESETS[size];
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => {
                            soundEngine.play('click');
                            setMapSize(size);
                          }}
                          className={`py-2 px-2 rounded-xl border text-center transition-all ${
                            active
                              ? 'bg-sky-500/15 border-sky-400 text-white'
                              : 'bg-navy-950/70 border-navy-800 text-slate-300 hover:border-navy-700'
                          }`}
                        >
                          <div className="font-mono text-xs sm:text-sm font-bold">
                            {size.replace('x', '×')}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {p.fleet.length} tàu
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Difficulty / Fog */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-400">Chế độ trinh sát</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['standard', 'encrypted', 'silent_sea'] as DifficultyMode[]).map((d) => {
                      const active = difficulty === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          title={DIFFICULTY_LABELS[d].desc}
                          onClick={() => {
                            soundEngine.play('click');
                            setDifficulty(d);
                          }}
                          className={`py-2 px-2 rounded-xl border text-xs font-medium transition-all ${
                            active
                              ? 'bg-sky-500/15 border-sky-400 text-white'
                              : 'bg-navy-950/70 border-navy-800 text-slate-300 hover:border-navy-700'
                          }`}
                        >
                          {DIFFICULTY_LABELS[d].name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* AI Level */}
                {mode === 'vs_ai' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-400">Độ khó Máy</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'easy', label: 'Cơ bản' },
                          { id: 'medium', label: 'Chuẩn' },
                          { id: 'hard', label: 'Cao cấp' },
                        ] as Array<{ id: AiDifficulty; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundEngine.play('click');
                            setAiDifficulty(opt.id);
                          }}
                          className={`py-2 px-2.5 rounded-xl border text-xs font-medium transition-all ${
                            aiDifficulty === opt.id
                              ? 'bg-sky-500/15 border-sky-400 text-white'
                              : 'bg-navy-950/70 border-navy-800 text-slate-300 hover:border-navy-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* Join Mode */
              <div className="space-y-3">
                <input
                  type="text"
                  maxLength={8}
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="NHẬP MÃ PHÒNG"
                  className="w-full h-12 px-4 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none font-mono text-lg font-bold tracking-widest text-center text-white uppercase placeholder:text-slate-500"
                />

                {!isQuickMatching ? (
                  <button
                    type="button"
                    onClick={handleQuick}
                    disabled={busy}
                    className="w-full h-10 rounded-xl bg-navy-850 hover:bg-navy-800 border border-navy-700 text-xs font-semibold text-slate-200 transition-colors"
                  >
                    Ghép trận ngẫu nhiên ({mapSize.replace('x', '×')})
                  </button>
                ) : (
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-sky-500/10 border border-sky-400/40 text-xs text-sky-200">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                      Đang tìm người chơi...
                    </span>
                    <button
                      type="button"
                      onClick={onCancelQuickMatch}
                      className="px-2.5 py-1 rounded-lg bg-navy-900 hover:bg-navy-800 text-slate-200 font-medium"
                    >
                      Huỷ
                    </button>
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || isQuickMatching}
              className="w-full h-11 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition-all flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'vs_ai'
                  ? 'Vào trận ngay'
                  : mode === 'create_2p'
                  ? 'Tạo phòng'
                  : 'Vào phòng'}
              </span>
            </button>
          </form>
        </main>
      </div>
    </div>
  );
};
