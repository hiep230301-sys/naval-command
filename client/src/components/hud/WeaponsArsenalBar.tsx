import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronUp,
  X,
} from 'lucide-react';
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
  title: string;
  icon: React.ReactNode;
}> = [
  { dir: 'from_left', title: 'Phóng từ Trái sang', icon: <ArrowRight className="w-3.5 h-3.5" /> },
  { dir: 'from_right', title: 'Phóng từ Phải sang', icon: <ArrowLeft className="w-3.5 h-3.5" /> },
  { dir: 'from_top', title: 'Phóng từ Trên xuống', icon: <ArrowDown className="w-3.5 h-3.5" /> },
  { dir: 'from_bottom', title: 'Phóng từ Dưới lên', icon: <ArrowUp className="w-3.5 h-3.5" /> },
];

const WEAPON_TAG: Record<WeaponId, string> = {
  standard: '1 ô • Vô hạn',
  cross: 'Nổ 5 ô dấu +',
  torpedo: 'Xuyên hàng/cột',
  carpet: '5/9 ô vùng 3×3',
  napalm: 'Cháy lan 1 ô',
  sonar: 'Dò tàu 3×3',
};

const WEAPON_SHORT_GUIDE: Record<WeaponId, string> = {
  standard: 'Bắn 1 ô đơn. Bắn trúng tàu địch được bắn tiếp miễn phí!',
  cross: 'Nổ cùng lúc 5 ô hình dấu cộng (+) quanh ô bạn chạm.',
  torpedo: 'Lao từ mép bản đồ vào, nổ ngay khi đụng Tàu, Mìn hoặc Đá ngầm đầu tiên.',
  carpet: 'Rải bom nổ ngẫu nhiên 5 trên 9 ô trong vùng 3×3.',
  napalm: 'Trúng tàu địch sẽ tự cháy lan phá thêm 1 đốt liền kề ở đầu lượt sau!',
  sonar: 'Đếm số đốt tàu địch trong vùng 3×3 (Tốn 1 hành động, trừ Tàu Ngầm).',
};

export const WeaponsArsenalBar: React.FC<WeaponsArsenalBarProps> = ({
  gameState,
  selectedWeapon,
  onSelectWeapon,
  torpedoDirection,
  onChangeTorpedoDirection,
}) => {
  const [open, setOpen] = useState(false);
  const [inspectedWeapon, setInspectedWeapon] = useState<WeaponId>(selectedWeapon);
  const podRef = useRef<HTMLDivElement>(null);

  const specialLocked = gameState.specialWeaponUsedThisTurn;

  const isDisabled = (wId: WeaponId): boolean => {
    if (wId === 'standard') return false;
    const count = gameState.myWeapons[wId] ?? 0;
    return count <= 0 || specialLocked;
  };

  useEffect(() => {
    setInspectedWeapon(selectedWeapon);
  }, [selectedWeapon]);

  // Close corner palette when tapping outside
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (podRef.current && !podRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // Keyboard hotkeys 1..6 on Desktop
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
          setOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState.myWeapons, specialLocked, onSelectWeapon]);

  const activeDef = WEAPON_DEFINITIONS[selectedWeapon];
  const activeCount = gameState.myWeapons[selectedWeapon] ?? 0;
  const totalRemainingSpecials = WEAPON_ORDER.filter((w) => w !== 'standard').reduce(
    (sum, w) => sum + Math.max(0, gameState.myWeapons[w] ?? 0),
    0
  );

  return (
    <div
      ref={podRef}
      className="fixed bottom-3 right-3 sm:bottom-4 sm:right-4 z-30 flex flex-col items-end gap-2"
    >
      {/* Expanded 6-Icon Corner Palette — Full-width centered sheet on Mobile so nothing clips! */}
      {open && (
        <>
          <div
            className="fixed inset-0 bg-black/45 z-30 sm:hidden"
            onClick={() => setOpen(false)}
          />
          <div className="fixed inset-x-3 bottom-16 sm:static sm:w-[340px] z-40 rounded-2xl bg-navy-900/98 border border-navy-600 shadow-2xl backdrop-blur-md p-3.5 space-y-2.5">
          <div className="flex items-center justify-between pb-1.5 border-b border-navy-800">
            <span className="text-xs font-bold text-white">
              Chọn Đạn Khai Hoả {specialLocked ? '(Đã dùng 1 đạn đặc biệt)' : ''}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg hover:bg-navy-800 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {WEAPON_ORDER.map((wId, idx) => {
              const def = WEAPON_DEFINITIONS[wId];
              const count = gameState.myWeapons[wId] ?? 0;
              const disabled = isDisabled(wId);
              const active = selectedWeapon === wId;

              return (
                <button
                  key={wId}
                  type="button"
                  onMouseEnter={() => setInspectedWeapon(wId)}
                  onClick={() => {
                    setInspectedWeapon(wId);
                    if (!disabled) {
                      onSelectWeapon(wId);
                      setOpen(false);
                    }
                  }}
                  className={`relative flex flex-col items-center justify-center p-2 rounded-xl border text-center transition-all ${
                    active
                      ? 'bg-sky-500 text-slate-950 border-sky-300 shadow-md'
                      : disabled
                      ? 'bg-navy-950/60 border-navy-850 text-slate-600 opacity-60'
                      : 'bg-navy-850 hover:bg-navy-800 border-navy-700 text-slate-200'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1.5 font-mono text-[9px] ${
                      active ? 'text-slate-900/75' : 'text-slate-500'
                    }`}
                  >
                    {idx + 1}
                  </span>

                  <span
                    className={`absolute top-1 right-1.5 px-1 rounded font-mono text-[10px] font-bold ${
                      active
                        ? 'bg-slate-950/20 text-slate-950'
                        : count === -1
                        ? 'text-slate-400'
                        : count > 0
                        ? 'text-sky-300'
                        : 'text-slate-600'
                    }`}
                  >
                    {count === -1 ? '∞' : count}
                  </span>

                  <WeaponVectorIcon weaponId={wId} className="w-5 h-5 mt-2 mb-1" />
                  <div className="text-[11px] font-bold leading-tight truncate w-full">
                    {def.shortName}
                  </div>
                  <div
                    className={`text-[9px] truncate w-full mt-0.5 ${
                      active ? 'text-slate-900/80 font-medium' : 'text-slate-400'
                    }`}
                  >
                    {WEAPON_TAG[wId]}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Clear 2-line explanation of hovered/selected icon */}
          <div className="p-2.5 rounded-xl bg-navy-950 border border-navy-800 text-xs leading-relaxed text-slate-200">
            <strong className="text-sky-300">{WEAPON_DEFINITIONS[inspectedWeapon].name}:</strong>{' '}
            {WEAPON_SHORT_GUIDE[inspectedWeapon]}
          </div>
          </div>
        </>
      )}

      {/* Compact Torpedo Direction Switcher Pill (only when Torpedo is equipped) */}
      {selectedWeapon === 'torpedo' && (
        <div className="flex items-center gap-1 p-1 rounded-xl bg-navy-900/95 border border-sky-400/50 shadow-xl backdrop-blur-md">
          {TORPEDO_DIRS.map((d) => (
            <button
              key={d.dir}
              type="button"
              title={d.title}
              onClick={() => onChangeTorpedoDirection(d.dir)}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                torpedoDirection === d.dir
                  ? 'bg-sky-500 text-slate-950 font-bold'
                  : 'bg-navy-850 text-slate-300 hover:text-white'
              }`}
            >
              {d.icon}
            </button>
          ))}
        </div>
      )}

      {/* Floating Corner Weapon Trigger Icon Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group flex items-center gap-2.5 pl-2.5 pr-3 py-2 rounded-2xl bg-navy-900/95 hover:bg-navy-850 border-2 border-sky-400/70 shadow-2xl shadow-black/60 backdrop-blur-md transition-all active:scale-95"
        title="Bấm để mở Kho Đạn (Phím tắt 1-6)"
      >
        <div className="relative w-10 h-10 rounded-xl bg-sky-500 text-slate-950 flex items-center justify-center shadow-inner shrink-0">
          <WeaponVectorIcon weaponId={selectedWeapon} className="w-5 h-5" />
          <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.2 rounded-full bg-navy-950 border border-sky-400 text-sky-300 font-mono text-[10px] font-bold">
            {activeCount === -1 ? '∞' : activeCount}
          </span>
        </div>

        <div className="text-left">
          <div className="text-xs font-bold text-white leading-tight flex items-center gap-1">
            <span>{activeDef.shortName}</span>
            <ChevronUp
              className={`w-3.5 h-3.5 text-sky-400 transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </div>
          <div className="text-[10px] text-sky-300/90 leading-tight mt-0.5">
            Đổi đạn ({totalRemainingSpecials} quả ĐB)
          </div>
        </div>
      </button>
    </div>
  );
};
