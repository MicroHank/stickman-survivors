import type {
  ChallengeModId,
  CharacterId,
  EliteVariant,
  PetId,
  SynergyId,
  WeaponId,
} from '../types';

export interface SynergyMeta {
  id: SynergyId;
  name: string;
  icon: string;
  weapons: readonly WeaponId[];
  color: string;
  desc: string;
}

export const SYNERGIES: readonly SynergyMeta[] = [
  {
    id: 'geometry',
    name: '幾何大師',
    icon: '📐',
    weapons: ['compass', 'protractor', 'ruler'],
    color: '#0284c7',
    desc: '範圍 +25%，每 14 秒展開全場幾何陣震波',
  },
  {
    id: 'scholar',
    name: '學霸三寶',
    icon: '📚',
    weapons: ['pencil', 'eraser', 'tape'],
    color: '#16a34a',
    desc: '經驗 +25%，每 15 秒觸發全屏塗改波並清敵彈',
  },
  {
    id: 'blades',
    name: '美勞雙刃',
    icon: '⚔️',
    weapons: ['woodensword', 'scissors'],
    color: '#d97706',
    desc: '近戰冷卻 -20%，每第 3 刀揮出遠程黃金劍氣',
  },
];

export const SYNERGY_MAP: Record<SynergyId, SynergyMeta> = SYNERGIES.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<SynergyId, SynergyMeta>
);

export function getActiveSynergies(weaponIds: readonly WeaponId[]): SynergyId[] {
  const set = new Set<WeaponId>(weaponIds);
  const out: SynergyId[] = [];
  for (const s of SYNERGIES) {
    if (s.weapons.every((w) => set.has(w))) {
      out.push(s.id);
    }
  }
  return out;
}

export interface PetMeta {
  id: PetId;
  name: string;
  icon: string;
  cost: number;
  desc: string;
}

export const PETS: readonly PetMeta[] = [
  {
    id: 'none',
    name: '無跟班',
    icon: '✖️',
    cost: 0,
    desc: '單槍匹馬闖蕩校園',
  },
  {
    id: 'dog',
    name: '校犬小黃',
    icon: '🐕',
    cost: 220,
    desc: '自動追咬殘血與鄰近怪物補刀！',
  },
  {
    id: 'paperplane',
    name: '值日生紙飛機',
    icon: '✈️',
    cost: 260,
    desc: '大範圍盤旋並自動飛去吸取遠處經驗與金幣！',
  },
  {
    id: 'eraserfairy',
    name: '板擦小精靈',
    icon: '🧚',
    cost: 300,
    desc: '貼身護衛，每 3 秒自動揮粉筆霧清除周圍敵彈！',
  },
];

export const PET_MAP: Record<PetId, PetMeta> = PETS.reduce(
  (acc, p) => {
    acc[p.id] = p;
    return acc;
  },
  {} as Record<PetId, PetMeta>
);

export interface CharacterUltimateMeta {
  name: string;
  icon: string;
  cooldown: number;
  desc: string;
}

export const CHARACTER_ULTIMATES: Record<CharacterId, CharacterUltimateMeta> = {
  default: {
    name: '全班大掃除暴走',
    icon: '🌪️',
    cooldown: 28,
    desc: '3 秒無敵並向四周瘋狂射出 24 道鉛筆與直尺旋風！',
  },
  athlete: {
    name: '百米全場衝刺',
    icon: '🏃',
    cooldown: 26,
    desc: '4.5 秒無敵極速衝刺，撞飛並重創沿途所有怪物！',
  },
  nerd: {
    name: '參考書天降鎮壓',
    icon: '📘',
    cooldown: 30,
    desc: '召喚 8 本巨型參考書從天而降砸暈範圍敵人！',
  },
  artist: {
    name: '全螢幕顏料大爆發',
    icon: '🎨',
    cooldown: 30,
    desc: '超大範圍彩虹衝擊波造成重傷並強效減速 5 秒！',
  },
  sleeper: {
    name: '全班集體午休',
    icon: '💤',
    cooldown: 32,
    desc: '凍住全場怪物 4 秒，並回復 35% 最大生命！',
  },
  tycoon: {
    name: '撒幣買通叛亂',
    icon: '💸',
    cooldown: 30,
    desc: '灑金幣讓附近怪物混亂 6 秒互打，並掉落額外文具幣！',
  },
};

export interface ChallengeModifierMeta {
  id: ChallengeModId;
  name: string;
  icon: string;
  desc: string;
  coinBonusPct: number;
}

export const CHALLENGE_MODIFIERS: readonly ChallengeModifierMeta[] = [
  {
    id: 'hardHp',
    name: '怪物強化',
    icon: '💢',
    desc: '怪物血量 ×1.5',
    coinBonusPct: 40,
  },
  {
    id: 'threeWeapons',
    name: '精簡鉛筆盒',
    icon: '✏️',
    desc: '武器上限改為 3 把',
    coinBonusPct: 50,
  },
  {
    id: 'noRegen',
    name: '禁止回血',
    icon: '🚫',
    desc: '關閉自然回血與補血掉落',
    coinBonusPct: 35,
  },
  {
    id: 'doubleSwarm',
    name: '雙倍怪潮',
    icon: '🌊',
    desc: '怪潮生成加快 50%、上限 +50%',
    coinBonusPct: 55,
  },
];

export const CHALLENGE_MODIFIER_MAP: Record<ChallengeModId, ChallengeModifierMeta> =
  CHALLENGE_MODIFIERS.reduce(
    (acc, m) => {
      acc[m.id] = m;
      return acc;
    },
    {} as Record<ChallengeModId, ChallengeModifierMeta>
  );

export function getChallengeCoinBonusPct(mods: readonly ChallengeModId[]): number {
  let total = 0;
  for (const id of mods) {
    total += CHALLENGE_MODIFIER_MAP[id].coinBonusPct;
  }
  return total;
}

export const ELITE_VARIANT_MAP: Record<EliteVariant, { name: string; icon: string; color: string }> = {
  shield: { name: '板擦盾兵', icon: '🛡️', color: '#ca8a04' },
  splitter: { name: '粉筆灰分裂怪', icon: '☁️', color: '#e2e8f0' },
  pressure: { name: '巨型考壓怪', icon: '💢', color: '#dc2626' },
};
