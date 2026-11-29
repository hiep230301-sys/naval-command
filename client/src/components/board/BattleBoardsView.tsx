import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Crosshair } from 'lucide-react';
import {
  SHIP_DEFINITIONS,
  WEAPON_DEFINITIONS,
  coordKey,
  coordsEqual,
  formatCoordLabel,
  getWeaponPreviewCells,
  type ClientGameState,
  type Coord,
  type FireShotPayload,
  type OwnShipState,
  type ShipCellStatus,
  type SonarScanMarker,
  type TorpedoDirection,
  type VisibleAirdropCrate,
  type WeaponId,
} from '@naval-command/shared';
import { useViewportSize } from '../../hooks/useViewportSize';
import {
  ArmorShieldIcon,
  HitMarkIcon,
  ReefRockIcon,
  SeaMineIcon,
  SupplyDropIcon,
} from '../icons/TacticalIcons';

export interface BattleBoardsViewProps {
  gameState: ClientGameState;
  selectedWeapon: WeaponId;
  torpedoDirection: TorpedoDirection;
  onChangeTorpedoDirection: (dir: TorpedoDirection) => void;
  onFireShot: (payload: FireShotPayload) => void;
  isFiring: boolean;
}

const TORPEDO_CYCLE: TorpedoDirection[] = [
  'from_left',
  'from_top',
  'from_right',
  'from_bottom',
];

export const BattleBoardsView: React.FC<BattleBoardsViewProps> = ({
  gameState,
  selectedWeapon,
  torpedoDirection,
  onChangeTorpedoDirection,
  onFireShot,
  isFiring,
}) => {
  const boardSize = gameState.boardSize;
  const isBattle = gameState.phase === 'battle';
  const isGameOver = gameState.phase === 'game_over';
  const isMyTurn = isBattle && gameState.activeSlot === gameState.mySlot;

  const [mobileTab, setMobileTab] = useState<'target' | 'own'>('target');
  const [hoverCoord, setHoverCoord] = useState<Coord | null>(null);
  const [touchAimCoord, setTouchAimCoord] = useState<Coord | null>(null);
  const [hoverSonarCenter, setHoverSonarCenter] = useState<Coord | null>(null);
  const lastPointerTouchRef = useRef<boolean>(false);
  const [shakeTarget, setShakeTarget] = useState<boolean>(false);
  const [shakeOwn, setShakeOwn] = useState<boolean>(false);
  const [mineBanner, setMineBanner] = useState<{
    mineByEnemyOnMe: boolean;
    revealedCoord?: Coord;
  } | null>(null);

  useEffect(() => {
    const shot = gameState.lastShot;
    if (!shot) return;

    if (shot.hitAnyShip || shot.triggeredMine) {
      if (shot.shooterSlot === gameState.mySlot) {
        setShakeTarget(true);
        const t = window.setTimeout(() => setShakeTarget(false), 420);
        return () => window.clearTimeout(t);
      } else {
        setShakeOwn(true);
        const t = window.setTimeout(() => setShakeOwn(false), 420);
        return () => window.clearTimeout(t);
      }
    }
  }, [gameState.lastShot?.id, gameState.mySlot]);

  useEffect(() => {
    const shot = gameState.lastShot;
    if (!shot || !shot.triggeredMine) return;
    setMineBanner({
      mineByEnemyOnMe: shot.shooterSlot !== gameState.mySlot,
      revealedCoord: shot.mineRevealedOwnCoord,
    });
    const t = window.setTimeout(() => setMineBanner(null), 5500);
    return () => window.clearTimeout(t);
  }, [gameState.lastShot?.id, gameState.mySlot]);

  // Hotkey R cycles torpedo launch direction
  useEffect(() => {
    if (selectedWeapon !== 'torpedo' || !isBattle) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        const idx = TORPEDO_CYCLE.indexOf(torpedoDirection);
        onChangeTorpedoDirection(TORPEDO_CYCLE[(idx + 1) % TORPEDO_CYCLE.length]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedWeapon, isBattle, torpedoDirection, onChangeTorpedoDirection]);

  const targetAirdrops = useMemo(() => {
    const map = new Map<string, VisibleAirdropCrate>();
    for (const c of gameState.activeAirdropsOnTarget) map.set(coordKey(c.coord), c);
    return map;
  }, [gameState.activeAirdropsOnTarget]);

  const ownAirdrops = useMemo(() => {
    const map = new Map<string, VisibleAirdropCrate>();
    for (const c of gameState.activeAirdropsOnMyBoard) map.set(coordKey(c.coord), c);
    return map;
  }, [gameState.activeAirdropsOnMyBoard]);

  const sonarByCenter = useMemo(() => {
    const map = new Map<string, SonarScanMarker>();
    for (const s of gameState.mySonarScans) map.set(coordKey(s.center), s);
    return map;
  }, [gameState.mySonarScans]);

  const discoveredTargetReefs = useMemo(() => {
    const list: Coord[] = [];
    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
        if (gameState.targetGrid[r]?.[c] === 'island') {
          list.push({ r, c });
        }
      }
    }
    return list;
  }, [boardSize, gameState.targetGrid]);

  // Clear touch lock when weapon/direction changes or turn switches
  useEffect(() => {
    setTouchAimCoord(null);
  }, [selectedWeapon, torpedoDirection, isMyTurn, gameState.turnNumber]);

  const activeAimCoord = touchAimCoord ?? hoverCoord;

  const previewSet = useMemo(() => {
    if (!isMyTurn || !activeAimCoord) return new Set<string>();
    const pts = getWeaponPreviewCells(
      selectedWeapon,
      activeAimCoord,
      boardSize,
      discoveredTargetReefs,
      torpedoDirection
    );
    return new Set(pts.map(coordKey));
  }, [isMyTurn, activeAimCoord, selectedWeapon, boardSize, discoveredTargetReefs, torpedoDirection]);

  const sonarZoneSet = useMemo(() => {
    const set = new Set<string>();
    if (!hoverSonarCenter) return set;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        set.add(coordKey({ r: hoverSonarCenter.r + dr, c: hoverSonarCenter.c + dc }));
      }
    }
    return set;
  }, [hoverSonarCenter]);

  const lastShotSet = useMemo(() => {
    const set = new Set<string>();
    if (!gameState.lastShot) return set;
    for (const ic of gameState.lastShot.impactedCells) set.add(coordKey(ic.coord));
    return set;
  }, [gameState.lastShot]);

  const revealedEnemyMap = useMemo(() => {
    const map = new Map<string, { ship: OwnShipState; cell: ShipCellStatus }>();
    if (!isGameOver || !gameState.revealedEnemyShipsAtEnd) return map;
    for (const ship of gameState.revealedEnemyShipsAtEnd) {
      for (const cell of ship.cells) {
        map.set(coordKey(cell.coord), { ship, cell });
      }
    }
    return map;
  }, [isGameOver, gameState.revealedEnemyShipsAtEnd]);

  const ownShipCellMap = useMemo(() => {
    const map = new Map<string, { ship: OwnShipState; cell: ShipCellStatus }>();
    for (const ship of gameState.myShips) {
      for (const cell of ship.cells) {
        map.set(coordKey(cell.coord), { ship, cell });
      }
    }
    return map;
  }, [gameState.myShips]);

  const ownMineMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const m of gameState.myMines) map.set(coordKey(m.coord), m.triggered);
    return map;
  }, [gameState.myMines]);

  const islandSet = useMemo(() => new Set(gameState.islands.map(coordKey)), [gameState.islands]);

  const { width: vw, height: vh, isMobile } = useViewportSize();

  const { targetCellPx, ownCellPx } = useMemo(() => {
    if (isMobile) {
      const maxW = Math.floor((Math.min(vw, 560) - 42) / boardSize);
      const maxH = Math.floor((vh - 245) / boardSize);
      const fit = Math.max(15, Math.min(34, maxW, maxH > 14 ? maxH : maxW));
      return { targetCellPx: fit, ownCellPx: fit };
    }
    const maxDesktopH = Math.floor((vh - 155) / boardSize);
    const idealTarget = boardSize <= 12 ? 38 : boardSize <= 16 ? 30 : 25;
    const idealOwn = boardSize <= 12 ? 26 : boardSize <= 16 ? 21 : 17;
    return {
      targetCellPx: Math.max(20, Math.min(idealTarget, maxDesktopH)),
      ownCellPx: Math.max(15, Math.min(idealOwn, Math.floor(maxDesktopH * 0.72))),
    };
  }, [isMobile, vw, vh, boardSize]);

  const fireAtCoord = (coord: Coord) => {
    if (!isMyTurn || isFiring) return;
    setTouchAimCoord(null);
    onFireShot({
      weaponId: selectedWeapon,
      target: coord,
      torpedoDirection: selectedWeapon === 'torpedo' ? torpedoDirection : undefined,
    });
  };

  const anyNapalmBurning = gameState.myShips.some(
    (s) => !s.sunk && s.cells.some((c) => c.napalmBurning && c.hp > 0)
  );

  return (
    <div className="h-full flex flex-col justify-center gap-2">
      {/* Prominent Sea Mine Impact Highlight Banner */}
      {mineBanner && (
        <div
          className={`max-w-3xl mx-auto w-full px-4 py-2 rounded-xl border shadow-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 ${
            mineBanner.mineByEnemyOnMe
              ? 'bg-amber-500/20 border-amber-400 text-amber-100'
              : 'bg-rose-500/25 border-rose-400 text-rose-100'
          }`}
        >
          <SeaMineIcon className="w-4 h-4 shrink-0 text-amber-300" />
          {mineBanner.mineByEnemyOnMe ? (
            <span>
              BẪY THUỶ LÔI CỦA BẠN PHÁT NỔ! Đã cắt đứng lượt bắn của địch
              {mineBanner.revealedCoord
                ? ` & làm lộ toạ độ ${formatCoordLabel(mineBanner.revealedCoord)} trên bản đồ địch!`
                : '!'}
            </span>
          ) : (
            <span>
              DẪM TRÚNG THUỶ LÔI BẪY CỦA ĐỊCH! Lượt bắn của bạn bị cắt ngay lập tức
              {mineBanner.revealedCoord
                ? ` & bị lộ toạ độ ${formatCoordLabel(mineBanner.revealedCoord)} bên sân nhà!`
                : '!'}
            </span>
          )}
        </div>
      )}

      {/* Mobile Switcher */}
      <div className="flex lg:hidden gap-1 p-1 rounded-xl bg-navy-900 border border-navy-800 max-w-xs mx-auto w-full">
        <button
          type="button"
          onClick={() => setMobileTab('target')}
          className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${
            mobileTab === 'target' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          Vùng biển Địch
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('own')}
          className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${
            mobileTab === 'own' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          Hạm đội Nhà
        </button>
      </div>

      {/* Side-by-Side Boards */}
      <div className="flex flex-col lg:flex-row items-center justify-center gap-4 lg:gap-6">
        {/* PRIMARY: TARGET BOARD */}
        <div
          className={`${
            mobileTab === 'target' ? 'flex' : 'hidden lg:flex'
          } flex-col bg-navy-900/95 border ${
            isMyTurn ? 'border-sky-400/50 shadow-sky-500/10' : 'border-navy-700/80'
          } rounded-2xl p-3 sm:p-4 shadow-2xl ${shakeTarget ? 'animate-board-shake' : ''}`}
        >
          <div className="flex flex-wrap items-center justify-between mb-2 gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  isMyTurn ? 'bg-sky-400' : 'bg-slate-600'
                }`}
              />
              <h2 className="text-xs sm:text-sm font-bold text-white">
                Biển Địch (Khai hoả)
              </h2>
            </div>

            {touchAimCoord && isMyTurn ? (
              <button
                type="button"
                disabled={isFiring}
                onClick={() => fireAtCoord(touchAimCoord)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs shadow-lg animate-pulse"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>BẮN {formatCoordLabel(touchAimCoord)}!</span>
              </button>
            ) : (
              <span className="font-mono text-[11px] sm:text-xs text-slate-400">
                {activeAimCoord
                  ? `${formatCoordLabel(activeAimCoord)} • ${WEAPON_DEFINITIONS[selectedWeapon].shortName}`
                  : isMyTurn
                  ? isMobile
                    ? 'Chạm ô để ngắm → Chạm lần 2 để bắn'
                    : 'Click ô để khai hoả'
                  : 'Chờ lượt của bạn'}
              </span>
            )}
          </div>

          <div
            className="overflow-auto select-none"
            onContextMenu={(e) => {
              if (selectedWeapon === 'torpedo' && isMyTurn) {
                e.preventDefault();
                const idx = TORPEDO_CYCLE.indexOf(torpedoDirection);
                onChangeTorpedoDirection(TORPEDO_CYCLE[(idx + 1) % TORPEDO_CYCLE.length]);
              }
            }}
          >
            <div className="inline-block">
              <div
                className="grid ml-6 mb-1"
                style={{ gridTemplateColumns: `repeat(${boardSize}, ${targetCellPx}px)` }}
              >
                {Array.from({ length: boardSize }).map((_, c) => (
                  <div key={c} className="text-center font-mono text-[10px] text-slate-500">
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
                    style={{ gridTemplateColumns: `repeat(${boardSize}, ${targetCellPx}px)` }}
                  >
                    {Array.from({ length: boardSize }).map((__, c) => {
                      const coord = { r, c };
                      const key = coordKey(coord);
                      const status = gameState.targetGrid[r]?.[c] ?? 'unknown';
                      const airdrop = targetAirdrops.get(key);
                      const sonar = sonarByCenter.get(key);
                      const inPreview = previewSet.has(key);
                      const inSonarHover = sonarZoneSet.has(key);
                      const isRecentImpact =
                        gameState.lastShot?.shooterSlot === gameState.mySlot &&
                        lastShotSet.has(key);
                      const revealedEnemy = revealedEnemyMap.get(key);

                      let bg = 'bg-navy-950/90 border-navy-800/80';
                      if (status === 'island') {
                        bg = 'bg-slate-800/85 border-slate-700/80 cursor-not-allowed';
                      } else if (status === 'sunk') {
                        bg = 'bg-rose-950/90 border-rose-500/60';
                      } else if (status === 'hit') {
                        bg = 'bg-rose-500/25 border-rose-400/70';
                      } else if (status === 'armor_cracked') {
                        bg = 'bg-amber-500/25 border-amber-400/80';
                      } else if (status === 'mine_triggered') {
                        bg = 'bg-orange-500/25 border-orange-400/70';
                      } else if (status === 'crate_collected') {
                        bg = 'bg-teal-500/20 border-teal-400/50';
                      } else if (status === 'miss') {
                        bg = 'bg-navy-900/70 border-navy-800/70';
                      } else if (revealedEnemy) {
                        bg = 'bg-sky-500/20 border-sky-400/50';
                      }

                      if (inPreview && status !== 'island') {
                        bg = 'bg-sky-400/35 border-sky-300';
                      } else if (inSonarHover) {
                        bg += ' ring-1 ring-inset ring-sky-400/70';
                      }

                      if (isRecentImpact) {
                        bg +=
                          status === 'hit' ||
                          status === 'sunk' ||
                          status === 'armor_cracked' ||
                          status === 'mine_triggered'
                            ? ' ring-2 ring-inset ring-orange-300 animate-blast-cell'
                            : ' ring-1 ring-inset ring-white/75';
                      }

                      const isMinePinpoint = Boolean(
                        sonar && sonar.id.startsWith('mine-') && status === 'unknown'
                      );
                      if (isMinePinpoint) {
                        bg = 'bg-amber-500/25 border-amber-400 ring-1 ring-inset ring-amber-300';
                      }

                      const titleParts: string[] = [formatCoordLabel(coord)];
                      if (airdrop) {
                        titleParts.push(
                          `Kiện hàng tiếp tế (còn ${airdrop.turnsRemaining} lượt${
                            airdrop.weaponHint
                              ? ` • Chứa ${WEAPON_DEFINITIONS[airdrop.weaponHint].shortName}`
                              : ''
                          })`
                        );
                      }
                      if (status === 'armor_cracked') {
                        titleParts.push('Giáp bọc thép đã nứt (còn 1 HP — bắn thêm 1 phát để phá)');
                      }
                      if (sonar) {
                        titleParts.push(`Sonar phát hiện ${sonar.detectedCount} đốt tàu quanh vùng 3×3`);
                      }

                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={!isMyTurn || isFiring || status === 'island'}
                          title={titleParts.join(' — ')}
                          style={{ width: targetCellPx, height: targetCellPx }}
                          onPointerDown={(e) => {
                            lastPointerTouchRef.current = e.pointerType === 'touch';
                          }}
                          onMouseEnter={() => {
                            if (!lastPointerTouchRef.current) {
                              setHoverCoord(coord);
                            }
                            if (sonar) setHoverSonarCenter(coord);
                          }}
                          onMouseLeave={() => {
                            if (!lastPointerTouchRef.current) {
                              setHoverCoord(null);
                            }
                            if (sonar) setHoverSonarCenter(null);
                          }}
                          onClick={() => {
                            if (!isMyTurn || isFiring || status === 'island') return;
                            if (lastPointerTouchRef.current) {
                              if (touchAimCoord && coordsEqual(touchAimCoord, coord)) {
                                fireAtCoord(coord);
                              } else {
                                setTouchAimCoord(coord);
                              }
                            } else {
                              fireAtCoord(coord);
                            }
                          }}
                          className={`relative border flex items-center justify-center transition-colors ${bg} ${
                            isMyTurn && status !== 'island' ? 'cursor-crosshair' : 'cursor-default'
                          }`}
                        >
                          {status === 'island' && (
                            <ReefRockIcon className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          {status === 'miss' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                          )}
                          {status === 'armor_cracked' && (
                            <ArmorShieldIcon className="w-3.5 h-3.5 text-amber-300" />
                          )}
                          {(status === 'hit' || status === 'sunk') && (
                            <HitMarkIcon
                              className={`w-3.5 h-3.5 ${
                                status === 'sunk' ? 'text-rose-300' : 'text-rose-400'
                              }`}
                            />
                          )}
                          {status === 'mine_triggered' && (
                            <SeaMineIcon className="w-3.5 h-3.5 text-orange-300" />
                          )}
                          {status === 'crate_collected' && (
                            <Check className="w-3 h-3 text-teal-300" />
                          )}

                          {/* Active Airdrop Crate */}
                          {airdrop && status === 'unknown' && (
                            <div className="flex flex-col items-center justify-center text-amber-300 animate-pulse">
                              <SupplyDropIcon className="w-3.5 h-3.5" />
                            </div>
                          )}

                          {/* Sonar Count OR Mine-Revealed Ship Pinpoint Badge */}
                          {sonar && (
                            <span
                              className={`absolute -top-1 -right-1 z-10 px-1 rounded font-mono text-[9px] font-bold leading-tight shadow ${
                                sonar.id.startsWith('mine-')
                                  ? 'bg-amber-400 text-slate-950 animate-pulse'
                                  : 'bg-sky-500 text-slate-950'
                              }`}
                            >
                              {sonar.id.startsWith('mine-') ? 'LỘ!' : sonar.detectedCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Clean Legend */}
          <div className="mt-2.5 pt-2 border-t border-navy-800 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <HitMarkIcon className="w-3 h-3 text-rose-400" /> Trúng tàu
            </span>
            <span className="inline-flex items-center gap-1">
              <ArmorShieldIcon className="w-3 h-3 text-amber-300" /> Nứt giáp (còn 1 HP)
            </span>
            <span className="inline-flex items-center gap-1">
              <SupplyDropIcon className="w-3 h-3 text-amber-300" /> Tiếp tế đạn
            </span>
            <span className="inline-flex items-center gap-1">
              <SeaMineIcon className="w-3 h-3 text-orange-300" /> Thuỷ lôi
            </span>
            <span className="inline-flex items-center gap-1">
              <ReefRockIcon className="w-3 h-3 text-slate-400" /> Đá ngầm lộ diện (ẩn lúc đầu)
            </span>
          </div>
        </div>

        {/* SECONDARY: OWN FLEET BOARD */}
        <div
          className={`${
            mobileTab === 'own' ? 'flex' : 'hidden lg:flex'
          } flex-col bg-navy-900/95 border border-navy-700/80 rounded-2xl p-3 sm:p-4 shadow-xl max-w-md ${
            shakeOwn ? 'animate-board-shake' : ''
          }`}
        >
          <div className="flex items-center justify-between mb-2 gap-2">
            <h2 className="text-xs sm:text-sm font-bold text-slate-200">
              Vùng biển Nhà (Phòng thủ)
            </h2>
            <span
              className={`text-[11px] px-2 py-0.5 rounded font-medium ${
                gameState.myRadarAlive
                  ? 'bg-teal-500/15 text-teal-300'
                  : 'bg-navy-800 text-slate-500'
              }`}
            >
              {gameState.myRadarAlive ? 'Trạm Radar hoạt động' : 'Mất Trạm Radar'}
            </span>
          </div>

          {anyNapalmBurning && (
            <div className="mb-2 px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-400/40 text-[11px] text-orange-200">
              Cảnh báo: Có tàu đang cháy Napalm — lửa sẽ lan sang 1 đốt kế tiếp đầu lượt tới!
            </div>
          )}

          <div className="overflow-auto select-none self-center">
            <div className="inline-block">
              <div
                className="grid ml-5 mb-0.5"
                style={{ gridTemplateColumns: `repeat(${boardSize}, ${ownCellPx}px)` }}
              >
                {Array.from({ length: boardSize }).map((_, c) => (
                  <div key={c} className="text-center font-mono text-[9px] text-slate-500">
                    {c + 1}
                  </div>
                ))}
              </div>

              {Array.from({ length: boardSize }).map((_, r) => (
                <div key={r} className="flex items-center">
                  <div className="w-5 pr-1 text-right font-mono text-[9px] text-slate-500">
                    {String.fromCharCode(65 + r)}
                  </div>
                  <div
                    className="grid"
                    style={{ gridTemplateColumns: `repeat(${boardSize}, ${ownCellPx}px)` }}
                  >
                    {Array.from({ length: boardSize }).map((__, c) => {
                      const coord = { r, c };
                      const key = coordKey(coord);
                      const isIsland = islandSet.has(key);
                      const ownShip = ownShipCellMap.get(key);
                      const mineTriggered = ownMineMap.get(key);
                      const overlay = gameState.myBoardHits[r]?.[c] ?? 'none';
                      const ownDrop = ownAirdrops.get(key);

                      let bg = 'bg-navy-950/90 border-navy-800/70';
                      let style: React.CSSProperties = { width: ownCellPx, height: ownCellPx };

                      if (isIsland) {
                        bg = 'bg-slate-800/80 border-slate-700/70';
                      } else if (ownShip) {
                        if (ownShip.cell.hp === 0) {
                          bg = 'bg-rose-900/80 border-rose-500/60';
                        } else {
                          style = {
                            ...style,
                            backgroundColor:
                              ownShip.cell.maxHp > 1 && ownShip.cell.hp > 1
                                ? '#d97706'
                                : SHIP_DEFINITIONS[ownShip.ship.classId].color,
                          };
                          bg = 'border-navy-900';
                        }
                      } else if (mineTriggered !== undefined) {
                        bg = mineTriggered
                          ? 'bg-orange-900/60 border-orange-500/50'
                          : 'bg-amber-500/15 border-amber-400/40';
                      }

                      if (overlay === 'revealed_by_mine') {
                        bg += ' ring-1 ring-inset ring-amber-300';
                      }

                      return (
                        <div
                          key={key}
                          style={style}
                          title={
                            overlay === 'revealed_by_mine'
                              ? `${formatCoordLabel(coord)} — Đã bị lộ vị trí do bắn trúng thuỷ lôi địch`
                              : formatCoordLabel(coord)
                          }
                          className={`border flex items-center justify-center ${bg}`}
                        >
                          {isIsland && <ReefRockIcon className="w-2.5 h-2.5 text-slate-400" />}
                          {ownShip && ownShip.cell.hp === 0 && (
                            <HitMarkIcon className="w-2.5 h-2.5 text-rose-200" />
                          )}
                          {ownShip && ownShip.cell.hp > 0 && ownShip.cell.napalmBurning && (
                            <span className="w-2 h-2 rounded-full bg-orange-400 animate-ping" />
                          )}
                          {!ownShip && mineTriggered !== undefined && (
                            <SeaMineIcon
                              className={`w-2.5 h-2.5 ${
                                mineTriggered ? 'text-orange-300' : 'text-amber-300/80'
                              }`}
                            />
                          )}
                          {!ownShip && mineTriggered === undefined && overlay === 'enemy_miss' && (
                            <span className="w-1 h-1 rounded-full bg-slate-500" />
                          )}
                          {ownDrop && (
                            <SupplyDropIcon className="w-2.5 h-2.5 text-sky-300/70" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Compact Own Ship Status Chips */}
          <div className="mt-2.5 pt-2 border-t border-navy-800 flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
            {gameState.myShips.map((s) => {
              const def = SHIP_DEFINITIONS[s.classId];
              return (
                <span
                  key={s.instanceId}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                    s.sunk
                      ? 'bg-rose-950/50 border-rose-800/50 text-rose-400 line-through'
                      : 'bg-navy-950 border-navy-800 text-slate-300'
                  }`}
                >
                  {def.code}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
