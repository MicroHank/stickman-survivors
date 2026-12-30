import type { CharacterId, CharacterMeta, HatId, HatMeta } from '../types';

export const CHARACTERS: readonly CharacterMeta[] = [
  {
    id: 'default',
    name: '紅頭帶新生',
    icon: '🧑',
    cost: 0,
    color: '#ef4444',
    starterWeapon: 'woodensword',
    tagline: '熱血均衡的標準火柴人',
    perkDesc: '開局可自由挑選 6 把初始武器（推薦木刀！）',
  },
  {
    id: 'athlete',
    name: '體育股長',
    icon: '🏃',
    cost: 180,
    color: '#0d9488',
    starterWeapon: 'ruler',
    tagline: '走廊衝刺王，滑行冷卻超短',
    perkDesc: '移速 +15%、滑行冷卻 -30%、起始「迴力直尺」',
  },
  {
    id: 'nerd',
    name: '學霸資優生',
    icon: '🤓',
    cost: 260,
    color: '#2563eb',
    starterWeapon: 'pencil',
    tagline: '考前重點全部背好背滿',
    perkDesc: '經驗 +25%、升級變成 4 選 1、起始「鉛筆飛鏢」',
  },
  {
    id: 'artist',
    name: '美術社鬼才',
    icon: '🎨',
    cost: 320,
    color: '#7c3aed',
    starterWeapon: 'inkbomb',
    tagline: '把整本作業本都染黑！',
    perkDesc: '所有範圍技能半徑 +25%、起始「鋼筆墨水彈」',
  },
  {
    id: 'sleeper',
    name: '愛睡轉學生',
    icon: '😴',
    cost: 380,
    color: '#475569',
    starterWeapon: 'eraser',
    tagline: '站著都能打瞌睡的狠角色',
    perkDesc: '靜止回血 ×2.5＋減傷 +3；受擊釋放起床震波、起始「旋轉橡皮擦」',
  },
  {
    id: 'tycoon',
    name: '福利社大亨',
    icon: '💰',
    cost: 450,
    color: '#ca8a04',
    starterWeapon: 'stapler',
    tagline: '手握茶葉蛋壟斷權的富豪',
    perkDesc: '金幣獲得 +40%、撿金幣享 4s 冷卻 -20%、起始「釘書機連發」',
  },
];

export const CHARACTER_MAP: Record<CharacterId, CharacterMeta> = CHARACTERS.reduce(
  (acc, c) => {
    acc[c.id] = c;
    return acc;
  },
  {} as Record<CharacterId, CharacterMeta>
);

export const HATS: readonly HatMeta[] = [
  { id: 'none', name: '無頭飾', icon: '✖️', desc: '俐落原味火柴人' },
  { id: 'sunglasses', name: '酷炫墨鏡', icon: '🕶️', desc: '達成成就「教室跑酷王」解鎖' },
  { id: 'afro', name: '爆炸頭', icon: '🦱', desc: '達成成就「走廊勿奔跑」解鎖' },
  { id: 'gradcap', name: '學士帽', icon: '🎓', desc: '達成成就「文具煉金術師」解鎖' },
  { id: 'crownMini', name: '學霸金冠', icon: '👑', desc: '達成成就「滿分奇蹟」解鎖' },
];

export const HAT_MAP: Record<HatId, HatMeta> = HATS.reduce(
  (acc, h) => {
    acc[h.id] = h;
    return acc;
  },
  {} as Record<HatId, HatMeta>
);
