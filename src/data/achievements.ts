import type { AchievementId, AchievementMeta } from '../types';

export const ACHIEVEMENTS: readonly AchievementMeta[] = [
  {
    id: 'firstBlood',
    name: '新生報到',
    icon: '✏️',
    desc: '累計擊殺 100 隻塗鴉怪',
    coinReward: 80,
  },
  {
    id: 'deskParkour',
    name: '教室跑酷王',
    icon: '🕶️',
    desc: '單場使用滑行「翻桌」12 次',
    coinReward: 120,
    hatReward: 'sunglasses',
  },
  {
    id: 'bossBonk',
    name: '走廊勿奔跑',
    icon: '🦱',
    desc: '單場引誘 Boss 撞桌或撞櫃暈眩 2 次',
    coinReward: 150,
    hatReward: 'afro',
  },
  {
    id: 'bowlingPro',
    name: '回收桶保齡球神',
    icon: '🎳',
    desc: '單顆踢飛的垃圾桶連續撞倒 3 隻以上敵人',
    coinReward: 120,
  },
  {
    id: 'evolveMaster',
    name: '文具煉金術師',
    icon: '🎓',
    desc: '打開寶箱合成任意 1 把 Lv.6 超級武器',
    coinReward: 180,
    hatReward: 'gradcap',
  },
  {
    id: 'quizAce',
    name: '臨時抱佛腳',
    icon: '📝',
    desc: '在「突擊小考」廣播事件中成功站對圓圈',
    coinReward: 120,
  },
  {
    id: 'feverManiac',
    name: '考前衝刺狂人',
    icon: '🔥',
    desc: '單場觸發 3 次「考前衝刺 Fever」',
    coinReward: 150,
  },
  {
    id: 'noHitClear',
    name: '滿分奇蹟',
    icon: '👑',
    desc: '無傷通關任意關卡，或在無盡模式存活滿 8 分鐘',
    coinReward: 300,
    hatReward: 'crownMini',
  },
];

export const ACHIEVEMENT_MAP: Record<AchievementId, AchievementMeta> = ACHIEVEMENTS.reduce(
  (acc, a) => {
    acc[a.id] = a;
    return acc;
  },
  {} as Record<AchievementId, AchievementMeta>
);
