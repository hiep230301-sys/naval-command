import React, { useEffect } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import {
  WEAPON_DEFINITIONS,
  WEAPON_ORDER,
  type ClientGameState,
  type TorpedoDirection,
  type WeaponId,
} from '@naval-command/shared';
import { WeaponVectorIcon } from '../icons/TacticalIcons';

export interface WeaponsArsenalBarProps {
  gameState: ClientGameState;
  selectedWeapon: WeaponId;
  onSelectWeapon: (weapon: WeaponId) => void;
  torpedoDirection: TorpedoDirection;
  onChangeTorpedoDirection: (dir: TorpedoDirection) => void;
}

const TORPEDO_DIRS: Array<{
  dir: TorpedoDirection;
  label: string;
  icon: React.ReactNode;
}> = [
  { dir: 'from_left', label: 'Trái sang', icon: <ArrowRight className="w-3.5 h-3.5" /> },
  { dir: 'from_right', label: 'Phải sang', icon: <ArrowLeft className="w-3.5 h-3.5" /> },
  { dir: 'from_top', label: 'Trên xuống', icon: <ArrowDown className="w-3.5 h-3.5" /> },
  { dir: 'from_bottom', label: 'Dưới lên', icon: <ArrowUp className="w-3.5 h-3.5" /> },
];

export const WeaponsArsenalBar: React.FC<WeaponsArsenalBarProps> = ({
  gameState,
  selectedWeapon,
  onSelectWeapon,
  torpedoDirection,
  onChangeTorpedoDirection,
}) => {
  const specialLocked = gameState.specialWeaponUsedThisTurn;

  const isDisabled = (wId: WeaponId): boolean => {
    if (wId === 'standard') return false;
    const count = gameState.myWeapons[wId] ?? 0;
    return count <= 0 || specialLocked;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < WEAPON_ORDER.length) {
        const wId = WEAPON_ORDER[idx];
        if (!isDisabled(wId)) {
          e.preventDefault();
          onSelectWeapon(wId);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState.myWeapons, specialLocked, onSelectWeapon]);

  const activeDef = WEAPON_DEFINITIONS[selectedWeapon];

  return (
    <footer className="shrink-0 px-3 sm:px-5 py-2 bg-navy-900/95 border-t border-navy-800">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
        {/* 6 Weapon Slots */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
          {WEAPON_ORDER.map((wId, index) => {
            const def = WEAPON_DEFINITIONS[wId];
            const count = gameState.myWeapons[wId] ?? 0;
            const disabled = isDisabled(wId);
            const active = selectedWeapon === wId;

            return (
              <button
                key={wId}
                type="button"
                disabled={disabled}
                title={
                  disabled && specialLocked && count > 0
                    ? `${def.name} — Đã dùng 1 vũ khí đặc biệt trong lượt này`
                    : `${def.name}: ${def.description}`
                }
                onClick={() => onSelectWeapon(wId)}
                className={`group relative flex items-center gap-2 h-10 px-3 rounded-xl border text-xs font-medium transition-all shrink-0 ${
                  active
                    ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold shadow-md shadow-sky-500/15'
                    : disabled
                    ? 'bg-navy-950/50 border-navy-850 text-slate-600 cursor-not-allowed'
                    : 'bg-navy-850 hover:bg-navy-800 border-navy-700 text-slate-200'
                }`}
              >
                <span
                  className={`font-mono text-[10px] ${
                    active ? 'text-slate-900/75' : 'text-slate-500'
                  }`}
                >
                  {index + 1}
                </span>
                <WeaponVectorIcon weaponId={wId} className="w-4 h-4 shrink-0" />
                <span>{def.shortName}</span>
                <span
                  className={`px-1.5 py-0.2 rounded font-mono text-[11px] font-bold ${
                    active
                      ? 'bg-slate-950/20 text-slate-950'
                      : count === -1
                      ? 'bg-navy-950 text-slate-400'
                      : count > 0
                      ? 'bg-navy-950 text-sky-300'
                      : 'bg-navy-950 text-slate-600'
                  }`}
                >
                  {count === -1 ? '∞' : count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Contextual Info OR Torpedo Direction Switcher */}
        {selectedWeapon === 'torpedo' ? (
          <div className="flex items-center gap-1 p-1 rounded-xl bg-navy-950 border border-navy-800">
            <span className="text-[11px] text-slate-400 px-2 hidden sm:inline">Hướng phóng [R]:</span>
            {TORPEDO_DIRS.map((d) => (
              <button
                key={d.dir}
                type="button"
                onClick={() => onChangeTorpedoDirection(d.dir)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  torpedoDirection === d.dir
                    ? 'bg-sky-500/20 border border-sky-400/50 text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {d.icon}
                <span>{d.label}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400 truncate max-w-md">
            {specialLocked ? (
              <span className="text-amber-300/90">
                Đã khai hoả pháo đặc biệt trong lượt này — phát bắn tiếp theo dùng Pháo Thường.
              </span>
            ) : (
              <span className="truncate">{activeDef.description}</span>
            )}
          </div>
        )}
      </div>
    </footer>
  );
};
