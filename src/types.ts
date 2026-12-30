export const WORLD_W = 3600;
export const WORLD_H = 3600;
export const MAX_WEAPONS = 6;
export const MAX_ITEM_LEVEL = 5;

export type WeaponId =
  | 'woodensword'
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
export type BossKind =
  | 'bully'
  | 'monitor'
  | 'homeroom'
  | 'dean'
  | 'auntie'
  | 'instructor'
  | 'science'
  | 'principal';
export type StageId =
  | 'notebook'
  | 'chalkboard'
  | 'coop'
  | 'blueprint'
  | 'lab'
  | 'exam'
  | 'endless';
export type MetaUpgradeId =
  | 'maxHp'
  | 'damage'
  | 'cooldown'
  | 'speed'
  | 'armor'
  | 'regen'
  | 'magnet'
  | 'greed';

export type CharacterId = 'default' | 'athlete' | 'nerd' | 'artist' | 'sleeper' | 'tycoon';
export type HatId = 'none' | 'sunglasses' | 'afro' | 'gradcap' | 'crownMini';
export type AchievementId =
  | 'firstBlood'
  | 'deskParkour'
  | 'bossBonk'
  | 'bowlingPro'
  | 'evolveMaster'
  | 'quizAce'
  | 'feverManiac'
  | 'noHitClear';

export type SynergyId = 'geometry' | 'scholar' | 'blades';
export type PetId = 'none' | 'dog' | 'paperplane' | 'eraserfairy';
export type ChallengeModId = 'hardHp' | 'threeWeapons' | 'noRegen' | 'doubleSwarm';
export type EliteVariant = 'shield' | 'splitter' | 'pressure';

export type ControlAction = 'up' | 'down' | 'left' | 'right' | 'dash' | 'jump' | 'ultimate';
export type KeyBindings = Record<ControlAction, string>;

export type GamePhase =
  | 'menu'
  | 'shop'
  | 'settings'
  | 'playing'
  | 'levelup'
  | 'chest'
  | 'paused'
  | 'victory'
  | 'gameover';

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

export interface WeaponEvolutionSpec {
  name: string;
  icon: string;
  passiveId: PassiveId;
  color: string;
  stats: WeaponLevelStats;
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
  evolution: WeaponEvolutionSpec;
}

export interface PassiveMeta {
  id: PassiveId;
  name: string;
  icon: string;
  color: string;
  summary: string;
  perLevelDesc: string;
}

export interface CharacterMeta {
  id: CharacterId;
  name: string;
  icon: string;
  cost: number;
  color: string;
  starterWeapon: WeaponId;
  tagline: string;
  perkDesc: string;
}

export interface HatMeta {
  id: HatId;
  name: string;
  icon: string;
  desc: string;
}

export interface AchievementMeta {
  id: AchievementId;
  name: string;
  icon: string;
  desc: string;
  coinReward: number;
  hatReward?: HatId;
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
  icon: string;
  weaponName: string;
  introLine: string;
  phase2Line: string;
  taunts: readonly string[];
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
  isEndless?: boolean;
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
  unlockedCharacters: CharacterId[];
  selectedCharacter: CharacterId;
  unlockedPets: PetId[];
  selectedPet: PetId;
  unlockedHats: HatId[];
  selectedHat: HatId;
  unlockedAchievements: AchievementId[];
  bestEndlessTime: number;
  bestEndlessKills: number;
  totalKills: number;
  totalBosses: number;
  totalRuns: number;
  keyBindings: KeyBindings;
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

export interface WeaponDamageEntry {
  id: WeaponId;
  name: string;
  icon: string;
  evolved: boolean;
  level: number;
  damage: number;
  dps: number;
  pct: number;
  color: string;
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
  weaponStats: WeaponDamageEntry[];
  newAchievements: AchievementId[];
  isEndless?: boolean;
  isNewEndlessRecord?: boolean;
}

export interface WeaponSlot {
  id: WeaponId;
  level: number;
  evolved: boolean;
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
  jumpZ: number;
  jumpVz: number;
  jumpCooldown: number;
  jumpMaxCooldown: number;
  jumpSquash: number;
}

export interface DashGhost {
  x: number;
  y: number;
  facing: number;
  animPhase: number;
  life: number;
  maxLife: number;
  color?: string;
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
  hopZ: number;
  hopVz: number;
  squash: number;
  hitTilt: number;
  recoilTimer: number;
  recoilMax: number;
  recoilDirX: number;
  recoilDirY: number;
  recoilDustTimer: number;
  tauntText?: string;
  tauntTimer: number;
  tauntCooldown: number;
  eliteVariant?: EliteVariant;
  isSplitChild?: boolean;
  phase2?: boolean;
  confusedTimer?: number;
  frozenTimer?: number;
}

export type ObstacleKind =
  | 'desk'
  | 'bookshelf'
  | 'watercooler'
  | 'trashcan'
  | 'springpad'
  | 'dustcan'
  | 'vending'
  | 'alcohollamp'
  | 'beaker'
  | 'extinguisher'
  | 'waxfloor';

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
  style: 'wood' | 'chalk' | 'drafting' | 'exam' | 'coop' | 'lab';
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

export interface HazardZone {
  kind: 'fire' | 'acid' | 'frost';
  x: number;
  y: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  hurtsPlayer?: boolean;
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
  kind: 'pencil' | 'ruler' | 'inkbomb' | 'staple' | 'compass' | 'swordwave';
  sourceWeapon: WeaponId;
  evolved?: boolean;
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
  sourceWeapon: WeaponId;
  x: number;
  y: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  pullForce?: number;
}

export interface TapeTrap {
  sourceWeapon: WeaponId;
  evolved?: boolean;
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
  evolved?: boolean;
  dir?: number;
  wooden?: boolean;
  finisher?: boolean;
}

export interface ImpactFx {
  kind: 'spark' | 'ring' | 'cross' | 'cut' | 'flash';
  x: number;
  y: number;
  angle: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface WaveFx {
  sourceWeapon: WeaponId;
  evolved?: boolean;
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
  evolved?: boolean;
}

export interface Pickup {
  kind: 'xp' | 'coin' | 'heal' | 'magnet' | 'chest';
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
  crit?: boolean;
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

export type CampusEventKind = 'bellRush' | 'popQuiz' | 'lunchCart' | 'cleaningSweep' | 'blackout';

export interface BlackMarketOffer {
  id: 'heal' | 'upgrade' | 'shield';
  icon: string;
  name: string;
  cost: number;
  offsetX: number;
  offsetY: number;
  bought: boolean;
}

export interface BlackMarketState {
  x: number;
  y: number;
  timeLeft: number;
  maxTime: number;
  offers: BlackMarketOffer[];
}

export interface PetEntityState {
  id: PetId;
  x: number;
  y: number;
  facing: number;
  animPhase: number;
  actionTimer: number;
  targetX?: number;
  targetY?: number;
}

export interface BookDropFx {
  x: number;
  y: number;
  radius: number;
  delay: number;
  maxDelay: number;
  life: number;
  damage: number;
  impacted: boolean;
}

export interface QuizCircle {
  label: 'A' | 'B' | 'C';
  text: string;
  x: number;
  y: number;
  radius: number;
  correct: boolean;
  holdTimer: number;
}

export interface LunchCart {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  hitFlash: number;
}

export interface SweepWave {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  telegraph: number;
  hitPlayer: boolean;
}

export interface CampusEventState {
  kind: CampusEventKind;
  title: string;
  subtitle: string;
  timeLeft: number;
  maxTime: number;
  bannerTimer: number;
  quizQuestion?: string;
  quizCircles?: QuizCircle[];
  lunchCart?: LunchCart | null;
  sweeps?: SweepWave[];
}

export interface ChestReward {
  kind: 'evolve' | 'weapon' | 'passive' | 'coins';
  id?: WeaponId | PassiveId;
  name: string;
  icon: string;
  desc: string;
  accent: string;
  badge: string;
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
  evoHint?: string;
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
  settingsReturnPhase: 'menu' | 'paused';
  stage: StageMeta;
  elapsed: number;
  finalBossSpawned: boolean;
  characterId: CharacterId;
  hatId: HatId;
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
    displayName: string;
    displayIcon: string;
    evolved: boolean;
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
  bossIntro: {
    kind: BossKind;
    name: string;
    title: string;
    icon: string;
    weaponName: string;
    introLine: string;
    color: string;
    isStageBoss: boolean;
  } | null;
  levelUpChoices: UpgradeOption[];
  chestRewards: ChestReward[];
  fever: {
    charge: number;
    active: boolean;
    timeLeft: number;
    maxTime: number;
    combo: number;
  };
  campusEvent: {
    kind: CampusEventKind;
    title: string;
    subtitle: string;
    timeLeft: number;
  } | null;
  achievementToast: {
    id: AchievementId;
    name: string;
    icon: string;
    rewardText: string;
  } | null;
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
  jump: {
    cooldown: number;
    maxCooldown: number;
    airborne: boolean;
  };
  ultimate: {
    name: string;
    icon: string;
    cooldown: number;
    maxCooldown: number;
    activeTimer: number;
  };
  activeSynergies: SynergyId[];
  activeChallengeMods: ChallengeModId[];
  perfectDodgeCrit: boolean;
  blackMarket: {
    timeLeft: number;
    offersLeft: number;
  } | null;
  muted: boolean;
  bgmMuted: boolean;
}
