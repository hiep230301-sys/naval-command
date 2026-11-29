import React, { useEffect, useState } from 'react';
import {
  Bot,
  Clock,
  HelpCircle,
  History,
  Loader2,
  Swords,
  User,
  Users,
} from 'lucide-react';
import {
  DEFAULT_ROOM_CONFIG,
  DIFFICULTY_LABELS,
  MAP_PRESETS,
  SHIP_DEFINITIONS,
  type AiDifficulty,
  type DifficultyMode,
  type MapSizeId,
  type RoomConfig,
} from '@naval-command/shared';
import { soundEngine } from '../../audio/soundEngine';
import { AudioControlPopover } from '../hud/AudioControlPopover';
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

  const preset = MAP_PRESETS[mapSize];
  const matchMinutes = Math.round(preset.matchDurationSeconds / 60);
  const totalCells = preset.fleet.reduce(
    (sum, s) => sum + SHIP_DEFINITIONS[s.classId].baseOffsets.length,
    0
  );
  const totalSpecialAmmo = Object.entries(preset.startingWeapons)
    .filter(([k]) => k !== 'standard')
    .reduce((sum, [, v]) => sum + Math.max(0, v), 0);

  const validName = callsign.trim() || 'Chỉ Huy';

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
        if (!res.ok) setErrorMsg(res.error ?? 'Không thể khởi tạo trận đấu.');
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
        const cleaned = roomCode.trim().toUpperCase();
        if (cleaned.length < 4) {
          setErrorMsg('Vui lòng nhập mã phòng gồm 6 ký tự.');
          setBusy(false);
          return;
        }
        const res = await onJoinRoom(cleaned, validName);
        if (!res.ok) setErrorMsg(res.error ?? 'Không tìm thấy phòng hoặc phòng đã đầy.');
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
    <div className="min-h-screen flex flex-col justify-between px-3 py-3 sm:px-8 sm:py-5">
      {/* Clean Single-Row Top Bar (never wraps awkwardly on phones) */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
            <NavalCrestIcon className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-lg font-bold tracking-tight text-white leading-none truncate">
              NAVAL COMMAND
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 truncate">
              Hải chiến tọa độ chiến thuật
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onOpenHistory && (
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                onOpenHistory();
              }}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-amber-300 transition-colors"
              title="Xem lịch sử các trận đã đấu"
            >
              <History className="w-3.5 h-3.5" />
              <span>Lịch sử{historyCount > 0 ? ` (${historyCount})` : ''}</span>
            </button>
          )}

          {onOpenGuide && (
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                onOpenGuide();
              }}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-xs font-semibold text-sky-200 transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5 text-sky-300" />
              <span>Hướng dẫn</span>
            </button>
          )}

          <AudioControlPopover />
        </div>
      </header>

      {/* Center Stage */}
      <main className="max-w-lg w-full mx-auto my-auto py-4">
        <div className="bg-navy-900/95 border border-navy-700/80 rounded-2xl shadow-2xl p-4 sm:p-6 space-y-4">
          {/* Player Name Input right inside the card so it is super easy to see & edit on Mobile */}
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-navy-950 border border-navy-800">
            <User className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="text-xs text-slate-400 shrink-0">Biệt danh:</span>
            <input
              type="text"
              maxLength={20}
              value={callsign}
              onChange={(e) => saveName(e.target.value)}
              placeholder="Nhập tên của bạn"
              className="bg-transparent text-xs sm:text-sm font-semibold text-white placeholder:text-slate-500 focus:outline-none w-full"
            />
          </div>

          {/* Segmented Mode Tabs */}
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
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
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
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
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
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-navy-900'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Vào phòng</span>
            </button>
          </div>

          <form onSubmit={handleStart} className="space-y-4">
            {mode !== 'join' ? (
              <>
                {/* Map Size + Match Duration */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-300">Cỡ bản đồ & Thời gian hiệp</label>
                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-300 font-medium">
                      <Clock className="w-3 h-3" />
                      60s / lượt
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['12x12', '16x16', '20x20'] as MapSizeId[]).map((size) => {
                      const active = mapSize === size;
                      const p = MAP_PRESETS[size];
                      const mins = Math.round(p.matchDurationSeconds / 60);
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => {
                            soundEngine.play('click');
                            setMapSize(size);
                          }}
                          className={`py-2.5 px-2.5 rounded-xl border text-left transition-all ${
                            active
                              ? 'bg-sky-500/15 border-sky-400 text-white'
                              : 'bg-navy-950/70 border-navy-800 text-slate-300 hover:border-navy-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-xs sm:text-sm font-bold">
                              {size.replace('x', '×')}
                            </span>
                            <span className="text-[11px] font-semibold text-amber-300">
                              {mins}p
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {p.fleet.length} tàu • {p.seaMineCount} mìn
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Difficulty / Fog — Full readable description below buttons (NEVER cut off!) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    Chế độ trinh sát khi tàu chìm
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['standard', 'encrypted', 'silent_sea'] as DifficultyMode[]).map((d) => {
                      const active = difficulty === d;
                      return (
                        <button
                          key={d}
                          type="button"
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
                  <p className="text-[11px] text-slate-400 leading-snug pt-0.5">
                    {DIFFICULTY_LABELS[difficulty].desc}
                  </p>
                </div>

                {/* AI Level */}
                {mode === 'vs_ai' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">
                      Trình độ chiến thuật của Máy
                    </label>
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

                {/* Full Readable 2x2 Summary Grid on Mobile, 4-col on Desktop */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-xl bg-navy-950/80 border border-navy-800/90 text-[11px] text-slate-300 text-center">
                  <div className="py-1 rounded-lg bg-navy-900/70">
                    Hiệp: <strong className="text-amber-300">{matchMinutes} phút</strong>
                  </div>
                  <div className="py-1 rounded-lg bg-navy-900/70">
                    Hạm đội: <strong className="text-white">{preset.fleet.length} tàu ({totalCells} ô)</strong>
                  </div>
                  <div className="py-1 rounded-lg bg-navy-900/70">
                    Đá ẩn: <strong className="text-white">{preset.islandCount} ô</strong>
                  </div>
                  <div className="py-1 rounded-lg bg-navy-900/70">
                    Đạn ĐB: <strong className="text-sky-300">{totalSpecialAmmo} quả</strong>
                  </div>
                </div>
              </>
            ) : (
              /* Join Mode */
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Nhập mã phòng 6 ký tự</label>
                  <input
                    type="text"
                    maxLength={8}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="VD: HK8492"
                    className="w-full h-12 px-4 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none font-mono text-lg font-bold tracking-widest text-center text-white uppercase placeholder:text-slate-600"
                  />
                </div>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-navy-800" />
                  <span className="px-3 text-[11px] text-slate-500">hoặc tìm đối thủ trực tuyến</span>
                  <div className="flex-grow border-t border-navy-800" />
                </div>

                {!isQuickMatching ? (
                  <button
                    type="button"
                    onClick={handleQuick}
                    disabled={busy}
                    className="w-full h-10 rounded-xl bg-navy-800 hover:bg-navy-700 border border-navy-600 text-xs font-semibold text-slate-200 transition-colors"
                  >
                    Ghép trận ngẫu nhiên ({mapSize.replace('x', '×')} • {matchMinutes} phút)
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
              className="w-full h-11 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm shadow-lg shadow-sky-500/15 transition-all flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'vs_ai'
                  ? 'Bắt đầu đấu với Máy'
                  : mode === 'create_2p'
                  ? 'Tạo phòng & lấy Link mời'
                  : 'Vào phòng ngay'}
              </span>
            </button>
          </form>
        </div>
      </main>

      {/* Clean Legal Footer */}
      <footer className="max-w-5xl w-full mx-auto text-center text-[11px] text-slate-500 px-2">
        Dự án mã nguồn mở MIT độc lập • Âm thanh & Nhạc nền CC0 Public Domain • Không liên kết nhãn hiệu thương mại
      </footer>
    </div>
  );
};
