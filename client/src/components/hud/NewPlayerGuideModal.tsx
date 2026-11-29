import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  HelpCircle,
  Shield,
  Users,
  X,
} from 'lucide-react';
import {
  SHIP_DEFINITIONS,
  WEAPON_DEFINITIONS,
  WEAPON_ORDER,
  type ShipClassId,
  type WeaponId,
} from '@naval-command/shared';
import {
  ArmorShieldIcon,
  ReefRockIcon,
  SeaMineIcon,
  SupplyDropIcon,
  WeaponVectorIcon,
} from '../icons/TacticalIcons';

export const NEWBIE_GUIDE_SEEN_KEY = 'naval_command_newbie_seen_v1';

interface NewPlayerGuideModalProps {
  open: boolean;
  onClose: () => void;
}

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

const WEAPON_USAGE_TIPS: Record<WeaponId, { howTo: string; tip: string }> = {
  standard: {
    howTo: 'Bấm trực tiếp vào 1 ô bất kỳ trên bàn cờ địch để bắn.',
    tip: 'Không giới hạn số lượng. Dùng để dò đường và bắn bồi liên hoàn sau khi đã dùng đạn đặc biệt.',
  },
  cross: {
    howTo: 'Bấm vào 1 ô làm tâm — đạn sẽ nổ cùng lúc 5 ô hình dấu cộng (+) quanh tâm đó.',
    tip: 'Cực mạnh khi bạn vừa bắn trúng 1 đốt tàu và muốn tìm nhanh nhánh rẽ của tàu chữ L, T, Z!',
  },
  torpedo: {
    howTo: 'Chọn hướng phóng (Trái/Phải/Trên/Dưới hoặc phím R) rồi bấm vào hàng/cột muốn phóng.',
    tip: 'Ngư lôi lao từ mép bản đồ vào và phát nổ ngay khi đụng vật cản đầu tiên (Tàu, Thuỷ lôi hoặc Đá ngầm ẩn).',
  },
  carpet: {
    howTo: 'Bấm chọn vùng 3×3 (9 ô) — máy bay sẽ rải bom nổ ngẫu nhiên 5 trên 9 ô trong khung đó.',
    tip: 'Rất lợi hại để mở sương mù diện rộng trên bản đồ 16×16 và 20×20.',
  },
  napalm: {
    howTo: 'Bấm bắn vào 1 ô giống Pháo Thường.',
    tip: 'Nếu trúng tàu địch (mà tàu chưa chìm ngay), sang đầu lượt kế tiếp lửa TỰ ĐỘNG CHÁY LAN phá thêm 1 đốt liền kề của tàu đó!',
  },
  sonar: {
    howTo: 'Bấm vào tâm vùng 3×3 muốn dò tìm (tiêu tốn 1 hành động bắn, không gây nổ).',
    tip: 'Hiện con số báo tổng số đốt tàu địch đang nằm trong vùng 3×3 đó. Lưu ý: Tàu Ngầm 1×3 tàng hình trước Sonar!',
  },
};

function ShipMiniGrid({ classId }: { classId: ShipClassId }) {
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
          if (armored === undefined) return <div key={`${r}-${c}`} className="w-3 h-3" />;
          return (
            <div
              key={`${r}-${c}`}
              className={`w-3 h-3 rounded-[2px] ${armored ? 'bg-amber-400' : 'bg-sky-400'}`}
            />
          );
        })
      )}
    </div>
  );
}

export const NewPlayerGuideModal: React.FC<NewPlayerGuideModalProps> = ({ open, onClose }) => {
  const [activeTab, setActiveTab] = useState<'steps' | 'arsenal'>('steps');
  const [step, setStep] = useState<number>(0);

  if (!open) return null;

  const handleDismiss = () => {
    try {
      localStorage.setItem(NEWBIE_GUIDE_SEEN_KEY, '1');
    } catch {
      // ignore
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-navy-900 border border-navy-700 rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-navy-800 shrink-0">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-sky-400" />
            <h2 className="text-sm sm:text-base font-bold text-white">
              Hướng dẫn Tân thủ & Sổ tay Khí tài
            </h2>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            className="p-1.5 rounded-lg hover:bg-navy-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-navigation */}
        <div className="px-5 pt-3 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-navy-950 border border-navy-800">
            <button
              type="button"
              onClick={() => setActiveTab('steps')}
              className={`py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === 'steps'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              4 Bước làm quen nhanh (Người mới)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('arsenal')}
              className={`py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === 'arsenal'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Chi tiết 6 Loại Đạn & 8 Lớp Tàu
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 min-h-0">
          {activeTab === 'steps' ? (
            <div className="space-y-4">
              {/* Step Indicator Pills */}
              <div className="grid grid-cols-4 gap-2">
                {[
                  '1. Vào trận & Giờ',
                  '2. Tàu & Thuỷ lôi',
                  '3. Bắn & Combo',
                  '4. Đạn & Đá ẩn',
                ].map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setStep(idx)}
                    className={`py-1.5 px-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors ${
                      step === idx
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-navy-950 border-navy-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {step === 0 && (
                <div className="p-4 rounded-2xl bg-navy-950 border border-navy-800 space-y-3 text-xs sm:text-sm text-slate-300">
                  <div className="flex items-center gap-2 text-white font-bold text-base">
                    <Users className="w-5 h-5 text-sky-400" />
                    <span>Bước 1: Cách vào chơi & Quy định Thời gian</span>
                  </div>
                  <ul className="space-y-2.5 leading-relaxed list-disc pl-5">
                    <li>
                      <strong className="text-white">Luyện tập 1 người:</strong> Chọn tab{' '}
                      <span className="text-sky-300 font-semibold">Đấu với Máy</span> để làm quen ngay lập tức.
                    </li>
                    <li>
                      <strong className="text-white">Chơi 2 người Online:</strong> Người thứ nhất bấm{' '}
                      <span className="text-sky-300 font-semibold">Tạo phòng</span> rồi bấm{' '}
                      <span className="text-sky-300 font-semibold">Chép Link mời</span> (hoặc gửi Mã phòng 6 ký tự) cho bạn bè mở trên trình duyệt là vào bắn chung ngay.
                    </li>
                    <li>
                      <strong className="text-amber-300">Luật Đồng Hồ Đếm Ngược (Rất quan trọng):</strong>
                      <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="p-2.5 rounded-xl bg-navy-900 border border-navy-800">
                          <div className="font-semibold text-white flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-sky-400" />
                            Giới hạn 60 giây / lượt
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Đến lượt mà đứng im quá <strong>60 giây</strong> không khai hoả, hệ thống sẽ tự động bỏ qua lượt của bạn!
                          </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-navy-900 border border-navy-800">
                          <div className="font-semibold text-white flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-amber-400" />
                            Tổng giờ Hiệp đấu: 2 / 4 / 5 phút
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Map 12×12: <strong>2 phút</strong> • Map 16×16: <strong>4 phút</strong> • Map 20×20: <strong>5 phút</strong>. Hết giờ tổng, ai bắn nổ nhiều đốt tàu địch hơn sẽ thắng!
                          </p>
                        </div>
                      </div>
                    </li>
                  </ul>
                </div>
              )}

              {step === 1 && (
                <div className="p-4 rounded-2xl bg-navy-950 border border-navy-800 space-y-3 text-xs sm:text-sm text-slate-300">
                  <div className="flex items-center gap-2 text-white font-bold text-base">
                    <Shield className="w-5 h-5 text-amber-400" />
                    <span>Bước 2: Đặt Tàu Đa Hình & Tác Dụng Của Thuỷ Lôi Bẫy</span>
                  </div>
                  <ul className="space-y-2 leading-relaxed list-disc pl-5">
                    <li>
                      <strong className="text-white">Xoay & Lật tàu:</strong> Bấm <strong>Chuột phải</strong> (hoặc phím <code className="px-1.5 py-0.5 rounded bg-navy-800 text-sky-300">R</code>) để xoay tàu 90°, phím <code className="px-1.5 py-0.5 rounded bg-navy-800 text-sky-300">F</code> để lật ngược hình chữ L, Z. Bạn có thể bấm nút <strong>Tự động</strong> để máy xếp nhanh cả tàu lẫn mìn trong 1 giây!
                    </li>
                    <li>
                      <strong className="text-white">Mẹo đặt tàu sát nhau:</strong> Khác game cổ điển, bạn <strong>được phép đặt các tàu chạm sát cạnh nhau</strong> để đánh lừa đối phương không đoán được hình dáng tàu.
                    </li>
                  </ul>

                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/40 space-y-1.5">
                    <div className="font-bold text-amber-300 flex items-center gap-1.5">
                      <SeaMineIcon className="w-4 h-4" />
                      Gài Thuỷ Lôi Bẫy có tác dụng gì?
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      Thuỷ lôi là <strong>quả mìn ẩn</strong> bạn gài trên biển của chính mình (mẹo: <strong>hãy gài sát cạnh các tàu lớn của bạn</strong> — nơi địch hay bắn dò xung quanh!). Khi đối phương bắn trúng Thuỷ lôi của bạn, địch lĩnh ngay <strong>2 hình phạt nặng</strong>:
                    </p>
                    <ol className="text-xs text-amber-100 list-decimal pl-5 space-y-1 font-medium">
                      <li><strong>Cắt đứt lượt ngay lập tức:</strong> Địch mất sạch mọi phát bắn còn lại trong lượt đó (kể cả khi đang bắn trúng liên hoàn!).</li>
                      <li><strong>Dội ngược Radar lộ vị trí:</strong> Sóng nổ làm lộ ngẫu nhiên <strong>1 ô chưa mở trên bàn cờ của chính kẻ địch</strong> cho bạn nhìn thấy!</li>
                    </ol>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="p-4 rounded-2xl bg-navy-950 border border-navy-800 space-y-3 text-xs sm:text-sm text-slate-300">
                  <div className="flex items-center gap-2 text-white font-bold text-base">
                    <Crosshair className="w-5 h-5 text-teal-400" />
                    <span>Bước 3: Quy Tắc 2 Phát / Lượt & Bắn Trúng Bắn Tiếp</span>
                  </div>
                  <ul className="space-y-2.5 leading-relaxed list-disc pl-5">
                    <li>
                      <strong className="text-white">Mỗi lượt có 2 hành động bắn:</strong> Bạn ngắm bắn sang <strong>Vùng biển Đối phương</strong> (bàn cờ lớn bên trái), bắn từng viên một và xem kết quả ngay.
                    </li>
                    <li>
                      <strong className="text-teal-300">Bắn trúng = KHÔNG mất hành động (Combo liên hoàn!):</strong> Hễ viên đạn của bạn bắn trúng ít nhất 1 đốt tàu mới (hoặc làm nứt lớp Giáp 2 HP của Thiết giáp hạm), số hành động của bạn được <strong>giữ nguyên</strong> — cứ bắn trúng là được bắn bồi tiếp mãi!
                    </li>
                    <li>
                      <strong className="text-white">Khi nào mới mất hành động?</strong> Chỉ khi phát bắn trượt hoàn toàn xuống nước, đụng Đá ngầm ẩn, bắn nhặt Kiện hàng tiếp tế hoặc dùng Quét Sonar thì mới trừ 1 hành động. Hết cả 2 hành động sẽ chuyển sang lượt đối phương.
                    </li>
                  </ul>
                </div>
              )}

              {step === 3 && (
                <div className="p-4 rounded-2xl bg-navy-950 border border-navy-800 space-y-3 text-xs sm:text-sm text-slate-300">
                  <div className="font-bold text-white text-base">
                    Bước 4: Dùng Đạn Đặc Biệt, Nhặt Tiếp Tế & Đá Ngầm Ẩn
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-navy-900 border border-navy-800 space-y-1">
                      <div className="font-semibold text-sky-300">6 Loại Đạn (Thanh dưới cùng)</div>
                      <p className="text-slate-400 leading-relaxed">
                        Chọn loại đạn ở thanh dưới cùng (hoặc bấm phím số <strong>1 – 6</strong>) trước khi click lên bàn cờ địch. Mỗi lượt chỉ được dùng <strong>tối đa 1 quả Đạn Đặc Biệt</strong>!
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-navy-900 border border-navy-800 space-y-1">
                      <div className="font-semibold text-amber-300 flex items-center gap-1">
                        <SupplyDropIcon className="w-3.5 h-3.5" /> Nhặt thêm đạn
                      </div>
                      <p className="text-slate-400 leading-relaxed">
                        Khi thấy biểu tượng <strong>Chiếc Dù Vàng</strong> hiện trên bàn cờ địch, hãy bắn vào ô đó để nhặt ngay 2 quả đạn hạng nặng trước khi nó chìm!
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-navy-900 border border-navy-800 space-y-1">
                      <div className="font-semibold text-slate-200 flex items-center gap-1">
                        <ReefRockIcon className="w-3.5 h-3.5" /> Đá ngầm ẩn
                      </div>
                      <p className="text-slate-400 leading-relaxed">
                        Các rạn đá bên biển địch chìm ẩn dưới mặt nước — chỉ lộ ra khi bị bắn trúng và sẽ <strong>chặn đứng đường lao của Ngư lôi</strong>!
                      </p>
                    </div>
                  </div>
                  <div className="text-xs text-sky-300 pt-1">
                    Mẹo: Bấm sang tab <strong>"Chi tiết 6 Loại Đạn & 8 Lớp Tàu"</strong> ở phía trên để xem cách dùng cụ thể của từng loại pháo!
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Tab 2: Detailed Weapons & Ships Reference */
            <div className="space-y-5 text-xs text-slate-300">
              <div>
                <h3 className="font-bold text-white text-sm mb-2.5">
                  Cách sử dụng chi tiết 6 Loại Đạn (Phím tắt 1 – 6)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {WEAPON_ORDER.map((wId, idx) => {
                    const w = WEAPON_DEFINITIONS[wId];
                    const guide = WEAPON_USAGE_TIPS[wId];
                    return (
                      <div
                        key={wId}
                        className="p-3 rounded-xl bg-navy-950 border border-navy-800 flex items-start gap-3"
                      >
                        <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
                          <WeaponVectorIcon weaponId={wId} className="w-4 h-4" />
                        </div>
                        <div className="space-y-1">
                          <div className="font-bold text-white">
                            Phím [{idx + 1}] — {w.name}
                          </div>
                          <div className="text-sky-200/90 leading-snug">
                            <strong>Cách bắn:</strong> {guide.howTo}
                          </div>
                          <div className="text-slate-400 leading-snug">{guide.tip}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="font-bold text-white text-sm mb-2.5">
                  8 Lớp Tàu Chiến & Nội Tại Đặc Biệt
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {ALL_SHIPS.map((id) => {
                    const s = SHIP_DEFINITIONS[id];
                    return (
                      <div
                        key={id}
                        className="p-2.5 rounded-xl bg-navy-950 border border-navy-800 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-slate-100 text-[11px]">{s.name}</div>
                          {s.perkName ? (
                            <div className="inline-flex items-center gap-1 text-[10px] text-amber-300 mt-0.5">
                              <ArmorShieldIcon className="w-3 h-3 shrink-0" />
                              <span>{s.perkDescription ?? s.perkName}</span>
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {s.baseOffsets.length} ô thân tàu
                            </div>
                          )}
                        </div>
                        <ShipMiniGrid classId={id} />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="px-5 py-3 border-t border-navy-800 flex items-center justify-between gap-2 shrink-0 bg-navy-950/60 rounded-b-2xl">
          {activeTab === 'steps' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={step === 0}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="h-9 px-3 rounded-lg bg-navy-850 hover:bg-navy-800 disabled:opacity-40 border border-navy-700 text-xs font-medium text-slate-200 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Bước trước</span>
              </button>
              {step < 3 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(3, s + 1))}
                  className="h-9 px-3 rounded-lg bg-navy-800 hover:bg-navy-700 border border-navy-600 text-xs font-semibold text-sky-300 inline-flex items-center gap-1"
                >
                  <span>Bước tiếp</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={handleDismiss}
            className="h-9 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition-colors"
          >
            Đã hiểu — Vào chiến ngay!
          </button>
        </div>
      </div>
    </div>
  );
};
