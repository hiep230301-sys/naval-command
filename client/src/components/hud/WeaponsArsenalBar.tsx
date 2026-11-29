import React, { useEffect } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Info } from 'lucide-react';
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

const WEAPON_SUB_BADGE: Record<WeaponId, string> = {
  standard: 'Bắn 1 ô • Vô hạn',
  cross: 'Nổ 5 ô chữ thập (+)',
  torpedo: 'Bắn xuyên hàng/cột',
  carpet: 'Nổ 5/9 ô vùng 3×3',
  napalm: 'Trúng tàu tự cháy lan',
  sonar: 'Đếm tàu vùng 3×3',
};

const WEAPON_LIVE_HOWTO: Record<WeaponId, string> = {
  standard:
    'Cách dùng Pháo Thường: Rê chuột lên bàn cờ đối phương và bấm trái chuột để bắn 1 ô. Trúng tàu địch được bắn tiếp miễn phí!',
  cross:
    'Cách dùng Pháo Chùm (+): Chọn 1 ô làm tâm để nổ cùng lúc 5 ô hình dấu cộng (+). Rất hiệu quả để phá tàu chữ L, T, Z!',
  torpedo:
    'Cách dùng Ngư Lôi: Chọn hướng phóng bên phải (hoặc bấm phím R), rồi click vào hàng/cột muốn phóng — đạn nổ ngay khi chạm Tàu, Thuỷ lôi hoặc Đá ngầm đầu tiên!',
  carpet:
    'Cách dùng Rải Thảm 3×3: Bấm chọn tâm vùng 3×3 (9 ô) — máy bay sẽ thả 5 quả bom nổ ngẫu nhiên trong vùng đó để quét diện rộng!',
  napalm:
    'Cách dùng Đạn Napalm: Bắn vào 1 ô tàu địch — nếu tàu chưa chìm ngay, đầu lượt sau lửa TỰ ĐỘNG CHÁY LAN phá thêm 1 đốt liền kề của tàu đó!',
  sonar:
    'Cách dùng Quét Sonar: Bấm vào tâm vùng 3×3 để soi xem có bao nhiêu đốt tàu địch trong vùng đó (Tốn 1 hành động, không gây nổ, không phát hiện Tàu Ngầm).',
};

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

  return (
    <footer className="shrink-0 px-3 sm:px-5 py-2 bg-navy-900/95 border-t border-navy-800">
      <div className="max-w-6xl mx-auto space-y-1.5">
        {/* Top Live Instruction Bar so player ALWAYS understands the selected weapon */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-navy-950/90 border border-navy-800 text-xs">
          <div className="flex items-center gap-2 text-slate-200">
            <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            {specialLocked && selectedWeapon === 'standard' ? (
              <span>
                <strong className="text-amber-300">Đã dùng 1 Đạn Đặc Biệt trong lượt này:</strong>{' '}
                Hãy dùng <strong>Pháo Thường</strong> để bắn nốt các hành động còn lại!
              </span>
            ) : (
              <span>{WEAPON_LIVE_HOWTO[selectedWeapon]}</span>
            )}
          </div>

          {selectedWeapon === 'torpedo' && (
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-sky-300 font-medium mr-1">Hướng phóng [R]:</span>
              {TORPEDO_DIRS.map((d) => (
                <button
                  key={d.dir}
                  type="button"
                  onClick={() => onChangeTorpedoDirection(d.dir)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                    torpedoDirection === d.dir
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-navy-850 border border-navy-700 text-slate-300 hover:text-white'
                  }`}
                >
                  {d.icon}
                  <span>{d.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 6 Weapon Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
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
                    ? 'Mỗi lượt chỉ được bắn tối đa 1 Đạn Đặc Biệt'
                    : def.description
                }
                onClick={() => onSelectWeapon(wId)}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-left transition-all ${
                  active
                    ? 'bg-sky-500 text-slate-950 border-sky-300 shadow-md shadow-sky-500/20'
                    : disabled
                    ? 'bg-navy-950/45 border-navy-850 text-slate-600 cursor-not-allowed'
                    : 'bg-navy-850 hover:bg-navy-800 border-navy-700 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-slate-950/15 text-slate-950'
                        : disabled
                        ? 'bg-navy-900 text-slate-600'
                        : 'bg-navy-950 text-sky-300'
                    }`}
                  >
                    <WeaponVectorIcon weaponId={wId} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate leading-tight">
                      [{index + 1}] {def.shortName}
                    </div>
                    <div
                      className={`text-[10px] truncate mt-0.5 ${
                        active
                          ? 'text-slate-900/80 font-medium'
                          : disabled
                          ? 'text-slate-600'
                          : 'text-slate-400'
                      }`}
                    >
                      {WEAPON_SUB_BADGE[wId]}
                    </div>
                  </div>
                </div>

                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-xs font-bold shrink-0 ${
                    active
                      ? 'bg-slate-950/20 text-slate-950'
                      : count === -1
                      ? 'bg-navy-950 text-slate-300'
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
      </div>
    </footer>
  );
};
