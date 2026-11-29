import type {
  MapSizeId,
  RadioQuickMessageId,
  RoomConfig,
  ShipClassId,
  ShipDefinition,
  WeaponDefinition,
  WeaponId,
  WeaponInventory,
} from './types.js';

export const SHIP_DEFINITIONS: Record<ShipClassId, ShipDefinition> = {
  dreadnought_2x3: {
    classId: 'dreadnought_2x3',
    name: 'Thiết Giáp Hạm Chủ Lực',
    code: 'BB-2X3',
    baseOffsets: [
      { r: 0, c: 0 },
      { r: 0, c: 1 },
      { r: 0, c: 2 },
      { r: 1, c: 0 },
      { r: 1, c: 1 },
      { r: 1, c: 2 },
    ],
    armoredBaseIndex: 1,
    perk: 'armored_citadel',
    perkName: 'Giáp Bọc Thép (2 HP)',
    perkDescription: 'Đốt chỉ huy trung tâm chịu được 2 phát đạn mới bị phá huỷ.',
    color: '#1E7E54',
  },
  carrier_t: {
    classId: 'carrier_t',
    name: 'Hàng Không Mẫu Hạm Chữ T',
    code: 'CV-T5',
    baseOffsets: [
      { r: 0, c: 0 },
      { r: 0, c: 1 },
      { r: 0, c: 2 },
      { r: 1, c: 1 },
      { r: 2, c: 1 },
    ],
    perk: 'none',
    color: '#3952B6',
  },
  catamaran_u: {
    classId: 'catamaran_u',
    name: 'Pháo Hạm Hai Thân Chữ U',
    code: 'CA-U5',
    baseOffsets: [
      { r: 0, c: 0 },
      { r: 0, c: 2 },
      { r: 1, c: 0 },
      { r: 1, c: 1 },
      { r: 1, c: 2 },
    ],
    perk: 'none',
    color: '#C85A28',
  },
  cruiser_l: {
    classId: 'cruiser_l',
    name: 'Tuần Dương Hạm Chữ L',
    code: 'CL-L4',
    baseOffsets: [
      { r: 0, c: 0 },
      { r: 1, c: 0 },
      { r: 2, c: 0 },
      { r: 2, c: 1 },
    ],
    perk: 'none',
    color: '#7B3FA0',
  },
  destroyer_z: {
    classId: 'destroyer_z',
    name: 'Khu Trục Cơ Động Chữ Z',
    code: 'DD-Z4',
    baseOffsets: [
      { r: 0, c: 0 },
      { r: 0, c: 1 },
      { r: 1, c: 1 },
      { r: 1, c: 2 },
    ],
    perk: 'none',
    color: '#8C5327',
  },
  radar_2x2: {
    classId: 'radar_2x2',
    name: 'Trạm Radar Nổi 2x2',
    code: 'RD-2X2',
    baseOffsets: [
      { r: 0, c: 0 },
      { r: 0, c: 1 },
      { r: 1, c: 0 },
      { r: 1, c: 1 },
    ],
    perk: 'radar_uplink',
    perkName: 'Liên Lạc Tiếp Tế',
    perkDescription: 'Khi còn sống: Hòm Thả Dù tồn tại lâu hơn +1 lượt và hiển thị trước loại vũ khí bên trong.',
    color: '#CFA01E',
  },
  submarine_1x3: {
    classId: 'submarine_1x3',
    name: 'Tàu Ngầm Tàng Hình',
    code: 'SS-1X3',
    baseOffsets: [
      { r: 0, c: 0 },
      { r: 0, c: 1 },
      { r: 0, c: 2 },
    ],
    perk: 'stealth_sonar',
    perkName: 'Tàng Hình Thuỷ Âm',
    perkDescription: 'Vô hình hoàn toàn trước Đạn Quét Radar Sonar của đối phương.',
    color: '#A63466',
  },
  patrol_1x2: {
    classId: 'patrol_1x2',
    name: 'Tàu Tuần Tiễu Nhanh',
    code: 'PT-1X2',
    baseOffsets: [
      { r: 0, c: 0 },
      { r: 0, c: 1 },
    ],
    perk: 'none',
    color: '#53821B',
  },
};

export const WEAPON_DEFINITIONS: Record<WeaponId, WeaponDefinition> = {
  standard: {
    id: 'standard',
    name: 'Pháo Hải Quân 127mm',
    shortName: 'Pháo Thường',
    description: 'Bắn đơn điểm chính xác (1x1). Không giới hạn số lượng đạn.',
    isSpecial: false,
    targetingMode: 'single',
  },
  cross: {
    id: 'cross',
    name: 'Pháo Chùm Chữ Thập (+)',
    shortName: 'Pháo Chùm +',
    description: 'Nổ đồng loạt 5 ô hình dấu cộng (+) quanh tâm ngắm. Săn tàu chữ L, T cực mạnh.',
    isSpecial: true,
    targetingMode: 'cross',
  },
  torpedo: {
    id: 'torpedo',
    name: 'Ngư Lôi Xuyên Tuyến',
    shortName: 'Ngư Lôi',
    description: 'Phóng dọc theo hàng hoặc cột từ mép bản đồ, phát nổ ngay khi chạm tàu, thuỷ lôi hoặc đảo đá đầu tiên.',
    isSpecial: true,
    targetingMode: 'line_torpedo',
  },
  carpet: {
    id: 'carpet',
    name: 'Không Kích Rải Thảm 3x3',
    shortName: 'Rải Thảm 3x3',
    description: 'Rải bom ngẫu nhiên 5 trên 9 ô trong vùng 3x3 đã chọn để càn quét diện rộng.',
    isSpecial: true,
    targetingMode: 'area_3x3',
  },
  napalm: {
    id: 'napalm',
    name: 'Đạn Cháy Nhiệt Nhôm Napalm',
    shortName: 'Đạn Napalm',
    description: 'Bắn 1 ô; nếu trúng tàu địch sẽ tự cháy lan sang 1 đốt nguyên vẹn liền kề của tàu đó vào đầu lượt kế tiếp.',
    isSpecial: true,
    targetingMode: 'single',
  },
  sonar: {
    id: 'sonar',
    name: 'Pháo Sáng Thuỷ Âm Sonar',
    shortName: 'Quét Sonar',
    description: 'Quét vùng 3x3 và báo chính xác tổng số đốt tàu địch trong vùng (trừ Tàu Ngầm Tàng Hình). Tiêu tốn 1 hành động.',
    isSpecial: true,
    targetingMode: 'area_3x3',
  },
};

export const WEAPON_ORDER: WeaponId[] = ['standard', 'cross', 'torpedo', 'carpet', 'napalm', 'sonar'];

export interface FleetSlotSpec {
  instanceId: string;
  classId: ShipClassId;
}

export interface MapPreset {
  id: MapSizeId;
  label: string;
  subtitle: string;
  boardSize: number;
  matchDurationSeconds: number;
  islandCount: number;
  seaMineCount: number;
  hiddenCrateCount: number;
  airdropIntervalTurns: number;
  baseAirdropDurationTurns: number;
  fleet: FleetSlotSpec[];
  startingWeapons: WeaponInventory;
}

function buildFleetSpecs(entries: Array<[ShipClassId, number]>): FleetSlotSpec[] {
  const result: FleetSlotSpec[] = [];
  for (const [classId, count] of entries) {
    for (let i = 1; i <= count; i++) {
      result.push({
        instanceId: `${classId}_${i}`,
        classId,
      });
    }
  }
  return result;
}

export const MAP_PRESETS: Record<MapSizeId, MapPreset> = {
  '12x12': {
    id: '12x12',
    label: 'Giao Tranh Nhanh (12×12)',
    subtitle: '6 Tàu • 14 Hòm đạn ẩn • 3 Thuỷ lôi',
    boardSize: 12,
    matchDurationSeconds: 0,
    islandCount: 10,
    seaMineCount: 3,
    hiddenCrateCount: 14,
    airdropIntervalTurns: 2,
    baseAirdropDurationTurns: 3,
    fleet: buildFleetSpecs([
      ['carrier_t', 1],
      ['radar_2x2', 1],
      ['cruiser_l', 1],
      ['destroyer_z', 1],
      ['submarine_1x3', 1],
      ['patrol_1x2', 1],
    ]),
    startingWeapons: {
      standard: -1,
      cross: 0,
      torpedo: 0,
      carpet: 0,
      napalm: 0,
      sonar: 1,
    },
  },
  '16x16': {
    id: '16x16',
    label: 'Chiến Thuật Chuẩn (16×16)',
    subtitle: '9 Tàu • 24 Hòm đạn ẩn • 5 Thuỷ lôi',
    boardSize: 16,
    matchDurationSeconds: 0,
    islandCount: 18,
    seaMineCount: 5,
    hiddenCrateCount: 24,
    airdropIntervalTurns: 2,
    baseAirdropDurationTurns: 3,
    fleet: buildFleetSpecs([
      ['dreadnought_2x3', 1],
      ['carrier_t', 1],
      ['catamaran_u', 1],
      ['radar_2x2', 1],
      ['cruiser_l', 2],
      ['destroyer_z', 1],
      ['submarine_1x3', 1],
      ['patrol_1x2', 1],
    ]),
    startingWeapons: {
      standard: -1,
      cross: 0,
      torpedo: 0,
      carpet: 0,
      napalm: 0,
      sonar: 1,
    },
  },
  '20x20': {
    id: '20x20',
    label: 'Đại Hải Chiến (20×20)',
    subtitle: '13 Tàu • 36 Hòm đạn ẩn • 8 Thuỷ lôi',
    boardSize: 20,
    matchDurationSeconds: 0,
    islandCount: 30,
    seaMineCount: 8,
    hiddenCrateCount: 36,
    airdropIntervalTurns: 2,
    baseAirdropDurationTurns: 3,
    fleet: buildFleetSpecs([
      ['dreadnought_2x3', 2],
      ['carrier_t', 2],
      ['catamaran_u', 1],
      ['radar_2x2', 1],
      ['cruiser_l', 2],
      ['destroyer_z', 1],
      ['submarine_1x3', 2],
      ['patrol_1x2', 2],
    ]),
    startingWeapons: {
      standard: -1,
      cross: 0,
      torpedo: 0,
      carpet: 0,
      napalm: 0,
      sonar: 1,
    },
  },
};

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  mapSize: '16x16',
  difficulty: 'standard',
  turnTimerSeconds: 60,
  vsAi: false,
  aiDifficulty: 'medium',
};

export const SPECIAL_LOOT_POOL: Array<{ weaponId: WeaponId; weight: number }> = [
  { weaponId: 'cross', weight: 28 },
  { weaponId: 'torpedo', weight: 24 },
  { weaponId: 'sonar', weight: 20 },
  { weaponId: 'napalm', weight: 16 },
  { weaponId: 'carpet', weight: 12 },
];

export const RADIO_QUICK_MESSAGES: Record<RadioQuickMessageId, string> = {
  radar_locked: 'Đã khoá toạ độ mục tiêu.',
  nice_shot: 'Phát bắn chuẩn xác đấy, Đô đốc!',
  close_call: 'Suýt nữa thì trúng tàu chủ lực rồi!',
  trap_waiting: 'Cẩn thận vùng biển phía trước có thuỷ lôi.',
  full_salvo: 'Chuẩn bị đón loạt pháo hạng nặng!',
  gg_wp: 'Trận đấu rất hay! GG WP!',
};

export const DIFFICULTY_LABELS = {
  standard: {
    name: 'Tiêu chuẩn',
    desc: 'Báo tên tàu vừa bắn chìm và hiển thị khung xác tàu trên bản đồ.',
  },
  encrypted: {
    name: 'Mã hoá',
    desc: 'Chỉ báo đã hạ 1 tàu địch, ẩn hoàn toàn tên và hình dạng tàu chìm.',
  },
  silent_sea: {
    name: 'Biển câm',
    desc: 'Không thông báo khi tàu địch chìm — tự suy luận hoàn toàn từ vết cháy.',
  },
} as const;

export const AVATAR_BADGE_COLORS: readonly string[] = [
  '#E5C146',
  '#7BAE96',
  '#DE7E64',
  '#7EAAC4',
  '#A598C7',
  '#DF9F67',
] as const;

export function getRankTitleForElo(elo: number): string {
  if (elo >= 1650) return 'Đô Đốc Hạm Đội';
  if (elo >= 1450) return 'Chuẩn Đô Đốc';
  if (elo >= 1250) return 'Đại Tá';
  if (elo >= 1100) return 'Trung Tá';
  if (elo >= 950) return 'Thiếu Uý';
  return 'Thuỷ Thủ';
}
