import {
  MAP_PRESETS,
  SHIP_DEFINITIONS,
  coordKey,
  getTorpedoRayCells,
  inBounds,
  transformShipShape,
  type ClientGameState,
  type Coord,
  type FireShotPayload,
  type Rotation,
  type ShipClassId,
  type TargetCellStatus,
  type TorpedoDirection,
  type WeaponId,
} from '@naval-command/shared';

interface PrecomputedOrientation {
  offsets: Coord[];
  rows: number;
  cols: number;
}

const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const TORPEDO_DIRS: TorpedoDirection[] = ['from_left', 'from_right', 'from_top', 'from_bottom'];
const ORTHO_DELTAS: Coord[] = [
  { r: -1, c: 0 },
  { r: 1, c: 0 },
  { r: 0, c: -1 },
  { r: 0, c: 1 },
];

const UNIQUE_ORIENTATIONS_BY_CLASS: Record<ShipClassId, PrecomputedOrientation[]> = (() => {
  const result = {} as Record<ShipClassId, PrecomputedOrientation[]>;
  for (const classId of Object.keys(SHIP_DEFINITIONS) as ShipClassId[]) {
    const seen = new Set<string>();
    const list: PrecomputedOrientation[] = [];
    for (const rot of ROTATIONS) {
      for (const flip of [false, true]) {
        const transformed = transformShipShape(classId, rot, flip);
        const offsets = transformed.map((t) => t.offset);
        const signature = offsets
          .map(coordKey)
          .sort()
          .join('|');
        if (seen.has(signature)) continue;
        seen.add(signature);
        const maxR = Math.max(...offsets.map((o) => o.r));
        const maxC = Math.max(...offsets.map((o) => o.c));
        list.push({
          offsets,
          rows: maxR + 1,
          cols: maxC + 1,
        });
      }
    }
    result[classId] = list;
  }
  return result;
})();

function isBlockedForUnsunkShip(status: TargetCellStatus): boolean {
  return (
    status === 'island' ||
    status === 'miss' ||
    status === 'sunk' ||
    status === 'mine_triggered' ||
    status === 'crate_collected'
  );
}

function isDamagedUnsunkStatus(status: TargetCellStatus): boolean {
  return status === 'hit' || status === 'armor_cracked';
}

export class TacticalAiBot {
  public static chooseNextShot(state: ClientGameState, rng: () => number = Math.random): FireShotPayload {
    const difficulty = state.config.aiDifficulty;
    if (difficulty === 'easy') {
      return this.chooseEasyShot(state, rng);
    }
    if (difficulty === 'medium') {
      return this.chooseMediumShot(state, rng);
    }
    return this.chooseHardShot(state, rng);
  }

  private static getUnknownCells(state: ClientGameState): Coord[] {
    const cells: Coord[] = [];
    for (let r = 0; r < state.boardSize; r++) {
      for (let c = 0; c < state.boardSize; c++) {
        if (state.targetGrid[r][c] === 'unknown') {
          cells.push({ r, c });
        }
      }
    }
    return cells;
  }

  private static getArmorCrackedCells(state: ClientGameState): Coord[] {
    const cells: Coord[] = [];
    for (let r = 0; r < state.boardSize; r++) {
      for (let c = 0; c < state.boardSize; c++) {
        if (state.targetGrid[r][c] === 'armor_cracked') {
          cells.push({ r, c });
        }
      }
    }
    return cells;
  }

  private static getMineRevealedPinpoints(state: ClientGameState): Coord[] {
    const pinpoints: Coord[] = [];
    for (const scan of state.mySonarScans) {
      if (
        scan.id.startsWith('mine-') &&
        scan.detectedCount > 0 &&
        inBounds(scan.center, state.boardSize) &&
        state.targetGrid[scan.center.r][scan.center.c] === 'unknown'
      ) {
        pinpoints.push(scan.center);
      }
    }
    return pinpoints;
  }

  private static getHuntFrontier(state: ClientGameState): Array<{ coord: Coord; score: number }> {
    const size = state.boardSize;
    const grid = state.targetGrid;
    const frontierMap = new Map<string, { coord: Coord; score: number }>();

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isDamagedUnsunkStatus(grid[r][c])) continue;

        for (const d of ORTHO_DELTAS) {
          const nr = r + d.r;
          const nc = c + d.c;
          const nCoord = { r: nr, c: nc };
          if (!inBounds(nCoord, size)) continue;
          if (grid[nr][nc] !== 'unknown') continue;

          const key = coordKey(nCoord);
          const entry = frontierMap.get(key) ?? { coord: nCoord, score: 0 };
          entry.score += 12;

          // Collinear bonus: if the opposite cell across the hit is ALSO damaged, strongly favor continuing the line
          const opp = { r: r - d.r, c: c - d.c };
          if (inBounds(opp, size) && isDamagedUnsunkStatus(grid[opp.r][opp.c])) {
            entry.score += 16;
          }

          // Open space bonus for polyomino branches (L, T, U, Z, 2x2, 2x3)
          let openAdj = 0;
          for (const d2 of ORTHO_DELTAS) {
            const p2 = { r: nr + d2.r, c: nc + d2.c };
            if (inBounds(p2, size) && grid[p2.r][p2.c] === 'unknown') {
              openAdj += 1;
            }
          }
          entry.score += openAdj * 2;

          frontierMap.set(key, entry);
        }
      }
    }

    // Boost frontier cells inside positive Sonar 3x3 scans
    for (const scan of state.mySonarScans) {
      if (scan.detectedCount <= 0) continue;
      let existingHits = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const pt = { r: scan.center.r + dr, c: scan.center.c + dc };
          if (inBounds(pt, size) && (isDamagedUnsunkStatus(grid[pt.r][pt.c]) || grid[pt.r][pt.c] === 'sunk')) {
            existingHits += 1;
          }
        }
      }
      if (scan.detectedCount > existingHits) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const pt = { r: scan.center.r + dr, c: scan.center.c + dc };
            const item = frontierMap.get(coordKey(pt));
            if (item) {
              item.score += 14;
            }
          }
        }
      }
    }

    return [...frontierMap.values()].sort((a, b) => b.score - a.score);
  }

  private static canUseSpecial(state: ClientGameState, weaponId: WeaponId): boolean {
    if (state.specialWeaponUsedThisTurn) return false;
    return (state.myWeapons[weaponId] ?? 0) > 0;
  }

  private static fallbackSafeCell(state: ClientGameState): Coord {
    const unknowns = this.getUnknownCells(state);
    if (unknowns.length > 0) return unknowns[0];
    const cracked = this.getArmorCrackedCells(state);
    if (cracked.length > 0) return cracked[0];
    for (let r = 0; r < state.boardSize; r++) {
      for (let c = 0; c < state.boardSize; c++) {
        if (state.targetGrid[r][c] !== 'island') {
          return { r, c };
        }
      }
    }
    return { r: 0, c: 0 };
  }

  private static chooseEasyShot(state: ClientGameState, rng: () => number): FireShotPayload {
    const cracked = this.getArmorCrackedCells(state);
    if (cracked.length > 0 && rng() < 0.65) {
      return { weaponId: 'standard', target: cracked[Math.floor(rng() * cracked.length)] };
    }

    const frontier = this.getHuntFrontier(state);
    if (frontier.length > 0 && rng() < 0.65) {
      const pick = frontier[Math.floor(rng() * Math.min(3, frontier.length))].coord;
      if (this.canUseSpecial(state, 'napalm') && rng() < 0.25) {
        return { weaponId: 'napalm', target: pick };
      }
      return { weaponId: 'standard', target: pick };
    }

    const unknowns = this.getUnknownCells(state);
    if (unknowns.length === 0) {
      return { weaponId: 'standard', target: this.fallbackSafeCell(state) };
    }

    const randomTarget = unknowns[Math.floor(rng() * unknowns.length)];

    if (!state.specialWeaponUsedThisTurn && rng() < 0.18) {
      const specials: WeaponId[] = ['cross', 'carpet', 'sonar', 'torpedo', 'napalm'];
      const available = specials.filter((w) => (state.myWeapons[w] ?? 0) > 0);
      if (available.length > 0) {
        const chosenWeapon = available[Math.floor(rng() * available.length)];
        if (chosenWeapon === 'torpedo') {
          const dir = TORPEDO_DIRS[Math.floor(rng() * TORPEDO_DIRS.length)];
          return { weaponId: 'torpedo', target: randomTarget, torpedoDirection: dir };
        }
        return { weaponId: chosenWeapon, target: randomTarget };
      }
    }

    return { weaponId: 'standard', target: randomTarget };
  }

  private static chooseMediumShot(state: ClientGameState, rng: () => number): FireShotPayload {
    // 1. Finish cracked 2-HP Dreadnought Citadel immediately
    const cracked = this.getArmorCrackedCells(state);
    if (cracked.length > 0) {
      const target = cracked[0];
      if (this.canUseSpecial(state, 'cross')) {
        return { weaponId: 'cross', target };
      }
      if (this.canUseSpecial(state, 'napalm')) {
        return { weaponId: 'napalm', target };
      }
      return { weaponId: 'standard', target };
    }

    // 2. Strike exact mine-backfire ship pinpoints
    const pinpoints = this.getMineRevealedPinpoints(state);
    if (pinpoints.length > 0) {
      const target = pinpoints[0];
      if (this.canUseSpecial(state, 'napalm')) {
        return { weaponId: 'napalm', target };
      }
      return { weaponId: 'standard', target };
    }

    // 3. Shoot active airdrop crates when convenient
    if (state.activeAirdropsOnTarget.length > 0) {
      const urgent = state.activeAirdropsOnTarget.find((a) => a.turnsRemaining <= 1);
      if (urgent || rng() < 0.6) {
        const crate = urgent ?? state.activeAirdropsOnTarget[0];
        return { weaponId: 'standard', target: crate.coord };
      }
    }

    // 4. Hunt damaged clusters
    const frontier = this.getHuntFrontier(state);
    if (frontier.length > 0) {
      const top = frontier[0].coord;
      if (this.canUseSpecial(state, 'napalm') && rng() < 0.65) {
        return { weaponId: 'napalm', target: top };
      }
      if (this.canUseSpecial(state, 'cross') && frontier.length >= 3 && rng() < 0.6) {
        return { weaponId: 'cross', target: top };
      }
      return { weaponId: 'standard', target: top };
    }

    // 5. Patrol open water using density & parity
    const unknowns = this.getUnknownCells(state);
    if (unknowns.length === 0) {
      return { weaponId: 'standard', target: this.fallbackSafeCell(state) };
    }

    if (!state.specialWeaponUsedThisTurn) {
      if (this.canUseSpecial(state, 'sonar') && unknowns.length >= 25 && rng() < 0.45) {
        const bestCenter = this.findBest3x3UnknownCenter(state, true, rng);
        if (bestCenter) {
          return { weaponId: 'sonar', target: bestCenter };
        }
      }
      if (this.canUseSpecial(state, 'carpet') && unknowns.length >= 16 && rng() < 0.45) {
        const bestCenter = this.findBest3x3UnknownCenter(state, false, rng);
        if (bestCenter) {
          return { weaponId: 'carpet', target: bestCenter };
        }
      }
      if (this.canUseSpecial(state, 'torpedo') && rng() < 0.4) {
        const torp = this.findBestTorpedoLane(state, null, rng);
        if (torp) return torp;
      }
    }

    // Score unknown cells with checkerboard parity + open orthogonal neighbors
    const scored = unknowns.map((pt) => {
      let score = (pt.r + pt.c) % 2 === 0 ? 4 : 0;
      for (const d of ORTHO_DELTAS) {
        const n = { r: pt.r + d.r, c: pt.c + d.c };
        if (inBounds(n, state.boardSize) && state.targetGrid[n.r][n.c] === 'unknown') {
          score += 3;
        }
      }
      score += rng() * 2;
      return { pt, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return { weaponId: 'standard', target: scored[0].pt };
  }

  private static chooseHardShot(state: ClientGameState, rng: () => number): FireShotPayload {
    // 1. Finish cracked 2-HP Dreadnought Citadel immediately (and maximize collateral damage on the 2x3 hull!)
    const cracked = this.getArmorCrackedCells(state);
    if (cracked.length > 0) {
      const target = cracked[0];
      let adjUnknown = 0;
      for (const d of ORTHO_DELTAS) {
        const n = { r: target.r + d.r, c: target.c + d.c };
        if (inBounds(n, state.boardSize) && state.targetGrid[n.r][n.c] === 'unknown') {
          adjUnknown += 1;
        }
      }
      if (this.canUseSpecial(state, 'cross') && adjUnknown >= 2) {
        return { weaponId: 'cross', target };
      }
      if (this.canUseSpecial(state, 'napalm') && adjUnknown >= 1) {
        return { weaponId: 'napalm', target };
      }
      return { weaponId: 'standard', target };
    }

    // 2. Strike exact mine-backfire ship pinpoints
    const pinpoints = this.getMineRevealedPinpoints(state);
    if (pinpoints.length > 0) {
      const target = pinpoints[0];
      if (this.canUseSpecial(state, 'napalm')) {
        return { weaponId: 'napalm', target };
      }
      if (this.canUseSpecial(state, 'cross')) {
        return { weaponId: 'cross', target };
      }
      return { weaponId: 'standard', target };
    }

    const heatmap = this.computeProbabilityHeatmap(state);

    // 3. Collect high-value active airdrop crates (especially with Cross if adjacent cells also have high heat!)
    if (state.activeAirdropsOnTarget.length > 0) {
      const sortedCrates = [...state.activeAirdropsOnTarget].sort(
        (a, b) => a.turnsRemaining - b.turnsRemaining
      );
      const crate = sortedCrates[0];
      if (crate.turnsRemaining <= 1 || rng() < 0.85) {
        if (this.canUseSpecial(state, 'cross')) {
          let crossBonus = 0;
          for (const d of ORTHO_DELTAS) {
            const n = { r: crate.coord.r + d.r, c: crate.coord.c + d.c };
            if (inBounds(n, state.boardSize) && state.targetGrid[n.r][n.c] === 'unknown') {
              crossBonus += 1;
            }
          }
          if (crossBonus >= 3) {
            return { weaponId: 'cross', target: crate.coord };
          }
        }
        return { weaponId: 'standard', target: crate.coord };
      }
    }

    // 4. Hunt mode if active damaged unsunk cells have frontier neighbors
    const frontier = this.getHuntFrontier(state);
    if (frontier.length > 0) {
      // Combine topological frontier score with polyomino shape-fitting heatmap
      const rankedFrontier = frontier
        .map((f) => ({
          coord: f.coord,
          total: f.score * 2 + heatmap[f.coord.r][f.coord.c],
        }))
        .sort((a, b) => b.total - a.total);

      const bestTarget = rankedFrontier[0].coord;

      if (!state.specialWeaponUsedThisTurn) {
        // Check if Cross centered on an unknown or hit cell hits >= 3 frontier cells
        if (this.canUseSpecial(state, 'cross')) {
          const crossTarget = this.findBestCrossCenter(state, heatmap, true);
          if (crossTarget && crossTarget.unknownCount >= 3) {
            return { weaponId: 'cross', target: crossTarget.center };
          }
        }
        if (this.canUseSpecial(state, 'napalm')) {
          return { weaponId: 'napalm', target: bestTarget };
        }
      }

      return { weaponId: 'standard', target: bestTarget };
    }

    // 5. Strategic Search Mode using Heatmap + Special Weapons
    const unknowns = this.getUnknownCells(state);
    if (unknowns.length === 0) {
      return { weaponId: 'standard', target: this.fallbackSafeCell(state) };
    }

    if (!state.specialWeaponUsedThisTurn) {
      if (this.canUseSpecial(state, 'sonar') && unknowns.length >= 20) {
        const sonarCenter = this.findBestSonarCenterByHeat(state, heatmap);
        if (sonarCenter) {
          return { weaponId: 'sonar', target: sonarCenter };
        }
      }

      if (this.canUseSpecial(state, 'carpet') && unknowns.length >= 12) {
        const carpetCenter = this.findBestCarpetCenterByHeat(state, heatmap);
        if (carpetCenter) {
          return { weaponId: 'carpet', target: carpetCenter };
        }
      }

      if (this.canUseSpecial(state, 'cross')) {
        const crossChoice = this.findBestCrossCenter(state, heatmap, false);
        if (crossChoice && crossChoice.unknownCount >= 4) {
          return { weaponId: 'cross', target: crossChoice.center };
        }
      }

      if (this.canUseSpecial(state, 'torpedo')) {
        const torp = this.findBestTorpedoLane(state, heatmap, rng);
        if (torp) {
          return torp;
        }
      }
    }

    // Pick highest probability cell (with tiny random jitter among near-tied cells)
    let bestCoord = unknowns[0];
    let bestScore = -1;
    for (const pt of unknowns) {
      const score = heatmap[pt.r][pt.c] + rng() * 0.35;
      if (score > bestScore) {
        bestScore = score;
        bestCoord = pt;
      }
    }

    return { weaponId: 'standard', target: bestCoord };
  }

  private static computeProbabilityHeatmap(state: ClientGameState): number[][] {
    const size = state.boardSize;
    const grid = state.targetGrid;
    const heat = Array.from({ length: size }, () => Array<number>(size).fill(0));

    const preset = MAP_PRESETS[state.config.mapSize];
    const remainingCounts = new Map<ShipClassId, number>();
    for (const spec of preset.fleet) {
      remainingCounts.set(spec.classId, (remainingCounts.get(spec.classId) ?? 0) + 1);
    }

    if (state.config.difficulty === 'standard') {
      for (const sunk of state.enemySunkShips) {
        if (sunk.classId !== 'unknown') {
          const cur = remainingCounts.get(sunk.classId) ?? 0;
          if (cur > 0) remainingCounts.set(sunk.classId, cur - 1);
        }
      }
    }

    for (const [classId, count] of remainingCounts.entries()) {
      if (count <= 0) continue;
      const orientations = UNIQUE_ORIENTATIONS_BY_CLASS[classId];

      for (const orient of orientations) {
        const maxR = size - orient.rows;
        const maxC = size - orient.cols;
        for (let r = 0; r <= maxR; r++) {
          for (let c = 0; c <= maxC; c++) {
            let valid = true;
            let hitOverlap = 0;
            let unknownOverlap = 0;

            for (const off of orient.offsets) {
              const st = grid[r + off.r][c + off.c];
              if (isBlockedForUnsunkShip(st)) {
                valid = false;
                break;
              }
              if (isDamagedUnsunkStatus(st)) {
                hitOverlap += 1;
              } else if (st === 'unknown') {
                unknownOverlap += 1;
              }
            }

            if (!valid || unknownOverlap === 0) continue;

            const weight = count * (hitOverlap > 0 ? 1 + hitOverlap * 28 : 1);
            for (const off of orient.offsets) {
              const rr = r + off.r;
              const cc = c + off.c;
              if (grid[rr][cc] === 'unknown') {
                heat[rr][cc] += weight;
              }
            }
          }
        }
      }
    }

    // Apply Sonar scan information
    const submarineStillPossible = (remainingCounts.get('submarine_1x3') ?? 0) > 0;
    for (const scan of state.mySonarScans) {
      if (!scan.id.startsWith('sonar-')) continue;
      if (scan.detectedCount === 0) {
        const factor = submarineStillPossible ? 0.08 : 0.0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const pt = { r: scan.center.r + dr, c: scan.center.c + dc };
            if (inBounds(pt, size)) {
              heat[pt.r][pt.c] *= factor;
            }
          }
        }
      } else {
        let accounted = 0;
        const unknownInScan: Coord[] = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const pt = { r: scan.center.r + dr, c: scan.center.c + dc };
            if (!inBounds(pt, size)) continue;
            const st = grid[pt.r][pt.c];
            if (st === 'hit' || st === 'armor_cracked' || st === 'sunk') {
              accounted += 1;
            } else if (st === 'unknown') {
              unknownInScan.push(pt);
            }
          }
        }
        const remainingSignals = scan.detectedCount - accounted;
        if (remainingSignals > 0 && unknownInScan.length > 0) {
          const boostPerCell = (remainingSignals / unknownInScan.length) * 120;
          for (const pt of unknownInScan) {
            heat[pt.r][pt.c] += boostPerCell;
          }
        } else if (remainingSignals <= 0 && !submarineStillPossible) {
          for (const pt of unknownInScan) {
            heat[pt.r][pt.c] *= 0.15;
          }
        }
      }
    }

    return heat;
  }

  private static findBest3x3UnknownCenter(
    state: ClientGameState,
    avoidExistingSonar: boolean,
    rng: () => number
  ): Coord | null {
    const size = state.boardSize;
    let best: Coord | null = null;
    let bestCount = 4;

    for (let r = 1; r < size - 1; r++) {
      for (let c = 1; c < size - 1; c++) {
        if (
          avoidExistingSonar &&
          state.mySonarScans.some(
            (s) => Math.abs(s.center.r - r) <= 1 && Math.abs(s.center.c - c) <= 1
          )
        ) {
          continue;
        }
        let unk = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (state.targetGrid[r + dr][c + dc] === 'unknown') unk += 1;
          }
        }
        const score = unk + rng() * 0.4;
        if (score > bestCount) {
          bestCount = score;
          best = { r, c };
        }
      }
    }
    return best;
  }

  private static findBestSonarCenterByHeat(state: ClientGameState, heatmap: number[][]): Coord | null {
    const size = state.boardSize;
    let best: Coord | null = null;
    let bestScore = 0;

    for (let r = 1; r < size - 1; r++) {
      for (let c = 1; c < size - 1; c++) {
        const tooClose = state.mySonarScans.some(
          (s) => s.id.startsWith('sonar-') && Math.abs(s.center.r - r) <= 1 && Math.abs(s.center.c - c) <= 1
        );
        if (tooClose) continue;

        let unk = 0;
        let sumHeat = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (state.targetGrid[r + dr][c + dc] === 'unknown') {
              unk += 1;
              sumHeat += heatmap[r + dr][c + dc];
            }
          }
        }
        if (unk < 7) continue;
        if (sumHeat > bestScore) {
          bestScore = sumHeat;
          best = { r, c };
        }
      }
    }
    return best;
  }

  private static findBestCarpetCenterByHeat(state: ClientGameState, heatmap: number[][]): Coord | null {
    const size = state.boardSize;
    let best: Coord | null = null;
    let bestScore = 0;

    for (let r = 1; r < size - 1; r++) {
      for (let c = 1; c < size - 1; c++) {
        let unk = 0;
        let sumHeat = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (state.targetGrid[r + dr][c + dc] === 'unknown') {
              unk += 1;
              sumHeat += heatmap[r + dr][c + dc];
            }
          }
        }
        if (unk < 6) continue;
        if (sumHeat > bestScore) {
          bestScore = sumHeat;
          best = { r, c };
        }
      }
    }
    return best;
  }

  private static findBestCrossCenter(
    state: ClientGameState,
    heatmap: number[][],
    requireAdjDamaged: boolean
  ): { center: Coord; unknownCount: number; score: number } | null {
    const size = state.boardSize;
    const deltas: Coord[] = [{ r: 0, c: 0 }, ...ORTHO_DELTAS];
    let best: { center: Coord; unknownCount: number; score: number } | null = null;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (state.targetGrid[r][c] === 'island') continue;
        let unkCount = 0;
        let sumHeat = 0;
        let touchesDamaged = false;

        for (const d of deltas) {
          const pt = { r: r + d.r, c: c + d.c };
          if (!inBounds(pt, size)) continue;
          const st = state.targetGrid[pt.r][pt.c];
          if (st === 'unknown') {
            unkCount += 1;
            sumHeat += heatmap[pt.r][pt.c];
          }
          if (isDamagedUnsunkStatus(st)) {
            touchesDamaged = true;
          }
        }

        if (requireAdjDamaged && !touchesDamaged) continue;
        if (unkCount < 3) continue;

        if (!best || sumHeat > best.score) {
          best = { center: { r, c }, unknownCount: unkCount, score: sumHeat };
        }
      }
    }

    return best;
  }

  private static findBestTorpedoLane(
    state: ClientGameState,
    heatmap: number[][] | null,
    rng: () => number
  ): FireShotPayload | null {
    const size = state.boardSize;
    let best: { target: Coord; dir: TorpedoDirection; score: number } | null = null;

    for (const dir of TORPEDO_DIRS) {
      const isRowRay = dir === 'from_left' || dir === 'from_right';
      for (let idx = 0; idx < size; idx++) {
        const probeTarget: Coord = isRowRay ? { r: idx, c: Math.floor(size / 2) } : { r: Math.floor(size / 2), c: idx };
        const ray = getTorpedoRayCells(probeTarget, size, dir);
        let unknownBeforeObstacle = 0;
        let heatSum = 0;
        let chosenAimCell: Coord | null = null;

        for (const pt of ray) {
          const st = state.targetGrid[pt.r][pt.c];
          if (st === 'island') {
            break;
          }
          if (st === 'unknown') {
            unknownBeforeObstacle += 1;
            heatSum += heatmap ? heatmap[pt.r][pt.c] : 10;
            chosenAimCell = pt;
          }
        }

        if (unknownBeforeObstacle < 5 || !chosenAimCell) continue;
        const score = heatSum + unknownBeforeObstacle * 3 + rng() * 2;
        if (!best || score > best.score) {
          best = { target: chosenAimCell, dir, score };
        }
      }
    }

    if (!best) return null;
    return {
      weaponId: 'torpedo',
      target: best.target,
      torpedoDirection: best.dir,
    };
  }
}

export function chooseAiShot(state: ClientGameState, rng: () => number = Math.random): FireShotPayload {
  return TacticalAiBot.chooseNextShot(state, rng);
}
