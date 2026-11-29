import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  FlipHorizontal2,
  HelpCircle,
  Link2,
  LogOut,
  RotateCw,
  Shuffle,
  Trash2,
  Trophy,
  Unlock,
} from 'lucide-react';
import {
  MAP_PRESETS,
  SHIP_DEFINITIONS,
  coordKey,
  coordsEqual,
  generateRandomFleetPlacement,
  getPlacedShipCells,
  inBounds,
  validateFleetSubmission,
  type ClientGameState,
  type Coord,
  type FleetSubmissionPayload,
  type PlacedShipInput,
  type Rotation,
} from '@naval-command/shared';
import { AudioControlPopover } from '../hud/AudioControlPopover';
import { ThemePickerPopover } from '../hud/ThemePickerPopover';
import { useViewportSize } from '../../hooks/useViewportSize';
import {
  ArmorShieldIcon,
  NavalCrestIcon,
  ReefRockIcon,
  SeaMineIcon,
} from '../icons/TacticalIcons';
import { ShipShapePreview } from './ShipShapePreview';

export interface PlacementViewProps {
  gameState: ClientGameState;
  onSubmitPlacement: (payload: FleetSubmissionPayload) => Promise<{ ok: boolean; error?: string }>;
  onUnready: () => void;
  onLeaveRoom: () => void;
  onOpenGuide?: () => void;
  onOpenScoreHistory?: () => void;
  playSound?: (sfx: 'click' | 'place' | 'rotate' | 'error' | 'ready') => void;
}

type ToolMode = 'ship' | 'mine';

const NEXT_ROT: Record<Rotation, Rotation> = {
  0: 90,
  90: 180,
  180: 270,
  270: 0,
};

export const PlacementView: React.FC<PlacementViewProps> = ({
  gameState,
  onSubmitPlacement,
  onUnready,
  onLeaveRoom,
  onOpenGuide,
  onOpenScoreHistory,
  playSound,
}) => {
  const preset = MAP_PRESETS[gameState.config.mapSize];
  const boardSize = gameState.boardSize || preset.boardSize;

  const myPlayer = gameState.players[gameState.mySlot];
  const opponent = gameState.players[gameState.mySlot === 0 ? 1 : 0];
  const isReady = Boolean(myPlayer?.ready);

  const [placedShips, setPlacedShips] = useState<PlacedShipInput[]>(() =>
    gameState.myShips.map((s) => ({
      instanceId: s.instanceId,
      classId: s.classId,
      anchor: s.anchor,
      rotation: s.rotation,
      flipped: s.flipped,
    }))
  );
  const [placedMines, setPlacedMines] = useState<Coord[]>(() =>
    gameState.myMines.map((m) => m.coord)
  );
  const [toolMode, setToolMode] = useState<ToolMode>('ship');
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(
    () => preset.fleet[0]?.instanceId ?? null
  );
  const [rotation, setRotation] = useState<Rotation>(0);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [hoverCoord, setHoverCoord] = useState<Coord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const islandSet = useMemo(() => new Set(gameState.islands.map(coordKey)), [gameState.islands]);

  const placedByInstance = useMemo(() => {
    const map = new Map<string, PlacedShipInput>();
    for (const s of placedShips) map.set(s.instanceId, s);
    return map;
  }, [placedShips]);

  const cellShipLookup = useMemo(() => {
    const map = new Map<string, { ship: PlacedShipInput; maxHp: number }>();
    for (const ship of placedShips) {
      for (const cell of getPlacedShipCells(ship)) {
        map.set(coordKey(cell.coord), { ship, maxHp: cell.maxHp });
      }
    }
    return map;
  }, [placedShips]);

  const mineSet = useMemo(() => new Set(placedMines.map(coordKey)), [placedMines]);

  const selectedSpec = useMemo(
    () => preset.fleet.find((f) => f.instanceId === selectedInstanceId) ?? null,
    [preset.fleet, selectedInstanceId]
  );

  // Keyboard shortcuts R, F, M
  useEffect(() => {
    if (isReady) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (k === 'r') {
        e.preventDefault();
        setRotation((r) => NEXT_ROT[r]);
        playSound?.('rotate');
      } else if (k === 'f') {
        e.preventDefault();
        setFlipped((v) => !v);
        playSound?.('rotate');
      } else if (k === 'm') {
        e.preventDefault();
        setToolMode((m) => (m === 'mine' ? 'ship' : 'mine'));
        playSound?.('click');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isReady, playSound]);

  // Ghost preview
  const ghostPreview = useMemo(() => {
    const map = new Map<string, { valid: boolean; maxHp: number }>();
    if (isReady || !hoverCoord) return map;

    if (toolMode === 'ship' && selectedSpec) {
      const candidate: PlacedShipInput = {
        instanceId: selectedSpec.instanceId,
        classId: selectedSpec.classId,
        anchor: hoverCoord,
        rotation,
        flipped,
      };
      const cells = getPlacedShipCells(candidate);
      const allValid = cells.every(({ coord }) => {
        if (!inBounds(coord, boardSize)) return false;
        const key = coordKey(coord);
        if (islandSet.has(key) || mineSet.has(key)) return false;
        const existing = cellShipLookup.get(key);
        if (existing && existing.ship.instanceId !== selectedSpec.instanceId) return false;
        return true;
      });
      for (const c of cells) {
        if (inBounds(c.coord, boardSize)) {
          map.set(coordKey(c.coord), { valid: allValid, maxHp: c.maxHp });
        }
      }
    } else if (toolMode === 'mine') {
      const key = coordKey(hoverCoord);
      const valid =
        !islandSet.has(key) &&
        !cellShipLookup.has(key) &&
        (mineSet.has(key) || placedMines.length < preset.seaMineCount);
      map.set(key, { valid, maxHp: 1 });
    }

    return map;
  }, [
    isReady,
    hoverCoord,
    toolMode,
    selectedSpec,
    rotation,
    flipped,
    boardSize,
    islandSet,
    mineSet,
    cellShipLookup,
    placedMines.length,
    preset.seaMineCount,
  ]);

  const handleCellClick = useCallback(
    (coord: Coord) => {
      if (isReady) return;
      setErrorMsg(null);
      const key = coordKey(coord);

      if (islandSet.has(key)) {
        playSound?.('error');
        return;
      }

      // Clicking an existing mine removes it in any mode
      if (mineSet.has(key)) {
        setPlacedMines((prev) => prev.filter((m) => !coordsEqual(m, coord)));
        playSound?.('click');
        return;
      }

      if (toolMode === 'mine') {
        if (cellShipLookup.has(key)) {
          playSound?.('error');
          return;
        }
        if (placedMines.length >= preset.seaMineCount) {
          setErrorMsg(`Bạn đã gài đủ ${preset.seaMineCount} quả thuỷ lôi (bấm vào quả đã đặt nếu muốn dời chỗ).`);
          playSound?.('error');
          return;
        }
        setPlacedMines((prev) => [...prev, coord]);
        playSound?.('place');
        return;
      }

      // Ship mode: if clicking an already placed ship (and not overwriting with current selection), pick it up!
      const clickedPlaced = cellShipLookup.get(key);
      if (clickedPlaced && (!selectedSpec || placedByInstance.has(selectedSpec.instanceId))) {
        const picked = clickedPlaced.ship;
        setPlacedShips((prev) => prev.filter((s) => s.instanceId !== picked.instanceId));
        setSelectedInstanceId(picked.instanceId);
        setRotation(picked.rotation);
        setFlipped(picked.flipped);
        playSound?.('click');
        return;
      }

      if (!selectedSpec) return;

      const candidate: PlacedShipInput = {
        instanceId: selectedSpec.instanceId,
        classId: selectedSpec.classId,
        anchor: coord,
        rotation,
        flipped,
      };
      const cells = getPlacedShipCells(candidate);
      const valid = cells.every(({ coord: pt }) => {
        if (!inBounds(pt, boardSize)) return false;
        const k = coordKey(pt);
        if (islandSet.has(k) || mineSet.has(k)) return false;
        const occ = cellShipLookup.get(k);
        if (occ && occ.ship.instanceId !== selectedSpec.instanceId) return false;
        return true;
      });

      if (!valid) {
        playSound?.('error');
        return;
      }

      const nextShips = [
        ...placedShips.filter((s) => s.instanceId !== selectedSpec.instanceId),
        candidate,
      ];
      setPlacedShips(nextShips);
      playSound?.('place');

      // Auto-advance to next unplaced ship, or auto-switch to Mine mode if all ships placed!
      const placedIds = new Set(nextShips.map((s) => s.instanceId));
      const nextUnplaced = preset.fleet.find((f) => !placedIds.has(f.instanceId));
      if (nextUnplaced) {
        setSelectedInstanceId(nextUnplaced.instanceId);
      } else {
        setSelectedInstanceId(null);
        if (placedMines.length < preset.seaMineCount) {
          setToolMode('mine');
        }
      }
    },
    [
      isReady,
      islandSet,
      mineSet,
      toolMode,
      cellShipLookup,
      placedMines.length,
      preset,
      selectedSpec,
      placedByInstance,
      rotation,
      flipped,
      boardSize,
      placedShips,
      playSound,
    ]
  );

  const handleAutoPlace = () => {
    if (isReady) return;
    setErrorMsg(null);
    const generated = generateRandomFleetPlacement(preset, gameState.islands);
    setPlacedShips(generated.ships);
    setPlacedMines(generated.mines);
    setSelectedInstanceId(null);
    playSound?.('place');
  };

  const handleClear = () => {
    if (isReady) return;
    setErrorMsg(null);
    setPlacedShips([]);
    setPlacedMines([]);
    setToolMode('ship');
    setSelectedInstanceId(preset.fleet[0]?.instanceId ?? null);
    playSound?.('click');
  };

  const handleLockIn = async () => {
    if (submitting) return;
    setErrorMsg(null);
    const payload: FleetSubmissionPayload = {
      ships: placedShips,
      mines: placedMines,
    };
    const check = validateFleetSubmission(gameState.config.mapSize, gameState.islands, payload);
    if (!check.valid) {
      setErrorMsg(check.error);
      playSound?.('error');
      return;
    }
    setSubmitting(true);
    const res = await onSubmitPlacement(payload);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Không thể xác nhận đội hình.');
    }
  };

  const allPlaced =
    placedShips.length === preset.fleet.length && placedMines.length === preset.seaMineCount;

  const { width: vw, height: vh, isMobile } = useViewportSize();
  const cellPx = useMemo(() => {
    if (isMobile) {
      const availW = Math.min(vw - 40, 520);
      return Math.max(15, Math.min(34, Math.floor(availW / boardSize)));
    }
    const maxByH = Math.floor((vh - 165) / boardSize);
    const ideal = boardSize <= 12 ? 38 : boardSize <= 16 ? 30 : 25;
    return Math.max(18, Math.min(ideal, maxByH));
  }, [isMobile, vw, vh, boardSize]);

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}?room=${gameState.roomCode}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col">
      {/* Compact Header */}
      <header className="h-13 shrink-0 px-4 sm:px-6 py-2.5 bg-navy-900/90 border-b border-navy-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <NavalCrestIcon className="w-4 h-4 text-sky-400" />
            <span> Bố trí Hạm đội</span>
          </div>
          <span className="px-2 py-0.5 rounded bg-navy-800 border border-navy-700 font-mono text-xs text-slate-300">
            #{gameState.roomCode}
          </span>
          {onOpenScoreHistory && (
            <button
              type="button"
              onClick={onOpenScoreHistory}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-xs font-semibold text-amber-200 transition-colors"
              title="Xem bảng tỉ số phòng & lịch sử đấu"
            >
              <Trophy className="w-3 h-3 text-amber-400" />
              <span>
                Ván {gameState.seriesScore.roundNumber} • Kèo{' '}
                {gameState.mySlot === 0
                  ? `${gameState.seriesScore.slot0Wins}-${gameState.seriesScore.slot1Wins}`
                  : `${gameState.seriesScore.slot1Wins}-${gameState.seriesScore.slot0Wins}`}
              </span>
            </button>
          )}
          {!gameState.config.vsAi && (
            <button
              type="button"
              onClick={copyInvite}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-xs text-sky-300 transition-colors"
            >
              {copiedLink ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
              <span>{copiedLink ? 'Đã chép Link' : 'Link mời'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="text-xs text-slate-300 hidden sm:flex items-center gap-2">
            <span>Đối thủ:</span>
            <strong className="text-white">{opponent?.name ?? 'Đang chờ...'}</strong>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                opponent?.ready
                  ? 'bg-teal-500/20 text-teal-300'
                  : 'bg-navy-800 text-slate-400'
              }`}
            >
              {opponent?.ready ? 'Đã sẵn sàng' : 'Đang xếp tàu'}
            </span>
          </div>

          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-sky-300"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Hướng dẫn</span>
            </button>
          )}

          <ThemePickerPopover />
          <AudioControlPopover />

          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700/80 text-xs font-medium text-slate-300"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Thoát</span>
          </button>
        </div>
      </header>

      {/* Workspace */}
      <main className="flex-1 min-h-0 max-w-6xl w-full mx-auto px-3 sm:px-6 py-3 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        {/* Left / Center: Placement Board */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center">
          <div className="bg-navy-900/95 border border-navy-700/80 rounded-2xl p-3 sm:p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-2 text-xs text-slate-400">
              <span>Chuột trái: Đặt / Nhấc tàu • Chuột phải: Xoay 90°</span>
              <span className="font-mono text-slate-300">
                Tàu {placedShips.length}/{preset.fleet.length} • Mìn {placedMines.length}/{preset.seaMineCount}
              </span>
            </div>

            <div
              className="overflow-auto select-none"
              onContextMenu={(e) => {
                e.preventDefault();
                if (!isReady) {
                  setRotation((r) => NEXT_ROT[r]);
                  playSound?.('rotate');
                }
              }}
            >
              <div className="inline-block">
                {/* Column numbers */}
                <div
                  className="grid ml-6 mb-1"
                  style={{ gridTemplateColumns: `repeat(${boardSize}, ${cellPx}px)` }}
                >
                  {Array.from({ length: boardSize }).map((_, c) => (
                    <div
                      key={c}
                      className="text-center font-mono text-[10px] text-slate-500"
                    >
                      {c + 1}
                    </div>
                  ))}
                </div>

                {Array.from({ length: boardSize }).map((_, r) => (
                  <div key={r} className="flex items-center">
                    <div className="w-6 pr-1.5 text-right font-mono text-[10px] text-slate-500">
                      {String.fromCharCode(65 + r)}
                    </div>
                    <div
                      className="grid"
                      style={{ gridTemplateColumns: `repeat(${boardSize}, ${cellPx}px)` }}
                    >
                      {Array.from({ length: boardSize }).map((__, c) => {
                        const coord = { r, c };
                        const key = coordKey(coord);
                        const isIsland = islandSet.has(key);
                        const placedInfo = cellShipLookup.get(key);
                        const isMine = mineSet.has(key);
                        const ghost = ghostPreview.get(key);

                        let cellBg = 'sea-cell sea-cell-hover';
                        if (isIsland) {
                          cellBg = 'bg-slate-800/85 border-slate-700/80 cursor-not-allowed';
                        } else if (ghost) {
                          cellBg = ghost.valid
                            ? 'bg-sky-400/35 border-sky-300'
                            : 'bg-rose-500/35 border-rose-400';
                        } else if (placedInfo) {
                          cellBg = 'border-navy-900 cursor-pointer';
                        } else if (isMine) {
                          cellBg = 'bg-amber-500/20 border-amber-400/60 cursor-pointer';
                        }

                        const fillStyle =
                          placedInfo && !ghost
                            ? {
                                backgroundColor:
                                  placedInfo.maxHp > 1
                                    ? '#d97706'
                                    : SHIP_DEFINITIONS[placedInfo.ship.classId].color,
                              }
                            : undefined;

                        return (
                          <button
                            key={key}
                            type="button"
                            style={{ width: cellPx, height: cellPx, ...fillStyle }}
                            onMouseEnter={() => setHoverCoord(coord)}
                            onMouseLeave={() => setHoverCoord(null)}
                            onClick={() => handleCellClick(coord)}
                            className={`border flex items-center justify-center transition-colors ${cellBg}`}
                          >
                            {isIsland && <ReefRockIcon className="w-3.5 h-3.5 text-slate-400" />}
                            {!isIsland && placedInfo && placedInfo.maxHp > 1 && (
                              <ArmorShieldIcon className="w-3.5 h-3.5 text-amber-100" />
                            )}
                            {!isIsland && !placedInfo && isMine && (
                              <SeaMineIcon className="w-3.5 h-3.5 text-amber-300" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Controls & Fleet Dock */}
        <div className="lg:col-span-5 h-full max-h-[calc(100vh-84px)] flex flex-col bg-navy-900/95 border border-navy-700/80 rounded-2xl p-4 shadow-2xl gap-3">
          {/* Tool Mode Switch + Quick Toolbar */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-navy-950 border border-navy-800 shrink-0">
            <button
              type="button"
              disabled={isReady}
              onClick={() => {
                setToolMode('ship');
                playSound?.('click');
              }}
              className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                toolMode === 'ship'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Đặt tàu ({placedShips.length}/{preset.fleet.length})
            </button>
            <button
              type="button"
              disabled={isReady}
              onClick={() => {
                setToolMode('mine');
                playSound?.('click');
              }}
              className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                toolMode === 'mine'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Gài thuỷ lôi ({placedMines.length}/{preset.seaMineCount})
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isReady || toolMode !== 'ship'}
              onClick={() => {
                setRotation((r) => NEXT_ROT[r]);
                playSound?.('rotate');
              }}
              className="h-9 rounded-lg bg-navy-850 hover:bg-navy-800 disabled:opacity-40 border border-navy-700 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Xoay [R]</span>
            </button>

            <button
              type="button"
              disabled={isReady || toolMode !== 'ship'}
              onClick={() => {
                setFlipped((v) => !v);
                playSound?.('rotate');
              }}
              className="h-9 rounded-lg bg-navy-850 hover:bg-navy-800 disabled:opacity-40 border border-navy-700 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1"
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span>Lật [F]</span>
            </button>

            <button
              type="button"
              disabled={isReady}
              onClick={handleAutoPlace}
              className="h-9 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-40 border border-sky-400/40 text-xs font-semibold text-sky-300 inline-flex items-center justify-center gap-1"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Tự động</span>
            </button>

            <button
              type="button"
              disabled={isReady}
              onClick={handleClear}
              className="h-9 rounded-lg bg-navy-850 hover:bg-rose-500/20 disabled:opacity-40 border border-navy-700 text-xs font-medium text-slate-300 hover:text-rose-200 inline-flex items-center justify-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xoá</span>
            </button>
          </div>

          {/* Contextual Explanation for Sea Mines vs Ships so player immediately understands */}
          {toolMode === 'mine' ? (
            <div className="px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/40 text-xs space-y-1 shrink-0">
              <div className="font-bold text-amber-300 flex items-center gap-1.5">
                <SeaMineIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Tác dụng Bẫy Thuỷ Lôi (Nên gài sát cạnh tàu của bạn!)</span>
              </div>
              <p className="text-amber-100/90 leading-snug text-[11px]">
                Nếu địch bắn trúng Thuỷ lôi của bạn: <strong>(1) Cắt mất ngay lượt bắn của địch</strong> (dù đang bắn liên hoàn) và <strong>(2) Làm lộ ngẫu nhiên 1 ô chưa mở trên bàn cờ địch</strong> cho bạn!
              </p>
            </div>
          ) : (
            <div className="px-3 py-2 rounded-xl bg-navy-950/80 border border-navy-800 text-[11px] text-slate-300 shrink-0">
              Mẹo: Được phép đặt các tàu <strong>chạm sát cạnh nhau</strong> để đánh lừa hình dạng. Đặt xong tàu hãy chuyển sang tab <strong>Gài thuỷ lôi</strong>!
            </div>
          )}

          {/* Responsive Ship Roster: Horizontal strip on Mobile, Vertical list on Desktop */}
          <div className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-y-auto lg:flex-1 lg:min-h-0 pb-1 lg:pb-0 lg:pr-1">
            {preset.fleet.map((slot) => {
              const def = SHIP_DEFINITIONS[slot.classId];
              const isPlaced = placedByInstance.has(slot.instanceId);
              const isSelected = toolMode === 'ship' && selectedInstanceId === slot.instanceId;

              return (
                <button
                  key={slot.instanceId}
                  type="button"
                  disabled={isReady}
                  onClick={() => {
                    setToolMode('ship');
                    if (isPlaced) {
                      const existing = placedByInstance.get(slot.instanceId)!;
                      setPlacedShips((prev) => prev.filter((s) => s.instanceId !== slot.instanceId));
                      setRotation(existing.rotation);
                      setFlipped(existing.flipped);
                    }
                    setSelectedInstanceId(slot.instanceId);
                    playSound?.('click');
                  }}
                  className={`shrink-0 w-56 lg:w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-all ${
                    isSelected
                      ? 'bg-sky-500/15 border-sky-400'
                      : isPlaced
                      ? 'bg-navy-950/60 border-navy-800/80 opacity-75 hover:opacity-100'
                      : 'bg-navy-950 border-navy-800 hover:border-navy-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-100">{def.name}</span>
                      {isPlaced && <Check className="w-3.5 h-3.5 text-teal-400 shrink-0" />}
                    </div>
                    {def.perkName && (
                      <div className="text-[11px] text-amber-300/90 mt-0.5">{def.perkName}</div>
                    )}
                  </div>

                  <ShipShapePreview
                    classId={slot.classId}
                    rotation={isSelected ? rotation : 0}
                    flipped={isSelected ? flipped : false}
                    cellSize={10}
                    dimmed={isPlaced && !isSelected}
                  />
                </button>
              );
            })}
          </div>

          {errorMsg && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 shrink-0">
              {errorMsg}
            </div>
          )}

          {/* Ready Action */}
          <div className="shrink-0 pt-1">
            {!isReady ? (
              <button
                type="button"
                disabled={!allPlaced || submitting}
                onClick={handleLockIn}
                className="w-full h-11 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-sm transition-all"
              >
                {allPlaced
                  ? 'Sẵn sàng chiến đấu'
                  : `Cần đặt đủ ${preset.fleet.length} tàu & ${preset.seaMineCount} thuỷ lôi`}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <div className="flex-1 h-11 rounded-xl bg-teal-500/15 border border-teal-400/40 text-teal-200 text-xs font-semibold flex items-center justify-center">
                  Đã khoá đội hình — Chờ đối phương...
                </div>
                <button
                  type="button"
                  onClick={onUnready}
                  className="h-11 px-3.5 rounded-xl bg-navy-800 hover:bg-navy-700 border border-navy-600 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Sửa lại</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
