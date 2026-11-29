import React, { useEffect, useState } from 'react';
import {
  Bot,
  BookOpen,
  Check,
  Copy,
  Link2,
  Loader2,
  Swords,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_ROOM_CONFIG,
  DIFFICULTY_LABELS,
  MAP_PRESETS,
  SHIP_DEFINITIONS,
  WEAPON_DEFINITIONS,
  WEAPON_ORDER,
  type AiDifficulty,
  type DifficultyMode,
  type MapSizeId,
  type RoomConfig,
  type ShipClassId,
  type TurnTimerSeconds,
} from '@naval-command/shared';
import { soundEngine } from '../../audio/soundEngine';
import { AudioControlPopover } from '../hud/AudioControlPopover';
import {
  ArmorShieldIcon,
  NavalCrestIcon,
  WeaponVectorIcon,
} from '../icons/TacticalIcons';

export interface CommandLobbyProps {
  initialJoinCode?: string;
  isQuickMatching: boolean;
  onCreateRoom: (playerName: string, config: RoomConfig) => Promise<{ ok: boolean; error?: string }>;
  onJoinRoom: (roomCode: string, playerName: string) => Promise<{ ok: boolean; error?: string }>;
  onQuickMatch: (playerName: string, preferredMapSize: MapSizeId) => Promise<{ ok: boolean; error?: string }>;
  onCancelQuickMatch: () => void;
}

type LobbyMode = 'vs_ai' | 'create_2p' | 'join';

const CALLSIGN_KEY = 'naval_command_callsign';

const ALL_SHIPS: ShipClassId[] = [
  'dreadnought_2x3',
  'carrier_t',
  'catamaran_u',
  'cruiser_l',
  'destroyer_z',
  'radar_2x2',
  'submarine_1x3',
  'patrol_1x2',
];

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

function ShipMiniSilhouette({ classId }: { classId: ShipClassId }) {
  const def = SHIP_DEFINITIONS[classId];
  const rows = Math.max(...def.baseOffsets.map((o) => o.r)) + 1;
  const cols = Math.max(...def.baseOffsets.map((o) => o.c)) + 1;
  const map = new Map<string, boolean>();
  def.baseOffsets.forEach((pt, idx) => {
    map.set(`${pt.r},${pt.c}`, def.armoredBaseIndex === idx);
  });

  return (
    <div
      className="inline-grid gap-[3px]"
      style={{ gridTemplateColumns: `repeat(${cols}, 12px)` }}
    >
      {Array.from({ length: rows }).map((_, r) =>
        Array.from({ length: cols }).map((__, c) => {
          const armored = map.get(`${r},${c}`);
          if (armored === undefined) {
            return <div key={`${r}-${c}`} className="w-3 h-3" />;
          }
          return (
            <div
              key={`${r}-${c}`}
              className={`w-3 h-3 rounded-[2px] ${
                armored ? 'bg-amber-400' : 'bg-sky-400'
              }`}
            />
          );
        })
      )}
    </div>
  );
}

export const CommandLobby: React.FC<CommandLobbyProps> = ({
  initialJoinCode,
  isQuickMatching,
  onCreateRoom,
  onJoinRoom,
  onQuickMatch,
  onCancelQuickMatch,
}) => {
  const [mode, setMode] = useState<LobbyMode>(() => (initialJoinCode ? 'join' : 'vs_ai'));
  const [callsign, setCallsign] = useState<string>(loadCallsign);
  const [mapSize, setMapSize] = useState<MapSizeId>(DEFAULT_ROOM_CONFIG.mapSize);
  const [difficulty, setDifficulty] = useState<DifficultyMode>(DEFAULT_ROOM_CONFIG.difficulty);
  const [timer, setTimer] = useState<TurnTimerSeconds>(DEFAULT_ROOM_CONFIG.turnTimerSeconds);
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('medium');
  const [roomCode, setRoomCode] = useState<string>(initialJoinCode ?? '');
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);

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
          turnTimerSeconds: 0,
          vsAi: true,
          aiDifficulty,
        });
        if (!res.ok) setErrorMsg(res.error ?? 'Không thể khởi tạo trận đấu.');
      } else if (mode === 'create_2p') {
        const res = await onCreateRoom(validName, {
          mapSize,
          difficulty,
          turnTimerSeconds: timer,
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
    <div className="min-h-screen flex flex-col justify-between px-4 py-4 sm:px-8 sm:py-5">
      {/* Top Bar */}
      <header className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300">
            <NavalCrestIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-white leading-none">
              NAVAL COMMAND
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">Hải chiến tọa độ chiến thuật</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center h-8 px-2.5 rounded-lg bg-navy-900 border border-navy-700/80 gap-1.5">
            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              maxLength={20}
              value={callsign}
              onChange={(e) => saveName(e.target.value)}
              placeholder="Tên của bạn"
              className="bg-transparent text-xs font-medium text-slate-100 placeholder:text-slate-500 focus:outline-none w-28 sm:w-36"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              setGuideOpen(true);
            }}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-slate-200 transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5 text-sky-400" />
            <span>Luật chơi</span>
          </button>

          <AudioControlPopover />
        </div>
      </header>

      {/* Center Stage */}
      <main className="max-w-lg w-full mx-auto my-auto py-6">
        <div className="bg-navy-900/95 border border-navy-700/80 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-5">
          {/* Segmented Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-navy-950 border border-navy-800">
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                setMode('vs_ai');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                mode === 'vs_ai'
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-navy-900'
              }`}
            >
              <Bot className="w-4 h-4 shrink-0" />
              <span>Đấu với Máy</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                setMode('create_2p');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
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
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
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
                {/* Map Size */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Kích thước vùng biển</label>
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
                          className={`py-2.5 px-3 rounded-xl border text-left transition-all ${
                            active
                              ? 'bg-sky-500/15 border-sky-400 text-white'
                              : 'bg-navy-950/70 border-navy-800 text-slate-300 hover:border-navy-700'
                          }`}
                        >
                          <div className="font-mono text-sm font-bold">{size.replace('x', '×')}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{p.fleet.length} tàu chiến</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Difficulty / Fog */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">Chế độ trinh sát tàu chìm</label>
                    <span className="text-[11px] text-slate-400">
                      {DIFFICULTY_LABELS[difficulty].desc}
                    </span>
                  </div>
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
                          className={`py-2 px-2.5 rounded-xl border text-xs font-medium transition-all ${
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

                {/* AI Level OR Turn Timer */}
                {mode === 'vs_ai' ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Trình độ chiến thuật của Máy</label>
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
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Thời gian suy nghĩ mỗi lượt</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { v: 15, label: '15 giây' },
                          { v: 30, label: '30 giây' },
                          { v: 0, label: 'Không giới hạn' },
                        ] as Array<{ v: TurnTimerSeconds; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.v}
                          type="button"
                          onClick={() => {
                            soundEngine.play('click');
                            setTimer(opt.v);
                          }}
                          className={`py-2 px-2.5 rounded-xl border text-xs font-medium transition-all ${
                            timer === opt.v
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

                {/* Compact Balance Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-navy-950/80 border border-navy-800/90 text-xs text-slate-300">
                  <span>
                    <strong className="text-white">{preset.fleet.length}</strong> tàu ({totalCells} ô)
                  </span>
                  <span className="text-navy-700">•</span>
                  <span>
                    <strong className="text-white">{preset.islandCount}</strong> đá ngầm
                  </span>
                  <span className="text-navy-700">•</span>
                  <span>
                    <strong className="text-white">{preset.seaMineCount}</strong> thuỷ lôi
                  </span>
                  <span className="text-navy-700">•</span>
                  <span>
                    <strong className="text-sky-300">{totalSpecialAmmo}</strong> pháo đặc biệt
                  </span>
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
                    Ghép trận ngẫu nhiên ({mapSize.replace('x', '×')})
                  </button>
                ) : (
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-sky-500/10 border border-sky-400/40 text-xs text-sky-200">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                      Đang tìm người chơi trực tuyến...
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
      <footer className="max-w-5xl w-full mx-auto text-center text-[11px] text-slate-500">
        Dự án mã nguồn mở MIT độc lập • Nhạc nền CC0 Public Domain • Không liên kết với bất kỳ nhãn hiệu thương mại nào
      </footer>

      {/* Concise Tactical Guide Modal */}
      {guideOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-navy-900 border border-navy-700 rounded-2xl max-w-3xl w-full max-h-[86vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-navy-800">
              <h2 className="text-sm sm:text-base font-bold text-white">Cẩm nang Luật chơi & Khí tài</h2>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="p-1.5 rounded-lg hover:bg-navy-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs text-slate-300">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-navy-950 border border-navy-800 space-y-1">
                  <div className="font-semibold text-white">2 Phát / Lượt & Liên hoàn</div>
                  <p className="text-slate-400 leading-relaxed">
                    Mỗi lượt có 2 hành động bắn. Bắn trúng đốt tàu mới hoặc làm nứt giáp sẽ giữ nguyên hành động để bắn tiếp. Đạn đặc biệt dùng tối đa 1 quả/lượt.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-navy-950 border border-navy-800 space-y-1">
                  <div className="font-semibold text-white">Tiếp tế đạn trên biển</div>
                  <p className="text-slate-400 leading-relaxed">
                    Đầu trận có các hòm đạn ẩn ở ô nước trống. Cứ vài lượt có thêm kiện hàng thả dù hiện rõ trên bản đồ để bạn bắn thu thập vũ khí hạng nặng.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-navy-950 border border-navy-800 space-y-1">
                  <div className="font-semibold text-white">Đá ngầm ẩn & Thuỷ lôi bẫy</div>
                  <p className="text-slate-400 leading-relaxed">
                    Đá ngầm bên biển địch chìm ẩn dưới nước — chỉ lộ diện khi đạn hoặc Ngư lôi đâm trúng! Nếu trúng Thuỷ lôi địch, bạn mất lượt ngay và lộ 1 ô sân nhà.
                  </p>
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-white mb-2.5">8 Lớp tàu đa hình dạng (cho phép đặt chạm sát nhau)</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {ALL_SHIPS.map((id) => {
                    const s = SHIP_DEFINITIONS[id];
                    return (
                      <div key={id} className="p-2.5 rounded-xl bg-navy-950 border border-navy-800 flex flex-col justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-100 text-[11px]">{s.name}</div>
                          {s.perkName && (
                            <div className="inline-flex items-center gap-1 text-[10px] text-amber-300 mt-0.5">
                              <ArmorShieldIcon className="w-3 h-3" />
                              {s.perkName}
                            </div>
                          )}
                        </div>
                        <ShipMiniSilhouette classId={id} />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-white mb-2.5">6 Loại hoả lực (Phím tắt 1 – 6)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {WEAPON_ORDER.map((wId, idx) => {
                    const w = WEAPON_DEFINITIONS[wId];
                    return (
                      <div key={wId} className="p-2.5 rounded-xl bg-navy-950 border border-navy-800 flex items-start gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-navy-850 border border-navy-700 flex items-center justify-center text-sky-300 shrink-0">
                          <WeaponVectorIcon weaponId={wId} className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-semibold text-slate-100">
                            [{idx + 1}] {w.shortName}
                          </div>
                          <div className="text-[11px] text-slate-400 leading-snug mt-0.5">{w.description}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
