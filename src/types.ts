export const WORLD_W = 3600;
export const WORLD_H = 3600;
export const MAX_WEAPONS = 6;
export const MAX_ITEM_LEVEL = 5;

export type WeaponId =
  | 'pencil'
  | 'eraser'
  | 'lightning'
  | 'ruler'
  | 'inkbomb'
  | 'stapler'
  | 'scissors'
  | 'compass'
  | 'tape'
  | 'protractor';

export type PassiveId = 'maxHp' | 'cooldown' | 'damage' | 'speed' | 'magnet' | 'regen';
export type EnemyKind = 'grunt' | 'runner' | 'tank' | 'shooter' | 'bomber';
export type BossKind = 'bully' | 'monitor' | 'homeroom' | 'dean' | 'instructor' | 'principal';
export type StageId = 'notebook' | 'chalkboard' | 'blueprint' | 'exam';
export type MetaUpgradeId =
  | 'maxHp'
  | 'damage'
  | 'cooldown'
  | 'speed'
  | 'armor'
  | 'regen'
  | 'magnet'
  | 'greed';

export type GamePhase = 'menu' | 'shop' | 'playing' | 'levelup' | 'paused' | 'victory' | 'gameover';

export interface WeaponLevelStats {
  damage: number;
  cooldown: number;
  count: number;
  pierce: number;
  radius: number;
  duration: number;
  speed: number;
  desc: string;
}

export interface WeaponMeta {
  id: WeaponId;
  name: string;
  icon: string;
  color: string;
  role: string;
  summary: string;
  levels: readonly [
    WeaponLevelStats,
    WeaponLevelStats,
    WeaponLevelStats,
    WeaponLevelStats,
    WeaponLevelStats,
  ];
}

export interface PassiveMeta {
  id: PassiveId;
  name: string;
  icon: string;
  color: string;
  summary: string;
  perLevelDesc: string;
}

export interface EnemyMeta {
  kind: EnemyKind;
  name: string;
  color: string;
  darkColor: string;
  hp: number;
  speed: number;
  damage: number;
  xp: number;
  coins: number;
  radius: number;
  lineWidth: number;
}

export interface BossMeta {
  kind: BossKind;
  name: string;
  title: string;
  color: string;
  darkColor: string;
  baseHp: number;
  speed: number;
  damage: number;
  xp: number;
  coins: number;
  radius: number;
  attackInterval: number;
}

export interface StageMeta {
  id: StageId;
  name: string;
  icon: string;
  subtitle: string;
  difficulty: 1 | 2 | 3 | 4;
  durationSec: number;
  darkTheme: boolean;
  bgColor: string;
  gridColor: string;
  majorGridColor: string;
  borderColor: string;
  labelColor: string;
  heroColor: string;
  enemyRoster: readonly EnemyKind[];
  midBossPool: readonly BossKind[];
  finalBoss: BossKind;
  clearCoinBonus: number;
  hpScale: number;
  speedScale: number;
  coinScale: number;
}

export interface MetaUpgradeMeta {
  id: MetaUpgradeId;
  name: string;
  icon: string;
  color: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  costMult: number;
  perLevelDesc: string;
  formatTotal: (level: number) => string;
}

export interface MetaSaveData {
  coins: number;
  upgrades: Record<MetaUpgradeId, number>;
  clearedStages: StageId[];
  totalKills: number;
  totalBosses: number;
  totalRuns: number;
}

export interface MetaBonuses {
  maxHpFlat: number;
  damageMult: number;
  cooldownMult: number;
  speedMult: number;
  armorFlat: number;
  regenPerSec: number;
  magnetMult: number;
  coinMult: number;
  xpMult: number;
}

export interface RunSettlement {
  victory: boolean;
  stageName: string;
  coinsCollected: number;
  killBonus: number;
  timeBonus: number;
  bossBonus: number;
  clearBonus: number;
  totalEarned: number;
  isFirstClear: boolean;
}

export interface WeaponSlot {
  id: WeaponId;
  level: number;
  cooldownTimer: number;
  maxCooldown: number;
  activeTimer: number;
  maxActive: number;
  orbitAngle: number;
  flashTimer: number;
}

export interface PassiveSlot {
  id: PassiveId;
  level: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  facing: number;
  lastMoveAngle: number;
  animPhase: number;
  invulnTimer: number;
  hurtFlash: number;
  kills: number;
  bossesKilled: number;
  runCoins: number;
  dashTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  dashVx: number;
  dashVy: number;
}

export interface DashGhost {
  x: number;
  y: number;
  facing: number;
  animPhase: number;
  life: number;
  maxLife: number;
}

export interface Enemy {
  id: number;
  isBoss: boolean;
  isStageBoss: boolean;
  kind?: EnemyKind;
  bossKind?: BossKind;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  knockX: number;
  knockY: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xp: number;
  coins: number;
  radius: number;
  color: string;
  lineWidth: number;
  facing: number;
  animPhase: number;
  hitFlash: number;
  slowTimer: number;
  slowFactor: number;
  attackTimer: number;
  telegraphTimer: number;
  telegraphAngle: number;
  dashTimer: number;
  dashVx: number;
  dashVy: number;
  eraserHitCooldown: number;
  fuseTimer: number;
  stunTimer: number;
}

export type ObstacleKind =
  | 'desk'
  | 'bookshelf'
  | 'watercooler'
  | 'trashcan'
  | 'springpad'
  | 'dustcan';

export interface MapObstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  solid: boolean;
  fragile: boolean;
  hitFlash: number;
  cooldown: number;
  style: 'wood' | 'chalk' | 'drafting' | 'exam';
  seatNo?: number;
}

export interface WaterZone {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  healedPlayer: boolean;
}

export interface FlyingProp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  angle: number;
  hitIds: Set<number>;
}

export interface PendingBlast {
  x: number;
  y: number;
  radius: number;
  damage: number;
  delay: number;
}

export interface Projectile {
  kind: 'pencil' | 'ruler' | 'inkbomb' | 'staple' | 'compass';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  pierce: number;
  life: number;
  maxLife: number;
  angle: number;
  spin: number;
  returning: boolean;
  bouncesLeft: number;
  aoeRadius: number;
  puddleDuration: number;
  hitIds: Set<number>;
}

export interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
}

export interface InkPuddle {
  x: number;
  y: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  tickTimer: number;
}

export interface TapeTrap {
  x: number;
  y: number;
  angle: number;
  width: number;
  height: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  tickTimer: number;
}

export interface SlashFx {
  x: number;
  y: number;
  angle: number;
  arc: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface WaveFx {
  x: number;
  y: number;
  angle: number;
  arc: number;
  radius: number;
  maxRadius: number;
  damage: number;
  life: number;
  maxLife: number;
  hitIds: Set<number>;
}

export interface BeamTelegraph {
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  telegraph: number;
  fireTimer: number;
  damage: number;
  hitPlayer: boolean;
}

export interface LightningFx {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  points: Array<{ x: number; y: number }>;
}

export interface Pickup {
  kind: 'xp' | 'coin' | 'heal' | 'magnet';
  x: number;
  y: number;
  value: number;
  magnetized: boolean;
  bobPhase: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface WorldLandmark {
  kind:
    | 'coffee'
    | 'tree'
    | 'rock'
    | 'doodleStar'
    | 'tape'
    | 'paperclip'
    | 'formula'
    | 'chalkSmudge'
    | 'blueprintCircle'
    | 'gear'
    | 'zeroStamp'
    | 'redCheck';
  x: number;
  y: number;
  scale: number;
  rotation: number;
  text?: string;
}

export interface UpgradeOption {
  category: 'weapon' | 'passive';
  id: WeaponId | PassiveId;
  name: string;
  icon: string;
  isNew: boolean;
  currentLevel: number;
  nextLevel: number;
  desc: string;
  accent: string;
}

export interface JoystickState {
  active: boolean;
  fixedMode: boolean;
  radius: number;
  pointerId: number | null;
  originX: number;
  originY: number;
  curX: number;
  curY: number;
  dx: number;
  dy: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  stage: StageMeta;
  elapsed: number;
  finalBossSpawned: boolean;
  player: {
    hp: number;
    maxHp: number;
    xp: number;
    xpToNext: number;
    level: number;
    kills: number;
    bossesKilled: number;
    runCoins: number;
  };
  weapons: Array<{
    id: WeaponId;
    name: string;
    icon: string;
    level: number;
    cooldownTimer: number;
    maxCooldown: number;
    activeTimer: number;
    maxActive: number;
    flashTimer: number;
  }>;
  passives: Array<{
    id: PassiveId;
    name: string;
    icon: string;
    level: number;
  }>;
  activeBoss: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    color: string;
    isStageBoss: boolean;
  } | null;
  bossWarning: {
    active: boolean;
    timeLeft: number;
    name: string;
    isStageBoss: boolean;
  };
  levelUpChoices: UpgradeOption[];
  stats: {
    damageMult: number;
    cooldownMult: number;
    moveSpeed: number;
    magnetRadius: number;
    regenPerSec: number;
    armorFlat: number;
  };
  meta: MetaSaveData;
  settlement: RunSettlement | null;
  dash: {
    cooldown: number;
    maxCooldown: number;
    active: boolean;
  };
  muted: boolean;
  bgmMuted: boolean;
}
