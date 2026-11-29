import { MAP_PRESETS, SHIP_DEFINITIONS, type MapPreset } from './presets.js';
import type {
  Coord,
  FleetSubmissionPayload,
  MapSizeId,
  PlacedShipInput,
  Rotation,
  ShipClassId,
  TorpedoDirection,
  WeaponId,
} from './types.js';

export function coordKey(coord: Coord): string {
  return `${coord.r},${coord.c}`;
}

export function parseCoordKey(key: string): Coord {
  const [r, c] = key.split(',').map(Number);
  return { r, c };
}

export function coordsEqual(a: Coord, b: Coord): boolean {
  return a.r === b.r && a.c === b.c;
}

export function inBounds(coord: Coord, boardSize: number): boolean {
  return coord.r >= 0 && coord.r < boardSize && coord.c >= 0 && coord.c < boardSize;
}

export function formatCoordLabel(coord: Coord): string {
  const rowLetter = String.fromCharCode(65 + coord.r);
  return `${rowLetter}${coord.c + 1}`;
}

export interface TransformedShipCell {
  offset: Coord;
  maxHp: number;
}

/**
 * Applies optional horizontal flip and clockwise rotation (0/90/180/270),
 * then normalizes offsets so minimum row = 0 and minimum col = 0.
 */
export function transformShipShape(
  classId: ShipClassId,
  rotation: Rotation,
  flipped: boolean
): TransformedShipCell[] {
  const def = SHIP_DEFINITIONS[classId];
  const raw = def.baseOffsets.map((pt, idx) => {
    const fc = flipped ? -pt.c : pt.c;
    const fr = pt.r;
    let rr = fr;
    let rc = fc;
    if (rotation === 90) {
      rr = fc;
      rc = -fr;
    } else if (rotation === 180) {
      rr = -fr;
      rc = -fc;
    } else if (rotation === 270) {
      rr = -fc;
      rc = fr;
    }
    return {
      r: rr,
      c: rc,
      maxHp: def.armoredBaseIndex === idx ? 2 : 1,
    };
  });

  const minR = Math.min(...raw.map((p) => p.r));
  const minC = Math.min(...raw.map((p) => p.c));

  return raw.map((p) => ({
    offset: { r: p.r - minR, c: p.c - minC },
    maxHp: p.maxHp,
  }));
}

export function getShipShapeBounds(
  classId: ShipClassId,
  rotation: Rotation,
  flipped: boolean
): { rows: number; cols: number } {
  const cells = transformShipShape(classId, rotation, flipped);
  const maxR = Math.max(...cells.map((c) => c.offset.r));
  const maxC = Math.max(...cells.map((c) => c.offset.c));
  return { rows: maxR + 1, cols: maxC + 1 };
}

export function getPlacedShipCells(
  ship: Pick<PlacedShipInput, 'classId' | 'anchor' | 'rotation' | 'flipped'>
): Array<{ coord: Coord; maxHp: number }> {
  const transformed = transformShipShape(ship.classId, ship.rotation, ship.flipped);
  return transformed.map((item) => ({
    coord: {
      r: ship.anchor.r + item.offset.r,
      c: ship.anchor.c + item.offset.c,
    },
    maxHp: item.maxHp,
  }));
}

export function validateFleetSubmission(
  mapSize: MapSizeId,
  islands: Coord[],
  submission: FleetSubmissionPayload
): { valid: true } | { valid: false; error: string } {
  const preset = MAP_PRESETS[mapSize];
  const boardSize = preset.boardSize;
  const islandSet = new Set(islands.map(coordKey));

  if (submission.ships.length !== preset.fleet.length) {
    return {
      valid: false,
      error: `Số lượng tàu không hợp lệ (${submission.ships.length}/${preset.fleet.length}).`,
    };
  }

  const expectedByInstance = new Map<string, ShipClassId>();
  for (const spec of preset.fleet) {
    expectedByInstance.set(spec.instanceId, spec.classId);
  }

  const seenInstances = new Set<string>();
  const occupiedCells = new Set<string>();

  for (const ship of submission.ships) {
    const expectedClass = expectedByInstance.get(ship.instanceId);
    if (!expectedClass || expectedClass !== ship.classId) {
      return {
        valid: false,
        error: `Tàu không khớp cấu hình bản đồ (${ship.instanceId}).`,
      };
    }
    if (seenInstances.has(ship.instanceId)) {
      return { valid: false, error: `Trùng lặp mã tàu (${ship.instanceId}).` };
    }
    seenInstances.add(ship.instanceId);

    const cells = getPlacedShipCells(ship);
    for (const { coord } of cells) {
      if (!inBounds(coord, boardSize)) {
        return {
          valid: false,
          error: `Tàu ${SHIP_DEFINITIONS[ship.classId].name} bị tràn ra ngoài biên bản đồ.`,
        };
      }
      const key = coordKey(coord);
      if (islandSet.has(key)) {
        return {
          valid: false,
          error: `Tàu ${SHIP_DEFINITIONS[ship.classId].name} đè lên đảo đá tại ${formatCoordLabel(coord)}.`,
        };
      }
      if (occupiedCells.has(key)) {
        return {
          valid: false,
          error: `Các tàu bị chồng lấp lên nhau tại toạ độ ${formatCoordLabel(coord)}.`,
        };
      }
      occupiedCells.add(key);
    }
  }

  if (submission.mines.length !== preset.seaMineCount) {
    return {
      valid: false,
      error: `Cần đặt đủ ${preset.seaMineCount} quả thuỷ lôi (hiện có ${submission.mines.length}).`,
    };
  }

  const mineSet = new Set<string>();
  for (const mine of submission.mines) {
    if (!inBounds(mine, boardSize)) {
      return { valid: false, error: 'Thuỷ lôi nằm ngoài bản đồ.' };
    }
    const key = coordKey(mine);
    if (islandSet.has(key)) {
      return { valid: false, error: `Không thể đặt thuỷ lôi đè lên đảo đá tại ${formatCoordLabel(mine)}.` };
    }
    if (occupiedCells.has(key)) {
      return { valid: false, error: `Không thể đặt thuỷ lôi trùng vị trí tàu của bạn tại ${formatCoordLabel(mine)}.` };
    }
    if (mineSet.has(key)) {
      return { valid: false, error: `Trùng lặp vị trí thuỷ lôi tại ${formatCoordLabel(mine)}.` };
    }
    mineSet.add(key);
  }

  return { valid: true };
}

/**
 * Generates scattered tactical island reefs avoiding solid walls so ships & torpedoes have rich lanes.
 */
export function generateIslands(
  boardSize: number,
  islandCount: number,
  rng: () => number = Math.random
): Coord[] {
  const islands: Coord[] = [];
  const used = new Set<string>();
  let attempts = 0;

  while (islands.length < islandCount && attempts < 2000) {
    attempts++;
    const r = Math.floor(rng() * boardSize);
    const c = Math.floor(rng() * boardSize);
    const key = coordKey({ r, c });
    if (used.has(key)) continue;

    // Prevent large clumps: allow at most 1 adjacent island
    let adjCount = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        if (used.has(coordKey({ r: r + dr, c: c + dc }))) {
          adjCount++;
        }
      }
    }
    if (adjCount > 1) continue;

    used.add(key);
    islands.push({ r, c });

    // 35% chance to grow a 2-cell reef pair if we still need islands
    if (islands.length < islandCount && rng() < 0.35 && adjCount === 0) {
      const dirs: Coord[] = [
        { r: 0, c: 1 },
        { r: 1, c: 0 },
        { r: 0, c: -1 },
        { r: -1, c: 0 },
      ];
      const d = dirs[Math.floor(rng() * dirs.length)];
      const next = { r: r + d.r, c: c + d.c };
      const nextKey = coordKey(next);
      if (inBounds(next, boardSize) && !used.has(nextKey)) {
        let nextAdj = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            if (used.has(coordKey({ r: next.r + dr, c: next.c + dc }))) {
              nextAdj++;
            }
          }
        }
        if (nextAdj <= 1) {
          used.add(nextKey);
          islands.push(next);
        }
      }
    }
  }

  return islands;
}

const ROTATIONS: Rotation[] = [0, 90, 180, 270];

/**
 * Smart random fleet + sea mine generator usable by both Client ("Xếp Ngẫu Nhiên") and Server AI Bot.
 */
export function generateRandomFleetPlacement(
  preset: MapPreset,
  islands: Coord[],
  rng: () => number = Math.random,
  preferSpaced = false
): FleetSubmissionPayload {
  const boardSize = preset.boardSize;
  const islandSet = new Set(islands.map(coordKey));

  // Sort fleet largest-first for guaranteed fast packing
  const sortedSpecs = [...preset.fleet].sort(
    (a, b) =>
      SHIP_DEFINITIONS[b.classId].baseOffsets.length -
      SHIP_DEFINITIONS[a.classId].baseOffsets.length
  );

  for (let globalRetry = 0; globalRetry < 40; globalRetry++) {
    const occupied = new Set<string>();
    const placedShips: PlacedShipInput[] = [];
    let allPlaced = true;

    for (const spec of sortedSpecs) {
      let placed = false;
      for (let tries = 0; tries < 300; tries++) {
        const rotation = ROTATIONS[Math.floor(rng() * ROTATIONS.length)];
        const flipped = rng() < 0.5;
        const bounds = getShipShapeBounds(spec.classId, rotation, flipped);
        const maxAnchorR = boardSize - bounds.rows;
        const maxAnchorC = boardSize - bounds.cols;
        if (maxAnchorR < 0 || maxAnchorC < 0) continue;

        const anchor: Coord = {
          r: Math.floor(rng() * (maxAnchorR + 1)),
          c: Math.floor(rng() * (maxAnchorC + 1)),
        };

        const candidate: PlacedShipInput = {
          instanceId: spec.instanceId,
          classId: spec.classId,
          anchor,
          rotation,
          flipped,
        };
        const cells = getPlacedShipCells(candidate);
        let conflict = false;
        for (const { coord } of cells) {
          const k = coordKey(coord);
          if (islandSet.has(k) || occupied.has(k)) {
            conflict = true;
            break;
          }
          if (preferSpaced && tries < 160) {
            // Try keeping 1-cell spacing on early attempts if requested, fallback to touching allowed
            const neighbors = [
              { r: coord.r - 1, c: coord.c },
              { r: coord.r + 1, c: coord.c },
              { r: coord.r, c: coord.c - 1 },
              { r: coord.r, c: coord.c + 1 },
            ];
            if (neighbors.some((n) => occupied.has(coordKey(n)))) {
              conflict = true;
              break;
            }
          }
        }

        if (!conflict) {
          for (const { coord } of cells) {
            occupied.add(coordKey(coord));
          }
          placedShips.push(candidate);
          placed = true;
          break;
        }
      }

      if (!placed) {
        allPlaced = false;
        break;
      }
    }

    if (allPlaced) {
      // Restore original fleet order
      const byId = new Map(placedShips.map((s) => [s.instanceId, s]));
      const orderedShips = preset.fleet.map((f) => byId.get(f.instanceId)!);

      // Place sea mines on empty non-island, non-ship cells
      const freeCoords: Coord[] = [];
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const k = coordKey({ r, c });
          if (!islandSet.has(k) && !occupied.has(k)) {
            freeCoords.push({ r, c });
          }
        }
      }
      // Fisher-Yates partial shuffle
      const mines: Coord[] = [];
      for (let i = 0; i < preset.seaMineCount && freeCoords.length > 0; i++) {
        const idx = Math.floor(rng() * freeCoords.length);
        mines.push(freeCoords[idx]);
        freeCoords.splice(idx, 1);
      }

      return { ships: orderedShips, mines };
    }
  }

  throw new Error('Failed to generate random fleet placement');
}

/**
 * Returns ordered ray coordinates for a Torpedo shot starting from the chosen board edge.
 */
export function getTorpedoRayCells(
  target: Coord,
  boardSize: number,
  direction: TorpedoDirection = 'from_left'
): Coord[] {
  const ray: Coord[] = [];
  if (!inBounds(target, boardSize)) return ray;

  if (direction === 'from_left') {
    for (let c = 0; c < boardSize; c++) ray.push({ r: target.r, c });
  } else if (direction === 'from_right') {
    for (let c = boardSize - 1; c >= 0; c--) ray.push({ r: target.r, c });
  } else if (direction === 'from_top') {
    for (let r = 0; r < boardSize; r++) ray.push({ r, c: target.c });
  } else if (direction === 'from_bottom') {
    for (let r = boardSize - 1; r >= 0; r--) ray.push({ r, c: target.c });
  }
  return ray;
}

/**
 * Computes UI crosshair preview cells for any weapon (for Torpedo, stops at first public island).
 */
export function getWeaponPreviewCells(
  weaponId: WeaponId,
  target: Coord,
  boardSize: number,
  islands: Coord[],
  torpedoDirection: TorpedoDirection = 'from_left'
): Coord[] {
  if (!inBounds(target, boardSize)) return [];
  const islandSet = new Set(islands.map(coordKey));

  if (weaponId === 'standard' || weaponId === 'napalm') {
    return [target];
  }

  if (weaponId === 'cross') {
    const deltas: Coord[] = [
      { r: 0, c: 0 },
      { r: -1, c: 0 },
      { r: 1, c: 0 },
      { r: 0, c: -1 },
      { r: 0, c: 1 },
    ];
    return deltas
      .map((d) => ({ r: target.r + d.r, c: target.c + d.c }))
      .filter((pt) => inBounds(pt, boardSize));
  }

  if (weaponId === 'carpet' || weaponId === 'sonar') {
    const area: Coord[] = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const pt = { r: target.r + dr, c: target.c + dc };
        if (inBounds(pt, boardSize)) area.push(pt);
      }
    }
    return area;
  }

  if (weaponId === 'torpedo') {
    const ray = getTorpedoRayCells(target, boardSize, torpedoDirection);
    const visiblePath: Coord[] = [];
    for (const pt of ray) {
      visiblePath.push(pt);
      if (islandSet.has(coordKey(pt))) {
        break;
      }
    }
    return visiblePath;
  }

  return [target];
}
