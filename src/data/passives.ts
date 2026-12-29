import type { PassiveId, PassiveMeta } from '../types';

export const PASSIVE_MAP: Record<PassiveId, PassiveMeta> = {
  maxHp: {
    id: 'maxHp',
    name: '強化體質',
    icon: '❤️',
    color: '#dc2626',
    summary: '提高最大血量並立即回復',
    perLevelDesc: '最大 HP +25，並立即回復 25 HP',
  },
  cooldown: {
    id: 'cooldown',
    name: '急速冷卻',
    icon: '⚡',
    color: '#2563eb',
    summary: '縮短所有武器的冷卻時間',
    perLevelDesc: '所有武器冷卻時間 -9%',
  },
  damage: {
    id: 'damage',
    name: '粗線條力量',
    icon: '💪',
    color: '#d97706',
    summary: '提高所有武器造成的傷害',
    perLevelDesc: '所有武器傷害 +18%',
  },
  speed: {
    id: 'speed',
    name: '疾風草鞋',
    icon: '👟',
    color: '#0d9488',
    summary: '提升火柴人的移動速度',
    perLevelDesc: '移動速度 +12%',
  },
  magnet: {
    id: 'magnet',
    name: '經驗磁鐵',
    icon: '🧲',
    color: '#7c3aed',
    summary: '擴大經驗與道具吸附半徑',
    perLevelDesc: '拾取磁吸範圍 +35%',
  },
  regen: {
    id: 'regen',
    name: '塗改液再生',
    icon: '🩹',
    color: '#16a34a',
    summary: '每秒持續回復生命值',
    perLevelDesc: '自動回血 +0.8 HP / 秒',
  },
};

export const ALL_PASSIVE_IDS: readonly PassiveId[] = [
  'maxHp',
  'cooldown',
  'damage',
  'speed',
  'magnet',
  'regen',
];
