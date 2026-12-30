import { SoundEngine } from './audio';
import { BOSS_MAP, ENEMY_MAP } from './data/enemies';
import { ALL_PASSIVE_IDS, PASSIVE_MAP } from './data/passives';
import { STAGE_MAP } from './data/stages';
import { ALL_WEAPON_IDS, WEAPON_MAP } from './data/weapons';
import { MetaStore } from './meta';
import { renderGameFrame } from './renderer';
import {
  MAX_ITEM_LEVEL,
  MAX_WEAPONS,
  WORLD_H,
  WORLD_W,
  type BeamTelegraph,
  type BossKind,
  type DashGhost,
  type Enemy,
  type EnemyBullet,
  type EnemyKind,
  type FloatingText,
  type FlyingProp,
  type GamePhase,
  type HudSnapshot,
  type InkPuddle,
  type JoystickState,
  type LightningFx,
  type MapObstacle,
  type MetaUpgradeId,
  type Particle,
  type PassiveId,
  type PassiveSlot,
  type PendingBlast,
  type Pickup,
  type PlayerState,
  type Projectile,
  type RunSettlement,
  type SlashFx,
  type StageId,
  type StageMeta,
  type TapeTrap,
  type UpgradeOption,
  type WaterZone,
  type WaveFx,
  type WeaponId,
  type WeaponSlot,
  type WorldLandmark,
} from './types';
import { createReplacementObstacle, generateStageObstacles, generateWorldLandmarks } from './world';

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
  private stage: StageMeta = STAGE_MAP.notebook;
  private time = 0;
  private elapsed = 0;
  private camX = 0;
  private camY = 0;
  private shakeTimer = 0;
  private shakeAmp = 0;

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
  private beams: BeamTelegraph[] = [];
  private lightnings: LightningFx[] = [];
  private pickups: Pickup[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private dashGhosts: DashGhost[] = [];
  private obstacles: MapObstacle[] = [];
  private waterZones: WaterZone[] = [];
  private flyingProps: FlyingProp[] = [];
  private pendingBlasts: PendingBlast[] = [];
  private landmarks: WorldLandmark[];
  private levelUpChoices: UpgradeOption[] = [];
  private settlement: RunSettlement | null = null;

  private spawnTimer = 0;
  private midBossTimer = 68;
  private bossWarningTimer = 0;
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

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('無法建立 Canvas 2D 環境');
    this.g = ctx;
    this.onHudUpdate = onHudUpdate;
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
    };
  }

  public previewStage(stageId: StageId): void {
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
    this.audio.play('bomb');
    this.emitHud();
  }

  public startNewGame(stageId: StageId, starter: WeaponId): void {
    this.audio.play('click');
    this.stage = STAGE_MAP[stageId];
    this.landmarks = generateWorldLandmarks(stageId);
    this.obstacles = generateStageObstacles(stageId);
    this.waterZones = [];
    this.flyingProps = [];
    this.pendingBlasts = [];
    this.deskRespawnTimer = 24;
    this.vaultingDesk = false;
    this.vaultMsgCooldown = 0;
    this.player = this.createInitialPlayer();
    this.weapons = [];
    this.passives = [];
    this.enemies = [];
    this.projectiles = [];
    this.enemyBullets = [];
    this.inkPuddles = [];
    this.tapeTraps = [];
    this.slashEffects = [];
    this.waveEffects = [];
    this.beams = [];
    this.lightnings = [];
    this.pickups = [];
    this.particles = [];
    this.floatingTexts = [];
    this.dashGhosts = [];
    this.dashGhostTimer = 0;
    this.dashWasOnCd = false;
    this.levelUpChoices = [];
    this.settlement = null;
    this.elapsed = 0;
    this.spawnTimer = 0.25;
    this.midBossWave = 0;
    this.finalBossSpawned = false;
    this.bossWarningTimer = 0;
    this.pendingIsStageBoss = false;
    // Irregular Mid-Boss appears between 52s and 84s
    this.midBossTimer = randomRange(52, 84);
    this.regenCarry = 0;

    this.addOrUpgradeWeapon(starter);
    this.centerCameraImmediate();
    this.phase = 'playing';
    this.audio.unlock();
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
      this.audio.setBgmActive(false);
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.audio.setBgmActive(true);
      this.emitHud();
    }
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.keys.clear();
    this.joystick.active = false;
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
    this.player.dashMaxCooldown = Math.max(1.2, 3.2 * this.getCooldownMult());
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

  private getPassiveLevel(id: PassiveId): number {
    return this.passives.find((p) => p.id === id)?.level ?? 0;
  }

  private getDamageMult(): number {
    return (1 + this.getPassiveLevel('damage') * 0.18) * this.meta.computeBonuses().damageMult;
  }

  private getCooldownMult(): number {
    const inRun = Math.max(0.55, 1 - this.getPassiveLevel('cooldown') * 0.09);
    return Math.max(0.35, inRun * this.meta.computeBonuses().cooldownMult);
  }

  private getMoveSpeed(): number {
    return 225 * (1 + this.getPassiveLevel('speed') * 0.12) * this.meta.computeBonuses().speedMult;
  }

  private getMagnetRadius(): number {
    return 108 * (1 + this.getPassiveLevel('magnet') * 0.35) * this.meta.computeBonuses().magnetMult;
  }

  private getRegenPerSec(): number {
    return this.getPassiveLevel('regen') * 0.8 + this.meta.computeBonuses().regenPerSec;
  }

  private getArmorFlat(): number {
    return this.meta.computeBonuses().armorFlat;
  }

  private addOrUpgradeWeapon(id: WeaponId): void {
    const existing = this.weapons.find((w) => w.id === id);
    if (existing) {
      if (existing.level < MAX_ITEM_LEVEL) existing.level++;
      const s = WEAPON_MAP[id].levels[existing.level - 1];
      existing.maxCooldown = s.cooldown * this.getCooldownMult();
      if (id === 'eraser') existing.maxActive = s.duration;
      return;
    }
    const s = WEAPON_MAP[id].levels[0];
    this.weapons.push({
      id,
      level: 1,
      cooldownTimer: id === 'eraser' ? 0 : 0.32,
      maxCooldown: s.cooldown * this.getCooldownMult(),
      activeTimer: id === 'eraser' ? s.duration : 0,
      maxActive: id === 'eraser' ? s.duration : 0,
      orbitAngle: 0,
      flashTimer: 0,
    });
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
        const base = WEAPON_MAP[w.id].levels[w.level - 1].cooldown;
        w.maxCooldown = base * mult;
        w.cooldownTimer = Math.min(w.cooldownTimer, w.maxCooldown);
      }
    }
  }

  private updateJoystickAnchor(): void {
    const isMobileTouch =
      window.matchMedia('(pointer: coarse)').matches || this.screenW <= 768;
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
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    if (this.phase === 'levelup') {
      if (code === 'Digit1') this.selectUpgrade(0);
      else if (code === 'Digit2') this.selectUpgrade(1);
      else if (code === 'Digit3') this.selectUpgrade(2);
      return;
    }
    if (code === 'Space' && this.phase === 'playing') {
      this.triggerDash();
      return;
    }
    if ((code === 'Escape' || code === 'KeyP') && (this.phase === 'playing' || this.phase === 'paused')) {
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

  private spawnFloatText(x: number, y: number, text: string, color: string, size = 14): void {
    if (this.floatingTexts.length > 85) this.floatingTexts.shift();
    this.floatingTexts.push({
      x: x + (Math.random() - 0.5) * 16,
      y,
      vy: -48,
      text,
      color,
      life: 0.65,
      maxLife: 0.65,
      size,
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
    if (normalCount >= 175) return;

    const roster = this.stage.enemyRoster;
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
    const timeHpScale = 1 + this.elapsed * 0.0042;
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
    });
  }

  private spawnBoss(kind: BossKind, isStageBoss: boolean): void {
    const meta = BOSS_MAP[kind];
    const mult = isStageBoss
      ? 1.35 * this.stage.hpScale
      : (0.72 + this.midBossWave * 0.22) * this.stage.hpScale;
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
    });
    this.addShake(10, 0.48);
    this.spawnFloatText(pos.x, pos.y - 54, isStageBoss ? `👑 關卡魔王降臨！` : `⚠️ 菁英 Boss`, meta.color, 26);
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

  private damageEnemy(enemy: Enemy, amount: number, kx = 0, ky = 0): void {
    const dmg = Math.max(1, Math.round(amount));
    enemy.hp -= dmg;
    enemy.hitFlash = 0.09;
    const kbScale = enemy.isBoss ? 0.14 : 1;
    enemy.knockX += kx * kbScale;
    enemy.knockY += ky * kbScale;

    this.audio.play('hit');
    this.spawnFloatText(
      enemy.x,
      enemy.y - enemy.radius - 6,
      `${dmg}`,
      enemy.isBoss ? '#f97316' : this.stage.darkTheme ? '#fef08a' : '#0f172a',
      enemy.isBoss ? 22 : 17
    );
    this.spawnParticles(enemy.x, enemy.y, enemy.color, 3, 110);

    if (enemy.hp <= 0) {
      this.killEnemy(enemy);
    }
  }

  private finishRun(victory: boolean): void {
    if (this.phase === 'victory' || this.phase === 'gameover') return;
    this.phase = victory ? 'victory' : 'gameover';
    this.shakeTimer = 0;
    this.shakeAmp = 0;
    const coinMult = this.meta.computeBonuses().coinMult;

    const killBonus = Math.round(this.player.kills * 0.65 * this.stage.coinScale * coinMult);
    const timeBonus = Math.round(this.elapsed * 0.45 * this.stage.coinScale * coinMult);
    const bossBonus = Math.round(this.player.bossesKilled * 40 * this.stage.coinScale * coinMult);
    const clearBonus = victory ? Math.round(this.stage.clearCoinBonus * coinMult) : 0;
    const totalEarned = this.player.runCoins + killBonus + timeBonus + bossBonus + clearBonus;

    const isFirstClear = this.meta.addRunReward(
      totalEarned,
      victory ? this.stage.id : null,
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
    };

    this.audio.setBgmActive(false);
    this.audio.play(victory ? 'victory' : 'gameOver');
    this.emitHud();
  }

  private killEnemy(enemy: Enemy): void {
    const idx = this.enemies.indexOf(enemy);
    if (idx === -1) return;
    this.enemies.splice(idx, 1);

    this.player.kills++;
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
      this.spawnFloatText(enemy.x, enemy.y - 36, enemy.isStageBoss ? '🎉 關主擊破！' : 'BOSS 擊破！', '#22c55e', 26);

      if (enemy.isStageBoss) {
        this.finishRun(true);
      } else {
        this.midBossTimer = randomRange(55, 88);
      }
    } else {
      this.audio.play('kill');
      this.spawnPickup('xp', enemy.x, enemy.y, enemy.xp);
      const r = Math.random();
      if (r < 0.16) this.spawnPickup('coin', enemy.x + randomRange(-10, 10), enemy.y + randomRange(-10, 10), enemy.coins);
      else if (r < 0.184) this.spawnPickup('heal', enemy.x, enemy.y, 30);
      else if (r < 0.194) this.spawnPickup('magnet', enemy.x, enemy.y, 1);
    }
  }

  private spawnPickup(kind: Pickup['kind'], x: number, y: number, value: number): void {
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
    const meta = WEAPON_MAP[slot.id];
    const s = meta.levels[slot.level - 1];
    const dmg = s.damage * this.getDamageMult();
    slot.flashTimer = 0.24;

    if (slot.id === 'pencil') {
      const target = this.findNearestEnemy(680);
      const baseAngle = target
        ? Math.atan2(target.y - this.player.y, target.x - this.player.x)
        : this.player.lastMoveAngle;
      for (let i = 0; i < s.count; i++) {
        const a = baseAngle + (i - (s.count - 1) / 2) * 0.14;
        this.projectiles.push({
          kind: 'pencil',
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
      const arc = 1.45;
      this.audio.play('scissor');
      for (const dir of dirs) {
        this.slashEffects.push({
          x: this.player.x,
          y: this.player.y,
          angle: dir,
          arc,
          radius: s.radius,
          life: s.duration,
          maxLife: s.duration,
        });
        const list = [...this.enemies];
        for (const e of list) {
          const dx = e.x - this.player.x;
          const dy = e.y - this.player.y;
          const d = Math.hypot(dx, dy);
          if (d <= s.radius + e.radius) {
            const ang = Math.atan2(dy, dx);
            if (Math.abs(normalizeAngle(ang - dir)) <= arc / 2 + 0.18) {
              this.damageEnemy(e, dmg, Math.cos(ang) * 280, Math.sin(ang) * 280);
            }
          }
        }
        for (const dk of [...this.obstacles]) {
          if (!dk.solid) continue;
          const dcx = dk.x + dk.w / 2 - this.player.x;
          const dcy = dk.y + dk.h / 2 - this.player.y;
          if (Math.hypot(dcx, dcy) <= s.radius + Math.max(dk.w, dk.h) * 0.48) {
            const ang = Math.atan2(dcy, dcx);
            if (Math.abs(normalizeAngle(ang - dir)) <= arc / 2 + 0.25) {
              this.damageDesk(dk, dmg * 0.9);
            }
          }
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
      for (let i = 0; i < s.count; i++) {
        const ang = randomRange(0, Math.PI * 2);
        const distOff = i === 0 ? 18 : randomRange(45, 95);
        this.tapeTraps.push({
          x: clamp(this.player.x + Math.cos(ang) * distOff, 60, WORLD_W - 60),
          y: clamp(this.player.y + Math.sin(ang) * distOff, 60, WORLD_H - 60),
          angle: randomRange(0, Math.PI),
          width: s.radius * 1.9,
          height: 24,
          radius: s.radius * 0.85,
          damage: dmg,
          life: s.duration,
          maxLife: s.duration,
          tickTimer: 0.1,
        });
      }
      while (this.tapeTraps.length > 18) this.tapeTraps.shift();
    } else if (slot.id === 'protractor') {
      const target = this.findNearestEnemy(680);
      const dir = target
        ? Math.atan2(target.y - this.player.y, target.x - this.player.x)
        : this.player.lastMoveAngle;
      const arcDeg = slot.level === 5 ? 360 : slot.level === 4 ? 300 : slot.level === 3 ? 240 : 180;
      this.audio.play('wave');
      this.waveEffects.push({
        x: this.player.x,
        y: this.player.y,
        angle: dir,
        arc: (arcDeg * Math.PI) / 180,
        radius: 16,
        maxRadius: s.radius,
        damage: dmg,
        life: s.duration,
        maxLife: s.duration,
        hitIds: new Set(),
      });
    } else if (slot.id === 'ruler') {
      const target = this.findNearestEnemy(700);
      const baseAngle = target
        ? Math.atan2(target.y - this.player.y, target.x - this.player.x)
        : this.player.lastMoveAngle;
      for (let i = 0; i < s.count; i++) {
        const a = baseAngle + (i - (s.count - 1) / 2) * 0.42;
        this.projectiles.push({
          kind: 'ruler',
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
          spin: 15,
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
        this.lightnings.push({ x: tx, y: ty, radius: s.radius, life: 0.32, maxLife: 0.32, points });
        const hitList = [...this.enemies];
        for (const e of hitList) {
          if (Math.hypot(e.x - tx, e.y - ty) <= s.radius + e.radius) {
            this.damageEnemy(e, dmg, 0, 0);
          }
        }
      }
    } else if (slot.id === 'inkbomb') {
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
          aoeRadius: s.radius,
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
      if (!existing && this.weapons.length < MAX_WEAPONS) {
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
      } else if (existing && existing.level < MAX_ITEM_LEVEL) {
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
        });
      }
    }

    for (const pid of ALL_PASSIVE_IDS) {
      const existing = this.passives.find((p) => p.id === pid);
      const meta = PASSIVE_MAP[pid];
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
        });
      }
    }

    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 3);
  }

  private gainXp(amount: number): void {
    const gain = Math.max(1, Math.round(amount * this.meta.computeBonuses().xpMult));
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
    this.player.invulnTimer = 0.55;
    this.player.hurtFlash = 0.16;
    this.audio.play('hurt');
    this.addShake(7, 0.22);
    this.spawnFloatText(this.player.x, this.player.y - 28, `-${dmg}`, '#ef4444', 21);

    if (this.player.hp <= 0) {
      this.finishRun(false);
    }
  }

  private update(dt: number): void {
    this.time += dt;
    if (this.phase === 'menu' || this.phase === 'shop') {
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

    this.elapsed += dt;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer <= 0) this.shakeAmp = 0;
    }
    if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    if (this.player.hurtFlash > 0) this.player.hurtFlash = Math.max(0, this.player.hurtFlash - dt);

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
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;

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
      this.player.vx = ix * spd;
      this.player.vy = iy * spd;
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
            this.spawnFloatText(this.player.x, this.player.y - 34, '翻桌！', '#38bdf8', 19);
          }
        }
      }
    } else {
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
      if (!wz.healedPlayer && Math.hypot(this.player.x - wz.x, this.player.y - wz.y) < wz.radius) {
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
      if (this.player.dashTimer <= 0) {
        this.player.lastMoveAngle = Math.atan2(this.player.vy, this.player.vx);
      }
      if (Math.abs(this.player.vx) > 6) {
        this.player.facing = this.player.vx > 0 ? 1 : -1;
      }
    }
    this.player.animPhase += dt * (Math.hypot(this.player.vx, this.player.vy) > 10 ? 11 : 3);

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
      const s = WEAPON_MAP[w.id].levels[w.level - 1];
      w.maxCooldown = s.cooldown * this.getCooldownMult();

      if (w.id === 'eraser') {
        w.maxActive = s.duration;
        if (w.activeTimer > 0) {
          w.activeTimer -= dt;
          w.orbitAngle += s.speed * dt;
          for (let i = 0; i < s.count; i++) {
            const a = w.orbitAngle + (i * Math.PI * 2) / s.count;
            const ex = this.player.x + Math.cos(a) * s.radius;
            const ey = this.player.y + Math.sin(a) * s.radius;
            const list = [...this.enemies];
            for (const e of list) {
              if (e.eraserHitCooldown > 0) continue;
              if (Math.hypot(e.x - ex, e.y - ey) < e.radius + 16) {
                e.eraserHitCooldown = 0.28;
                const ang = Math.atan2(e.y - this.player.y, e.x - this.player.x);
                this.damageEnemy(e, s.damage * this.getDamageMult(), Math.cos(ang) * 240, Math.sin(ang) * 240);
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

    // Regular enemy spawning (slower during Final Boss showdown)
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const progress = Math.min(1, this.elapsed / this.stage.durationSec);
      const batch = this.finalBossSpawned
        ? 1
        : progress > 0.68
          ? 3
          : progress > 0.28
            ? 2
            : 1;
      for (let i = 0; i < batch; i++) this.spawnRegularEnemy();
      this.spawnTimer = this.finalBossSpawned
        ? 1.9
        : Math.max(0.45, 1.38 - progress * 0.65 - this.stage.difficulty * 0.08);
    }

    // Stage Final Boss & Irregular Mid-Boss Spawner
    const hasAnyBoss = this.enemies.some((e) => e.isBoss);
    if (this.bossWarningTimer > 0) {
      this.bossWarningTimer -= dt;
      if (this.bossWarningTimer <= 0) {
        this.bossWarningTimer = 0;
        this.spawnBoss(this.pendingBossKind, this.pendingIsStageBoss);
      }
    } else if (!this.finalBossSpawned && this.elapsed >= this.stage.durationSec) {
      this.finalBossSpawned = true;
      this.pendingBossKind = this.stage.finalBoss;
      this.pendingIsStageBoss = true;
      this.bossWarningTimer = 3.2;
      this.audio.play('bossWarn');
      this.emitHud();
    } else if (!hasAnyBoss && !this.finalBossSpawned && this.elapsed < this.stage.durationSec - 40) {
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
      const moveMult = e.isBoss ? Math.max(0.75, e.slowFactor) : e.slowFactor;

      if (e.isBoss) {
        if (e.stunTimer > 0) {
          e.stunTimer = Math.max(0, e.stunTimer - dt);
          e.x += e.knockX * dt;
          e.y += e.knockY * dt;
        } else if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (
            e.telegraphTimer <= 0 &&
            (e.bossKind === 'bully' || e.bossKind === 'homeroom' || e.bossKind === 'principal')
          ) {
            e.dashTimer = 0.54;
            e.dashVx = Math.cos(e.telegraphAngle) * 440;
            e.dashVy = Math.sin(e.telegraphAngle) * 440;
            this.audio.play('bossDash');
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
            e.attackTimer = bMeta.attackInterval;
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
        if (e.stunTimer > 0) {
          e.stunTimer = Math.max(0, e.stunTimer - dt);
          e.vx = 0;
          e.vy = 0;
          e.x += e.knockX * dt;
          e.y += e.knockY * dt;
        } else {
        if (e.kind === 'shooter' && d < 280) {
          e.vx = -nx * e.speed * 0.2 * moveMult;
          e.vy = -ny * e.speed * 0.2 * moveMult;
        } else {
          e.vx = nx * e.speed * moveMult;
          e.vy = ny * e.speed * moveMult;
        }
        e.x += (e.vx + e.knockX) * dt;
        e.y += (e.vy + e.knockY) * dt;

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
      e.animPhase += dt * ((e.speed * moveMult) / 14);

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

      if (d < e.radius + this.player.radius - 2) {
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

    // Update Slash FX & Expanding Waves
    for (let i = this.slashEffects.length - 1; i >= 0; i--) {
      this.slashEffects[i].life -= dt;
      if (this.slashEffects[i].life <= 0) this.slashEffects.splice(i, 1);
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
            this.damageEnemy(e, wv.damage, Math.cos(ang) * 140, Math.sin(ang) * 140);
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
            x: p.x,
            y: p.y,
            radius: p.aoeRadius,
            damage: p.damage * 0.34,
            life: p.puddleDuration,
            maxLife: p.puddleDuration,
            tickTimer: 0.15,
          });
          while (this.inkPuddles.length > 14) this.inkPuddles.shift();
          const hitList = [...this.enemies];
          for (const e of hitList) {
            if (Math.hypot(e.x - p.x, e.y - p.y) <= p.aoeRadius + e.radius) {
              this.damageEnemy(e, p.damage, 0, 0);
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

        const hitList = [...this.enemies];
        let removed = false;
        for (const e of hitList) {
          if (p.hitIds.has(e.id)) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= p.radius + e.radius) {
            p.hitIds.add(e.id);
            const len = Math.hypot(p.vx, p.vy) || 1;
            this.damageEnemy(e, p.damage, (p.vx / len) * 130, (p.vy / len) * 130);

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
            e.slowFactor = Math.min(e.slowFactor, 0.42);
            this.damageEnemy(e, tr.damage, 0, 0);
          }
        }
      }
      if (tr.life <= 0) this.tapeTraps.splice(i, 1);
    }

    for (let i = this.inkPuddles.length - 1; i >= 0; i--) {
      const pd = this.inkPuddles[i];
      pd.life -= dt;
      pd.tickTimer -= dt;
      if (pd.tickTimer <= 0) {
        pd.tickTimer = 0.42;
        const list = [...this.enemies];
        for (const e of list) {
          if (Math.hypot(e.x - pd.x, e.y - pd.y) <= pd.radius + e.radius * 0.6) {
            this.damageEnemy(e, pd.damage, 0, 0);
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
      if (Math.hypot(b.x - this.player.x, b.y - this.player.y) <= b.radius + this.player.radius - 2) {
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
      if (d < 24) {
        if (pk.kind === 'xp') {
          this.audio.play('xp');
          this.gainXp(pk.value);
        } else if (pk.kind === 'coin') {
          const gained = Math.max(1, Math.round(pk.value * this.meta.computeBonuses().coinMult));
          this.player.runCoins += gained;
          this.audio.play('coin');
          this.spawnFloatText(this.player.x, this.player.y - 24, `+${gained} 🪙`, '#eab308', 18);
        } else if (pk.kind === 'heal') {
          this.audio.play('heal');
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + pk.value);
          this.spawnFloatText(this.player.x, this.player.y - 26, `+${pk.value} HP`, '#22c55e', 20);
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
      stage: this.stage,
      elapsed: this.elapsed,
      finalBossSpawned: this.finalBossSpawned,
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
      weapons: this.weapons.map((w) => ({
        id: w.id,
        name: WEAPON_MAP[w.id].name,
        icon: WEAPON_MAP[w.id].icon,
        level: w.level,
        cooldownTimer: w.cooldownTimer,
        maxCooldown: w.maxCooldown,
        activeTimer: w.activeTimer,
        maxActive: w.maxActive,
        flashTimer: w.flashTimer,
      })),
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
      levelUpChoices: this.levelUpChoices,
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
      beams: this.beams,
      lightnings: this.lightnings,
      pickups: this.pickups,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      dashGhosts: this.dashGhosts,
      obstacles: this.obstacles,
      waterZones: this.waterZones,
      flyingProps: this.flyingProps,
      vaultingDesk: this.vaultingDesk,
      landmarks: this.landmarks,
      joystick: this.joystick,
      isMenu: this.phase === 'menu' || this.phase === 'shop',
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
