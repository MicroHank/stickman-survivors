import { SoundEngine } from './audio';
import { ACHIEVEMENT_MAP } from './data/achievements';
import { CHARACTER_MAP } from './data/characters';
import { DEFAULT_KEY_BINDINGS } from './data/controls';
import { BOSS_MAP, ENEMY_MAP } from './data/enemies';
import {
  CHARACTER_ULTIMATES,
  ELITE_VARIANT_MAP,
  getActiveSynergies,
  getChallengeCoinBonusPct,
  SYNERGY_MAP,
} from './data/expansions';
import { ALL_PASSIVE_IDS, PASSIVE_MAP } from './data/passives';
import { isStageUnlocked, STAGE_MAP } from './data/stages';
import { ALL_WEAPON_IDS, WEAPON_MAP } from './data/weapons';
import { MetaStore } from './meta';
import { renderGameFrame } from './renderer';
import {
  MAX_ITEM_LEVEL,
  MAX_WEAPONS,
  WORLD_H,
  WORLD_W,
  type AchievementId,
  type BeamTelegraph,
  type BlackMarketState,
  type BookDropFx,
  type BossKind,
  type CampusEventKind,
  type CampusEventState,
  type ChallengeModId,
  type CharacterId,
  type ChestReward,
  type ControlAction,
  type DashGhost,
  type EliteVariant,
  type Enemy,
  type EnemyBullet,
  type EnemyKind,
  type FloatingText,
  type FlyingProp,
  type GamePhase,
  type HatId,
  type HazardZone,
  type HudSnapshot,
  type ImpactFx,
  type InkPuddle,
  type JoystickState,
  type KeyBindings,
  type LightningFx,
  type MapObstacle,
  type MetaUpgradeId,
  type Particle,
  type PassiveId,
  type PassiveSlot,
  type PendingBlast,
  type PetEntityState,
  type PetId,
  type Pickup,
  type PlayerState,
  type Projectile,
  type RunSettlement,
  type SlashFx,
  type StageId,
  type StageMeta,
  type SynergyId,
  type TapeTrap,
  type UpgradeOption,
  type WaterZone,
  type WaveFx,
  type WeaponDamageEntry,
  type WeaponId,
  type WeaponLevelStats,
  type WeaponSlot,
  type WorldLandmark,
} from './types';
import { createReplacementObstacle, generateStageObstacles, generateWorldLandmarks } from './world';

const QUIZ_BANK: ReadonlyArray<{ q: string; opts: [string, string, string]; correct: 0 | 1 | 2 }> = [
  { q: '火柴人共有幾條腿？', opts: ['2 條', '8 條', '0 條'], correct: 0 },
  { q: '數學 7 × 8 等於多少？', opts: ['54', '56', '64'], correct: 1 },
  { q: '下課鐘聲只有幾分鐘休息？', opts: ['10 分鐘', '90 分鐘', '3 小時'], correct: 0 },
  { q: '哪樣文具最怕遇到橡皮擦？', opts: ['直尺', '圓規', '鉛筆'], correct: 2 },
  { q: '誰最喜歡說「我簡單講兩句」？', opts: ['校長大人', '掃地機器人', '粉筆'], correct: 0 },
  { q: '期中考前一晚應該做什麼？', opts: ['臨時抱佛腳', '把書拿去墊泡麵', '直接放棄'], correct: 0 },
];

const FEVER_COLORS = ['#f59e0b', '#ec4899', '#38bdf8', '#22c55e', '#a855f7'];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class SurvivorEngine {
  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  public audio = new SoundEngine();
  public meta = new MetaStore();
  private onHudUpdate: (snap: HudSnapshot) => void;

  private screenW = 1280;
  private screenH = 720;
  private zoom = 1;
  private worldViewW = 1280;
  private worldViewH = 720;
  private dpr = 1;
  private rafId = 0;
  private lastTime = 0;
  private hudAccum = 0;
  private nextEnemyId = 1;

  private phase: GamePhase = 'menu';
  private settingsReturnPhase: 'menu' | 'paused' = 'menu';
  private stage: StageMeta = STAGE_MAP.notebook;
  private time = 0;
  private elapsed = 0;
  private camX = 0;
  private camY = 0;
  private shakeTimer = 0;
  private shakeAmp = 0;
  private lastEscalatedMinute = 0;
  private meleeSwingTimer = 0;
  private meleeSwingAngle = 0;
  private meleeSwingKind: 'woodensword' | 'scissors' | null = null;
  private meleeSwingDir = 1;
  private meleeHitFlash = 0;
  private swordCombo = 0;
  private swordAimAngle = 0;
  private playerLungeX = 0;
  private playerLungeY = 0;
  private slashFlip = 1;

  private keys = new Set<string>();
  private joystick: JoystickState = {
    active: false,
    fixedMode: false,
    radius: 56,
    pointerId: null,
    originX: 0,
    originY: 0,
    curX: 0,
    curY: 0,
    dx: 0,
    dy: 0,
  };

  private player: PlayerState;
  private weapons: WeaponSlot[] = [];
  private passives: PassiveSlot[] = [];
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private enemyBullets: EnemyBullet[] = [];
  private inkPuddles: InkPuddle[] = [];
  private tapeTraps: TapeTrap[] = [];
  private slashEffects: SlashFx[] = [];
  private waveEffects: WaveFx[] = [];
  private impacts: ImpactFx[] = [];
  private beams: BeamTelegraph[] = [];
  private lightnings: LightningFx[] = [];
  private pickups: Pickup[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private dashGhosts: DashGhost[] = [];
  private obstacles: MapObstacle[] = [];
  private waterZones: WaterZone[] = [];
  private hazardZones: HazardZone[] = [];
  private flyingProps: FlyingProp[] = [];
  private pendingBlasts: PendingBlast[] = [];
  private landmarks: WorldLandmark[];
  private levelUpChoices: UpgradeOption[] = [];
  private chestRewards: ChestReward[] = [];
  private settlement: RunSettlement | null = null;

  private characterId: CharacterId = 'default';
  private hatId: HatId = 'none';
  private weaponDamage: Partial<Record<WeaponId, number>> = {};

  private spawnTimer = 0;
  private midBossTimer = 68;
  private bossWarningTimer = 0;
  private bossIntro: (NonNullable<HudSnapshot['bossIntro']> & { timer: number }) | null = null;
  private pendingBossKind: BossKind = 'bully';
  private pendingIsStageBoss = false;
  private finalBossSpawned = false;
  private midBossWave = 0;
  private regenCarry = 0;
  private dashGhostTimer = 0;
  private dashWasOnCd = false;
  private vaultingDesk = false;
  private vaultMsgCooldown = 0;
  private deskRespawnTimer = 24;
  private nextDeskId = 1000;

  // Fever & Combo
  private comboCount = 0;
  private comboTimer = 0;
  private feverCharge = 0;
  private feverTimer = 0;
  private readonly feverMaxTime = 8;
  private feverGhostTimer = 0;

  // Character & prop temporary buffs
  private idleTimer = 0;
  private coinHasteTimer = 0;
  private speedBuffTimer = 0;
  private cartHasteTimer = 0;

  // Campus broadcast events
  private campusEventTimer = 60;
  private campusEvent: CampusEventState | null = null;
  private lastEventKind: CampusEventKind | null = null;

  // Achievement tracking for current run
  private runDeskVaults = 0;
  private runBossDeskCrashes = 0;
  private runDamageTaken = 0;
  private runFeverCount = 0;
  private runNewAchievements: AchievementId[] = [];
  private achievementToast: {
    id: AchievementId;
    name: string;
    icon: string;
    rewardText: string;
    timer: number;
  } | null = null;

  // Expansion systems (Synergies, Perfect Dodge, Ultimates, Pets, Black Market, Challenge Mods, Elites)
  private activeChallengeMods: ChallengeModId[] = [];
  private activeSynergies: SynergyId[] = [];
  private synergyGeoTimer = 14;
  private synergyScholarTimer = 15;
  private bladeWaveCounter = 0;
  private perfectDodgeCrit = false;
  private perfectDodgeSpeedTimer = 0;
  private perfectDodgeCd = 0;
  private ultCooldown = 0;
  private ultMaxCooldown = 28;
  private ultActiveTimer = 0;
  private bookDrops: BookDropFx[] = [];
  private pet: PetEntityState = {
    id: 'none',
    x: WORLD_W / 2,
    y: WORLD_H / 2,
    facing: 1,
    animPhase: 0,
    actionTimer: 0,
  };
  private blackMarket: BlackMarketState | null = null;
  private blackMarketTimer = 78;
  private eliteSpawnTimer = 32;
  private playerOnWax = false;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('無法建立 Canvas 2D 環境');
    this.g = ctx;
    this.onHudUpdate = onHudUpdate;
    const md = this.meta.getData();
    this.characterId = md.selectedCharacter;
    this.hatId = md.selectedHat;
    this.landmarks = generateWorldLandmarks(this.stage.id);
    this.obstacles = generateStageObstacles(this.stage.id);
    this.player = this.createInitialPlayer();

    this.resize();
    this.centerCameraImmediate();
    this.bindEvents();
    this.emitHud();

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private createInitialPlayer(): PlayerState {
    const b = this.meta.computeBonuses();
    const maxHp = 120 + b.maxHpFlat;
    return {
      x: WORLD_W / 2,
      y: WORLD_H / 2,
      vx: 0,
      vy: 0,
      radius: 13,
      hp: maxHp,
      maxHp,
      xp: 0,
      xpToNext: 45,
      level: 1,
      facing: 1,
      lastMoveAngle: 0,
      animPhase: 0,
      invulnTimer: 0,
      hurtFlash: 0,
      kills: 0,
      bossesKilled: 0,
      runCoins: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: 3.2,
      dashVx: 0,
      dashVy: 0,
      jumpZ: 0,
      jumpVz: 0,
      jumpCooldown: 0,
      jumpMaxCooldown: 1.1,
      jumpSquash: 0,
    };
  }

  public previewStage(stageId: StageId): void {
    if (!isStageUnlocked(stageId, this.meta.getData().clearedStages)) return;
    this.stage = STAGE_MAP[stageId];
    this.landmarks = generateWorldLandmarks(stageId);
    this.obstacles = generateStageObstacles(stageId);
    this.emitHud();
  }

  public openShop(): void {
    this.audio.play('click');
    this.phase = 'shop';
    this.emitHud();
  }

  public isMobileDevice(): boolean {
    return window.matchMedia('(pointer: coarse)').matches || this.screenW <= 768;
  }

  public openSettings(): void {
    if (this.isMobileDevice()) return;
    this.audio.play('click');
    this.settingsReturnPhase = this.phase === 'paused' ? 'paused' : 'menu';
    this.keys.clear();
    this.phase = 'settings';
    this.emitHud();
  }

  public closeSettings(): void {
    if (this.phase !== 'settings') return;
    this.audio.play('click');
    this.phase = this.settingsReturnPhase;
    this.emitHud();
  }

  public setKeyBinding(
    action: ControlAction,
    code: string
  ): { changed: boolean; swappedWith: ControlAction | null } {
    const res = this.meta.setKeyBinding(action, code);
    if (res.changed) {
      this.audio.play('click');
      this.emitHud();
    }
    return res;
  }

  public applyKeyBindingsPreset(preset: KeyBindings): void {
    this.meta.applyKeyBindingsPreset(preset);
    this.audio.play('click');
    this.emitHud();
  }

  public buyMetaUpgrade(id: MetaUpgradeId): boolean {
    const ok = this.meta.buy(id);
    if (ok) {
      this.audio.play('buy');
      this.emitHud();
    }
    return ok;
  }

  public refundMetaUpgrades(): number {
    const refunded = this.meta.refundAllUpgrades();
    this.audio.play('coin');
    this.emitHud();
    return refunded;
  }

  public hardResetMeta(): void {
    this.meta.hardResetAll();
    this.characterId = 'default';
    this.hatId = 'none';
    this.stage = STAGE_MAP.notebook;
    this.landmarks = generateWorldLandmarks('notebook');
    this.obstacles = generateStageObstacles('notebook');
    this.audio.play('bomb');
    this.emitHud();
  }

  public unlockCharacter(id: CharacterId): boolean {
    const ok = this.meta.unlockCharacter(id);
    if (ok) {
      this.characterId = id;
      this.audio.play('buy');
      this.emitHud();
    }
    return ok;
  }

  public selectCharacter(id: CharacterId): boolean {
    const ok = this.meta.selectCharacter(id);
    if (ok) {
      this.characterId = id;
      this.audio.play('click');
      this.emitHud();
    }
    return ok;
  }

  public unlockPet(id: PetId): boolean {
    const ok = this.meta.unlockPet(id);
    if (ok) {
      this.pet.id = id;
      this.audio.play('buy');
      this.emitHud();
    }
    return ok;
  }

  public selectPet(id: PetId): boolean {
    const ok = this.meta.selectPet(id);
    if (ok) {
      this.pet.id = id;
      this.audio.play('click');
      this.emitHud();
    }
    return ok;
  }

  private hasMod(mod: ChallengeModId): boolean {
    return this.activeChallengeMods.includes(mod);
  }

  private getMaxWeapons(): number {
    return this.hasMod('threeWeapons') ? 3 : MAX_WEAPONS;
  }

  public selectHat(id: HatId): boolean {
    const ok = this.meta.selectHat(id);
    if (ok) {
      this.hatId = id;
      this.audio.play('click');
      this.emitHud();
    }
    return ok;
  }

  public claimChestRewards(): void {
    if (this.phase !== 'chest') return;
    let evolvedAny = false;
    for (const r of this.chestRewards) {
      if (r.kind === 'evolve' && r.id) {
        const w = this.weapons.find((x) => x.id === r.id);
        if (w && !w.evolved) {
          w.evolved = true;
          w.level = MAX_ITEM_LEVEL;
          const es = WEAPON_MAP[w.id].evolution.stats;
          w.maxCooldown = es.cooldown * this.getCooldownMult();
          if (w.id === 'eraser') {
            w.activeTimer = 999;
            w.maxActive = 999;
            w.cooldownTimer = 0;
          }
          evolvedAny = true;
        }
      } else if (r.kind === 'weapon' && r.id) {
        this.addOrUpgradeWeapon(r.id as WeaponId);
      } else if (r.kind === 'passive' && r.id) {
        this.addOrUpgradePassive(r.id as PassiveId);
      } else if (r.kind === 'coins') {
        this.player.runCoins += Math.round(65 * this.stage.coinScale);
      }
    }
    this.chestRewards = [];
    this.phase = 'playing';
    this.lastTime = performance.now();
    this.audio.setBgmActive(true);
    if (evolvedAny) {
      this.audio.play('evolve');
      this.addShake(10, 0.35);
      this.spawnFloatText(this.player.x, this.player.y - 44, '🔥 武器超級進化！', '#facc15', 26);
      this.tryUnlockAchievement('evolveMaster');
    } else {
      this.audio.play('levelUp');
    }
    this.emitHud();
  }

  public startNewGame(
    stageId: StageId,
    starter: WeaponId,
    challengeMods: ChallengeModId[] = []
  ): void {
    if (!isStageUnlocked(stageId, this.meta.getData().clearedStages)) return;
    this.audio.play('click');
    const md = this.meta.getData();
    this.characterId = md.selectedCharacter;
    this.hatId = md.selectedHat;
    this.activeChallengeMods = [...challengeMods];
    this.activeSynergies = [];
    this.synergyGeoTimer = 14;
    this.synergyScholarTimer = 15;
    this.bladeWaveCounter = 0;
    this.perfectDodgeCrit = false;
    this.perfectDodgeSpeedTimer = 0;
    this.perfectDodgeCd = 0;
    this.ultCooldown = 0;
    this.ultMaxCooldown = CHARACTER_ULTIMATES[this.characterId].cooldown;
    this.ultActiveTimer = 0;
    this.bookDrops = [];
    this.blackMarket = null;
    this.blackMarketTimer = randomRange(68, 86);
    this.eliteSpawnTimer = 32;
    this.playerOnWax = false;
    this.stage = STAGE_MAP[stageId];
    this.landmarks = generateWorldLandmarks(stageId);
    this.obstacles = generateStageObstacles(stageId);
    this.waterZones = [];
    this.hazardZones = [];
    this.flyingProps = [];
    this.pendingBlasts = [];
    this.deskRespawnTimer = 24;
    this.vaultingDesk = false;
    this.vaultMsgCooldown = 0;
    this.player = this.createInitialPlayer();
    this.weapons = [];
    this.passives = [];
    this.weaponDamage = {};
    this.enemies = [];
    this.projectiles = [];
    this.enemyBullets = [];
    this.inkPuddles = [];
    this.tapeTraps = [];
    this.slashEffects = [];
    this.waveEffects = [];
    this.impacts = [];
    this.beams = [];
    this.bossIntro = null;
    this.lastEscalatedMinute = 0;
    this.meleeSwingTimer = 0;
    this.meleeSwingKind = null;
    this.meleeSwingDir = 1;
    this.meleeHitFlash = 0;
    this.swordCombo = 0;
    this.swordAimAngle = 0;
    this.playerLungeX = 0;
    this.playerLungeY = 0;
    this.slashFlip = 1;
    this.lightnings = [];
    this.pickups = [];
    this.particles = [];
    this.floatingTexts = [];
    this.dashGhosts = [];
    this.dashGhostTimer = 0;
    this.dashWasOnCd = false;
    this.levelUpChoices = [];
    this.chestRewards = [];
    this.settlement = null;
    this.elapsed = 0;
    this.spawnTimer = 0.25;
    this.midBossWave = 0;
    this.finalBossSpawned = false;
    this.bossWarningTimer = 0;
    this.pendingIsStageBoss = false;
    this.midBossTimer = randomRange(52, 84);
    this.regenCarry = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.feverCharge = 0;
    this.feverTimer = 0;
    this.feverGhostTimer = 0;
    this.idleTimer = 0;
    this.coinHasteTimer = 0;
    this.speedBuffTimer = 0;
    this.cartHasteTimer = 0;
    this.campusEventTimer = randomRange(55, 72);
    this.campusEvent = null;
    this.achievementToast = null;
    this.lastEventKind = null;
    this.runDeskVaults = 0;
    this.runBossDeskCrashes = 0;
    this.runDamageTaken = 0;
    this.runFeverCount = 0;
    this.runNewAchievements = [];

    const actualStarter =
      this.characterId === 'default'
        ? starter
        : CHARACTER_MAP[this.characterId].starterWeapon;
    this.addOrUpgradeWeapon(actualStarter);
    this.pet = {
      id: md.selectedPet,
      x: this.player.x - 36,
      y: this.player.y - 20,
      facing: 1,
      animPhase: 0,
      actionTimer: 0.6,
    };
    this.centerCameraImmediate();
    this.phase = 'playing';
    this.audio.unlock();
    this.audio.setFeverMode(false);
    this.audio.setBgmActive(true);

    for (let i = 0; i < 6; i++) {
      this.spawnRegularEnemy('grunt');
    }
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.keys.clear();
      this.joystick.active = false;
      this.audio.setFeverMode(false);
      this.audio.setBgmActive(false);
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.audio.setFeverMode(this.feverTimer > 0);
      this.audio.setBgmActive(true);
      this.emitHud();
    }
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.keys.clear();
    this.joystick.active = false;
    this.campusEvent = null;
    this.achievementToast = null;
    this.bossIntro = null;
    this.meleeSwingTimer = 0;
    this.meleeSwingKind = null;
    this.meleeHitFlash = 0;
    this.playerLungeX = 0;
    this.playerLungeY = 0;
    this.ultActiveTimer = 0;
    this.bookDrops = [];
    this.blackMarket = null;
    this.perfectDodgeCrit = false;
    this.audio.setFeverMode(false);
    this.audio.setBgmActive(false);
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.toggleMute();
    this.emitHud();
  }

  public toggleBgm(): void {
    this.audio.unlock();
    this.audio.toggleBgm();
    this.emitHud();
  }

  public triggerDash(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.player.dashCooldown > 0 || this.player.dashTimer > 0) return;
    const moving = Math.hypot(this.player.vx, this.player.vy) > 10;
    const angle = moving
      ? Math.atan2(this.player.vy, this.player.vx)
      : this.player.lastMoveAngle;
    const dashSpeed = Math.max(680, this.getMoveSpeed() * 3.1);
    this.player.dashVx = Math.cos(angle) * dashSpeed;
    this.player.dashVy = Math.sin(angle) * dashSpeed;
    this.player.dashTimer = 0.24;
    const athleteMult = this.characterId === 'athlete' ? 0.7 : 1;
    this.player.dashMaxCooldown = Math.max(0.95, 3.2 * athleteMult * this.getCooldownMult());
    this.player.dashCooldown = this.player.dashMaxCooldown;
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.32);
    this.player.facing = Math.cos(angle) >= 0 ? 1 : -1;
    this.dashWasOnCd = true;
    this.dashGhostTimer = 0;
    this.audio.play('dash');
    this.spawnParticles(
      this.player.x,
      this.player.y + 12,
      this.stage.darkTheme ? '#e2e8f0' : '#64748b',
      10,
      165
    );
    this.tryPerfectDodge();
    this.emitHud();
  }

  public triggerJump(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.player.jumpZ > 0 || this.player.jumpCooldown > 0) return;
    this.player.jumpVz = 490;
    this.player.jumpZ = 1;
    const athleteMult = this.characterId === 'athlete' ? 0.75 : 1;
    this.player.jumpMaxCooldown = Math.max(0.55, 1.1 * athleteMult * this.getCooldownMult());
    this.player.jumpCooldown = this.player.jumpMaxCooldown;
    this.player.jumpSquash = -0.38;
    this.audio.play('jump');
    this.spawnImpact('ring', this.player.x, this.player.y + 18, 0, 32, 'rgba(255,255,255,0.85)', 0.22);
    this.spawnParticles(
      this.player.x,
      this.player.y + 16,
      this.stage.darkTheme ? '#e2e8f0' : '#94a3b8',
      9,
      135
    );
    this.tryPerfectDodge();
    this.emitHud();
  }

  private tryPerfectDodge(): void {
    if (this.perfectDodgeCd > 0) return;
    let danger = false;
    for (const b of this.enemyBullets) {
      if (Math.hypot(b.x - this.player.x, b.y - this.player.y) <= 96) {
        danger = true;
        break;
      }
    }
    if (!danger && this.campusEvent?.kind === 'cleaningSweep' && this.campusEvent.sweeps) {
      for (const sw of this.campusEvent.sweeps) {
        if (sw.telegraph <= 0 && Math.abs(sw.x - this.player.x) < 120 && Math.abs(sw.y - this.player.y) < sw.h * 0.7) {
          danger = true;
          break;
        }
      }
    }
    if (!danger) {
      for (const bm of this.beams) {
        if (bm.telegraph <= 0.25) {
          const px = this.player.x - bm.x;
          const py = this.player.y - bm.y;
          const ca = Math.cos(-bm.angle);
          const sa = Math.sin(-bm.angle);
          const lx = px * ca - py * sa;
          const ly = px * sa + py * ca;
          if (lx >= 0 && lx <= bm.length && Math.abs(ly) <= bm.width + 58) {
            danger = true;
            break;
          }
        }
      }
    }
    if (!danger) {
      for (const e of this.enemies) {
        if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= e.radius + 78) {
          danger = true;
          break;
        }
      }
    }
    if (!danger) return;
    this.perfectDodgeCd = 1.4;
    this.perfectDodgeSpeedTimer = 3.2;
    this.perfectDodgeCrit = true;
    this.audio.play('dashReady');
    this.spawnImpact('ring', this.player.x, this.player.y, 0, 58, '#38bdf8', 0.34);
    this.spawnFloatText(this.player.x, this.player.y - 42, '⚡ 帥氣閃過！必爆擊！', '#38bdf8', 22, true);
  }

  public triggerUltimate(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.ultCooldown > 0) return;
    const ult = CHARACTER_ULTIMATES[this.characterId];
    this.ultMaxCooldown = Math.max(14, ult.cooldown * this.getCooldownMult());
    this.ultCooldown = this.ultMaxCooldown;
    const dmgMult = this.getDamageMult();
    this.audio.play('feverStart');
    this.spawnFloatText(this.player.x, this.player.y - 54, `${ult.icon} ${ult.name}！`, '#facc15', 26, true);
    this.spawnImpact('ring', this.player.x, this.player.y, 0, 120, '#facc15', 0.45);

    if (this.characterId === 'default') {
      this.ultActiveTimer = 3.0;
      this.player.invulnTimer = Math.max(this.player.invulnTimer, 3.0);
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI * 2) / 24;
        const isRuler = i % 3 === 0;
        const spd = isRuler ? 480 : 610;
        this.projectiles.push({
          kind: isRuler ? 'ruler' : 'pencil',
          sourceWeapon: isRuler ? 'ruler' : 'pencil',
          evolved: true,
          x: this.player.x,
          y: this.player.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          radius: isRuler ? 18 : 10,
          damage: (isRuler ? 62 : 48) * dmgMult,
          pierce: 4,
          life: isRuler ? 1.55 : 1.15,
          maxLife: isRuler ? 1.55 : 1.15,
          angle: a,
          spin: isRuler ? 20 : 0,
          returning: false,
          bouncesLeft: 0,
          aoeRadius: 0,
          puddleDuration: 0,
          hitIds: new Set(),
        });
      }
    } else if (this.characterId === 'athlete') {
      this.ultActiveTimer = 4.5;
      this.player.invulnTimer = Math.max(this.player.invulnTimer, 4.5);
    } else if (this.characterId === 'nerd') {
      this.ultActiveTimer = 1.2;
      const targets = [...this.enemies].sort(
        (a, b) =>
          Math.hypot(a.x - this.player.x, a.y - this.player.y) -
          Math.hypot(b.x - this.player.x, b.y - this.player.y)
      );
      for (let i = 0; i < 8; i++) {
        const t = targets[i];
        const ang = (i * Math.PI * 2) / 8 + randomRange(-0.2, 0.2);
        const dist = randomRange(110, 240);
        const tx = t ? t.x : clamp(this.player.x + Math.cos(ang) * dist, 80, WORLD_W - 80);
        const ty = t ? t.y : clamp(this.player.y + Math.sin(ang) * dist, 80, WORLD_H - 80);
        const dly = 0.25 + i * 0.08;
        this.bookDrops.push({
          x: tx,
          y: ty,
          radius: 115,
          delay: dly,
          maxDelay: dly,
          life: 0.35,
          damage: 175 * dmgMult,
          impacted: false,
        });
      }
    } else if (this.characterId === 'artist') {
      this.ultActiveTimer = 1.4;
      this.waveEffects.push({
        sourceWeapon: 'inkbomb',
        evolved: true,
        x: this.player.x,
        y: this.player.y,
        angle: 0,
        arc: Math.PI * 2,
        radius: 24,
        maxRadius: 560,
        damage: 135 * dmgMult,
        life: 0.55,
        maxLife: 0.55,
        hitIds: new Set(),
      });
      for (const e of this.enemies) {
        if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 560) {
          e.slowTimer = Math.max(e.slowTimer, 5.0);
          e.slowFactor = Math.min(e.slowFactor, 0.45);
        }
      }
      for (const col of FEVER_COLORS) {
        this.spawnParticles(this.player.x, this.player.y, col, 14, 340);
      }
    } else if (this.characterId === 'sleeper') {
      this.ultActiveTimer = 1.5;
      for (const e of this.enemies) {
        if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 600) {
          if (e.isBoss) {
            e.slowTimer = Math.max(e.slowTimer, 4.0);
            e.slowFactor = Math.min(e.slowFactor, 0.3);
          } else {
            e.frozenTimer = Math.max(e.frozenTimer ?? 0, 4.0);
          }
        }
      }
      if (this.hasMod('noRegen')) {
        this.player.invulnTimer = Math.max(this.player.invulnTimer, 3.5);
        this.spawnFloatText(this.player.x, this.player.y - 30, '💤 無敵午休 3.5s', '#a855f7', 21);
      } else {
        const heal = Math.round(this.player.maxHp * 0.35);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
        this.spawnFloatText(this.player.x, this.player.y - 30, `💤 睡飽回血 +${heal}`, '#22c55e', 21);
      }
    } else if (this.characterId === 'tycoon') {
      this.ultActiveTimer = 1.6;
      this.spawnParticles(this.player.x, this.player.y, '#facc15', 36, 280);
      for (const e of this.enemies) {
        if (!e.isBoss && Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 480) {
          e.confusedTimer = Math.max(e.confusedTimer ?? 0, 6.0);
        }
      }
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        this.spawnPickup(
          'coin',
          this.player.x + Math.cos(a) * 56,
          this.player.y + Math.sin(a) * 56,
          Math.round(14 * this.stage.coinScale)
        );
      }
    }
    this.emitHud();
  }

  public selectUpgrade(index: number): void {
    if (this.phase !== 'levelup') return;
    const choice = this.levelUpChoices[index];
    if (!choice) return;
    this.audio.play('click');
    if (choice.category === 'weapon') {
      this.addOrUpgradeWeapon(choice.id as WeaponId);
    } else {
      this.addOrUpgradePassive(choice.id as PassiveId);
    }
    this.levelUpChoices = [];
    this.phase = 'playing';
    this.lastTime = performance.now();
    this.emitHud();
  }

  private getWeaponStats(slot: WeaponSlot): WeaponLevelStats {
    const meta = WEAPON_MAP[slot.id];
    return slot.evolved ? meta.evolution.stats : meta.levels[slot.level - 1];
  }

  private getPassiveLevel(id: PassiveId): number {
    return this.passives.find((p) => p.id === id)?.level ?? 0;
  }

  private getAreaMult(): number {
    return (this.characterId === 'artist' ? 1.25 : 1) * (this.activeSynergies.includes('geometry') ? 1.25 : 1);
  }

  private isNapping(): boolean {
    return this.characterId === 'sleeper' && this.idleTimer >= 0.75;
  }

  private getDamageMult(): number {
    const fever = this.feverTimer > 0 ? 1.25 : 1;
    return (1 + this.getPassiveLevel('damage') * 0.18) * this.meta.computeBonuses().damageMult * fever;
  }

  private getCooldownMult(): number {
    const inRun = Math.max(0.55, 1 - this.getPassiveLevel('cooldown') * 0.09);
    const fever = this.feverTimer > 0 ? 0.6 : 1;
    const coinHaste = this.coinHasteTimer > 0 ? 0.8 : 1;
    const cartHaste = this.cartHasteTimer > 0 ? 0.75 : 1;
    return Math.max(
      0.28,
      inRun * this.meta.computeBonuses().cooldownMult * fever * coinHaste * cartHaste
    );
  }

  private getMoveSpeed(): number {
    const athlete = this.characterId === 'athlete' ? 1.15 : 1;
    const fever = this.feverTimer > 0 ? 1.18 : 1;
    const drink = this.speedBuffTimer > 0 ? 1.3 : 1;
    const dodge = this.perfectDodgeSpeedTimer > 0 ? 1.25 : 1;
    const wax = this.playerOnWax ? 1.45 : 1;
    const ultRun = this.characterId === 'athlete' && this.ultActiveTimer > 0 ? 1.75 : 1;
    return (
      225 *
      (1 + this.getPassiveLevel('speed') * 0.12) *
      this.meta.computeBonuses().speedMult *
      athlete *
      fever *
      drink *
      dodge *
      wax *
      ultRun
    );
  }

  private getMagnetRadius(): number {
    return 108 * (1 + this.getPassiveLevel('magnet') * 0.35) * this.meta.computeBonuses().magnetMult;
  }

  private getRegenPerSec(): number {
    if (this.hasMod('noRegen')) return 0;
    const base = this.getPassiveLevel('regen') * 0.8 + this.meta.computeBonuses().regenPerSec;
    return this.isNapping() ? Math.max(1.2, base * 2.5) : base;
  }

  private getArmorFlat(): number {
    return this.meta.computeBonuses().armorFlat + (this.isNapping() ? 3 : 0);
  }

  private addOrUpgradeWeapon(id: WeaponId): void {
    const existing = this.weapons.find((w) => w.id === id);
    if (existing) {
      if (existing.level < MAX_ITEM_LEVEL) existing.level++;
      const s = this.getWeaponStats(existing);
      existing.maxCooldown = s.cooldown * this.getCooldownMult();
      if (id === 'eraser' && !existing.evolved) existing.maxActive = s.duration;
      return;
    }
    const s = WEAPON_MAP[id].levels[0];
    this.weapons.push({
      id,
      level: 1,
      evolved: false,
      cooldownTimer: id === 'eraser' ? 0 : 0.32,
      maxCooldown: s.cooldown * this.getCooldownMult(),
      activeTimer: id === 'eraser' ? s.duration : 0,
      maxActive: id === 'eraser' ? s.duration : 0,
      orbitAngle: 0,
      flashTimer: 0,
    });
    const nextSyns = getActiveSynergies(this.weapons.map((w) => w.id));
    for (const sid of nextSyns) {
      if (!this.activeSynergies.includes(sid)) {
        const sm = SYNERGY_MAP[sid];
        this.audio.play('evolve');
        this.spawnFloatText(this.player.x, this.player.y - 52, `✨ 羈絆啟動：${sm.icon} ${sm.name}！`, sm.color, 24, true);
        this.spawnImpact('ring', this.player.x, this.player.y, 0, 96, sm.color, 0.45);
      }
    }
    this.activeSynergies = nextSyns;
  }

  private addOrUpgradePassive(id: PassiveId): void {
    const existing = this.passives.find((p) => p.id === id);
    if (existing) {
      if (existing.level < MAX_ITEM_LEVEL) existing.level++;
    } else {
      this.passives.push({ id, level: 1 });
    }
    if (id === 'maxHp') {
      this.player.maxHp += 25;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
    } else if (id === 'cooldown') {
      const mult = this.getCooldownMult();
      for (const w of this.weapons) {
        const base = this.getWeaponStats(w).cooldown;
        w.maxCooldown = base * mult;
        w.cooldownTimer = Math.min(w.cooldownTimer, w.maxCooldown);
      }
    }
  }

  private tryUnlockAchievement(id: AchievementId): void {
    if (!this.meta.unlockAchievement(id)) return;
    const meta = ACHIEVEMENT_MAP[id];
    this.runNewAchievements.push(id);
    this.audio.play('achievement');
    this.achievementToast = {
      id,
      name: meta.name,
      icon: meta.icon,
      rewardText: `+${meta.coinReward} 🪙${meta.hatReward ? ' +新頭飾' : ''}`,
      timer: 5.5,
    };
    this.emitHud();
  }

  private updateJoystickAnchor(): void {
    const isMobileTouch = this.isMobileDevice();
    if (this.phase === 'settings' && isMobileTouch) {
      this.closeSettings();
    }
    this.joystick.fixedMode = isMobileTouch;
    if (isMobileTouch) {
      const r = this.screenH < 460 ? 48 : 56;
      this.joystick.radius = r;
      this.joystick.originX = r + 18;
      this.joystick.originY = this.screenH - (this.screenH < 460 ? 116 : 148);
    } else {
      this.joystick.radius = 46;
    }
  }

  private resize = (): void => {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.screenW = Math.round(window.visualViewport?.width ?? window.innerWidth);
    this.screenH = Math.round(window.visualViewport?.height ?? window.innerHeight);
    const shortSide = Math.min(this.screenW, this.screenH);
    this.zoom = shortSide < 520 ? clamp(shortSide / 600, 0.62, 1) : 1;
    this.worldViewW = this.screenW / this.zoom;
    this.worldViewH = this.screenH / this.zoom;
    this.canvas.width = Math.round(this.screenW * this.dpr);
    this.canvas.height = Math.round(this.screenH * this.dpr);
    this.canvas.style.width = `${this.screenW}px`;
    this.canvas.style.height = `${this.screenH}px`;
    this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.updateJoystickAnchor();
    this.centerCameraImmediate();
  };

  private centerCameraImmediate(): void {
    this.camX =
      this.worldViewW >= WORLD_W
        ? (WORLD_W - this.worldViewW) / 2
        : clamp(this.player.x - this.worldViewW / 2, 0, WORLD_W - this.worldViewW);
    this.camY =
      this.worldViewH >= WORLD_H
        ? (WORLD_H - this.worldViewH) / 2
        : clamp(this.player.y - this.worldViewH / 2, 0, WORLD_H - this.worldViewH);
  }

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.resize);
    window.visualViewport?.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase === 'settings') return;
    const code = e.code;
    const kb = this.meta.getKeyBindings();
    const boundCodes = Object.values(kb);
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space' ||
      (this.phase === 'playing' && boundCodes.includes(code))
    ) {
      e.preventDefault();
    }
    if (this.phase === 'levelup') {
      if (code === 'Digit1') this.selectUpgrade(0);
      else if (code === 'Digit2') this.selectUpgrade(1);
      else if (code === 'Digit3') this.selectUpgrade(2);
      else if (code === 'Digit4') this.selectUpgrade(3);
      return;
    }
    if (this.phase === 'playing') {
      if (code === kb.dash && !e.repeat) {
        this.triggerDash();
        return;
      }
      const isJumpFallback =
        kb.jump === 'ShiftLeft' && code === 'ShiftRight' && !boundCodes.includes('ShiftRight');
      if ((code === kb.jump || isJumpFallback) && !e.repeat) {
        this.triggerJump();
        return;
      }
      if (code === kb.ultimate && !e.repeat) {
        this.triggerUltimate();
        return;
      }
    }
    if (
      (code === 'Escape' || (code === 'KeyP' && !boundCodes.includes('KeyP'))) &&
      (this.phase === 'playing' || this.phase === 'paused')
    ) {
      this.togglePause();
      return;
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private updateJoystickVector(clientX: number, clientY: number): void {
    this.joystick.curX = clientX;
    this.joystick.curY = clientY;
    let dx = clientX - this.joystick.originX;
    let dy = clientY - this.joystick.originY;
    let len = Math.hypot(dx, dy);

    if (this.joystick.fixedMode) {
      const maxRange = Math.max(24, this.joystick.radius - 10);
      if (len > 4) {
        const m = Math.min(1, len / maxRange);
        this.joystick.dx = (dx / len) * m;
        this.joystick.dy = (dy / len) * m;
      } else {
        this.joystick.dx = 0;
        this.joystick.dy = 0;
      }
      return;
    }

    const maxDrag = 56;
    if (len > maxDrag) {
      // Desktop floating joystick: pull origin behind pointer for quick reversal
      const nx = dx / len;
      const ny = dy / len;
      this.joystick.originX = clientX - nx * maxDrag;
      this.joystick.originY = clientY - ny * maxDrag;
      dx = nx * maxDrag;
      dy = ny * maxDrag;
      len = maxDrag;
    }
    if (len > 4) {
      const m = Math.min(1, len / 42);
      this.joystick.dx = (dx / len) * m;
      this.joystick.dy = (dy / len) * m;
    } else {
      this.joystick.dx = 0;
      this.joystick.dy = 0;
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.phase !== 'playing') return;
    this.joystick.active = true;
    this.joystick.pointerId = e.pointerId;
    if (this.joystick.fixedMode) {
      this.updateJoystickVector(e.clientX, e.clientY);
    } else {
      this.joystick.originX = e.clientX;
      this.joystick.originY = e.clientY;
      this.joystick.curX = e.clientX;
      this.joystick.curY = e.clientY;
      this.joystick.dx = 0;
      this.joystick.dy = 0;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.joystick.active || this.joystick.pointerId !== e.pointerId) return;
    this.updateJoystickVector(e.clientX, e.clientY);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.joystick.pointerId === e.pointerId) {
      this.joystick.active = false;
      this.joystick.pointerId = null;
      this.joystick.dx = 0;
      this.joystick.dy = 0;
    }
  };

  private addShake(amp: number, duration: number): void {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private spawnImpact(
    kind: ImpactFx['kind'],
    x: number,
    y: number,
    angle: number,
    radius: number,
    color: string,
    life: number
  ): void {
    if (this.impacts.length >= 70) this.impacts.shift();
    this.impacts.push({ kind, x, y, angle, radius, color, life, maxLife: life });
  }

  private spawnParticles(x: number, y: number, color: string, count: number, speed = 150): void {
    if (this.particles.length > 260) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.5 + Math.random() * 3.5,
        color,
        life: 0.28 + Math.random() * 0.28,
        maxLife: 0.55,
      });
    }
  }

  private spawnDirectionalParticles(
    x: number,
    y: number,
    angle: number,
    spread: number,
    color: string,
    count: number,
    speed = 220
  ): void {
    if (this.particles.length > 290) return;
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.6 + Math.random() * 3.8,
        color,
        life: 0.22 + Math.random() * 0.24,
        maxLife: 0.46,
      });
    }
  }

  private spawnFloatText(
    x: number,
    y: number,
    text: string,
    color: string,
    size = 14,
    crit = false
  ): void {
    if (this.floatingTexts.length > 85) this.floatingTexts.shift();
    this.floatingTexts.push({
      x: x + (Math.random() - 0.5) * 16,
      y,
      vy: crit ? -62 : -48,
      text,
      color,
      life: crit ? 0.78 : 0.65,
      maxLife: crit ? 0.78 : 0.65,
      size,
      crit,
    });
  }

  private getSpawnPositionAroundCamera(): { x: number; y: number } {
    const pad = 70;
    const side = Math.floor(Math.random() * 4);
    let x = this.player.x;
    let y = this.player.y;
    if (side === 0) {
      x = this.camX + Math.random() * this.worldViewW;
      y = this.camY - pad;
    } else if (side === 1) {
      x = this.camX + this.worldViewW + pad;
      y = this.camY + Math.random() * this.worldViewH;
    } else if (side === 2) {
      x = this.camX + Math.random() * this.worldViewW;
      y = this.camY + this.worldViewH + pad;
    } else {
      x = this.camX - pad;
      y = this.camY + Math.random() * this.worldViewH;
    }
    return {
      x: clamp(x, 60, WORLD_W - 60),
      y: clamp(y, 60, WORLD_H - 60),
    };
  }

  private spawnRegularEnemy(forcedKind?: EnemyKind, posOverride?: { x: number; y: number }): void {
    const normalCount = this.enemies.reduce((n, e) => n + (e.isBoss ? 0 : 1), 0);
    const roster = this.stage.enemyRoster;
    const mins = this.elapsed / 60;
    const maxNormal = Math.round(
      Math.min(300, 95 + mins * 35) * (this.hasMod('doubleSwarm') ? 1.5 : 1)
    );
    if (normalCount >= maxNormal) return;
    let kind: EnemyKind = forcedKind ?? 'grunt';
    if (!forcedKind) {
      const progress = Math.min(1, this.elapsed / this.stage.durationSec);
      const r = Math.random();
      if (progress < 0.16) {
        kind = r < 0.78 ? 'grunt' : 'runner';
      } else if (progress < 0.45) {
        kind = roster[Math.min(roster.length - 1, Math.floor(r * Math.min(roster.length, 4)))];
      } else {
        kind = roster[Math.floor(r * roster.length)];
      }
    }

    const meta = ENEMY_MAP[kind];
    const endlessExtra = this.stage.isEndless && mins > 5 ? (mins - 5) * (mins - 5) * 0.2 : 0;
    const timeHpScale =
      (1 + mins * 0.55 + mins * mins * 0.16 + endlessExtra) * (this.hasMod('hardHp') ? 1.5 : 1);
    const pos = posOverride ?? this.getSpawnPositionAroundCamera();

    this.enemies.push({
      id: this.nextEnemyId++,
      isBoss: false,
      isStageBoss: false,
      kind,
      name: meta.name,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      knockX: 0,
      knockY: 0,
      hp: Math.round(meta.hp * this.stage.hpScale * timeHpScale),
      maxHp: Math.round(meta.hp * this.stage.hpScale * timeHpScale),
      speed: meta.speed * this.stage.speedScale * (1 + Math.min(0.32, this.elapsed * 0.0008)),
      damage: Math.round(meta.damage * (0.9 + this.stage.difficulty * 0.12 + this.elapsed * 0.0012)),
      xp: meta.xp,
      coins: Math.round(meta.coins * this.stage.coinScale),
      radius: meta.radius,
      color: this.stage.darkTheme ? meta.darkColor : meta.color,
      lineWidth: meta.lineWidth,
      facing: 1,
      animPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      slowTimer: 0,
      slowFactor: 1,
      attackTimer: randomRange(1.8, 3.1),
      telegraphTimer: 0,
      telegraphAngle: 0,
      dashTimer: 0,
      dashVx: 0,
      dashVy: 0,
      eraserHitCooldown: 0,
      fuseTimer: 0,
      stunTimer: 0,
      hopZ: 0,
      hopVz: 0,
      squash: 0,
      hitTilt: 0,
      recoilTimer: 0,
      recoilMax: 0.34,
      recoilDirX: 0,
      recoilDirY: 0,
      recoilDustTimer: 0,
      tauntTimer: 0,
      tauntCooldown: 4.5,
    });
  }

  private spawnBoss(kind: BossKind, isStageBoss: boolean): void {
    const meta = BOSS_MAP[kind];
    const mins = this.elapsed / 60;
    const timeBossScale = 1 + mins * 0.16;
    const endlessMult = this.stage.isEndless ? 1 + Math.floor(this.elapsed / 90) * 0.45 : 1;
    const mult =
      (isStageBoss
        ? 1.35 * this.stage.hpScale
        : (0.72 + this.midBossWave * 0.22) * this.stage.hpScale * timeBossScale * endlessMult) *
      (this.hasMod('hardHp') ? 1.5 : 1);
    const pos = this.getSpawnPositionAroundCamera();
    if (!isStageBoss) this.midBossWave++;

    this.enemies.push({
      id: this.nextEnemyId++,
      isBoss: true,
      isStageBoss,
      bossKind: kind,
      name: isStageBoss ? `${meta.name}（關主）` : `${meta.name}（菁英）`,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      knockX: 0,
      knockY: 0,
      hp: Math.round(meta.baseHp * mult),
      maxHp: Math.round(meta.baseHp * mult),
      speed: meta.speed * (isStageBoss ? 1.08 : 0.96) * this.stage.speedScale,
      damage: Math.round(meta.damage * (0.9 + this.stage.difficulty * 0.1)),
      xp: Math.round(meta.xp * (isStageBoss ? 1.5 : 1)),
      coins: Math.round(meta.coins * this.stage.coinScale * (isStageBoss ? 1.6 : 1)),
      radius: meta.radius + (isStageBoss ? 5 : 0),
      color: this.stage.darkTheme ? meta.darkColor : meta.color,
      lineWidth: 5.5,
      facing: 1,
      animPhase: 0,
      hitFlash: 0,
      slowTimer: 0,
      slowFactor: 1,
      attackTimer: 2.0,
      telegraphTimer: 0,
      telegraphAngle: 0,
      dashTimer: 0,
      dashVx: 0,
      dashVy: 0,
      eraserHitCooldown: 0,
      fuseTimer: 0,
      stunTimer: 0,
      hopZ: 0,
      hopVz: 0,
      squash: 0,
      hitTilt: 0,
      recoilTimer: 0,
      recoilMax: 0.34,
      recoilDirX: 0,
      recoilDirY: 0,
      recoilDustTimer: 0,
      tauntText: meta.taunts[0],
      tauntTimer: 2.6,
      tauntCooldown: 6.5,
    });
    this.bossIntro = {
      kind,
      name: meta.name,
      title: meta.title,
      icon: meta.icon,
      weaponName: meta.weaponName,
      introLine: meta.introLine,
      color: this.stage.darkTheme ? meta.darkColor : meta.color,
      isStageBoss,
      timer: 2.8,
    };
    this.audio.play('bossDash');
    this.addShake(8, 0.36);
    this.emitHud();
  }

  private spawnEliteEnemy(): void {
    const variants: EliteVariant[] = ['shield', 'splitter', 'pressure'];
    const variant = variants[Math.floor(Math.random() * variants.length)];
    const vm = ELITE_VARIANT_MAP[variant];
    const mins = this.elapsed / 60;
    const hpMult = (1 + mins * 0.55 + mins * mins * 0.16) * this.stage.hpScale * (this.hasMod('hardHp') ? 1.5 : 1);
    const pos = this.getSpawnPositionAroundCamera();
    const base = variant === 'splitter' ? ENEMY_MAP.runner : ENEMY_MAP.tank;
    const rawHp = variant === 'shield' ? base.hp * 1.15 : variant === 'splitter' ? base.hp * 2.4 : base.hp * 2.6;
    const rad = variant === 'pressure' ? 30 : variant === 'shield' ? 24 : 18;
    const coins = variant === 'pressure' ? base.coins * 4 : base.coins * 2.5;
    this.enemies.push({
      id: this.nextEnemyId++,
      isBoss: false,
      isStageBoss: false,
      kind: variant === 'splitter' ? 'runner' : 'tank',
      eliteVariant: variant,
      name: `${vm.icon} ${vm.name}`,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      knockX: 0,
      knockY: 0,
      hp: Math.round(rawHp * hpMult),
      maxHp: Math.round(rawHp * hpMult),
      speed: base.speed * this.stage.speedScale * (variant === 'pressure' ? 0.92 : 1.05),
      damage: Math.round(base.damage * (0.95 + this.stage.difficulty * 0.12)),
      xp: Math.round(base.xp * 2.4),
      coins: Math.round(coins * this.stage.coinScale),
      radius: rad,
      color: vm.color,
      lineWidth: variant === 'pressure' ? 5.2 : 4.0,
      facing: 1,
      animPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      slowTimer: 0,
      slowFactor: 1,
      attackTimer: 2.5,
      telegraphTimer: 0,
      telegraphAngle: 0,
      dashTimer: 0,
      dashVx: 0,
      dashVy: 0,
      eraserHitCooldown: 0,
      fuseTimer: 0,
      stunTimer: 0,
      hopZ: 0,
      hopVz: 0,
      squash: 0,
      hitTilt: 0,
      recoilTimer: 0,
      recoilMax: 0.34,
      recoilDirX: 0,
      recoilDirY: 0,
      recoilDustTimer: 0,
      tauntTimer: 0,
      tauntCooldown: 99,
    });
    this.spawnFloatText(pos.x, pos.y - 26, `⚠️ ${vm.icon} ${vm.name}登場！`, vm.color, 20);
  }

  private resolveCircleDesk(
    x: number,
    y: number,
    radius: number,
    d: MapObstacle
  ): { hit: boolean; nx: number; ny: number; overlap: number } {
    const cx = clamp(x, d.x, d.x + d.w);
    const cy = clamp(y, d.y, d.y + d.h);
    const dx = x - cx;
    const dy = y - cy;
    const distSq = dx * dx + dy * dy;
    if (distSq >= radius * radius) {
      return { hit: false, nx: 0, ny: 0, overlap: 0 };
    }
    const dist = Math.sqrt(distSq);
    if (dist > 0.001) {
      return { hit: true, nx: dx / dist, ny: dy / dist, overlap: radius - dist };
    }
    const left = x - d.x;
    const right = d.x + d.w - x;
    const top = y - d.y;
    const bottom = d.y + d.h - y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) return { hit: true, nx: -1, ny: 0, overlap: left + radius };
    if (m === right) return { hit: true, nx: 1, ny: 0, overlap: right + radius };
    if (m === top) return { hit: true, nx: 0, ny: -1, overlap: top + radius };
    return { hit: true, nx: 0, ny: 1, overlap: bottom + radius };
  }

  private damageDesk(ob: MapObstacle, amount: number, byBossCrash = false): void {
    if (!ob.solid) return;
    const idx = this.obstacles.indexOf(ob);
    if (idx === -1) return;
    ob.hp -= amount;
    ob.hitFlash = 0.09;
    const pColor =
      ob.kind === 'dustcan'
        ? '#ef4444'
        : ob.kind === 'watercooler'
          ? '#38bdf8'
          : ob.kind === 'trashcan'
            ? '#94a3b8'
            : '#d97706';
    this.spawnParticles(ob.x + ob.w / 2, ob.y + ob.h / 2, pColor, 4, 110);
    if (ob.hp <= 0) {
      this.destroyDesk(ob, byBossCrash);
    } else if (!byBossCrash) {
      this.audio.play('woodHit');
    }
  }

  private destroyDesk(ob: MapObstacle, byBossCrash = false): void {
    const idx = this.obstacles.indexOf(ob);
    if (idx === -1) return;
    this.obstacles.splice(idx, 1);
    const cx = ob.x + ob.w / 2;
    const cy = ob.y + ob.h / 2;

    if (ob.kind === 'bookshelf') {
      this.audio.play('bookshelf');
      this.addShake(10, 0.35);
      this.spawnParticles(cx, cy, '#d97706', 22, 230);
      this.spawnFloatText(cx, cy - 22, '📚 知識的重壓！', '#f59e0b', 22);
      const dmg = 95 * this.getDamageMult();
      for (const e of [...this.enemies]) {
        const dx = e.x - cx;
        const dy = e.y - cy;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= 175) {
          this.damageEnemy(e, dmg, (dx / dist) * 260, (dy / dist) * 260);
          if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, 1.5);
        }
      }
      for (let i = 0; i < 3; i++) {
        this.spawnPickup('xp', cx + randomRange(-28, 28), cy + randomRange(-22, 22), 24);
      }
      return;
    }

    if (ob.kind === 'watercooler') {
      this.audio.play('splash');
      this.spawnParticles(cx, cy, '#38bdf8', 22, 200);
      this.spawnFloatText(cx, cy - 20, '🚰 飲水機爆管！', '#38bdf8', 20);
      this.waterZones.push({
        x: cx,
        y: cy,
        radius: 165,
        life: 6.5,
        maxLife: 6.5,
        healedPlayer: false,
      });
      while (this.waterZones.length > 10) this.waterZones.shift();
      return;
    }

    if (ob.kind === 'trashcan') {
      this.audio.play('deskBreak');
      this.spawnParticles(cx, cy, '#94a3b8', 16, 180);
      this.spawnFloatText(cx, cy - 18, '🗑️ 垃圾桶爆開！', '#cbd5e1', 18);
      for (let i = 0; i < 2; i++) {
        this.spawnPickup('coin', cx + randomRange(-20, 20), cy + randomRange(-16, 16), Math.round(9 * this.stage.coinScale));
      }
      return;
    }

    if (ob.kind === 'dustcan') {
      this.pendingBlasts.push({
        x: cx,
        y: cy,
        radius: 195,
        damage: 125 * this.getDamageMult(),
        delay: 0.04,
      });
      return;
    }

    if (ob.kind === 'vending') {
      this.audio.play('vending');
      this.spawnParticles(cx, cy, '#38bdf8', 20, 210);
      const roll = Math.random();
      if (roll < 0.36) {
        this.speedBuffTimer = Math.max(this.speedBuffTimer, 10);
        this.spawnFloatText(cx, cy - 22, '⚡ 蠻牛加速 10s！', '#facc15', 22);
      } else if (roll < 0.7) {
        this.player.invulnTimer = Math.max(this.player.invulnTimer, 6);
        this.spawnFloatText(cx, cy - 22, '🛡️ 機能護盾 6s！', '#38bdf8', 22);
      } else {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 45);
        for (let i = 0; i < 3; i++) {
          this.spawnPickup('coin', cx + randomRange(-24, 24), cy + randomRange(-18, 18), Math.round(12 * this.stage.coinScale));
        }
        this.spawnFloatText(cx, cy - 22, '🧃 冰鎮奶茶 +45 HP！', '#22c55e', 22);
      }
      return;
    }

    if (ob.kind === 'alcohollamp') {
      this.audio.play('bomb');
      this.spawnParticles(cx, cy, '#f97316', 22, 220);
      this.spawnFloatText(cx, cy - 22, '🔥 酒精燈火海！', '#fb923c', 21);
      this.hazardZones.push({
        kind: 'fire',
        x: cx,
        y: cy,
        radius: 150,
        damage: 42 * this.getDamageMult(),
        life: 7.5,
        maxLife: 7.5,
        tickTimer: 0.15,
      });
      while (this.hazardZones.length > 14) this.hazardZones.shift();
      return;
    }

    if (ob.kind === 'beaker') {
      this.audio.play('splash');
      this.spawnParticles(cx, cy, '#2dd4bf', 22, 200);
      this.spawnFloatText(cx, cy - 22, '🧪 燒杯酸霧擴散！', '#2dd4bf', 21);
      this.hazardZones.push({
        kind: 'acid',
        x: cx,
        y: cy,
        radius: 160,
        damage: 28 * this.getDamageMult(),
        life: 8.0,
        maxLife: 8.0,
        tickTimer: 0.15,
      });
      while (this.hazardZones.length > 14) this.hazardZones.shift();
      return;
    }

    if (ob.kind === 'extinguisher') {
      this.audio.play('splash');
      this.spawnParticles(cx, cy, '#67e8f9', 26, 230);
      this.spawnFloatText(cx, cy - 22, '🧯 乾冰急凍！', '#38bdf8', 22);
      this.hazardZones.push({
        kind: 'frost',
        x: cx,
        y: cy,
        radius: 185,
        damage: 24 * this.getDamageMult(),
        life: 4.5,
        maxLife: 4.5,
        tickTimer: 0.25,
      });
      for (const e of this.enemies) {
        if (Math.hypot(e.x - cx, e.y - cy) <= 185 + e.radius) {
          if (e.isBoss) {
            e.slowTimer = Math.max(e.slowTimer, 2.8);
            e.slowFactor = Math.min(e.slowFactor, 0.35);
          } else {
            e.frozenTimer = Math.max(e.frozenTimer ?? 0, 3.2);
          }
        }
      }
      while (this.hazardZones.length > 14) this.hazardZones.shift();
      return;
    }

    // Default: school desk drawer loot surprise!
    this.audio.play('deskBreak');
    this.addShake(byBossCrash ? 9 : 4, byBossCrash ? 0.3 : 0.16);
    this.spawnParticles(cx, cy, ob.fragile ? '#facc15' : '#b45309', 16, 210);

    const r = Math.random();
    if (r < 0.45) {
      const count = ob.fragile ? 3 : 2;
      for (let i = 0; i < count; i++) {
        this.spawnPickup('coin', cx + randomRange(-24, 24), cy + randomRange(-20, 20), Math.round(10 * this.stage.coinScale));
      }
      this.spawnFloatText(cx, cy - 16, '🪙 抽屜零用錢！', '#eab308', 18);
    } else if (r < 0.77) {
      this.spawnPickup('heal', cx, cy, 32);
      this.spawnFloatText(cx, cy - 16, '🍗 營養午餐！', '#16a34a', 18);
    } else if (r < 0.9) {
      this.spawnPickup('magnet', cx, cy, 1);
      this.spawnFloatText(cx, cy - 16, '🧲 抽屜磁鐵！', '#7c3aed', 18);
    } else {
      this.spawnFloatText(cx, cy - 18, '💥 翻桌啦！', '#dc2626', 22);
      this.spawnPickup('coin', cx, cy, Math.round(18 * this.stage.coinScale));
      const snapEnemies = [...this.enemies];
      for (const e of snapEnemies) {
        const dx = e.x - cx;
        const dy = e.y - cy;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= 165) {
          this.damageEnemy(e, 48 * this.getDamageMult(), (dx / dist) * 320, (dy / dist) * 320);
        }
      }
    }
  }

  private findNearestEnemy(maxRange = Infinity, exclude?: Set<number>): Enemy | null {
    let best: Enemy | null = null;
    let bestD = maxRange * maxRange;
    for (const e of this.enemies) {
      if (exclude?.has(e.id)) continue;
      const dx = e.x - this.player.x;
      const dy = e.y - this.player.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private findNearestFrom(x: number, y: number, maxRange: number, exclude: Set<number>): Enemy | null {
    let best: Enemy | null = null;
    let bestD = maxRange * maxRange;
    for (const e of this.enemies) {
      if (exclude.has(e.id)) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private damageEnemy(
    enemy: Enemy,
    amount: number,
    kx = 0,
    ky = 0,
    sourceWeapon?: WeaponId,
    opts?: {
      melee?: boolean;
      heavy?: boolean;
      hop?: number;
      wooden?: boolean;
      finisher?: boolean;
      contactAngle?: number;
    }
  ): void {
    const blowAng =
      opts?.contactAngle ??
      (Math.hypot(kx, ky) > 1
        ? Math.atan2(ky, kx)
        : Math.atan2(enemy.y - this.player.y, enemy.x - this.player.x));
    const rx = Math.cos(blowAng);
    const ry = Math.sin(blowAng);

    let finalDmg = Math.max(1, Math.round(amount));
    let dodgeCritHit = false;
    if (this.perfectDodgeCrit && (sourceWeapon || opts?.melee || opts?.wooden)) {
      this.perfectDodgeCrit = false;
      dodgeCritHit = true;
      finalDmg = Math.round(finalDmg * 2.2);
      this.spawnImpact('spark', enemy.x, enemy.y - enemy.hopZ, 0, 26, '#38bdf8', 0.24);
      this.spawnFloatText(enemy.x, enemy.y - enemy.radius - 28, '💥 閃避反擊爆擊！', '#38bdf8', 22, true);
    }

    if (enemy.eliteVariant === 'shield') {
      const fromFront = rx * enemy.facing < -0.25;
      if (fromFront && this.player.jumpZ <= 12) {
        finalDmg = Math.max(1, Math.round(finalDmg * 0.3));
        this.spawnFloatText(enemy.x, enemy.y - enemy.radius - 22, '🛡️ 格擋', '#cbd5e1', 15);
      } else {
        finalDmg = Math.round(finalDmg * 1.35);
        this.spawnFloatText(enemy.x, enemy.y - enemy.radius - 22, '💥 破防!', '#facc15', 18, true);
      }
    }

    const dmg = finalDmg;
    enemy.hp -= dmg;
    if (sourceWeapon) {
      this.weaponDamage[sourceWeapon] = (this.weaponDamage[sourceWeapon] ?? 0) + dmg;
    }
    enemy.hitFlash = opts?.finisher || dodgeCritHit ? 0.14 : opts?.heavy ? 0.12 : 0.09;
    enemy.squash = Math.min(
      0.42,
      Math.max(enemy.squash, opts?.finisher ? 0.34 : opts?.wooden ? 0.26 : opts?.melee ? 0.22 : 0.12)
    );
    const hopV = opts?.hop ?? (opts?.heavy || dodgeCritHit ? 180 : 0);
    if (hopV > 0) {
      enemy.hopVz = Math.max(enemy.hopVz, hopV * (enemy.isBoss ? 0.3 : 0.72));
    }

    // Boss Phase 2 Rage trigger (< 50% HP)
    if (enemy.isBoss && !enemy.phase2 && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5 && enemy.bossKind) {
      enemy.phase2 = true;
      enemy.speed *= 1.22;
      enemy.tauntText = BOSS_MAP[enemy.bossKind].phase2Line;
      enemy.tauntTimer = 3.6;
      enemy.hitFlash = 0.25;
      this.audio.play('bossWarn');
      this.spawnImpact('ring', enemy.x, enemy.y, 0, 130, '#ef4444', 0.45);
      this.spawnFloatText(enemy.x, enemy.y - enemy.radius - 38, `🔥 ${enemy.name} 進入二階段狂暴！`, '#ef4444', 24, true);
    }

    // Organic rhythmic backward recoil when the monster survives!
    if (enemy.hp > 0) {
      const kbScale = enemy.isBoss ? 0.18 : 0.55;
      enemy.knockX += kx * kbScale;
      enemy.knockY += ky * kbScale;
      enemy.recoilMax = opts?.finisher ? 0.42 : opts?.wooden || opts?.melee ? 0.34 : 0.22;
      enemy.recoilTimer = enemy.recoilMax;
      enemy.recoilDirX = rx;
      enemy.recoilDirY = ry;
      enemy.recoilDustTimer = 0;
      enemy.hitTilt = (rx >= 0 ? 1 : -1) * (opts?.finisher ? 0.46 : opts?.wooden || opts?.melee ? 0.32 : 0.16);
    }

    if (opts?.melee || opts?.heavy || opts?.wooden) {
      const cx = enemy.x - rx * enemy.radius * 0.45;
      const cy = enemy.y - enemy.hopZ - ry * enemy.radius * 0.45;

      if (opts?.wooden) {
        this.audio.play(opts.finisher ? 'woodFinisher' : 'woodHitSword');
        this.spawnImpact('flash', cx, cy, 0, opts.finisher ? 34 : 24, opts.finisher ? '#fef08a' : '#fff7ed', 0.095);
        this.spawnImpact(
          'cut',
          enemy.x,
          enemy.y - enemy.hopZ,
          blowAng + (opts.finisher ? 0.35 : -0.45),
          opts.finisher ? 48 : 32,
          opts.finisher ? '#f59e0b' : '#ffffff',
          0.19
        );
        this.spawnImpact(
          'spark',
          cx,
          cy,
          Math.random() * Math.PI,
          opts.finisher ? 22 : 15,
          opts.finisher ? '#f97316' : '#fef08a',
          0.18
        );
        this.spawnDirectionalParticles(enemy.x, enemy.y - enemy.hopZ, blowAng, 0.9, '#fef08a', opts.finisher ? 7 : 4, opts.finisher ? 260 : 195);
        this.spawnDirectionalParticles(enemy.x, enemy.y - enemy.hopZ, blowAng, 1.15, '#d97706', opts.finisher ? 4 : 3, 170);
        this.spawnDirectionalParticles(enemy.x, enemy.y + 14, blowAng + Math.PI, 1.1, 'rgba(226,232,240,0.9)', 3, 90);
      } else {
        this.audio.play('meleeHit');
        this.spawnImpact('cross', enemy.x, enemy.y - enemy.hopZ, blowAng, opts?.heavy ? 22 : 15, opts?.heavy ? '#fef08a' : '#ffffff', 0.16);
        this.spawnImpact('spark', enemy.x, enemy.y - enemy.hopZ, Math.random() * Math.PI, opts?.heavy ? 18 : 12, opts?.heavy ? '#f59e0b' : '#fb7185', 0.18);
      }
    } else {
      this.audio.play('hit');
    }

    const isCrit = Boolean(opts?.heavy || opts?.finisher || dodgeCritHit);
    this.spawnFloatText(
      enemy.x,
      enemy.y - enemy.radius - 6 - enemy.hopZ,
      isCrit ? `${dmg}!` : `${dmg}`,
      opts?.finisher ? '#fef08a' : isCrit ? '#f59e0b' : enemy.isBoss ? '#f97316' : this.stage.darkTheme ? '#fef08a' : '#0f172a',
      opts?.finisher ? 30 : isCrit ? 26 : enemy.isBoss ? 22 : 17,
      isCrit
    );
    this.spawnParticles(enemy.x, enemy.y - enemy.hopZ, enemy.color, opts?.heavy ? 6 : 3, opts?.heavy ? 185 : 110);

    if (enemy.hp <= 0) {
      this.killEnemy(enemy);
    }
  }

  private damageLunchCart(amount: number): void {
    const cart = this.campusEvent?.lunchCart;
    if (!cart) return;
    cart.hp -= amount;
    cart.hitFlash = 0.1;
    this.audio.play('woodHit');
    this.spawnParticles(cart.x, cart.y, '#facc15', 4, 130);
    if (cart.hp <= 0) {
      const cx = cart.x;
      const cy = cart.y;
      this.campusEvent = null;
      this.audio.play('deskBreak');
      this.addShake(8, 0.28);
      this.spawnParticles(cx, cy, '#f59e0b', 28, 250);
      this.spawnFloatText(cx, cy - 28, '🍱 營養午餐大爆發！', '#facc15', 25);
      for (let i = 0; i < 3; i++) {
        this.spawnPickup('heal', cx + randomRange(-36, 36), cy + randomRange(-30, 30), 35);
      }
      for (let i = 0; i < 5; i++) {
        this.spawnPickup('coin', cx + randomRange(-44, 44), cy + randomRange(-36, 36), Math.round(14 * this.stage.coinScale));
      }
      this.cartHasteTimer = Math.max(this.cartHasteTimer, 10);
      this.spawnFloatText(this.player.x, this.player.y - 46, '⚡ 吃飽喝足：冷卻 -25% (10s)', '#38bdf8', 21);
      this.emitHud();
    }
  }

  private buildWeaponDamageStats(): WeaponDamageEntry[] {
    const total = Object.values(this.weaponDamage).reduce((acc, v) => acc + (v ?? 0), 0);
    const secs = Math.max(1, this.elapsed);
    return this.weapons
      .map((w) => {
        const meta = WEAPON_MAP[w.id];
        const dmg = Math.round(this.weaponDamage[w.id] ?? 0);
        return {
          id: w.id,
          name: w.evolved ? meta.evolution.name : meta.name,
          icon: w.evolved ? meta.evolution.icon : meta.icon,
          evolved: w.evolved,
          level: w.evolved ? 6 : w.level,
          damage: dmg,
          dps: Math.round(dmg / secs),
          pct: total > 0 ? Math.round((dmg / total) * 100) : 0,
          color: w.evolved ? meta.evolution.color : meta.color,
        };
      })
      .sort((a, b) => b.damage - a.damage);
  }

  private finishRun(victory: boolean): void {
    if (this.phase === 'victory' || this.phase === 'gameover') return;
    this.phase = victory ? 'victory' : 'gameover';
    this.shakeTimer = 0;
    this.shakeAmp = 0;
    this.meleeSwingTimer = 0;
    this.meleeSwingKind = null;
    this.meleeHitFlash = 0;
    this.playerLungeX = 0;
    this.playerLungeY = 0;
    this.ultActiveTimer = 0;
    this.bookDrops = [];
    this.blackMarket = null;
    this.perfectDodgeCrit = false;
    this.audio.setFeverMode(false);
    this.audio.setBgmActive(false);

    if ((victory && this.runDamageTaken === 0) || (this.stage.isEndless && this.elapsed >= 480)) {
      this.tryUnlockAchievement('noHitClear');
    }

    let isNewEndlessRecord = false;
    if (this.stage.isEndless) {
      isNewEndlessRecord = this.meta.recordEndlessScore(this.elapsed, this.player.kills);
    }

    const modBonusMult = 1 + getChallengeCoinBonusPct(this.activeChallengeMods) / 100;
    const coinMult =
      this.meta.computeBonuses().coinMult *
      (this.characterId === 'tycoon' ? 1.4 : 1) *
      modBonusMult;
    const killBonus = Math.round(this.player.kills * 0.65 * this.stage.coinScale * coinMult);
    const timeBonus = Math.round(this.elapsed * 0.45 * this.stage.coinScale * coinMult);
    const bossBonus = Math.round(this.player.bossesKilled * 40 * this.stage.coinScale * coinMult);
    const clearBonus = victory && !this.stage.isEndless ? Math.round(this.stage.clearCoinBonus * coinMult) : 0;
    const totalEarned = this.player.runCoins + killBonus + timeBonus + bossBonus + clearBonus;

    const isFirstClear = this.meta.addRunReward(
      totalEarned,
      victory && !this.stage.isEndless ? this.stage.id : null,
      this.player.kills,
      this.player.bossesKilled
    );

    this.settlement = {
      victory,
      stageName: this.stage.name,
      coinsCollected: this.player.runCoins,
      killBonus,
      timeBonus,
      bossBonus,
      clearBonus,
      totalEarned,
      isFirstClear,
      weaponStats: this.buildWeaponDamageStats(),
      newAchievements: [...this.runNewAchievements],
      isEndless: this.stage.isEndless,
      isNewEndlessRecord,
    };

    this.audio.play(victory ? 'victory' : 'gameOver');
    this.emitHud();
  }

  private addFeverCharge(amount: number): void {
    this.comboCount++;
    this.comboTimer = 3.2;
    if (this.feverTimer > 0) return;
    this.feverCharge = Math.min(100, this.feverCharge + amount);
    if (this.feverCharge >= 100) {
      this.feverCharge = 0;
      this.feverTimer = this.feverMaxTime;
      this.runFeverCount++;
      this.audio.setFeverMode(true);
      this.audio.play('feverStart');
      this.addShake(8, 0.3);
      this.spawnFloatText(this.player.x, this.player.y - 44, '🔥 考前衝刺 FEVER！', '#facc15', 27);
      if (this.runFeverCount >= 3) {
        this.tryUnlockAchievement('feverManiac');
      }
    }
  }

  private openChest(): void {
    const rewards: ChestReward[] = [];
    // Prioritize evolving any Lv.5 weapon whose paired passive is owned!
    const evolvable = this.weapons.find(
      (w) => !w.evolved && w.level >= MAX_ITEM_LEVEL && this.getPassiveLevel(WEAPON_MAP[w.id].evolution.passiveId) > 0
    );
    if (evolvable) {
      const ev = WEAPON_MAP[evolvable.id].evolution;
      rewards.push({
        kind: 'evolve',
        id: evolvable.id,
        name: ev.name,
        icon: ev.icon,
        desc: ev.stats.desc,
        accent: ev.color,
        badge: '🔥 超級進化 LV.6',
      });
    } else {
      // Fill 2–3 random upgrades / coins
      const count = Math.random() < 0.35 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const upW = this.weapons.filter((w) => !w.evolved && w.level < MAX_ITEM_LEVEL);
        const upP = this.passives.filter((p) => p.level < MAX_ITEM_LEVEL);
        if (upW.length > 0 && (i === 0 || Math.random() < 0.55)) {
          const pick = upW[Math.floor(Math.random() * upW.length)];
          const meta = WEAPON_MAP[pick.id];
          rewards.push({
            kind: 'weapon',
            id: pick.id,
            name: meta.name,
            icon: meta.icon,
            desc: meta.levels[pick.level].desc,
            accent: meta.color,
            badge: `LV.${pick.level} → ${pick.level + 1}`,
          });
        } else if (upP.length > 0 && Math.random() < 0.65) {
          const pick = upP[Math.floor(Math.random() * upP.length)];
          const meta = PASSIVE_MAP[pick.id];
          rewards.push({
            kind: 'passive',
            id: pick.id,
            name: meta.name,
            icon: meta.icon,
            desc: meta.perLevelDesc,
            accent: meta.color,
            badge: `LV.${pick.level} → ${pick.level + 1}`,
          });
        } else {
          rewards.push({
            kind: 'coins',
            name: '神秘零用錢袋',
            icon: '🪙',
            desc: `獲得 +${Math.round(65 * this.stage.coinScale)} 文具幣`,
            accent: '#eab308',
            badge: 'BONUS',
          });
        }
      }
    }

    this.chestRewards = rewards;
    this.phase = 'chest';
    this.audio.setFeverMode(false);
    this.audio.setBgmActive(false);
    this.audio.play('chestOpen');
    this.emitHud();
  }

  private killEnemy(enemy: Enemy): void {
    const idx = this.enemies.indexOf(enemy);
    if (idx === -1) return;
    this.enemies.splice(idx, 1);

    this.player.kills++;
    this.ultCooldown = Math.max(0, this.ultCooldown - 0.15);
    this.addFeverCharge(enemy.isBoss ? 35 : 2.6);
    if (this.meta.getData().totalKills + this.player.kills >= 100) {
      this.tryUnlockAchievement('firstBlood');
    }
    this.spawnParticles(enemy.x, enemy.y, enemy.color, enemy.isBoss ? 32 : 8, enemy.isBoss ? 260 : 140);

    if (enemy.isBoss) {
      this.player.bossesKilled++;
      this.audio.play('bossDefeat');
      this.addShake(12, 0.55);

      for (let i = 0; i < 6; i++) {
        this.spawnPickup('xp', enemy.x + randomRange(-36, 36), enemy.y + randomRange(-36, 36), Math.round(enemy.xp / 6));
      }
      for (let i = 0; i < 4; i++) {
        this.spawnPickup('coin', enemy.x + randomRange(-40, 40), enemy.y + randomRange(-40, 40), Math.round(enemy.coins / 4));
      }
      this.spawnPickup('heal', enemy.x + 20, enemy.y, 45);
      if (Math.random() < 0.7) {
        this.spawnPickup('magnet', enemy.x - 24, enemy.y + 12, 1);
      }
      // Drop iron pencil-box treasure chest for mid-bosses (or all bosses in Endless!)
      if (!enemy.isStageBoss || this.stage.isEndless) {
        this.spawnPickup('chest', enemy.x, enemy.y, 1);
      }
      this.spawnFloatText(enemy.x, enemy.y - 36, enemy.isStageBoss ? '🎉 關主擊破！' : '🎁 掉落寶箱！', '#facc15', 26);

      if (enemy.isStageBoss && !this.stage.isEndless) {
        this.finishRun(true);
      } else {
        this.midBossTimer = this.stage.isEndless ? randomRange(62, 78) : randomRange(55, 88);
      }
    } else {
      this.audio.play('kill');
      this.spawnPickup('xp', enemy.x, enemy.y, enemy.xp);
      if (enemy.eliteVariant === 'splitter' && !enemy.isSplitChild) {
        for (let k = -1; k <= 1; k += 2) {
          this.enemies.push({
            id: this.nextEnemyId++,
            isBoss: false,
            isStageBoss: false,
            kind: 'runner',
            eliteVariant: 'splitter',
            isSplitChild: true,
            name: '粉筆灰分身',
            x: clamp(enemy.x + k * 20, 30, WORLD_W - 30),
            y: clamp(enemy.y + randomRange(-12, 12), 30, WORLD_H - 30),
            vx: 0,
            vy: 0,
            knockX: k * 140,
            knockY: 0,
            hp: Math.max(20, Math.round(enemy.maxHp * 0.36)),
            maxHp: Math.max(20, Math.round(enemy.maxHp * 0.36)),
            speed: enemy.speed * 1.32,
            damage: Math.max(6, Math.round(enemy.damage * 0.75)),
            xp: Math.round(enemy.xp * 0.6),
            coins: 2,
            radius: 11,
            color: '#e2e8f0',
            lineWidth: 2.2,
            facing: k,
            animPhase: 0,
            hitFlash: 0.12,
            slowTimer: 0,
            slowFactor: 1,
            attackTimer: 3,
            telegraphTimer: 0,
            telegraphAngle: 0,
            dashTimer: 0,
            dashVx: 0,
            dashVy: 0,
            eraserHitCooldown: 0,
            fuseTimer: 0,
            stunTimer: 0,
            hopZ: 0,
            hopVz: 160,
            squash: 0,
            hitTilt: 0,
            recoilTimer: 0,
            recoilMax: 0.34,
            recoilDirX: 0,
            recoilDirY: 0,
            recoilDustTimer: 0,
            tauntTimer: 0,
            tauntCooldown: 99,
          });
        }
        this.spawnFloatText(enemy.x, enemy.y - 20, '☁️ 分裂！', '#e2e8f0', 17);
      }
      if (enemy.eliteVariant && !enemy.isSplitChild) {
        for (let k = 0; k < 3; k++) {
          this.spawnPickup('coin', enemy.x + randomRange(-24, 24), enemy.y + randomRange(-20, 20), Math.round(8 * this.stage.coinScale));
        }
        this.spawnPickup(Math.random() < 0.5 && !this.hasMod('noRegen') ? 'heal' : 'magnet', enemy.x, enemy.y, 35);
      }
      const r = Math.random();
      if (r < 0.16) this.spawnPickup('coin', enemy.x + randomRange(-10, 10), enemy.y + randomRange(-10, 10), enemy.coins);
      else if (r < 0.184 && !this.hasMod('noRegen')) this.spawnPickup('heal', enemy.x, enemy.y, 30);
      else if (r < 0.194) this.spawnPickup('magnet', enemy.x, enemy.y, 1);
    }
  }

  private spawnPickup(kind: Pickup['kind'], x: number, y: number, value: number): void {
    if (kind === 'heal' && this.hasMod('noRegen')) return;
    if (this.pickups.length > 280 && (kind === 'xp' || kind === 'coin')) {
      const target = this.pickups.find((p) => p.kind === kind);
      if (target) {
        target.value += value;
        return;
      }
    }
    this.pickups.push({
      kind,
      x: clamp(x, 30, WORLD_W - 30),
      y: clamp(y, 30, WORLD_H - 30),
      value,
      magnetized: false,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private fireWeapon(slot: WeaponSlot): void {
    const s = this.getWeaponStats(slot);
    const dmg = s.damage * this.getDamageMult();
    const areaMult = this.getAreaMult();
    slot.flashTimer = 0.24;

    if (slot.id === 'woodensword') {
      const target = this.findNearestEnemy(340);
      const baseAngle = target
        ? Math.atan2(target.y - this.player.y, target.x - this.player.x)
        : this.player.lastMoveAngle;
      const step = this.swordCombo % 3;
      this.swordCombo++;
      const isFinisher = step === 2;
      const swingDir = step === 1 ? -1 : 1;
      const arc = isFinisher ? 2.35 : 1.78;
      const rad = s.radius * areaMult * (isFinisher ? 1.15 : 1);
      const swingDur = isFinisher ? 0.26 : 0.2;

      this.swordAimAngle = baseAngle;
      this.meleeSwingTimer = swingDur;
      this.meleeSwingAngle = baseAngle;
      this.meleeSwingKind = 'woodensword';
      this.meleeSwingDir = swingDir;
      this.playerLungeX = Math.cos(baseAngle) * (isFinisher ? 11 : 7);
      this.playerLungeY = Math.sin(baseAngle) * (isFinisher ? 11 : 7);
      this.audio.play('woodSwing');

      const dirs = s.count >= 2 ? [baseAngle, baseAngle + Math.PI * 0.85] : [baseAngle];
      let hitCount = 0;
      for (const dir of dirs) {
        this.slashEffects.push({
          x: this.player.x,
          y: this.player.y,
          angle: dir,
          arc,
          radius: rad,
          life: swingDur,
          maxLife: swingDur,
          evolved: slot.evolved,
          dir: swingDir,
          wooden: true,
          finisher: isFinisher,
        });
        for (const e of [...this.enemies]) {
          const dx = e.x - this.player.x;
          const dy = e.y - this.player.y;
          const d = Math.hypot(dx, dy);
          if (d <= rad + e.radius) {
            const ang = Math.atan2(dy, dx);
            if (Math.abs(normalizeAngle(ang - dir)) <= arc / 2 + 0.2) {
              hitCount++;
              const kb = isFinisher ? 480 : 320;
              this.damageEnemy(
                e,
                dmg * (isFinisher ? 1.55 : 1),
                Math.cos(ang) * kb,
                Math.sin(ang) * kb,
                'woodensword',
                {
                  melee: true,
                  heavy: isFinisher || slot.evolved,
                  wooden: true,
                  finisher: isFinisher,
                  hop: isFinisher ? 245 : 135,
                  contactAngle: ang,
                }
              );
            }
          }
        }
        const cart = this.campusEvent?.lunchCart;
        if (cart && Math.hypot(cart.x - this.player.x, cart.y - this.player.y) <= rad + cart.radius) {
          this.damageLunchCart(dmg * (isFinisher ? 1.4 : 1));
          hitCount++;
        }
        for (const dk of [...this.obstacles]) {
          if (!dk.solid) continue;
          const dcx = dk.x + dk.w / 2 - this.player.x;
          const dcy = dk.y + dk.h / 2 - this.player.y;
          if (Math.hypot(dcx, dcy) <= rad + Math.max(dk.w, dk.h) * 0.48) {
            const ang = Math.atan2(dcy, dcx);
            if (Math.abs(normalizeAngle(ang - dir)) <= arc / 2 + 0.25) {
              this.damageDesk(dk, dmg * (isFinisher ? 1.25 : 0.9));
              hitCount++;
            }
          }
        }
      }

      if (hitCount > 0) {
        this.meleeHitFlash = 0.13;
      }

      if (this.activeSynergies.includes('blades')) {
        this.bladeWaveCounter++;
        if (this.bladeWaveCounter % 3 === 0) {
          this.projectiles.push({
            kind: 'swordwave',
            sourceWeapon: 'woodensword',
            evolved: true,
            x: this.player.x + Math.cos(baseAngle) * 26,
            y: this.player.y + Math.sin(baseAngle) * 26,
            vx: Math.cos(baseAngle) * 580,
            vy: Math.sin(baseAngle) * 580,
            radius: 22,
            damage: 46 * this.getDamageMult(),
            pierce: 5,
            life: 0.72,
            maxLife: 0.72,
            angle: baseAngle,
            spin: 0,
            returning: false,
            bouncesLeft: 0,
            aoeRadius: 0,
            puddleDuration: 0,
            hitIds: new Set(),
          });
        }
      }

      if (isFinisher && (slot.level >= 4 || slot.evolved)) {
        this.waveEffects.push({
          sourceWeapon: 'woodensword',
          evolved: slot.evolved,
          x: this.player.x,
          y: this.player.y,
          angle: baseAngle,
          arc: 1.5,
          radius: 36,
          maxRadius: rad * 1.45,
          damage: dmg * (slot.evolved ? 1.2 : 0.78),
          life: 0.34,
          maxLife: 0.34,
          hitIds: new Set(),
        });
      }
    } else if (slot.id === 'pencil') {
      const target = this.findNearestEnemy(680);
      const baseAngle = target
        ? Math.atan2(target.y - this.player.y, target.x - this.player.x)
        : this.player.lastMoveAngle;
      for (let i = 0; i < s.count; i++) {
        const a = baseAngle + (i - (s.count - 1) / 2) * (slot.evolved ? 0.1 : 0.14);
        this.projectiles.push({
          kind: 'pencil',
          sourceWeapon: 'pencil',
          evolved: slot.evolved,
          x: this.player.x,
          y: this.player.y,
          vx: Math.cos(a) * s.speed,
          vy: Math.sin(a) * s.speed,
          radius: s.radius,
          damage: dmg,
          pierce: s.pierce,
          life: s.duration,
          maxLife: s.duration,
          angle: a,
          spin: 0,
          returning: false,
          bouncesLeft: 0,
          aoeRadius: 0,
          puddleDuration: 0,
          hitIds: new Set(),
        });
      }
      this.audio.play('shoot');
    } else if (slot.id === 'stapler') {
      const baseAngle = this.player.lastMoveAngle;
      for (let i = 0; i < s.count; i++) {
        const a = baseAngle + (i - (s.count - 1) / 2) * 0.11;
        this.projectiles.push({
          kind: 'staple',
          sourceWeapon: 'stapler',
          evolved: slot.evolved,
          x: this.player.x,
          y: this.player.y,
          vx: Math.cos(a) * s.speed,
          vy: Math.sin(a) * s.speed,
          radius: s.radius,
          damage: dmg,
          pierce: s.pierce,
          life: s.duration,
          maxLife: s.duration,
          angle: a,
          spin: 0,
          returning: false,
          bouncesLeft: 0,
          aoeRadius: 0,
          puddleDuration: 0,
          hitIds: new Set(),
        });
      }
      this.audio.play('staple');
    } else if (slot.id === 'scissors') {
      const baseAngle = this.player.lastMoveAngle;
      const dirs = s.count >= 2 ? [baseAngle, baseAngle + Math.PI] : [baseAngle];
      const arc = slot.evolved ? 2.3 : 1.45;
      const rad = s.radius * areaMult;
      this.slashFlip *= -1;
      this.meleeSwingTimer = 0.24;
      this.meleeSwingAngle = baseAngle;
      this.meleeSwingKind = 'scissors';
      this.audio.play('scissor');
      for (const dir of dirs) {
        this.slashEffects.push({
          x: this.player.x,
          y: this.player.y,
          angle: dir,
          arc,
          radius: rad,
          life: s.duration,
          maxLife: s.duration,
          evolved: slot.evolved,
          dir: this.slashFlip,
        });
        const list = [...this.enemies];
        for (const e of list) {
          const dx = e.x - this.player.x;
          const dy = e.y - this.player.y;
          const d = Math.hypot(dx, dy);
          if (d <= rad + e.radius) {
            const ang = Math.atan2(dy, dx);
            if (Math.abs(normalizeAngle(ang - dir)) <= arc / 2 + 0.18) {
              this.damageEnemy(
                e,
                dmg,
                Math.cos(ang) * (slot.evolved ? 400 : 300),
                Math.sin(ang) * (slot.evolved ? 400 : 300),
                'scissors',
                { melee: true, heavy: slot.evolved, hop: slot.evolved ? 210 : 145 }
              );
            }
          }
        }
        const cart = this.campusEvent?.lunchCart;
        if (cart && Math.hypot(cart.x - this.player.x, cart.y - this.player.y) <= rad + cart.radius) {
          this.damageLunchCart(dmg);
        }
        for (const dk of [...this.obstacles]) {
          if (!dk.solid) continue;
          const dcx = dk.x + dk.w / 2 - this.player.x;
          const dcy = dk.y + dk.h / 2 - this.player.y;
          if (Math.hypot(dcx, dcy) <= rad + Math.max(dk.w, dk.h) * 0.48) {
            const ang = Math.atan2(dcy, dcx);
            if (Math.abs(normalizeAngle(ang - dir)) <= arc / 2 + 0.25) {
              this.damageDesk(dk, dmg * 0.9);
            }
          }
        }
      }
      if (this.activeSynergies.includes('blades')) {
        this.bladeWaveCounter++;
        if (this.bladeWaveCounter % 3 === 0) {
          this.projectiles.push({
            kind: 'swordwave',
            sourceWeapon: 'scissors',
            evolved: true,
            x: this.player.x + Math.cos(baseAngle) * 26,
            y: this.player.y + Math.sin(baseAngle) * 26,
            vx: Math.cos(baseAngle) * 580,
            vy: Math.sin(baseAngle) * 580,
            radius: 22,
            damage: 46 * this.getDamageMult(),
            pierce: 5,
            life: 0.72,
            maxLife: 0.72,
            angle: baseAngle,
            spin: 0,
            returning: false,
            bouncesLeft: 0,
            aoeRadius: 0,
            puddleDuration: 0,
            hitIds: new Set(),
          });
        }
      }
    } else if (slot.id === 'compass') {
      const used = new Set<number>();
      for (let i = 0; i < s.count; i++) {
        const target = this.findNearestEnemy(680, used) ?? this.findNearestEnemy(680);
        if (target) used.add(target.id);
        const a = target
          ? Math.atan2(target.y - this.player.y, target.x - this.player.x)
          : this.player.lastMoveAngle + i * 0.5;
        this.projectiles.push({
          kind: 'compass',
          sourceWeapon: 'compass',
          evolved: slot.evolved,
          x: this.player.x,
          y: this.player.y,
          vx: Math.cos(a) * s.speed,
          vy: Math.sin(a) * s.speed,
          radius: s.radius,
          damage: dmg,
          pierce: 99,
          life: s.duration,
          maxLife: s.duration,
          angle: a,
          spin: 0,
          returning: false,
          bouncesLeft: s.pierce,
          aoeRadius: 0,
          puddleDuration: 0,
          hitIds: new Set(),
        });
      }
      this.audio.play('shoot');
    } else if (slot.id === 'tape') {
      this.audio.play('tape');
      const rad = s.radius * areaMult;
      for (let i = 0; i < s.count; i++) {
        const ang = randomRange(0, Math.PI * 2);
        const distOff = i === 0 ? 18 : randomRange(45, 95);
        this.tapeTraps.push({
          sourceWeapon: 'tape',
          evolved: slot.evolved,
          x: clamp(this.player.x + Math.cos(ang) * distOff, 60, WORLD_W - 60),
          y: clamp(this.player.y + Math.sin(ang) * distOff, 60, WORLD_H - 60),
          angle: randomRange(0, Math.PI),
          width: rad * 1.9,
          height: slot.evolved ? 30 : 24,
          radius: rad * 0.85,
          damage: dmg,
          life: s.duration,
          maxLife: s.duration,
          tickTimer: 0.1,
        });
      }
      while (this.tapeTraps.length > 20) this.tapeTraps.shift();
    } else if (slot.id === 'protractor') {
      const target = this.findNearestEnemy(680);
      const dir = target
        ? Math.atan2(target.y - this.player.y, target.x - this.player.x)
        : this.player.lastMoveAngle;
      const arcDeg = slot.evolved || slot.level === 5 ? 360 : slot.level === 4 ? 300 : slot.level === 3 ? 240 : 180;
      const rad = s.radius * areaMult;
      this.audio.play('wave');
      this.waveEffects.push({
        sourceWeapon: 'protractor',
        evolved: slot.evolved,
        x: this.player.x,
        y: this.player.y,
        angle: dir,
        arc: (arcDeg * Math.PI) / 180,
        radius: 16,
        maxRadius: rad,
        damage: dmg,
        life: s.duration,
        maxLife: s.duration,
        hitIds: new Set(),
      });
      if (slot.evolved) {
        this.waveEffects.push({
          sourceWeapon: 'protractor',
          evolved: true,
          x: this.player.x,
          y: this.player.y,
          angle: dir,
          arc: Math.PI * 2,
          radius: 10,
          maxRadius: rad * 0.68,
          damage: dmg * 0.72,
          life: s.duration * 0.78,
          maxLife: s.duration * 0.78,
          hitIds: new Set(),
        });
      }
    } else if (slot.id === 'ruler') {
      const target = this.findNearestEnemy(700);
      const baseAngle = target
        ? Math.atan2(target.y - this.player.y, target.x - this.player.x)
        : this.player.lastMoveAngle;
      for (let i = 0; i < s.count; i++) {
        const a = baseAngle + (i - (s.count - 1) / 2) * 0.42;
        this.projectiles.push({
          kind: 'ruler',
          sourceWeapon: 'ruler',
          evolved: slot.evolved,
          x: this.player.x,
          y: this.player.y,
          vx: Math.cos(a) * s.speed,
          vy: Math.sin(a) * s.speed,
          radius: s.radius * areaMult,
          damage: dmg,
          pierce: s.pierce,
          life: s.duration,
          maxLife: s.duration,
          angle: a,
          spin: slot.evolved ? 22 : 15,
          returning: false,
          bouncesLeft: 0,
          aoeRadius: 0,
          puddleDuration: 0,
          hitIds: new Set(),
        });
      }
      this.audio.play('boomerang');
    } else if (slot.id === 'lightning') {
      const visible = this.enemies.filter(
        (e) =>
          Math.abs(e.x - this.player.x) < this.worldViewW * 0.52 &&
          Math.abs(e.y - this.player.y) < this.worldViewH * 0.52
      );
      if (visible.length === 0) return;
      const rad = s.radius * areaMult;
      this.audio.play('lightning');
      for (let i = 0; i < s.count; i++) {
        const pickEnemy = visible[Math.floor(Math.random() * visible.length)];
        const tx = pickEnemy.x;
        const ty = pickEnemy.y;
        const points: Array<{ x: number; y: number }> = [];
        const steps = 6;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          points.push({
            x: tx + (k === 0 || k === steps ? 0 : randomRange(-24, 24)),
            y: ty - 280 * (1 - t),
          });
        }
        this.lightnings.push({ x: tx, y: ty, radius: rad, life: 0.34, maxLife: 0.34, points, evolved: slot.evolved });
        const hitIds = new Set<number>();
        for (const e of [...this.enemies]) {
          if (Math.hypot(e.x - tx, e.y - ty) <= rad + e.radius) {
            hitIds.add(e.id);
            this.damageEnemy(e, dmg, 0, 0, 'lightning');
          }
        }
        // Evolved lightning chains to 2 nearby enemies!
        if (slot.evolved) {
          let cx = tx;
          let cy = ty;
          for (let chain = 0; chain < 2; chain++) {
            const nxt = this.findNearestFrom(cx, cy, 210, hitIds);
            if (!nxt) break;
            hitIds.add(nxt.id);
            this.lightnings.push({
              x: nxt.x,
              y: nxt.y,
              radius: rad * 0.65,
              life: 0.28,
              maxLife: 0.28,
              points: [
                { x: cx, y: cy },
                { x: (cx + nxt.x) / 2 + randomRange(-18, 18), y: (cy + nxt.y) / 2 + randomRange(-18, 18) },
                { x: nxt.x, y: nxt.y },
              ],
              evolved: true,
            });
            this.damageEnemy(nxt, dmg * 0.72, 0, 0, 'lightning');
            cx = nxt.x;
            cy = nxt.y;
          }
        }
      }
    } else if (slot.id === 'inkbomb') {
      const rad = s.radius * areaMult;
      for (let i = 0; i < s.count; i++) {
        const target = this.enemies[Math.floor(Math.random() * Math.min(this.enemies.length, 16))];
        const tx = target
          ? clamp(target.x + randomRange(-50, 50), 40, WORLD_W - 40)
          : clamp(this.player.x + randomRange(-180, 180), 40, WORLD_W - 40);
        const ty = target
          ? clamp(target.y + randomRange(-50, 50), 40, WORLD_H - 40)
          : clamp(this.player.y + randomRange(-150, 150), 40, WORLD_H - 40);
        const flight = 0.52;
        this.projectiles.push({
          kind: 'inkbomb',
          sourceWeapon: 'inkbomb',
          evolved: slot.evolved,
          x: this.player.x,
          y: this.player.y,
          vx: (tx - this.player.x) / flight,
          vy: (ty - this.player.y) / flight,
          radius: 10,
          damage: dmg,
          pierce: 1,
          life: flight,
          maxLife: flight,
          angle: 0,
          spin: 9,
          returning: false,
          bouncesLeft: 0,
          aoeRadius: rad,
          puddleDuration: s.duration,
          hitIds: new Set(),
        });
      }
      this.audio.play('shoot');
    }
  }

  private rollLevelUpChoices(): UpgradeOption[] {
    const pool: UpgradeOption[] = [];

    for (const wid of ALL_WEAPON_IDS) {
      const existing = this.weapons.find((w) => w.id === wid);
      const meta = WEAPON_MAP[wid];
      const evoPassiveName = PASSIVE_MAP[meta.evolution.passiveId].name;
      if (!existing && this.weapons.length < this.getMaxWeapons()) {
        pool.push({
          category: 'weapon',
          id: wid,
          name: meta.name,
          icon: meta.icon,
          isNew: true,
          currentLevel: 0,
          nextLevel: 1,
          desc: `${meta.role}｜${meta.levels[0].desc}`,
          accent: meta.color,
        });
      } else if (existing && !existing.evolved && existing.level < MAX_ITEM_LEVEL) {
        pool.push({
          category: 'weapon',
          id: wid,
          name: meta.name,
          icon: meta.icon,
          isNew: false,
          currentLevel: existing.level,
          nextLevel: existing.level + 1,
          desc: meta.levels[existing.level].desc,
          accent: meta.color,
          evoHint:
            existing.level === MAX_ITEM_LEVEL - 1
              ? `✨ 搭配「${evoPassiveName}」可開寶箱進化：${meta.evolution.icon} ${meta.evolution.name}`
              : undefined,
        });
      }
    }

    for (const pid of ALL_PASSIVE_IDS) {
      const existing = this.passives.find((p) => p.id === pid);
      const meta = PASSIVE_MAP[pid];
      const matchingEvo = this.weapons.find(
        (w) => !w.evolved && WEAPON_MAP[w.id].evolution.passiveId === pid
      );
      const evoHint = matchingEvo
        ? `✨ 可進化：${WEAPON_MAP[matchingEvo.id].evolution.icon} ${WEAPON_MAP[matchingEvo.id].evolution.name}`
        : undefined;
      if (!existing) {
        pool.push({
          category: 'passive',
          id: pid,
          name: meta.name,
          icon: meta.icon,
          isNew: true,
          currentLevel: 0,
          nextLevel: 1,
          desc: meta.perLevelDesc,
          accent: meta.color,
          evoHint,
        });
      } else if (existing.level < MAX_ITEM_LEVEL) {
        pool.push({
          category: 'passive',
          id: pid,
          name: meta.name,
          icon: meta.icon,
          isNew: false,
          currentLevel: existing.level,
          nextLevel: existing.level + 1,
          desc: meta.perLevelDesc,
          accent: meta.color,
          evoHint,
        });
      }
    }

    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, this.characterId === 'nerd' ? 4 : 3);
  }

  private gainXp(amount: number): void {
    const nerdMult = this.characterId === 'nerd' ? 1.25 : 1;
    const bellMult = this.campusEvent?.kind === 'bellRush' ? 2 : 1;
    const scholarMult = this.activeSynergies.includes('scholar') ? 1.25 : 1;
    const gain = Math.max(
      1,
      Math.round(amount * this.meta.computeBonuses().xpMult * nerdMult * bellMult * scholarMult)
    );
    this.player.xp += gain;
    if (this.player.xp >= this.player.xpToNext) {
      this.player.xp -= this.player.xpToNext;
      this.player.level++;
      this.player.xpToNext = Math.round(45 + this.player.level * 24 + this.player.level * this.player.level * 3.0);
      const choices = this.rollLevelUpChoices();
      if (choices.length > 0) {
        this.levelUpChoices = choices;
        this.phase = 'levelup';
        this.audio.play('levelUp');
        this.emitHud();
      } else {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
        this.spawnFloatText(this.player.x, this.player.y - 34, 'MAX 回復 +35', '#22c55e', 21);
      }
    }
  }

  private hurtPlayer(rawAmount: number): void {
    if (this.player.invulnTimer > 0 || this.phase !== 'playing') return;
    const dmg = Math.max(1, Math.round(rawAmount - this.getArmorFlat()));
    this.player.hp = Math.max(0, this.player.hp - dmg);
    this.runDamageTaken += dmg;
    this.player.invulnTimer = 0.55;
    this.player.hurtFlash = 0.16;
    this.audio.play('hurt');
    this.addShake(7, 0.22);
    this.spawnFloatText(this.player.x, this.player.y - 28, `-${dmg}`, '#ef4444', 21);

    // Sleeper character unleashes wake-up shockwave when hit!
    if (this.characterId === 'sleeper') {
      this.spawnFloatText(this.player.x, this.player.y - 48, '💢 起床氣震波！', '#a855f7', 21);
      this.waveEffects.push({
        sourceWeapon: 'eraser',
        evolved: true,
        x: this.player.x,
        y: this.player.y,
        angle: 0,
        arc: Math.PI * 2,
        radius: 16,
        maxRadius: 165,
        damage: 38 * this.getDamageMult(),
        life: 0.36,
        maxLife: 0.36,
        hitIds: new Set(),
      });
    }

    if (this.player.hp <= 0) {
      this.finishRun(false);
    }
  }

  private triggerCampusEvent(): void {
    const pool: CampusEventKind[] = ['bellRush', 'popQuiz', 'lunchCart', 'cleaningSweep', 'blackout'];
    const choices = pool.filter((k) => k !== this.lastEventKind);
    const kind = choices[Math.floor(Math.random() * choices.length)];
    this.lastEventKind = kind;
    this.audio.play('schoolBell');

    if (kind === 'blackout') {
      this.campusEvent = {
        kind,
        title: '⚡ 教室突然跳電！',
        subtitle: '靠手電筒撐過 18 秒，復電送大量獎勵！',
        timeLeft: 18,
        maxTime: 18,
        bannerTimer: 6.0,
      };
    } else if (kind === 'bellRush') {
      this.campusEvent = {
        kind,
        title: '🔔 下課鐘響！暴走時間',
        subtitle: '15s 內全場經驗與金幣 2 倍，但小怪加速！',
        timeLeft: 15,
        maxTime: 15,
        bannerTimer: 6.0,
      };
    } else if (kind === 'popQuiz') {
      const q = QUIZ_BANK[Math.floor(Math.random() * QUIZ_BANK.length)];
      const labels: Array<'A' | 'B' | 'C'> = ['A', 'B', 'C'];
      const baseAngle = randomRange(0, Math.PI * 2);
      const circles = labels.map((label, idx) => {
        const ang = baseAngle + (idx * Math.PI * 2) / 3;
        return {
          label,
          text: q.opts[idx],
          x: clamp(this.player.x + Math.cos(ang) * 230, 160, WORLD_W - 160),
          y: clamp(this.player.y + Math.sin(ang) * 200, 160, WORLD_H - 160),
          radius: 72,
          correct: idx === q.correct,
          holdTimer: 0,
        };
      });
      this.campusEvent = {
        kind,
        title: '📝 突擊小考！快站進正確答案圈',
        subtitle: q.q,
        timeLeft: 14,
        maxTime: 14,
        bannerTimer: 8.0,
        quizQuestion: q.q,
        quizCircles: circles,
      };
    } else if (kind === 'lunchCart') {
      const side = Math.random() < 0.5 ? -1 : 1;
      const sx = clamp(this.player.x + side * (this.worldViewW * 0.42), 140, WORLD_W - 140);
      const sy = clamp(this.player.y + randomRange(-160, 160), 140, WORLD_H - 140);
      this.campusEvent = {
        kind,
        title: '🍱 營養午餐推車經過！',
        subtitle: '快打破餐車，搶雞腿與攻速 Buff！',
        timeLeft: 18,
        maxTime: 18,
        bannerTimer: 6.5,
        lunchCart: {
          x: sx,
          y: sy,
          vx: -side * 72,
          vy: randomRange(-18, 18),
          hp: Math.round(190 * this.stage.hpScale),
          maxHp: Math.round(190 * this.stage.hpScale),
          radius: 36,
          hitFlash: 0,
        },
      };
    } else {
      const y1 = clamp(this.player.y - 135, 160, WORLD_H - 160);
      const y2 = clamp(this.player.y + 135, 160, WORLD_H - 160);
      this.campusEvent = {
        kind,
        title: '🧹 大掃除時間！巨型掃把來襲',
        subtitle: '快用滑行穿過紅區或閃避橫掃浪潮！',
        timeLeft: 8.5,
        maxTime: 8.5,
        bannerTimer: 6.0,
        sweeps: [
          { x: this.camX - 180, y: y1, vx: 680, vy: 0, w: 120, h: 110, telegraph: 2.2, hitPlayer: false },
          { x: this.camX + this.worldViewW + 180, y: y2, vx: -680, vy: 0, w: 120, h: 110, telegraph: 2.2, hitPlayer: false },
        ],
      };
    }
    this.emitHud();
  }

  private update(dt: number): void {
    this.time += dt;
    if (this.achievementToast) {
      this.achievementToast.timer -= dt;
      if (this.achievementToast.timer <= 0) {
        this.achievementToast = null;
        this.emitHud();
      }
    }
    if (
      this.phase === 'menu' ||
      this.phase === 'shop' ||
      (this.phase === 'settings' && this.settingsReturnPhase === 'menu')
    ) {
      this.player.x = WORLD_W / 2 + Math.cos(this.time * 0.42) * 160;
      this.player.y = WORLD_H / 2 + Math.sin(this.time * 0.34) * 110;
      this.player.vx = -Math.sin(this.time * 0.42) * 72;
      this.player.vy = Math.cos(this.time * 0.34) * 40;
      this.player.facing = this.player.vx >= 0 ? 1 : -1;
      this.player.animPhase += dt * 7;
      this.centerCameraImmediate();
      return;
    }

    if (this.phase !== 'playing') return;

    if (this.bossIntro) {
      this.bossIntro.timer -= dt;
      if (this.bossIntro.timer <= 0) {
        this.bossIntro = null;
        this.emitHud();
      }
    }
    const simDt = this.bossIntro && this.bossIntro.timer > 1.8 ? dt * 0.3 : dt;
    dt = simDt;

    this.elapsed += dt;
    const curMin = Math.floor(this.elapsed / 60);
    if (curMin > this.lastEscalatedMinute) {
      this.lastEscalatedMinute = curMin;
      this.spawnFloatText(
        this.player.x,
        this.player.y - 54,
        `⚠️ 第 ${curMin} 分鐘：怪物數量＆血量提升！`,
        '#f97316',
        22
      );
      const burst = Math.min(10, 3 + curMin);
      for (let b = 0; b < burst; b++) this.spawnRegularEnemy();
    }
    this.playerLungeX *= Math.pow(0.0004, dt);
    this.playerLungeY *= Math.pow(0.0004, dt);
    if (Math.abs(this.playerLungeX) < 0.1) this.playerLungeX = 0;
    if (Math.abs(this.playerLungeY) < 0.1) this.playerLungeY = 0;
    if (this.meleeHitFlash > 0) this.meleeHitFlash = Math.max(0, this.meleeHitFlash - dt);
    if (this.meleeSwingTimer > 0) {
      this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt);
      if (this.meleeSwingTimer <= 0) this.meleeSwingKind = null;
    } else {
      const near = this.findNearestEnemy(360);
      this.swordAimAngle = near
        ? Math.atan2(near.y - this.player.y, near.x - this.player.x)
        : this.player.lastMoveAngle;
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer <= 0) this.shakeAmp = 0;
    }
    if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    if (this.player.hurtFlash > 0) this.player.hurtFlash = Math.max(0, this.player.hurtFlash - dt);
    if (this.coinHasteTimer > 0) this.coinHasteTimer = Math.max(0, this.coinHasteTimer - dt);
    if (this.speedBuffTimer > 0) this.speedBuffTimer = Math.max(0, this.speedBuffTimer - dt);
    if (this.cartHasteTimer > 0) this.cartHasteTimer = Math.max(0, this.cartHasteTimer - dt);
    if (this.perfectDodgeCd > 0) this.perfectDodgeCd = Math.max(0, this.perfectDodgeCd - dt);
    if (this.perfectDodgeSpeedTimer > 0) this.perfectDodgeSpeedTimer = Math.max(0, this.perfectDodgeSpeedTimer - dt);
    if (this.ultCooldown > 0) this.ultCooldown = Math.max(0, this.ultCooldown - dt);
    if (this.ultActiveTimer > 0) this.ultActiveTimer = Math.max(0, this.ultActiveTimer - dt);

    // Synergy passive periodic triggers
    if (this.activeSynergies.includes('geometry')) {
      this.synergyGeoTimer -= dt;
      if (this.synergyGeoTimer <= 0) {
        this.synergyGeoTimer = 14;
        this.audio.play('wave');
        this.waveEffects.push({
          sourceWeapon: 'protractor',
          evolved: true,
          x: this.player.x,
          y: this.player.y,
          angle: 0,
          arc: Math.PI * 2,
          radius: 18,
          maxRadius: 290,
          damage: 78 * this.getDamageMult(),
          life: 0.45,
          maxLife: 0.45,
          hitIds: new Set(),
        });
        for (const e of this.enemies) {
          if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 290) {
            e.slowTimer = Math.max(e.slowTimer, 2.2);
            e.slowFactor = Math.min(e.slowFactor, 0.5);
          }
        }
        this.spawnFloatText(this.player.x, this.player.y - 46, '📐 幾何陣展開！', '#0284c7', 22);
      }
    }
    if (this.activeSynergies.includes('scholar')) {
      this.synergyScholarTimer -= dt;
      if (this.synergyScholarTimer <= 0) {
        this.synergyScholarTimer = 15;
        this.audio.play('wave');
        for (const b of this.enemyBullets) {
          this.spawnParticles(b.x, b.y, '#e2e8f0', 2, 70);
        }
        this.enemyBullets = [];
        this.spawnImpact('ring', this.player.x, this.player.y, 0, 320, '#22c55e', 0.42);
        for (const e of [...this.enemies]) {
          if (
            Math.abs(e.x - this.player.x) <= this.worldViewW * 0.55 &&
            Math.abs(e.y - this.player.y) <= this.worldViewH * 0.55
          ) {
            this.damageEnemy(e, 68 * this.getDamageMult(), 0, 0);
          }
        }
        this.spawnFloatText(this.player.x, this.player.y - 46, '📚 全屏塗改衝擊波！', '#22c55e', 22);
      }
    }

    // Athlete ultimate collision charge
    if (this.characterId === 'athlete' && this.ultActiveTimer > 0) {
      if (Math.random() < 0.65) {
        this.dashGhosts.push({
          x: this.player.x,
          y: this.player.y,
          facing: this.player.facing,
          animPhase: this.player.animPhase,
          life: 0.24,
          maxLife: 0.24,
          color: '#0d9488',
        });
      }
      for (const e of [...this.enemies]) {
        if (e.eraserHitCooldown > 0) continue;
        if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= this.player.radius + e.radius + 18) {
          e.eraserHitCooldown = 0.35;
          const a = Math.atan2(e.y - this.player.y, e.x - this.player.x);
          this.damageEnemy(e, 145 * this.getDamageMult(), Math.cos(a) * 420, Math.sin(a) * 420, undefined, { heavy: true });
        }
      }
    }

    // Falling giant textbook ultimate fx (Nerd)
    for (let i = this.bookDrops.length - 1; i >= 0; i--) {
      const bd = this.bookDrops[i];
      if (!bd.impacted) {
        bd.delay -= dt;
        if (bd.delay <= 0) {
          bd.impacted = true;
          this.audio.play('bookshelf');
          this.spawnParticles(bd.x, bd.y, '#3b82f6', 18, 210);
          this.spawnImpact('ring', bd.x, bd.y, 0, bd.radius, '#2563eb', 0.32);
          for (const e of [...this.enemies]) {
            if (Math.hypot(e.x - bd.x, e.y - bd.y) <= bd.radius + e.radius) {
              this.damageEnemy(e, bd.damage, 0, 0, undefined, { heavy: true });
              if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, 2.2);
            }
          }
        }
      } else {
        bd.life -= dt;
        if (bd.life <= 0) this.bookDrops.splice(i, 1);
      }
    }

    // Check waxed floor under player
    this.playerOnWax = false;
    for (const ob of this.obstacles) {
      if (ob.kind !== 'waxfloor') continue;
      if (
        this.player.x >= ob.x &&
        this.player.x <= ob.x + ob.w &&
        this.player.y >= ob.y &&
        this.player.y <= ob.y + ob.h
      ) {
        this.playerOnWax = true;
        if (Math.hypot(this.player.vx, this.player.vy) > 40 && Math.random() < 0.35) {
          this.particles.push({
            x: this.player.x + randomRange(-8, 8),
            y: this.player.y + 14,
            vx: -this.player.vx * 0.2,
            vy: -this.player.vy * 0.2,
            size: 3,
            color: '#bae6fd',
            life: 0.24,
            maxLife: 0.24,
          });
        }
        break;
      }
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }
    if (this.feverTimer > 0) {
      this.feverTimer -= dt;
      this.feverGhostTimer -= dt;
      if (this.feverGhostTimer <= 0) {
        this.feverGhostTimer = 0.08;
        this.dashGhosts.push({
          x: this.player.x,
          y: this.player.y,
          facing: this.player.facing,
          animPhase: this.player.animPhase,
          life: 0.26,
          maxLife: 0.26,
          color: FEVER_COLORS[Math.floor(this.time * 12) % FEVER_COLORS.length],
        });
      }
      if (this.feverTimer <= 0) {
        this.feverTimer = 0;
        this.audio.setFeverMode(false);
      }
    }

    const regen = this.getRegenPerSec();
    if (regen > 0 && this.player.hp < this.player.maxHp) {
      this.regenCarry += regen * dt;
      if (this.regenCarry >= 1) {
        const whole = Math.floor(this.regenCarry);
        this.regenCarry -= whole;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + whole);
      }
    }

    // Input movement
    let ix = 0;
    let iy = 0;
    const kb = this.meta.getKeyBindings();
    const boundCodes = Object.values(kb);
    const isDirDown = (dir: 'left' | 'right' | 'up' | 'down', arrowFallback: string): boolean => {
      if (this.keys.has(kb[dir])) return true;
      return (
        kb[dir] === DEFAULT_KEY_BINDINGS[dir] &&
        !boundCodes.includes(arrowFallback) &&
        this.keys.has(arrowFallback)
      );
    };
    if (isDirDown('left', 'ArrowLeft')) ix -= 1;
    if (isDirDown('right', 'ArrowRight')) ix += 1;
    if (isDirDown('up', 'ArrowUp')) iy -= 1;
    if (isDirDown('down', 'ArrowDown')) iy += 1;

    if (this.joystick.active && (Math.abs(this.joystick.dx) > 0.05 || Math.abs(this.joystick.dy) > 0.05)) {
      ix = this.joystick.dx;
      iy = this.joystick.dy;
    } else {
      const len = Math.hypot(ix, iy);
      if (len > 0) {
        ix /= len;
        iy /= len;
      }
    }

    const spd = this.getMoveSpeed();
    if (this.player.dashCooldown > 0) {
      this.player.dashCooldown = Math.max(0, this.player.dashCooldown - dt);
      if (this.player.dashCooldown === 0 && this.dashWasOnCd) {
        this.dashWasOnCd = false;
        this.audio.play('dashReady');
      }
    }
    if (this.player.jumpCooldown > 0) {
      this.player.jumpCooldown = Math.max(0, this.player.jumpCooldown - dt);
    }
    if (Math.abs(this.player.jumpSquash) > 0.01) {
      this.player.jumpSquash *= Math.pow(0.0005, dt);
    } else {
      this.player.jumpSquash = 0;
    }
    if (this.player.jumpZ > 0 || this.player.jumpVz !== 0) {
      this.player.jumpVz -= 1320 * dt;
      this.player.jumpZ += this.player.jumpVz * dt;
      if (this.player.jumpVz > 120 && Math.random() < 0.35) {
        this.particles.push({
          x: this.player.x + randomRange(-8, 8),
          y: this.player.y + 12 - this.player.jumpZ * 0.4,
          vx: -this.player.vx * 0.15,
          vy: 50,
          size: 2.5 + Math.random() * 2,
          color: this.stage.darkTheme ? 'rgba(226,232,240,0.65)' : 'rgba(148,163,184,0.55)',
          life: 0.2,
          maxLife: 0.2,
        });
      }
      if (this.player.jumpZ <= 0) {
        this.player.jumpZ = 0;
        this.player.jumpVz = 0;
        this.player.jumpSquash = 0.44;
        this.audio.play('land');
        this.spawnImpact('ring', this.player.x, this.player.y + 18, 0, 44, 'rgba(255,255,255,0.8)', 0.24);
        this.spawnParticles(
          this.player.x,
          this.player.y + 18,
          this.stage.darkTheme ? '#cbd5e1' : '#94a3b8',
          10,
          145
        );
        // Gentle landing breeze recoils very close small enemies!
        for (const e of this.enemies) {
          if (e.isBoss) continue;
          const dx = e.x - this.player.x;
          const dy = e.y - this.player.y;
          const dist = Math.hypot(dx, dy) || 1;
          if (dist <= 76) {
            e.recoilMax = 0.3;
            e.recoilTimer = 0.3;
            e.recoilDirX = dx / dist;
            e.recoilDirY = dy / dist;
            e.hitTilt = (dx >= 0 ? 1 : -1) * 0.28;
          }
        }
      }
    }

    const airBoost = this.player.jumpZ > 0 ? 1.18 : 1;
    if (this.player.dashTimer > 0) {
      this.player.dashTimer = Math.max(0, this.player.dashTimer - dt);
      this.player.vx = this.player.dashVx;
      this.player.vy = this.player.dashVy;
      this.dashGhostTimer -= dt;
      if (this.dashGhostTimer <= 0) {
        this.dashGhostTimer = 0.04;
        this.dashGhosts.push({
          x: this.player.x,
          y: this.player.y,
          facing: this.player.facing,
          animPhase: this.player.animPhase,
          life: 0.22,
          maxLife: 0.22,
        });
      }
      // Push non-boss enemies gently aside while sliding through them
      for (const e of this.enemies) {
        if (e.isBoss) continue;
        const edx = e.x - this.player.x;
        const edy = e.y - this.player.y;
        const ed = Math.hypot(edx, edy);
        if (ed > 0.1 && ed < this.player.radius + e.radius + 14) {
          e.knockX += (edx / ed) * 180;
          e.knockY += (edy / ed) * 180;
        }
      }
    } else {
      this.player.vx = ix * spd * airBoost;
      this.player.vy = iy * spd * airBoost;
    }
    this.player.x = clamp(this.player.x + this.player.vx * dt, 24, WORLD_W - 24);
    this.player.y = clamp(this.player.y + this.player.vy * dt, 24, WORLD_H - 24);

    // Obstacle timers, Springpad launch, Trashcan kick bowling, & Dash Vaulting!
    if (this.vaultMsgCooldown > 0) this.vaultMsgCooldown -= dt;
    for (const ob of this.obstacles) {
      if (ob.hitFlash > 0) ob.hitFlash = Math.max(0, ob.hitFlash - dt);
      if (ob.cooldown > 0) ob.cooldown = Math.max(0, ob.cooldown - dt);
    }

    // Springpad launch for player
    for (const ob of this.obstacles) {
      if (ob.kind !== 'springpad' || ob.cooldown > 0) continue;
      if (this.resolveCircleDesk(this.player.x, this.player.y, this.player.radius + 4, ob).hit) {
        ob.cooldown = 1.4;
        const moving = Math.hypot(this.player.vx, this.player.vy) > 10;
        const ang = moving ? Math.atan2(this.player.vy, this.player.vx) : this.player.lastMoveAngle;
        this.player.dashVx = Math.cos(ang) * 580;
        this.player.dashVy = Math.sin(ang) * 580;
        this.player.dashTimer = 0.28;
        this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.38);
        this.audio.play('boing');
        this.spawnParticles(ob.x + ob.w / 2, ob.y + ob.h / 2, '#facc15', 14, 180);
        this.spawnFloatText(this.player.x, this.player.y - 34, '🦘 彈射起飛！', '#eab308', 21);
        break;
      }
    }

    this.vaultingDesk = false;
    if (this.player.dashTimer > 0) {
      for (const ob of [...this.obstacles]) {
        if (!ob.solid) continue;
        if (!this.resolveCircleDesk(this.player.x, this.player.y, this.player.radius + 4, ob).hit) continue;
        if (ob.kind === 'trashcan') {
          // Kick trashcan like a bowling ball!
          const idx = this.obstacles.indexOf(ob);
          if (idx !== -1) this.obstacles.splice(idx, 1);
          const ang = Math.atan2(this.player.dashVy, this.player.dashVx);
          this.flyingProps.push({
            x: ob.x + ob.w / 2,
            y: ob.y + ob.h / 2,
            vx: Math.cos(ang) * 650,
            vy: Math.sin(ang) * 650,
            radius: 22,
            life: 0.9,
            angle: 0,
            hitIds: new Set(),
          });
          this.audio.play('bowling');
          this.addShake(5, 0.16);
          this.spawnFloatText(ob.x + ob.w / 2, ob.y - 12, '🎳 踢飛垃圾桶！', '#38bdf8', 20);
        } else {
          this.vaultingDesk = true;
          if (this.vaultMsgCooldown <= 0) {
            this.vaultMsgCooldown = 0.65;
            this.runDeskVaults++;
            this.spawnFloatText(this.player.x, this.player.y - 34, '翻桌！', '#38bdf8', 19);
            if (this.runDeskVaults >= 12) {
              this.tryUnlockAchievement('deskParkour');
            }
          }
        }
      }
    } else if (this.player.jumpZ <= 14) {
      for (const ob of this.obstacles) {
        if (!ob.solid) continue;
        const res = this.resolveCircleDesk(this.player.x, this.player.y, this.player.radius, ob);
        if (res.hit) {
          this.player.x += res.nx * res.overlap;
          this.player.y += res.ny * res.overlap;
        }
      }
    }

    // Long-stage obstacle replenishment so map stays lively
    if (this.obstacles.length < 28) {
      this.deskRespawnTimer -= dt;
      if (this.deskRespawnTimer <= 0) {
        this.deskRespawnTimer = 24;
        const pos = this.getSpawnPositionAroundCamera();
        this.obstacles.push(
          createReplacementObstacle(
            this.stage.id,
            clamp(pos.x, 180, WORLD_W - 280),
            clamp(pos.y, 180, WORLD_H - 260),
            this.nextDeskId++
          )
        );
      }
    }

    // Delayed chain-reaction chalk dust explosions!
    for (let i = this.pendingBlasts.length - 1; i >= 0; i--) {
      const bl = this.pendingBlasts[i];
      bl.delay -= dt;
      if (bl.delay <= 0) {
        this.pendingBlasts.splice(i, 1);
        this.audio.play('bomb');
        this.addShake(11, 0.36);
        this.spawnParticles(bl.x, bl.y, '#ef4444', 28, 280);
        this.spawnParticles(bl.x, bl.y, '#fef08a', 14, 210);
        this.spawnFloatText(bl.x, bl.y - 24, '💥 粉塵大爆破！', '#ef4444', 24);
        for (const e of [...this.enemies]) {
          const dx = e.x - bl.x;
          const dy = e.y - bl.y;
          const dist = Math.hypot(dx, dy) || 1;
          if (dist <= bl.radius + e.radius) {
            this.damageEnemy(e, bl.damage, (dx / dist) * 340, (dy / dist) * 340);
          }
        }
        // Trigger chain reactions on nearby destructible obstacles!
        for (const ob of [...this.obstacles]) {
          if (!ob.solid) continue;
          if (this.resolveCircleDesk(bl.x, bl.y, bl.radius * 0.92, ob).hit) {
            this.damageDesk(ob, 120, true);
          }
        }
      }
    }

    // Watercooler icy slow zones (slows enemies, cancels bombers, heals player once)
    for (let i = this.waterZones.length - 1; i >= 0; i--) {
      const wz = this.waterZones[i];
      wz.life -= dt;
      if (!wz.healedPlayer && !this.hasMod('noRegen') && Math.hypot(this.player.x - wz.x, this.player.y - wz.y) < wz.radius) {
        wz.healedPlayer = true;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 18);
        this.audio.play('heal');
        this.spawnFloatText(this.player.x, this.player.y - 28, '💧 冰涼解渴 +18 HP', '#38bdf8', 20);
      }
      for (const e of this.enemies) {
        if (Math.hypot(e.x - wz.x, e.y - wz.y) < wz.radius) {
          e.slowTimer = Math.max(e.slowTimer, 0.35);
          e.slowFactor = Math.min(e.slowFactor, 0.35);
          if (e.kind === 'bomber' && e.fuseTimer > 0) {
            e.fuseTimer = 0;
          }
        }
      }
      if (wz.life <= 0) this.waterZones.splice(i, 1);
    }

    // Flying kicked trashcans bowling through enemies & barrels!
    for (let i = this.flyingProps.length - 1; i >= 0; i--) {
      const fp = this.flyingProps[i];
      fp.life -= dt;
      fp.x += fp.vx * dt;
      fp.y += fp.vy * dt;
      fp.angle += dt * 18;
      if (fp.x < 30 || fp.x > WORLD_W - 30 || fp.y < 30 || fp.y > WORLD_H - 30) {
        fp.life = 0;
      }
      for (const e of [...this.enemies]) {
        if (fp.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - fp.x, e.y - fp.y) < fp.radius + e.radius) {
          fp.hitIds.add(e.id);
          const spd = Math.hypot(fp.vx, fp.vy) || 1;
          this.audio.play('bowling');
          this.damageEnemy(e, 75 * this.getDamageMult(), (fp.vx / spd) * 340, (fp.vy / spd) * 340);
      if (fp.hitIds.size >= 3) {
        this.spawnFloatText(e.x, e.y - 26, '🎳 全倒！', '#facc15', 22);
        this.tryUnlockAchievement('bowlingPro');
      }
        }
      }
      for (const ob of [...this.obstacles]) {
        if (!ob.solid) continue;
        if (this.resolveCircleDesk(fp.x, fp.y, fp.radius, ob).hit) {
          this.damageDesk(ob, 120);
          fp.life = Math.min(fp.life, 0.05);
          break;
        }
      }
      if (fp.life <= 0) {
        this.spawnParticles(fp.x, fp.y, '#94a3b8', 12, 160);
        this.spawnPickup('coin', fp.x, fp.y, Math.round(12 * this.stage.coinScale));
        this.flyingProps.splice(i, 1);
      }
    }

    if (Math.hypot(this.player.vx, this.player.vy) > 10) {
      this.idleTimer = 0;
      if (this.player.dashTimer <= 0) {
        this.player.lastMoveAngle = Math.atan2(this.player.vy, this.player.vx);
      }
      if (Math.abs(this.player.vx) > 6) {
        this.player.facing = this.player.vx > 0 ? 1 : -1;
      }
    } else {
      this.idleTimer += dt;
    }
    this.player.animPhase += dt * (Math.hypot(this.player.vx, this.player.vy) > 10 ? 11 : 3);

    // Update lab hazard zones (fire & acid)
    for (let i = this.hazardZones.length - 1; i >= 0; i--) {
      const hz = this.hazardZones[i];
      hz.life -= dt;
      hz.tickTimer -= dt;
      if (hz.tickTimer <= 0) {
        hz.tickTimer = 0.42;
        if (hz.hurtsPlayer && this.player.jumpZ <= 18 && Math.hypot(this.player.x - hz.x, this.player.y - hz.y) <= hz.radius) {
          this.hurtPlayer(hz.damage);
        }
        for (const e of [...this.enemies]) {
          if (Math.hypot(e.x - hz.x, e.y - hz.y) <= hz.radius + e.radius * 0.6) {
            this.damageEnemy(e, hz.hurtsPlayer ? hz.damage * 0.35 : hz.damage, 0, 0);
            if (hz.kind === 'acid') {
              e.slowTimer = Math.max(e.slowTimer, 0.7);
              e.slowFactor = Math.min(e.slowFactor, 0.55);
            } else if (hz.kind === 'frost') {
              e.slowTimer = Math.max(e.slowTimer, 1.2);
              e.slowFactor = Math.min(e.slowFactor, 0.35);
              if (!e.isBoss) {
                e.frozenTimer = Math.max(e.frozenTimer ?? 0, 1.0);
              }
            }
          }
        }
      }
      if (hz.life <= 0) this.hazardZones.splice(i, 1);
    }

    // Update Campus Broadcast Events
    if (!this.campusEvent && (!this.finalBossSpawned || this.stage.isEndless)) {
      this.campusEventTimer -= dt;
      if (this.campusEventTimer <= 0) {
        this.campusEventTimer = randomRange(75, 92);
        this.triggerCampusEvent();
      }
    } else if (this.campusEvent) {
      const ev = this.campusEvent;
      ev.timeLeft -= dt;
      const hadBanner = ev.bannerTimer > 0;
      ev.bannerTimer = Math.max(0, ev.bannerTimer - dt);
      if (hadBanner && ev.bannerTimer <= 0) {
        this.emitHud();
      }

      if (ev.kind === 'popQuiz' && ev.quizCircles) {
        for (const c of ev.quizCircles) {
          const inside = Math.hypot(this.player.x - c.x, this.player.y - c.y) <= c.radius;
          if (inside) {
            c.holdTimer += dt;
            if (c.holdTimer >= 1.25) {
              if (c.correct) {
                this.audio.play('levelUp');
                this.gainXp(120);
                this.addFeverCharge(40);
                this.spawnFloatText(this.player.x, this.player.y - 46, '💯 答對了！+120 XP', '#22c55e', 25);
                for (const e of [...this.enemies]) {
                  if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 280) {
                    const ang = Math.atan2(e.y - this.player.y, e.x - this.player.x);
                    this.damageEnemy(e, 90 * this.getDamageMult(), Math.cos(ang) * 320, Math.sin(ang) * 320);
                  }
                }
                this.tryUnlockAchievement('quizAce');
              } else {
                this.audio.play('hurt');
                this.spawnFloatText(this.player.x, this.player.y - 46, '❌ 答錯罰寫！小怪來襲', '#ef4444', 22);
                for (let k = 0; k < 4; k++) this.spawnRegularEnemy('runner');
              }
              this.campusEvent = null;
              this.emitHud();
              break;
            }
          } else {
            c.holdTimer = Math.max(0, c.holdTimer - dt * 0.8);
          }
        }
      }

      if (this.campusEvent?.kind === 'lunchCart' && this.campusEvent.lunchCart) {
        const cart = this.campusEvent.lunchCart;
        if (cart.hitFlash > 0) cart.hitFlash = Math.max(0, cart.hitFlash - dt);
        cart.x = clamp(cart.x + cart.vx * dt, 90, WORLD_W - 90);
        cart.y = clamp(cart.y + cart.vy * dt, 90, WORLD_H - 90);
        if (cart.x <= 95 || cart.x >= WORLD_W - 95) cart.vx = -cart.vx;
      }

      if (this.campusEvent?.kind === 'cleaningSweep' && this.campusEvent.sweeps) {
        for (const sw of this.campusEvent.sweeps) {
          if (sw.telegraph > 0) {
            sw.telegraph -= dt;
          } else {
            sw.x += sw.vx * dt;
            // Wipe enemy bullets & blast enemies in broom path
            for (let bi = this.enemyBullets.length - 1; bi >= 0; bi--) {
              const b = this.enemyBullets[bi];
              if (Math.abs(b.x - sw.x) < sw.w * 0.6 && Math.abs(b.y - sw.y) < sw.h * 0.6) {
                this.enemyBullets.splice(bi, 1);
              }
            }
            for (const e of [...this.enemies]) {
              if (Math.abs(e.x - sw.x) < sw.w * 0.6 + e.radius && Math.abs(e.y - sw.y) < sw.h * 0.6 + e.radius) {
                this.damageEnemy(e, 240 * dt, sw.vx * 0.6, 0);
              }
            }
            if (!sw.hitPlayer && this.player.jumpZ <= 18 && Math.abs(this.player.x - sw.x) < sw.w * 0.5 && Math.abs(this.player.y - sw.y) < sw.h * 0.5) {
              sw.hitPlayer = true;
              this.hurtPlayer(20);
            }
          }
        }
      }

      if (this.campusEvent && this.campusEvent.timeLeft <= 0) {
        if (this.campusEvent.kind === 'blackout') {
          this.audio.play('levelUp');
          this.spawnFloatText(this.player.x, this.player.y - 44, '💡 電力恢復！全班歡呼！', '#facc15', 24);
          for (let k = 0; k < 8; k++) {
            this.spawnPickup('xp', this.player.x + randomRange(-90, 90), this.player.y + randomRange(-70, 70), 30);
          }
          for (let k = 0; k < 6; k++) {
            this.spawnPickup('coin', this.player.x + randomRange(-90, 90), this.player.y + randomRange(-70, 70), Math.round(12 * this.stage.coinScale));
          }
        }
        this.campusEvent = null;
        this.emitHud();
      }
    }

    // Update Black Market Cart
    if (!this.blackMarket) {
      this.blackMarketTimer -= dt;
      if (this.blackMarketTimer <= 0) {
        this.blackMarketTimer = randomRange(72, 92);
        const ang = randomRange(0, Math.PI * 2);
        const mx = clamp(this.player.x + Math.cos(ang) * 260, 180, WORLD_W - 180);
        const my = clamp(this.player.y + Math.sin(ang) * 240, 180, WORLD_H - 180);
        this.blackMarket = {
          x: mx,
          y: my,
          timeLeft: 22,
          maxTime: 22,
          offers: [
            {
              id: 'heal',
              icon: this.hasMod('noRegen') ? '⚡' : '🍗',
              name: this.hasMod('noRegen') ? '能量加速' : '大雞腿',
              cost: 35,
              offsetX: -74,
              offsetY: 44,
              bought: false,
            },
            {
              id: 'upgrade',
              icon: '📘',
              name: '武器+1',
              cost: 55,
              offsetX: 0,
              offsetY: 56,
              bought: false,
            },
            {
              id: 'shield',
              icon: '🛡️',
              name: '無敵10s',
              cost: 50,
              offsetX: 74,
              offsetY: 44,
              bought: false,
            },
          ],
        };
        this.audio.play('vending');
        this.spawnFloatText(mx, my - 38, '🕶️ 黑市同學推車出現！', '#c084fc', 22);
        this.emitHud();
      }
    } else {
      this.blackMarket.timeLeft -= dt;
      for (const offer of this.blackMarket.offers) {
        if (offer.bought) continue;
        const ox = this.blackMarket.x + offer.offsetX;
        const oy = this.blackMarket.y + offer.offsetY;
        if (
          Math.hypot(this.player.x - ox, this.player.y - oy) <= 42 &&
          this.player.runCoins >= offer.cost
        ) {
          this.player.runCoins -= offer.cost;
          offer.bought = true;
          this.audio.play('buy');
          if (offer.id === 'heal') {
            if (this.hasMod('noRegen')) {
              this.speedBuffTimer = Math.max(this.speedBuffTimer, 10);
              this.spawnFloatText(this.player.x, this.player.y - 36, '⚡ 黑市蠻牛加速 10s！', '#facc15', 22);
            } else {
              const heal = Math.round(this.player.maxHp * 0.55);
              this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
              this.spawnFloatText(this.player.x, this.player.y - 36, `🍗 大雞腿 +${heal} HP！`, '#22c55e', 22);
            }
          } else if (offer.id === 'upgrade') {
            const upgradable = this.weapons.filter((w) => !w.evolved && w.level < MAX_ITEM_LEVEL);
            if (upgradable.length > 0) {
              const pick = upgradable[Math.floor(Math.random() * upgradable.length)];
              this.addOrUpgradeWeapon(pick.id);
              this.spawnFloatText(this.player.x, this.player.y - 36, `📘 ${WEAPON_MAP[pick.id].name} 升級！`, '#38bdf8', 22);
            } else {
              this.gainXp(150);
              this.spawnFloatText(this.player.x, this.player.y - 36, '📘 秘笈經驗 +150 XP！', '#38bdf8', 22);
            }
          } else {
            this.player.invulnTimer = Math.max(this.player.invulnTimer, 10);
            this.spawnFloatText(this.player.x, this.player.y - 36, '🛡️ 黑市金鐘罩 10s！', '#a855f7', 22);
          }
          this.emitHud();
        }
      }
      if (this.blackMarket.timeLeft <= 0) {
        this.blackMarket = null;
        this.emitHud();
      }
    }

    // Update Campus Pet
    if (this.pet.id !== 'none') {
      this.pet.animPhase += dt * 9;
      this.pet.actionTimer -= dt;
      if (this.pet.id === 'dog') {
        const target = this.enemies
          .filter((e) => Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 260)
          .sort((a, b) => a.hp - b.hp)[0];
        const tx = target ? target.x : this.player.x - this.player.facing * 42;
        const ty = target ? target.y : this.player.y + 18;
        const pdx = tx - this.pet.x;
        const pdy = ty - this.pet.y;
        const pd = Math.hypot(pdx, pdy) || 1;
        if (pd > 12) {
          const pspd = target ? 310 : 250;
          this.pet.x += (pdx / pd) * Math.min(pd, pspd * dt);
          this.pet.y += (pdy / pd) * Math.min(pd, pspd * dt);
          this.pet.facing = pdx >= 0 ? 1 : -1;
        }
        if (target && pd <= target.radius + 26 && this.pet.actionTimer <= 0) {
          this.pet.actionTimer = 1.35;
          this.damageEnemy(target, 36 * this.getDamageMult(), (pdx / pd) * 180, (pdy / pd) * 180);
          this.spawnFloatText(target.x, target.y - 18, '🦴 咬!', '#f59e0b', 16);
        }
      } else if (this.pet.id === 'paperplane') {
        const nearPk = this.pickups
          .filter(
            (pk) =>
              (pk.kind === 'xp' || pk.kind === 'coin') &&
              !pk.magnetized &&
              Math.hypot(pk.x - this.player.x, pk.y - this.player.y) <= 360
          )
          .sort(
            (a, b) =>
              Math.hypot(a.x - this.pet.x, a.y - this.pet.y) -
              Math.hypot(b.x - this.pet.x, b.y - this.pet.y)
          )[0];
        const tx = nearPk ? nearPk.x : this.player.x + Math.cos(this.time * 2.2) * 115;
        const ty = nearPk ? nearPk.y : this.player.y + Math.sin(this.time * 2.2) * 90;
        const pdx = tx - this.pet.x;
        const pdy = ty - this.pet.y;
        const pd = Math.hypot(pdx, pdy) || 1;
        this.pet.x += (pdx / pd) * Math.min(pd, 380 * dt);
        this.pet.y += (pdy / pd) * Math.min(pd, 380 * dt);
        this.pet.facing = pdx >= 0 ? 1 : -1;
        if (nearPk && pd < 34 && this.pet.actionTimer <= 0) {
          nearPk.magnetized = true;
          this.pet.actionTimer = 0.25;
        }
      } else if (this.pet.id === 'eraserfairy') {
        const tx = this.player.x - this.player.facing * 28;
        const ty = this.player.y - 24 + Math.sin(this.time * 5) * 6;
        this.pet.x += (tx - this.pet.x) * Math.min(1, dt * 8);
        this.pet.y += (ty - this.pet.y) * Math.min(1, dt * 8);
        this.pet.facing = this.player.facing;
        if (this.pet.actionTimer <= 0) {
          let cleared = false;
          for (let bi = this.enemyBullets.length - 1; bi >= 0; bi--) {
            const b = this.enemyBullets[bi];
            if (Math.hypot(b.x - this.pet.x, b.y - this.pet.y) <= 145) {
              this.spawnParticles(b.x, b.y, '#f8fafc', 3, 90);
              this.enemyBullets.splice(bi, 1);
              cleared = true;
            }
          }
          for (const e of this.enemies) {
            if (!e.isBoss && Math.hypot(e.x - this.pet.x, e.y - this.pet.y) <= 92) {
              const ang = Math.atan2(e.y - this.pet.y, e.x - this.pet.x);
              e.knockX += Math.cos(ang) * 260;
              e.knockY += Math.sin(ang) * 260;
              cleared = true;
            }
          }
          if (cleared) {
            this.pet.actionTimer = 3.0;
            this.spawnImpact('ring', this.pet.x, this.pet.y, 0, 145, '#f8fafc', 0.28);
          }
        }
      }
    }

    // Spawn Mutant Elites periodically
    this.eliteSpawnTimer -= dt;
    if (this.eliteSpawnTimer <= 0) {
      this.eliteSpawnTimer = randomRange(30, 42);
      this.spawnEliteEnemy();
    }

    // Smooth camera follow
    const targetCamX =
      this.worldViewW >= WORLD_W
        ? (WORLD_W - this.worldViewW) / 2
        : clamp(this.player.x - this.worldViewW / 2, 0, WORLD_W - this.worldViewW);
    const targetCamY =
      this.worldViewH >= WORLD_H
        ? (WORLD_H - this.worldViewH) / 2
        : clamp(this.player.y - this.worldViewH / 2, 0, WORLD_H - this.worldViewH);
    const follow = Math.min(1, dt * 8.5);
    this.camX += (targetCamX - this.camX) * follow;
    this.camY += (targetCamY - this.camY) * follow;

    // Weapon cooldown ticks
    for (const w of this.weapons) {
      if (w.flashTimer > 0) w.flashTimer = Math.max(0, w.flashTimer - dt);
      const s = this.getWeaponStats(w);
      const bladeCd =
        (w.id === 'woodensword' || w.id === 'scissors') && this.activeSynergies.includes('blades')
          ? 0.8
          : 1;
      w.maxCooldown = s.cooldown * this.getCooldownMult() * bladeCd;

      if (w.id === 'eraser') {
        const orbitR = s.radius * this.getAreaMult();
        if (w.evolved) {
          w.activeTimer = 999;
          w.maxActive = 999;
          w.cooldownTimer = 0;
          w.orbitAngle += s.speed * dt;
          for (let i = 0; i < s.count; i++) {
            const a = w.orbitAngle + (i * Math.PI * 2) / s.count;
            const ex = this.player.x + Math.cos(a) * orbitR;
            const ey = this.player.y + Math.sin(a) * orbitR;
            for (const e of [...this.enemies]) {
              if (e.eraserHitCooldown > 0) continue;
              if (Math.hypot(e.x - ex, e.y - ey) < e.radius + 18) {
                e.eraserHitCooldown = 0.24;
                e.slowTimer = Math.max(e.slowTimer, 0.7);
                e.slowFactor = Math.min(e.slowFactor, 0.6);
                const ang = Math.atan2(e.y - this.player.y, e.x - this.player.x);
                this.damageEnemy(e, s.damage * this.getDamageMult(), Math.cos(ang) * 280, Math.sin(ang) * 280, 'eraser', { melee: true, hop: 110 });
              }
            }
          }
          continue;
        }
        w.maxActive = s.duration;
        if (w.activeTimer > 0) {
          w.activeTimer -= dt;
          w.orbitAngle += s.speed * dt;
          for (let i = 0; i < s.count; i++) {
            const a = w.orbitAngle + (i * Math.PI * 2) / s.count;
            const ex = this.player.x + Math.cos(a) * orbitR;
            const ey = this.player.y + Math.sin(a) * orbitR;
            const list = [...this.enemies];
            for (const e of list) {
              if (e.eraserHitCooldown > 0) continue;
              if (Math.hypot(e.x - ex, e.y - ey) < e.radius + 16) {
                e.eraserHitCooldown = 0.28;
                const ang = Math.atan2(e.y - this.player.y, e.x - this.player.x);
                this.damageEnemy(e, s.damage * this.getDamageMult(), Math.cos(ang) * 240, Math.sin(ang) * 240, 'eraser', { melee: true, hop: 110 });
              }
            }
          }
          if (w.activeTimer <= 0) {
            w.activeTimer = 0;
            w.cooldownTimer = w.maxCooldown;
          }
        } else {
          w.cooldownTimer -= dt;
          if (w.cooldownTimer <= 0) {
            w.activeTimer = w.maxActive;
            w.cooldownTimer = 0;
            w.flashTimer = 0.25;
            this.audio.play('eraser');
          }
        }
      } else {
        w.cooldownTimer -= dt;
        if (w.cooldownTimer <= 0) {
          this.fireWeapon(w);
          w.cooldownTimer = w.maxCooldown;
        }
      }
    }

    // Regular enemy spawning (scales strongly every minute; faster during Bell Rush!)
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const mins = this.elapsed / 60;
      const progress = Math.min(1, this.elapsed / this.stage.durationSec);
      const isBell = this.campusEvent?.kind === 'bellRush';
      const baseBatch = Math.min(11, 1 + Math.floor(mins * 1.15) + (progress > 0.5 ? 1 : 0));
      const batch =
        this.finalBossSpawned && !this.stage.isEndless
          ? 2
          : baseBatch + (isBell ? 2 : 0);
      for (let i = 0; i < batch; i++) this.spawnRegularEnemy();
      this.spawnTimer =
        this.finalBossSpawned && !this.stage.isEndless
          ? 1.5
          : Math.max(
              0.16,
              (1.22 - mins * 0.12 - this.stage.difficulty * 0.05) *
                (isBell ? 0.65 : 1) *
                (this.hasMod('doubleSwarm') ? 0.67 : 1)
            );
    }

    // Stage Final Boss & Irregular Mid-Boss Spawner (Endless loops bosses forever!)
    const hasAnyBoss = this.enemies.some((e) => e.isBoss);
    if (this.bossWarningTimer > 0) {
      this.bossWarningTimer -= dt;
      if (this.bossWarningTimer <= 0) {
        this.bossWarningTimer = 0;
        this.spawnBoss(this.pendingBossKind, this.pendingIsStageBoss);
      }
    } else if (!this.stage.isEndless && !this.finalBossSpawned && this.elapsed >= this.stage.durationSec) {
      this.finalBossSpawned = true;
      this.pendingBossKind = this.stage.finalBoss;
      this.pendingIsStageBoss = true;
      this.bossWarningTimer = 3.2;
      this.audio.play('bossWarn');
      this.emitHud();
    } else if (!hasAnyBoss && (!this.finalBossSpawned || this.stage.isEndless) && (this.stage.isEndless || this.elapsed < this.stage.durationSec - 40)) {
      this.midBossTimer -= dt;
      if (this.midBossTimer <= 0) {
        const pool = this.stage.midBossPool;
        this.pendingBossKind = pool[Math.floor(Math.random() * pool.length)];
        this.pendingIsStageBoss = false;
        this.bossWarningTimer = 3.0;
        this.audio.play('bossWarn');
        this.emitHud();
      }
    }

    // Update enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.eraserHitCooldown > 0) e.eraserHitCooldown = Math.max(0, e.eraserHitCooldown - dt);
      if (e.slowTimer > 0) {
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.slowTimer <= 0) e.slowFactor = 1;
      }

      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;
      const bellSpeedMult = !e.isBoss && this.campusEvent?.kind === 'bellRush' ? 1.22 : 1;
      const moveMult = (e.isBoss ? Math.max(0.75, e.slowFactor) : e.slowFactor) * bellSpeedMult;

      if (e.isBoss) {
        if (e.frozenTimer && e.frozenTimer > 0) {
          e.frozenTimer = Math.max(0, e.frozenTimer - dt);
          continue;
        }
        if (e.tauntTimer > 0) {
          e.tauntTimer = Math.max(0, e.tauntTimer - dt);
        } else {
          e.tauntCooldown -= dt;
          if (e.tauntCooldown <= 0 && e.bossKind) {
            const list = BOSS_MAP[e.bossKind].taunts;
            e.tauntText = list[Math.floor(Math.random() * list.length)];
            e.tauntTimer = 2.6;
            e.tauntCooldown = randomRange(6.5, 9.5);
          }
        }
        if (e.stunTimer > 0) {
          e.stunTimer = Math.max(0, e.stunTimer - dt);
          e.x += e.knockX * dt;
          e.y += e.knockY * dt;
        } else if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (
            e.telegraphTimer <= 0 &&
            (e.bossKind === 'bully' ||
              e.bossKind === 'homeroom' ||
              e.bossKind === 'auntie' ||
              e.bossKind === 'principal')
          ) {
            const dashSpd = e.phase2 ? 640 : 540;
            e.dashTimer = 0.54;
            e.dashVx = Math.cos(e.telegraphAngle) * dashSpd;
            e.dashVy = Math.sin(e.telegraphAngle) * dashSpd;
            this.audio.play('bossDash');
            if (e.phase2) {
              for (let k = 0; k < 8; k++) {
                const a = (k * Math.PI * 2) / 8;
                this.enemyBullets.push({
                  x: e.x,
                  y: e.y,
                  vx: Math.cos(a) * 230,
                  vy: Math.sin(a) * 230,
                  radius: 7,
                  damage: 14,
                  life: 2.8,
                  color: e.color,
                });
              }
            }
          }
        } else if (e.dashTimer > 0) {
          e.dashTimer -= dt;
          e.x += e.dashVx * dt;
          e.y += e.dashVy * dt;
          // Boss crashing into any solid obstacle smashes it & gets stunned!
          for (const dk of [...this.obstacles]) {
            if (!dk.solid) continue;
            if (this.resolveCircleDesk(e.x, e.y, e.radius, dk).hit) {
              const isShelf = dk.kind === 'bookshelf';
              this.destroyDesk(dk, true);
              e.dashTimer = 0;
              e.stunTimer = isShelf ? 2.0 : 1.6;
              this.runBossDeskCrashes++;
              if (this.runBossDeskCrashes >= 2) {
                this.tryUnlockAchievement('bossBonk');
              }
              this.damageEnemy(e, Math.round(e.maxHp * (isShelf ? 0.06 : 0.05)), 0, 0);
              this.spawnFloatText(e.x, e.y - e.radius - 28, isShelf ? '💫 撞櫃暈眩！' : '💫 撞桌暈眩！', '#facc15', 22);
              break;
            }
          }
        } else {
          e.vx = nx * e.speed * moveMult;
          e.vy = ny * e.speed * moveMult;
          e.x += (e.vx + e.knockX) * dt;
          e.y += (e.vy + e.knockY) * dt;
          e.attackTimer -= dt;
          if (e.attackTimer <= 0) {
            const bMeta = BOSS_MAP[e.bossKind!];
            e.attackTimer = e.phase2 ? bMeta.attackInterval * 0.75 : bMeta.attackInterval;
            if (e.phase2) {
              const aimP2 = Math.atan2(dy, dx);
              if (e.bossKind === 'homeroom' || e.bossKind === 'science') {
                for (let dIdx = 0; dIdx < 4; dIdx++) {
                  const da = Math.PI / 4 + (dIdx * Math.PI) / 2;
                  for (const spd of [190, 260, 330]) {
                    this.enemyBullets.push({
                      x: e.x,
                      y: e.y,
                      vx: Math.cos(da) * spd,
                      vy: Math.sin(da) * spd,
                      radius: 8,
                      damage: 15,
                      life: 2.8,
                      color: '#ef4444',
                    });
                  }
                }
              } else if (e.bossKind === 'instructor') {
                for (const off of [-0.28, 0.28]) {
                  this.beams.push({
                    x: e.x,
                    y: e.y,
                    angle: aimP2 + off,
                    length: 620,
                    width: 24,
                    telegraph: 0.85,
                    fireTimer: 0.35,
                    damage: 20,
                    hitPlayer: false,
                  });
                }
              } else if (e.bossKind === 'dean') {
                for (let k = 0; k < 4; k++) {
                  const sa = (k * Math.PI) / 2;
                  this.spawnRegularEnemy('runner', {
                    x: clamp(this.player.x + Math.cos(sa) * 260, 40, WORLD_W - 40),
                    y: clamp(this.player.y + Math.sin(sa) * 260, 40, WORLD_H - 40),
                  });
                }
              } else if (e.bossKind === 'principal') {
                for (let k = 0; k < 18; k++) {
                  const a = (k * Math.PI * 2) / 18 + this.time * 0.8;
                  this.enemyBullets.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(a) * 265,
                    vy: Math.sin(a) * 265,
                    radius: 8,
                    damage: 17,
                    life: 3.1,
                    color: '#facc15',
                  });
                }
                this.spawnImpact('ring', e.x, e.y, 0, 220, '#facc15', 0.42);
              } else if (e.bossKind === 'monitor' || e.bossKind === 'auntie') {
                for (let k = 0; k < 8; k++) {
                  const a = (k * Math.PI * 2) / 8 + this.time * 0.5;
                  this.enemyBullets.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(a) * 250,
                    vy: Math.sin(a) * 250,
                    radius: 7,
                    damage: 15,
                    life: 2.8,
                    color: e.color,
                  });
                }
              }
            }
            if (e.bossKind === 'bully') {
              e.telegraphTimer = 0.85;
              e.telegraphAngle = Math.atan2(dy, dx);
            } else if (e.bossKind === 'monitor') {
              this.audio.play('bossShoot');
              const count = e.isStageBoss ? 14 : 10;
              for (let k = 0; k < count; k++) {
                const a = (k * Math.PI * 2) / count + this.time * 0.6;
                this.enemyBullets.push({
                  x: e.x,
                  y: e.y,
                  vx: Math.cos(a) * 215,
                  vy: Math.sin(a) * 215,
                  radius: 7,
                  damage: 14,
                  life: 3.2,
                  color: '#a855f7',
                });
              }
            } else if (e.bossKind === 'homeroom') {
              const aim = Math.atan2(dy, dx);
              if (Math.random() < 0.5) {
                e.telegraphTimer = 0.82;
                e.telegraphAngle = aim;
              } else {
                this.audio.play('bossShoot');
                for (let k = -2; k <= 2; k++) {
                  const a = aim + k * 0.22;
                  this.enemyBullets.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(a) * 260,
                    vy: Math.sin(a) * 260,
                    radius: 7,
                    damage: 15,
                    life: 2.8,
                    color: '#dc2626',
                  });
                }
              }
            } else if (e.bossKind === 'dean') {
              this.audio.play('bossShoot');
              const count = e.isStageBoss ? 16 : 12;
              for (let k = 0; k < count; k++) {
                const a = (k * Math.PI * 2) / count + this.time * 0.4;
                this.enemyBullets.push({
                  x: e.x,
                  y: e.y,
                  vx: Math.cos(a) * 210,
                  vy: Math.sin(a) * 210,
                  radius: 8,
                  damage: 15,
                  life: 3.2,
                  color: '#ea580c',
                });
              }
              for (let k = 0; k < 2; k++) {
                this.spawnRegularEnemy('runner', {
                  x: clamp(e.x + randomRange(-50, 50), 40, WORLD_W - 40),
                  y: clamp(e.y + randomRange(-50, 50), 40, WORLD_H - 40),
                });
              }
            } else if (e.bossKind === 'instructor') {
              // Telegraphed sweeping whistle/inspection laser beam
              this.beams.push({
                x: e.x,
                y: e.y,
                angle: Math.atan2(dy, dx),
                length: 620,
                width: 28,
                telegraph: 0.9,
                fireTimer: 0.35,
                damage: 22,
                hitPlayer: false,
              });
              for (let k = 0; k < 2; k++) {
                this.spawnRegularEnemy('runner', {
                  x: clamp(e.x + randomRange(-50, 50), 40, WORLD_W - 40),
                  y: clamp(e.y + randomRange(-50, 50), 40, WORLD_H - 40),
                });
              }
            } else if (e.bossKind === 'auntie') {
              const aim = Math.atan2(dy, dx);
              if (Math.random() < 0.5) {
                e.telegraphTimer = 0.8;
                e.telegraphAngle = aim;
              } else {
                this.audio.play('bossShoot');
                for (let k = -3; k <= 3; k++) {
                  const a = aim + k * 0.2;
                  this.enemyBullets.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(a) * 245,
                    vy: Math.sin(a) * 245,
                    radius: 8,
                    damage: 16,
                    life: 2.9,
                    color: '#be185d',
                  });
                }
              }
            } else if (e.bossKind === 'science') {
              const aim = Math.atan2(dy, dx);
              this.beams.push({
                x: e.x,
                y: e.y,
                angle: aim,
                length: 620,
                width: 28,
                telegraph: 0.9,
                fireTimer: 0.35,
                damage: 22,
                hitPlayer: false,
              });
              for (let k = 0; k < 2; k++) {
                this.hazardZones.push({
                  kind: 'acid',
                  x: clamp(this.player.x + randomRange(-150, 150), 90, WORLD_W - 90),
                  y: clamp(this.player.y + randomRange(-130, 130), 90, WORLD_H - 90),
                  radius: 88,
                  damage: 14,
                  life: 4.5,
                  maxLife: 4.5,
                  tickTimer: 0.65,
                  hurtsPlayer: true,
                });
              }
            } else if (e.bossKind === 'principal') {
              const aim = Math.atan2(dy, dx);
              const roll = Math.random();
              if (roll < 0.25) {
                e.telegraphTimer = 0.8;
                e.telegraphAngle = aim;
              } else if (roll < 0.5) {
                this.audio.play('bossShoot');
                const count = 14;
                for (let k = 0; k < count; k++) {
                  const a = (k * Math.PI * 2) / count + this.time * 0.5;
                  this.enemyBullets.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(a) * 230,
                    vy: Math.sin(a) * 230,
                    radius: 8,
                    damage: 16,
                    life: 3.2,
                    color: '#eab308',
                  });
                }
              } else if (roll < 0.75) {
                this.beams.push({
                  x: e.x,
                  y: e.y,
                  angle: aim,
                  length: 650,
                  width: 30,
                  telegraph: 0.88,
                  fireTimer: 0.35,
                  damage: 24,
                  hitPlayer: false,
                });
              } else {
                for (let k = 0; k < 3; k++) {
                  this.spawnRegularEnemy(k === 0 ? 'bomber' : 'runner', {
                    x: clamp(e.x + randomRange(-55, 55), 40, WORLD_W - 40),
                    y: clamp(e.y + randomRange(-55, 55), 40, WORLD_H - 40),
                  });
                }
              }
            }
          }
        }
      } else {
        if (e.frozenTimer && e.frozenTimer > 0) {
          e.frozenTimer = Math.max(0, e.frozenTimer - dt);
          e.vx = 0;
          e.vy = 0;
          continue;
        }
        if (e.stunTimer > 0) {
          e.stunTimer = Math.max(0, e.stunTimer - dt);
          e.vx = 0;
          e.vy = 0;
          e.x += e.knockX * dt;
          e.y += e.knockY * dt;
        } else if (e.confusedTimer && e.confusedTimer > 0) {
          e.confusedTimer = Math.max(0, e.confusedTimer - dt);
          const victim = this.enemies.find((o) => o.id !== e.id && Math.hypot(o.x - e.x, o.y - e.y) < 340);
          if (victim) {
            const vdx = victim.x - e.x;
            const vdy = victim.y - e.y;
            const vd = Math.hypot(vdx, vdy) || 1;
            e.vx = (vdx / vd) * e.speed * 1.3;
            e.vy = (vdy / vd) * e.speed * 1.3;
            e.x += e.vx * dt;
            e.y += e.vy * dt;
            if (vd < e.radius + victim.radius + 6 && e.eraserHitCooldown <= 0) {
              e.eraserHitCooldown = 0.45;
              this.damageEnemy(victim, 32 * this.getDamageMult(), (vdx / vd) * 240, (vdy / vd) * 240);
            }
          }
        } else {
        let onWax = false;
        for (const ob of this.obstacles) {
          if (ob.kind === 'waxfloor' && e.x >= ob.x && e.x <= ob.x + ob.w && e.y >= ob.y && e.y <= ob.y + ob.h) {
            onWax = true;
            break;
          }
        }
        const waxMult = onWax ? 1.55 : 1;
        if (e.kind === 'shooter' && d < 280) {
          e.vx = -nx * e.speed * 0.2 * moveMult * waxMult;
          e.vy = -ny * e.speed * 0.2 * moveMult * waxMult;
        } else {
          e.vx = nx * e.speed * moveMult * waxMult;
          e.vy = ny * e.speed * moveMult * waxMult;
        }
        e.x += (e.vx + e.knockX) * dt;
        e.y += (e.vy + e.knockY) * dt;
        if (onWax && e.eraserHitCooldown <= 0) {
          for (const other of this.enemies) {
            if (other.id === e.id || other.isBoss) continue;
            const ox = e.x - other.x;
            const oy = e.y - other.y;
            const od = Math.hypot(ox, oy);
            if (od > 0.1 && od < e.radius + other.radius + 2) {
              e.eraserHitCooldown = 0.45;
              this.damageEnemy(e, 28 * this.getDamageMult(), (ox / od) * 220, (oy / od) * 220);
              this.damageEnemy(other, 28 * this.getDamageMult(), -(ox / od) * 220, -(oy / od) * 220);
              this.spawnFloatText(e.x, e.y - 20, '💫 打滑互撞！', '#38bdf8', 15);
              break;
            }
          }
        }

        // Springpad bounces regular enemies away!
        for (const ob of this.obstacles) {
          if (ob.kind !== 'springpad' || ob.cooldown > 0) continue;
          if (this.resolveCircleDesk(e.x, e.y, e.radius, ob).hit) {
            ob.cooldown = 0.6;
            const bAng = Math.atan2(e.y - this.player.y, e.x - this.player.x);
            this.audio.play('boing');
            this.damageEnemy(e, 20, Math.cos(bAng) * 420, Math.sin(bAng) * 420);
            this.spawnFloatText(e.x, e.y - 20, '彈飛！', '#facc15', 16);
            break;
          }
        }

        if (e.kind === 'shooter' && d < 460) {
          e.attackTimer -= dt;
          if (e.attackTimer <= 0) {
            e.attackTimer = randomRange(2.4, 3.6);
            this.enemyBullets.push({
              x: e.x,
              y: e.y,
              vx: nx * 215,
              vy: ny * 215,
              radius: 6,
              damage: Math.max(8, Math.round(e.damage * 0.9)),
              life: 2.6,
              color: '#dc2626',
            });
          }
        } else if (e.kind === 'bomber' && d < 78) {
          e.fuseTimer += dt;
          if (e.fuseTimer >= 0.45) {
            this.audio.play('bomb');
            this.spawnParticles(e.x, e.y, '#fb923c', 16, 180);
            if (Math.hypot(this.player.x - e.x, this.player.y - e.y) < 88) {
              this.hurtPlayer(e.damage + 6);
            }
            this.enemies.splice(i, 1);
            continue;
          }
        }
        }
      }

      e.knockX *= Math.pow(0.02, dt);
      e.knockY *= Math.pow(0.02, dt);
      if (e.recoilTimer > 0) {
        e.recoilTimer = Math.max(0, e.recoilTimer - dt);
        const p = 1 - e.recoilTimer / Math.max(0.01, e.recoilMax);
        const ease = Math.pow(1 - p, 1.55);
        const cadence = 0.72 + 0.28 * Math.abs(Math.sin(p * Math.PI * 2));
        const rSpeed = (e.isBoss ? 52 : 250) * ease * cadence;
        e.x += e.recoilDirX * rSpeed * dt;
        e.y += e.recoilDirY * rSpeed * dt;
        // Reverse-step stumble leg rhythm while recoiling backward!
        e.animPhase -= dt * 16;
        if (p < 0.65) {
          e.recoilDustTimer -= dt;
          if (e.recoilDustTimer <= 0) {
            e.recoilDustTimer = 0.09;
            this.particles.push({
              x: e.x + randomRange(-6, 6),
              y: e.y + 16,
              vx: e.recoilDirX * 26,
              vy: -14,
              size: 2.5 + Math.random() * 2,
              color: this.stage.darkTheme ? 'rgba(226,232,240,0.6)' : 'rgba(148,163,184,0.55)',
              life: 0.22,
              maxLife: 0.22,
            });
          }
        }
      } else {
        e.animPhase += dt * ((e.speed * moveMult) / 14);
      }
      if (e.hopZ > 0 || e.hopVz !== 0) {
        e.hopVz -= 980 * dt;
        e.hopZ += e.hopVz * dt;
        if (e.hopZ <= 0) {
          e.hopZ = 0;
          e.hopVz = 0;
        }
      }
      if (e.squash > 0) e.squash = Math.max(0, e.squash - dt * 2.8);
      e.hitTilt *= Math.pow(0.004, dt);
      if (Math.abs(e.hitTilt) < 0.01) e.hitTilt = 0;
      // Smooth slide around solid obstacles
      for (const dk of this.obstacles) {
        if (!dk.solid) continue;
        const res = this.resolveCircleDesk(e.x, e.y, e.radius, dk);
        if (res.hit) {
          e.x += res.nx * res.overlap;
          e.y += res.ny * res.overlap;
        }
      }
      e.x = clamp(e.x, 24, WORLD_W - 24);
      e.y = clamp(e.y, 24, WORLD_H - 24);
      e.facing = dx >= 0 ? 1 : -1;

      if (i > 0 && !e.isBoss) {
        const other = this.enemies[i - 1];
        const sx = e.x - other.x;
        const sy = e.y - other.y;
        const sd = Math.hypot(sx, sy);
        const minD = e.radius + other.radius;
        if (sd > 0.1 && sd < minD) {
          const push = (minD - sd) * 0.45;
          e.x += (sx / sd) * push;
          e.y += (sy / sd) * push;
        }
      }

      if (this.player.jumpZ <= 18 && d < e.radius + this.player.radius - 2) {
        this.hurtPlayer(e.damage);
      }
    }

    // Update Boss Beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const bm = this.beams[i];
      if (bm.telegraph > 0) {
        bm.telegraph -= dt;
        if (bm.telegraph <= 0) {
          this.audio.play('laser');
          this.addShake(6, 0.25);
        }
      } else {
        bm.fireTimer -= dt;
        if (!bm.hitPlayer) {
          const px = this.player.x - bm.x;
          const py = this.player.y - bm.y;
          const ca = Math.cos(-bm.angle);
          const sa = Math.sin(-bm.angle);
          const lx = px * ca - py * sa;
          const ly = px * sa + py * ca;
          if (lx >= 0 && lx <= bm.length && Math.abs(ly) <= bm.width / 2 + this.player.radius) {
            bm.hitPlayer = true;
            this.hurtPlayer(bm.damage);
          }
        }
        if (bm.fireTimer <= 0) {
          this.beams.splice(i, 1);
        }
      }
    }

    // Update Slash FX, Impacts & Expanding Waves
    for (let i = this.slashEffects.length - 1; i >= 0; i--) {
      this.slashEffects[i].life -= dt;
      if (this.slashEffects[i].life <= 0) this.slashEffects.splice(i, 1);
    }
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      this.impacts[i].life -= dt;
      if (this.impacts[i].life <= 0) this.impacts.splice(i, 1);
    }

    for (let i = this.waveEffects.length - 1; i >= 0; i--) {
      const wv = this.waveEffects[i];
      wv.life -= dt;
      const t = 1 - Math.max(0, wv.life / wv.maxLife);
      wv.radius = 16 + (wv.maxRadius - 16) * t;
      const list = [...this.enemies];
      for (const e of list) {
        if (wv.hitIds.has(e.id)) continue;
        const dx = e.x - wv.x;
        const dy = e.y - wv.y;
        const d = Math.hypot(dx, dy);
        if (d <= wv.radius + e.radius && d >= Math.max(0, wv.radius - 32)) {
          const ang = Math.atan2(dy, dx);
          if (wv.arc >= Math.PI * 1.99 || Math.abs(normalizeAngle(ang - wv.angle)) <= wv.arc / 2) {
            wv.hitIds.add(e.id);
            this.damageEnemy(e, wv.damage, Math.cos(ang) * 140, Math.sin(ang) * 140, wv.sourceWeapon);
          }
        }
      }
      if (wv.life <= 0) this.waveEffects.splice(i, 1);
    }

    // Update player projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;

      if (p.kind === 'ruler') {
        p.angle += p.spin * dt;
        if (!p.returning && p.life < p.maxLife * 0.52) {
          p.returning = true;
          p.hitIds.clear();
        }
        if (p.returning) {
          const dx = this.player.x - p.x;
          const dy = this.player.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          p.vx = (dx / d) * 580;
          p.vy = (dy / d) * 580;
          if (d < 24) {
            this.projectiles.splice(i, 1);
            continue;
          }
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else if (p.kind === 'inkbomb') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        if (p.life <= 0) {
          this.audio.play('bomb');
          this.spawnParticles(p.x, p.y, this.stage.darkTheme ? '#c4b5fd' : '#0f172a', 18, 210);
          this.inkPuddles.push({
            sourceWeapon: p.sourceWeapon,
            x: p.x,
            y: p.y,
            radius: p.aoeRadius,
            damage: p.damage * (p.evolved ? 0.48 : 0.34),
            life: p.puddleDuration,
            maxLife: p.puddleDuration,
            tickTimer: 0.15,
            pullForce: p.evolved ? 155 : 0,
          });
          while (this.inkPuddles.length > 14) this.inkPuddles.shift();
          const hitList = [...this.enemies];
          for (const e of hitList) {
            if (Math.hypot(e.x - p.x, e.y - p.y) <= p.aoeRadius + e.radius) {
              this.damageEnemy(e, p.damage, 0, 0, p.sourceWeapon);
            }
          }
          for (const dk of [...this.obstacles]) {
            if (dk.solid && this.resolveCircleDesk(p.x, p.y, p.aoeRadius, dk).hit) {
              this.damageDesk(dk, p.damage * 0.85);
            }
          }
          this.projectiles.splice(i, 1);
          continue;
        }
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.kind !== 'inkbomb') {
        // Solid obstacle collision for player projectiles
        let hitDeskRemoved = false;
        for (const dk of [...this.obstacles]) {
          if (!dk.solid) continue;
          const res = this.resolveCircleDesk(p.x, p.y, p.radius, dk);
          if (!res.hit) continue;
          if (p.kind === 'pencil' || p.kind === 'staple') {
            this.damageDesk(dk, p.damage * 0.7);
            this.projectiles.splice(i, 1);
            hitDeskRemoved = true;
            break;
          } else if (p.kind === 'compass') {
            p.x += res.nx * res.overlap;
            p.y += res.ny * res.overlap;
            if (Math.abs(res.nx) > Math.abs(res.ny)) p.vx = -p.vx;
            else p.vy = -p.vy;
            p.angle = Math.atan2(p.vy, p.vx);
            this.damageDesk(dk, p.damage * 0.6);
            this.audio.play('ricochet');
            p.bouncesLeft--;
            if (p.bouncesLeft < 0) {
              this.projectiles.splice(i, 1);
              hitDeskRemoved = true;
              break;
            }
          } else if (p.kind === 'ruler') {
            const dKey = -dk.id;
            if (!p.hitIds.has(dKey)) {
              p.hitIds.add(dKey);
              this.damageDesk(dk, p.damage * 0.55);
            }
          }
        }
        if (hitDeskRemoved) continue;

        // Check lunchCart hit!
        const cart = this.campusEvent?.lunchCart;
        if (cart && !p.hitIds.has(-99999) && Math.hypot(cart.x - p.x, cart.y - p.y) <= p.radius + cart.radius) {
          p.hitIds.add(-99999);
          this.damageLunchCart(p.damage);
          if (p.kind !== 'ruler') {
            p.pierce--;
            if (p.pierce <= 0) {
              this.projectiles.splice(i, 1);
              continue;
            }
          }
        }

        const hitList = [...this.enemies];
        let removed = false;
        for (const e of hitList) {
          if (p.hitIds.has(e.id)) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= p.radius + e.radius) {
            p.hitIds.add(e.id);
            const len = Math.hypot(p.vx, p.vy) || 1;
            this.damageEnemy(e, p.damage, (p.vx / len) * 130, (p.vy / len) * 130, p.sourceWeapon);

            if (p.kind === 'staple') {
              e.slowTimer = Math.max(e.slowTimer, 0.65);
              e.slowFactor = Math.min(e.slowFactor, 0.55);
            }

            if (p.kind === 'compass') {
              if (p.bouncesLeft > 0) {
                p.bouncesLeft--;
                const next = this.findNearestFrom(p.x, p.y, 340, p.hitIds);
                if (next) {
                  const spd = Math.hypot(p.vx, p.vy);
                  const ang = Math.atan2(next.y - p.y, next.x - p.x);
                  p.vx = Math.cos(ang) * spd;
                  p.vy = Math.sin(ang) * spd;
                  p.angle = ang;
                  this.audio.play('ricochet');
                  break;
                }
              }
              this.projectiles.splice(i, 1);
              removed = true;
              break;
            }

            p.pierce--;
            if (p.pierce <= 0) {
              this.projectiles.splice(i, 1);
              removed = true;
              break;
            }
          }
        }
        if (removed) continue;
      }
    }

    // Update tape traps & ink puddles
    for (let i = this.tapeTraps.length - 1; i >= 0; i--) {
      const tr = this.tapeTraps[i];
      tr.life -= dt;
      tr.tickTimer -= dt;
      if (tr.tickTimer <= 0) {
        tr.tickTimer = 0.45;
        const list = [...this.enemies];
        for (const e of list) {
          if (Math.hypot(e.x - tr.x, e.y - tr.y) <= tr.radius + e.radius * 0.6) {
            e.slowTimer = Math.max(e.slowTimer, 0.85);
            e.slowFactor = Math.min(e.slowFactor, tr.evolved ? 0.28 : 0.42);
            this.damageEnemy(e, tr.damage, 0, 0, tr.sourceWeapon);
          }
        }
      }
      if (tr.life <= 0) this.tapeTraps.splice(i, 1);
    }

    for (let i = this.inkPuddles.length - 1; i >= 0; i--) {
      const pd = this.inkPuddles[i];
      pd.life -= dt;
      if (pd.pullForce && pd.pullForce > 0) {
        for (const e of this.enemies) {
          if (e.isBoss) continue;
          const dx = pd.x - e.x;
          const dy = pd.y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 10 && dist <= pd.radius * 1.35) {
            e.x += (dx / dist) * pd.pullForce * dt;
            e.y += (dy / dist) * pd.pullForce * dt;
          }
        }
      }
      pd.tickTimer -= dt;
      if (pd.tickTimer <= 0) {
        pd.tickTimer = 0.42;
        const list = [...this.enemies];
        for (const e of list) {
          if (Math.hypot(e.x - pd.x, e.y - pd.y) <= pd.radius + e.radius * 0.6) {
            this.damageEnemy(e, pd.damage, 0, 0, pd.sourceWeapon);
          }
        }
      }
      if (pd.life <= 0) this.inkPuddles.splice(i, 1);
    }

    // Enemy bullets
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (this.player.jumpZ <= 18 && Math.hypot(b.x - this.player.x, b.y - this.player.y) <= b.radius + this.player.radius - 2) {
        this.hurtPlayer(b.damage);
        this.enemyBullets.splice(i, 1);
        continue;
      }
      // Solid obstacles act as cover against enemy ink bullets!
      let blocked = false;
      for (const dk of [...this.obstacles]) {
        if (dk.solid && this.resolveCircleDesk(b.x, b.y, b.radius, dk).hit) {
          this.damageDesk(dk, 10);
          this.enemyBullets.splice(i, 1);
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      if (b.life <= 0) this.enemyBullets.splice(i, 1);
    }

    // Pickups
    const magR = this.getMagnetRadius();
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      const dx = this.player.x - pk.x;
      const dy = this.player.y - pk.y;
      const d = Math.hypot(dx, dy);
      if (d < magR) pk.magnetized = true;
      if (pk.magnetized && d > 1) {
        pk.x += (dx / d) * 460 * dt;
        pk.y += (dy / d) * 460 * dt;
      }
      if (d < (pk.kind === 'chest' ? 38 : 24)) {
        if (pk.kind === 'xp') {
          this.audio.play('xp');
          this.gainXp(pk.value);
        } else if (pk.kind === 'coin') {
          const tycoonMult = this.characterId === 'tycoon' ? 1.4 : 1;
          const bellMult = this.campusEvent?.kind === 'bellRush' ? 2 : 1;
          const gained = Math.max(
            1,
            Math.round(pk.value * this.meta.computeBonuses().coinMult * tycoonMult * bellMult)
          );
          this.player.runCoins += gained;
          if (this.characterId === 'tycoon') {
            this.coinHasteTimer = 4.0;
          }
          this.audio.play('coin');
          this.spawnFloatText(this.player.x, this.player.y - 24, `+${gained} 🪙`, '#eab308', 18);
        } else if (pk.kind === 'heal') {
          this.audio.play('heal');
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + pk.value);
          this.spawnFloatText(this.player.x, this.player.y - 26, `+${pk.value} HP`, '#22c55e', 20);
        } else if (pk.kind === 'chest') {
          this.pickups.splice(i, 1);
          this.openChest();
          return;
        } else {
          this.audio.play('magnet');
          for (const other of this.pickups) {
            if (other.kind === 'xp' || other.kind === 'coin') other.magnetized = true;
          }
          this.spawnFloatText(this.player.x, this.player.y - 26, '全場磁吸！', '#a855f7', 20);
        }
        this.pickups.splice(i, 1);
      }
    }

    // FX cleanup
    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      this.lightnings[i].life -= dt;
      if (this.lightnings[i].life <= 0) this.lightnings.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.1, dt);
      pt.vy *= Math.pow(0.1, dt);
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.dashGhosts.length - 1; i >= 0; i--) {
      this.dashGhosts[i].life -= dt;
      if (this.dashGhosts[i].life <= 0) this.dashGhosts.splice(i, 1);
    }
  }

  private emitHud(): void {
    const boss = this.enemies.find((e) => e.isBoss);
    const snap: HudSnapshot = {
      phase: this.phase,
      settingsReturnPhase: this.settingsReturnPhase,
      stage: this.stage,
      elapsed: this.elapsed,
      finalBossSpawned: this.finalBossSpawned,
      characterId: this.characterId,
      hatId: this.hatId,
      player: {
        hp: Math.ceil(this.player.hp),
        maxHp: this.player.maxHp,
        xp: Math.floor(this.player.xp),
        xpToNext: this.player.xpToNext,
        level: this.player.level,
        kills: this.player.kills,
        bossesKilled: this.player.bossesKilled,
        runCoins: this.player.runCoins,
      },
      weapons: this.weapons.map((w) => {
        const meta = WEAPON_MAP[w.id];
        return {
          id: w.id,
          name: meta.name,
          icon: meta.icon,
          displayName: w.evolved ? meta.evolution.name : meta.name,
          displayIcon: w.evolved ? meta.evolution.icon : meta.icon,
          evolved: w.evolved,
          level: w.evolved ? 6 : w.level,
          cooldownTimer: w.cooldownTimer,
          maxCooldown: w.maxCooldown,
          activeTimer: w.activeTimer,
          maxActive: w.maxActive,
          flashTimer: w.flashTimer,
        };
      }),
      passives: this.passives.map((p) => ({
        id: p.id,
        name: PASSIVE_MAP[p.id].name,
        icon: PASSIVE_MAP[p.id].icon,
        level: p.level,
      })),
      activeBoss: boss
        ? {
            name: boss.name,
            title: BOSS_MAP[boss.bossKind!].title,
            hp: Math.max(0, Math.ceil(boss.hp)),
            maxHp: boss.maxHp,
            color: boss.color,
            isStageBoss: boss.isStageBoss,
          }
        : null,
      bossWarning: {
        active: this.bossWarningTimer > 0,
        timeLeft: this.bossWarningTimer,
        name: BOSS_MAP[this.pendingBossKind].name,
        isStageBoss: this.pendingIsStageBoss,
      },
      bossIntro: this.bossIntro
        ? {
            kind: this.bossIntro.kind,
            name: this.bossIntro.name,
            title: this.bossIntro.title,
            icon: this.bossIntro.icon,
            weaponName: this.bossIntro.weaponName,
            introLine: this.bossIntro.introLine,
            color: this.bossIntro.color,
            isStageBoss: this.bossIntro.isStageBoss,
          }
        : null,
      levelUpChoices: this.levelUpChoices,
      chestRewards: this.chestRewards,
      fever: {
        charge: this.feverCharge,
        active: this.feverTimer > 0,
        timeLeft: this.feverTimer,
        maxTime: this.feverMaxTime,
        combo: this.comboCount,
      },
      campusEvent:
        this.campusEvent && this.campusEvent.bannerTimer > 0
          ? {
              kind: this.campusEvent.kind,
              title: this.campusEvent.title,
              subtitle: this.campusEvent.subtitle,
              timeLeft: this.campusEvent.timeLeft,
            }
          : null,
      achievementToast: this.achievementToast
        ? {
            id: this.achievementToast.id,
            name: this.achievementToast.name,
            icon: this.achievementToast.icon,
            rewardText: this.achievementToast.rewardText,
          }
        : null,
      stats: {
        damageMult: this.getDamageMult(),
        cooldownMult: this.getCooldownMult(),
        moveSpeed: this.getMoveSpeed(),
        magnetRadius: this.getMagnetRadius(),
        regenPerSec: this.getRegenPerSec(),
        armorFlat: this.getArmorFlat(),
      },
      meta: this.meta.getData(),
      settlement: this.settlement,
      dash: {
        cooldown: this.player.dashCooldown,
        maxCooldown: this.player.dashMaxCooldown,
        active: this.player.dashTimer > 0,
      },
      jump: {
        cooldown: this.player.jumpCooldown,
        maxCooldown: this.player.jumpMaxCooldown,
        airborne: this.player.jumpZ > 0,
      },
      ultimate: {
        name: CHARACTER_ULTIMATES[this.characterId].name,
        icon: CHARACTER_ULTIMATES[this.characterId].icon,
        cooldown: this.ultCooldown,
        maxCooldown: this.ultMaxCooldown,
        activeTimer: this.ultActiveTimer,
      },
      activeSynergies: [...this.activeSynergies],
      activeChallengeMods: [...this.activeChallengeMods],
      perfectDodgeCrit: this.perfectDodgeCrit,
      blackMarket: this.blackMarket
        ? {
            timeLeft: this.blackMarket.timeLeft,
            offersLeft: this.blackMarket.offers.filter((o) => !o.bought).length,
          }
        : null,
      muted: this.audio.isMuted(),
      bgmMuted: this.audio.isBgmMuted(),
    };
    this.onHudUpdate(snap);
  }

  private loop = (now: number): void => {
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    this.update(dt);

    const canShake = this.phase === 'playing' && this.shakeTimer > 0;
    const shakeX = canShake ? (Math.random() - 0.5) * 2 * this.shakeAmp : 0;
    const shakeY = canShake ? (Math.random() - 0.5) * 2 * this.shakeAmp : 0;

    renderGameFrame(this.g, this.screenW, this.screenH, {
      stage: this.stage,
      time: this.time,
      zoom: this.zoom,
      worldViewW: this.worldViewW,
      worldViewH: this.worldViewH,
      camX: this.camX,
      camY: this.camY,
      shakeX,
      shakeY,
      player: this.player,
      weapons: this.weapons,
      magnetRadius: this.getMagnetRadius(),
      enemies: this.enemies,
      projectiles: this.projectiles,
      enemyBullets: this.enemyBullets,
      inkPuddles: this.inkPuddles,
      tapeTraps: this.tapeTraps,
      slashEffects: this.slashEffects,
      waveEffects: this.waveEffects,
      impacts: this.impacts,
      beams: this.beams,
      lightnings: this.lightnings,
      pickups: this.pickups,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      dashGhosts: this.dashGhosts,
      obstacles: this.obstacles,
      waterZones: this.waterZones,
      hazardZones: this.hazardZones,
      flyingProps: this.flyingProps,
      vaultingDesk: this.vaultingDesk,
      meleeSwingTimer: this.meleeSwingTimer,
      meleeSwingAngle: this.meleeSwingAngle,
      meleeSwingKind: this.meleeSwingKind,
      meleeSwingDir: this.meleeSwingDir,
      meleeHitFlash: this.meleeHitFlash,
      hasWoodenSword: this.weapons.some((w) => w.id === 'woodensword'),
      woodenSwordEvolved: this.weapons.some((w) => w.id === 'woodensword' && w.evolved),
      swordAimAngle: this.swordAimAngle,
      playerLungeX: this.playerLungeX,
      playerLungeY: this.playerLungeY,
      characterId: this.characterId,
      hatId: this.hatId,
      isNapping: this.isNapping(),
      feverActive: this.feverTimer > 0,
      campusEvent: this.campusEvent,
      landmarks: this.landmarks,
      joystick: this.joystick,
      isMenu:
        this.phase === 'menu' ||
        this.phase === 'shop' ||
        (this.phase === 'settings' && this.settingsReturnPhase === 'menu'),
      pet: this.pet,
      blackMarket: this.blackMarket,
      bookDrops: this.bookDrops,
      ultActiveTimer: this.ultActiveTimer,
      perfectDodgeCrit: this.perfectDodgeCrit,
    });

    this.hudAccum += dt;
    if (this.hudAccum >= 0.06) {
      this.hudAccum = 0;
      if (this.phase === 'playing') this.emitHud();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.audio.destroy();
    window.removeEventListener('resize', this.resize);
    window.visualViewport?.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }
}
