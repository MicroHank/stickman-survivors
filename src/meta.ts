import { ACHIEVEMENT_MAP } from './data/achievements';
import { CHARACTER_MAP, HAT_MAP } from './data/characters';
import {
  CONTROL_ACTIONS,
  DEFAULT_KEY_BINDINGS,
  isForbiddenBindingCode,
} from './data/controls';
import { PET_MAP } from './data/expansions';
import type {
  AchievementId,
  CharacterId,
  ControlAction,
  HatId,
  KeyBindings,
  MetaBonuses,
  MetaSaveData,
  MetaUpgradeId,
  MetaUpgradeMeta,
  PetId,
  StageId,
} from './types';

const SAVE_KEY = 'stickman_survivors_meta_v2';

const VALID_STAGES: readonly StageId[] = [
  'notebook',
  'chalkboard',
  'coop',
  'blueprint',
  'lab',
  'exam',
  'endless',
];

export const META_UPGRADES: readonly MetaUpgradeMeta[] = [
  {
    id: 'maxHp',
    name: '厚磅素描紙',
    icon: '❤️',
    color: '#dc2626',
    maxLevel: 10,
    baseCost: 30,
    costStep: 20,
    costMult: 1.18,
    perLevelDesc: '最大 HP +15',
    formatTotal: (lv) => `+${lv * 15} HP`,
  },
  {
    id: 'damage',
    name: '2B 濃黑筆芯',
    icon: '💪',
    color: '#d97706',
    maxLevel: 10,
    baseCost: 40,
    costStep: 25,
    costMult: 1.22,
    perLevelDesc: '全武器傷害 +8%',
    formatTotal: (lv) => `+${lv * 8}% 傷害`,
  },
  {
    id: 'cooldown',
    name: '雙倍速馬達',
    icon: '⚡',
    color: '#2563eb',
    maxLevel: 8,
    baseCost: 50,
    costStep: 35,
    costMult: 1.28,
    perLevelDesc: '全武器冷卻 -4%',
    formatTotal: (lv) => `-${lv * 4}% 冷卻`,
  },
  {
    id: 'speed',
    name: '輕量運動鞋',
    icon: '👟',
    color: '#0d9488',
    maxLevel: 6,
    baseCost: 35,
    costStep: 25,
    costMult: 1.22,
    perLevelDesc: '移動速度 +5%',
    formatTotal: (lv) => `+${lv * 5}% 移速`,
  },
  {
    id: 'armor',
    name: '鐵皮鉛筆盒',
    icon: '🛡️',
    color: '#475569',
    maxLevel: 6,
    baseCost: 45,
    costStep: 35,
    costMult: 1.26,
    perLevelDesc: '受到傷害 -1.5',
    formatTotal: (lv) => `減傷 ${(lv * 1.5).toFixed(1)}`,
  },
  {
    id: 'regen',
    name: '立可帶修補',
    icon: '🩹',
    color: '#16a34a',
    maxLevel: 6,
    baseCost: 45,
    costStep: 30,
    costMult: 1.25,
    perLevelDesc: '每秒回復 +0.3 HP',
    formatTotal: (lv) => `+${(lv * 0.3).toFixed(1)}/s`,
  },
  {
    id: 'magnet',
    name: '強力磁鐵條',
    icon: '🧲',
    color: '#7c3aed',
    maxLevel: 6,
    baseCost: 30,
    costStep: 20,
    costMult: 1.2,
    perLevelDesc: '拾取範圍 +15%',
    formatTotal: (lv) => `+${lv * 15}% 範圍`,
  },
  {
    id: 'greed',
    name: '獎學金存摺',
    icon: '🪙',
    color: '#ca8a04',
    maxLevel: 8,
    baseCost: 40,
    costStep: 30,
    costMult: 1.25,
    perLevelDesc: '金幣 +12%、經驗 +8%',
    formatTotal: (lv) => `金幣+${lv * 12}% / XP+${lv * 8}%`,
  },
];

export const META_UPGRADE_MAP: Record<MetaUpgradeId, MetaUpgradeMeta> = META_UPGRADES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<MetaUpgradeId, MetaUpgradeMeta>
);

export function createEmptySave(): MetaSaveData {
  return {
    coins: 0,
    upgrades: {
      maxHp: 0,
      damage: 0,
      cooldown: 0,
      speed: 0,
      armor: 0,
      regen: 0,
      magnet: 0,
      greed: 0,
    },
    clearedStages: [],
    unlockedCharacters: ['default'],
    selectedCharacter: 'default',
    unlockedPets: ['none'],
    selectedPet: 'none',
    unlockedHats: ['none'],
    selectedHat: 'none',
    unlockedAchievements: [],
    bestEndlessTime: 0,
    bestEndlessKills: 0,
    totalKills: 0,
    totalBosses: 0,
    totalRuns: 0,
    keyBindings: { ...DEFAULT_KEY_BINDINGS },
  };
}

export function getCostForLevel(meta: MetaUpgradeMeta, currentLevel: number): number {
  return Math.round((meta.baseCost + currentLevel * meta.costStep) * Math.pow(meta.costMult, currentLevel));
}

export class MetaStore {
  private data: MetaSaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): MetaSaveData {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createEmptySave();
      const parsed = JSON.parse(raw) as Partial<MetaSaveData>;
      const base = createEmptySave();
      if (typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)) {
        base.coins = Math.max(0, Math.floor(parsed.coins));
      }
      if (parsed.upgrades && typeof parsed.upgrades === 'object') {
        for (const m of META_UPGRADES) {
          const v = parsed.upgrades[m.id];
          if (typeof v === 'number' && Number.isFinite(v)) {
            base.upgrades[m.id] = Math.min(m.maxLevel, Math.max(0, Math.floor(v)));
          }
        }
      }
      if (Array.isArray(parsed.clearedStages)) {
        base.clearedStages = parsed.clearedStages.filter((s): s is StageId =>
          VALID_STAGES.includes(s as StageId)
        );
      }
      if (Array.isArray(parsed.unlockedCharacters)) {
        const valid = parsed.unlockedCharacters.filter(
          (c): c is CharacterId => c in CHARACTER_MAP
        );
        if (!valid.includes('default')) valid.unshift('default');
        base.unlockedCharacters = Array.from(new Set(valid));
      }
      if (parsed.selectedCharacter && base.unlockedCharacters.includes(parsed.selectedCharacter)) {
        base.selectedCharacter = parsed.selectedCharacter;
      }
      if (Array.isArray(parsed.unlockedPets)) {
        const valid = parsed.unlockedPets.filter((p): p is PetId => p in PET_MAP);
        if (!valid.includes('none')) valid.unshift('none');
        base.unlockedPets = Array.from(new Set(valid));
      }
      if (parsed.selectedPet && base.unlockedPets.includes(parsed.selectedPet)) {
        base.selectedPet = parsed.selectedPet;
      }
      if (Array.isArray(parsed.unlockedHats)) {
        const valid = parsed.unlockedHats.filter((h): h is HatId => h in HAT_MAP);
        if (!valid.includes('none')) valid.unshift('none');
        base.unlockedHats = Array.from(new Set(valid));
      }
      if (parsed.selectedHat && base.unlockedHats.includes(parsed.selectedHat)) {
        base.selectedHat = parsed.selectedHat;
      }
      if (Array.isArray(parsed.unlockedAchievements)) {
        base.unlockedAchievements = Array.from(
          new Set(
            parsed.unlockedAchievements.filter((a): a is AchievementId => a in ACHIEVEMENT_MAP)
          )
        );
      }
      if (typeof parsed.bestEndlessTime === 'number' && Number.isFinite(parsed.bestEndlessTime)) {
        base.bestEndlessTime = Math.max(0, Math.floor(parsed.bestEndlessTime));
      }
      if (typeof parsed.bestEndlessKills === 'number' && Number.isFinite(parsed.bestEndlessKills)) {
        base.bestEndlessKills = Math.max(0, Math.floor(parsed.bestEndlessKills));
      }
      if (typeof parsed.totalKills === 'number') base.totalKills = Math.max(0, Math.floor(parsed.totalKills));
      if (typeof parsed.totalBosses === 'number') base.totalBosses = Math.max(0, Math.floor(parsed.totalBosses));
      if (typeof parsed.totalRuns === 'number') base.totalRuns = Math.max(0, Math.floor(parsed.totalRuns));
      if (parsed.keyBindings && typeof parsed.keyBindings === 'object') {
        for (const item of CONTROL_ACTIONS) {
          const code = parsed.keyBindings[item.id];
          if (typeof code === 'string' && code.length > 0 && !isForbiddenBindingCode(code)) {
            base.keyBindings[item.id] = code;
          }
        }
      }
      return base;
    } catch {
      return createEmptySave();
    }
  }

  private save(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // ignore storage quota errors
    }
  }

  public getData(): MetaSaveData {
    return {
      ...this.data,
      upgrades: { ...this.data.upgrades },
      clearedStages: [...this.data.clearedStages],
      unlockedCharacters: [...this.data.unlockedCharacters],
      unlockedPets: [...this.data.unlockedPets],
      unlockedHats: [...this.data.unlockedHats],
      unlockedAchievements: [...this.data.unlockedAchievements],
      keyBindings: { ...this.data.keyBindings },
    };
  }

  public getUpgradeCost(id: MetaUpgradeId): number {
    const meta = META_UPGRADE_MAP[id];
    return getCostForLevel(meta, this.data.upgrades[id]);
  }

  public canBuy(id: MetaUpgradeId): boolean {
    const meta = META_UPGRADE_MAP[id];
    const lv = this.data.upgrades[id];
    if (lv >= meta.maxLevel) return false;
    return this.data.coins >= this.getUpgradeCost(id);
  }

  public buy(id: MetaUpgradeId): boolean {
    if (!this.canBuy(id)) return false;
    const cost = this.getUpgradeCost(id);
    this.data.coins -= cost;
    this.data.upgrades[id]++;
    this.save();
    return true;
  }

  public unlockCharacter(id: CharacterId): boolean {
    if (this.data.unlockedCharacters.includes(id)) {
      this.data.selectedCharacter = id;
      this.save();
      return true;
    }
    const meta = CHARACTER_MAP[id];
    if (this.data.coins < meta.cost) return false;
    this.data.coins -= meta.cost;
    this.data.unlockedCharacters.push(id);
    this.data.selectedCharacter = id;
    this.save();
    return true;
  }

  public selectCharacter(id: CharacterId): boolean {
    if (!this.data.unlockedCharacters.includes(id)) return false;
    this.data.selectedCharacter = id;
    this.save();
    return true;
  }

  public unlockPet(id: PetId): boolean {
    if (this.data.unlockedPets.includes(id)) {
      this.data.selectedPet = id;
      this.save();
      return true;
    }
    const meta = PET_MAP[id];
    if (this.data.coins < meta.cost) return false;
    this.data.coins -= meta.cost;
    this.data.unlockedPets.push(id);
    this.data.selectedPet = id;
    this.save();
    return true;
  }

  public selectPet(id: PetId): boolean {
    if (!this.data.unlockedPets.includes(id)) return false;
    this.data.selectedPet = id;
    this.save();
    return true;
  }

  public selectHat(id: HatId): boolean {
    if (!this.data.unlockedHats.includes(id)) return false;
    this.data.selectedHat = id;
    this.save();
    return true;
  }

  public unlockAchievement(id: AchievementId): boolean {
    if (this.data.unlockedAchievements.includes(id)) return false;
    const meta = ACHIEVEMENT_MAP[id];
    this.data.unlockedAchievements.push(id);
    this.data.coins += meta.coinReward;
    if (meta.hatReward && !this.data.unlockedHats.includes(meta.hatReward)) {
      this.data.unlockedHats.push(meta.hatReward);
    }
    this.save();
    return true;
  }

  public recordEndlessScore(elapsedSec: number, kills: number): boolean {
    const secs = Math.floor(elapsedSec);
    let isNewRecord = false;
    if (secs > this.data.bestEndlessTime) {
      this.data.bestEndlessTime = secs;
      isNewRecord = true;
    }
    if (kills > this.data.bestEndlessKills) {
      this.data.bestEndlessKills = kills;
    }
    this.save();
    return isNewRecord;
  }

  public addRunReward(
    coinsEarned: number,
    stageCleared: StageId | null,
    kills: number,
    bosses: number
  ): boolean {
    let firstClear = false;
    this.data.coins += Math.max(0, Math.round(coinsEarned));
    this.data.totalKills += Math.max(0, kills);
    this.data.totalBosses += Math.max(0, bosses);
    this.data.totalRuns += 1;
    if (stageCleared && !this.data.clearedStages.includes(stageCleared)) {
      this.data.clearedStages.push(stageCleared);
      firstClear = true;
    }
    this.save();
    return firstClear;
  }

  public getTotalSpent(): number {
    let spent = 0;
    for (const meta of META_UPGRADES) {
      const lv = this.data.upgrades[meta.id];
      for (let i = 0; i < lv; i++) {
        spent += getCostForLevel(meta, i);
      }
    }
    return spent;
  }

  public refundAllUpgrades(): number {
    const refund = this.getTotalSpent();
    this.data.coins += refund;
    for (const meta of META_UPGRADES) {
      this.data.upgrades[meta.id] = 0;
    }
    this.save();
    return refund;
  }

  public hardResetAll(): void {
    const savedBindings = { ...this.data.keyBindings };
    this.data = createEmptySave();
    this.data.keyBindings = savedBindings;
    this.save();
  }

  public getKeyBindings(): KeyBindings {
    return { ...this.data.keyBindings };
  }

  public setKeyBinding(
    action: ControlAction,
    code: string
  ): { changed: boolean; swappedWith: ControlAction | null } {
    if (!code || isForbiddenBindingCode(code)) {
      return { changed: false, swappedWith: null };
    }
    const prev = this.data.keyBindings[action];
    if (prev === code) {
      return { changed: false, swappedWith: null };
    }
    let swappedWith: ControlAction | null = null;
    for (const item of CONTROL_ACTIONS) {
      if (item.id !== action && this.data.keyBindings[item.id] === code) {
        this.data.keyBindings[item.id] = prev;
        swappedWith = item.id;
        break;
      }
    }
    this.data.keyBindings[action] = code;
    this.save();
    return { changed: true, swappedWith };
  }

  public applyKeyBindingsPreset(preset: KeyBindings): void {
    this.data.keyBindings = { ...preset };
    this.save();
  }

  public computeBonuses(): MetaBonuses {
    const u = this.data.upgrades;
    return {
      maxHpFlat: u.maxHp * 15,
      damageMult: 1 + u.damage * 0.08,
      cooldownMult: Math.max(0.65, 1 - u.cooldown * 0.04),
      speedMult: 1 + u.speed * 0.05,
      armorFlat: u.armor * 1.5,
      regenPerSec: u.regen * 0.3,
      magnetMult: 1 + u.magnet * 0.15,
      coinMult: 1 + u.greed * 0.12,
      xpMult: 1 + u.greed * 0.08,
    };
  }
}
