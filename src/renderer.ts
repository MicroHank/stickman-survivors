import { WEAPON_MAP } from './data/weapons';
import {
  WORLD_H,
  WORLD_W,
  type BeamTelegraph,
  type BlackMarketState,
  type BookDropFx,
  type BossKind,
  type CampusEventState,
  type CharacterId,
  type DashGhost,
  type Enemy,
  type EnemyBullet,
  type FloatingText,
  type FlyingProp,
  type HatId,
  type HazardZone,
  type ImpactFx,
  type InkPuddle,
  type JoystickState,
  type LightningFx,
  type MapObstacle,
  type Particle,
  type PetEntityState,
  type Pickup,
  type PlayerState,
  type Projectile,
  type SlashFx,
  type StageMeta,
  type TapeTrap,
  type WaterZone,
  type WaveFx,
  type WeaponSlot,
  type WorldLandmark,
} from './types';

export interface RenderState {
  stage: StageMeta;
  time: number;
  zoom: number;
  worldViewW: number;
  worldViewH: number;
  camX: number;
  camY: number;
  shakeX: number;
  shakeY: number;
  player: PlayerState;
  weapons: WeaponSlot[];
  magnetRadius: number;
  enemies: Enemy[];
  projectiles: Projectile[];
  enemyBullets: EnemyBullet[];
  inkPuddles: InkPuddle[];
  tapeTraps: TapeTrap[];
  slashEffects: SlashFx[];
  waveEffects: WaveFx[];
  impacts: ImpactFx[];
  beams: BeamTelegraph[];
  lightnings: LightningFx[];
  pickups: Pickup[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  dashGhosts: DashGhost[];
  obstacles: MapObstacle[];
  waterZones: WaterZone[];
  hazardZones: HazardZone[];
  flyingProps: FlyingProp[];
  vaultingDesk: boolean;
  meleeSwingTimer: number;
  meleeSwingAngle: number;
  meleeSwingKind: 'woodensword' | 'scissors' | null;
  meleeSwingDir: number;
  meleeHitFlash: number;
  hasWoodenSword: boolean;
  woodenSwordEvolved: boolean;
  swordAimAngle: number;
  playerLungeX: number;
  playerLungeY: number;
  characterId: CharacterId;
  hatId: HatId;
  isNapping: boolean;
  feverActive: boolean;
  campusEvent: CampusEventState | null;
  landmarks: WorldLandmark[];
  joystick: JoystickState;
  isMenu: boolean;
  pet: PetEntityState;
  blackMarket: BlackMarketState | null;
  bookDrops: BookDropFx[];
  ultActiveTimer: number;
  perfectDodgeCrit: boolean;
}

function drawStageBackground(
  g: CanvasRenderingContext2D,
  stage: StageMeta,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
): void {
  g.fillStyle = stage.bgColor;
  g.fillRect(camX - 60, camY - 60, viewW + 120, viewH + 120);

  const grid = 60;
  const startX = Math.max(0, Math.floor(camX / grid) * grid);
  const endX = Math.min(WORLD_W, camX + viewW + grid);
  const startY = Math.max(0, Math.floor(camY / grid) * grid);
  const endY = Math.min(WORLD_H, camY + viewH + grid);

  g.strokeStyle = stage.gridColor;
  g.lineWidth = 1;
  g.beginPath();
  for (let x = startX; x <= endX; x += grid) {
    g.moveTo(x, startY);
    g.lineTo(x, endY);
  }
  for (let y = startY; y <= endY; y += grid) {
    g.moveTo(startX, y);
    g.lineTo(endX, y);
  }
  g.stroke();

  const major = 300;
  const mStartX = Math.max(0, Math.floor(camX / major) * major);
  const mStartY = Math.max(0, Math.floor(camY / major) * major);
  g.strokeStyle = stage.majorGridColor;
  g.lineWidth = 1.6;
  g.beginPath();
  for (let x = mStartX; x <= endX; x += major) {
    g.moveTo(x, startY);
    g.lineTo(x, endY);
  }
  for (let y = mStartY; y <= endY; y += major) {
    g.moveTo(startX, y);
    g.lineTo(endX, y);
  }
  g.stroke();

  // Subtle 2.5D tile intersection ticks for floor plane readability
  g.fillStyle = stage.darkTheme ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
  for (let x = mStartX; x <= endX; x += major) {
    for (let y = mStartY; y <= endY; y += major) {
      g.fillRect(x - 3, y - 3, 6, 6);
    }
  }

  // Quadrant coordinates A1 - D4
  const cols = ['A', 'B', 'C', 'D'];
  const qSize = 900;
  g.save();
  g.font = '800 34px system-ui, sans-serif';
  g.fillStyle = stage.labelColor;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const lx = c * qSize + qSize / 2;
      const ly = r * qSize + qSize / 2;
      if (lx < camX - 200 || lx > camX + viewW + 200 || ly < camY - 200 || ly > camY + viewH + 200) continue;
      g.fillText(`${cols[c]}${r + 1}`, lx, ly);
    }
  }
  g.restore();

  // Out-of-bounds diorama void shade
  g.save();
  g.fillStyle = stage.darkTheme ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 23, 42, 0.14)';
  if (camX < 0) g.fillRect(camX - 60, camY - 60, Math.abs(camX) + 60, viewH + 120);
  if (camX + viewW > WORLD_W) g.fillRect(WORLD_W, camY - 60, camX + viewW - WORLD_W + 60, viewH + 120);
  if (camY < 0) g.fillRect(0, camY - 60, WORLD_W, Math.abs(camY) + 60);
  if (camY + viewH > WORLD_H) g.fillRect(0, WORLD_H, WORLD_W, camY + viewH - WORLD_H + 60);

  // 2.5D Extruded Diorama Arena Walls
  const wallH = 28;
  // Top extruded wall (front face + baseboard + soft floor shadow)
  if (camY < 48) {
    g.fillStyle = stage.darkTheme ? 'rgba(0,0,0,0.28)' : 'rgba(15,23,42,0.12)';
    g.fillRect(0, 0, WORLD_W, 20);
    g.fillStyle = stage.darkTheme ? '#243041' : '#cbd5e1';
    g.fillRect(-16, -wallH, WORLD_W + 32, wallH);
    g.fillStyle = stage.borderColor;
    g.fillRect(-16, -wallH - 8, WORLD_W + 32, 9);
    g.fillStyle = stage.darkTheme ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.18)';
    g.fillRect(0, -4, WORLD_W, 4);
  }
  // Bottom diorama rim (thickness slab)
  if (camY + viewH > WORLD_H - 40) {
    g.fillStyle = stage.darkTheme ? '#1e293b' : '#94a3b8';
    g.fillRect(-16, WORLD_H, WORLD_W + 32, 24);
    g.fillStyle = stage.borderColor;
    g.fillRect(-16, WORLD_H - 4, WORLD_W + 32, 6);
  }
  // Left & Right beveled walls
  if (camX < 32) {
    g.fillStyle = stage.darkTheme ? 'rgba(0,0,0,0.2)' : 'rgba(15,23,42,0.09)';
    g.fillRect(0, 0, 14, WORLD_H);
    g.fillStyle = stage.borderColor;
    g.fillRect(-16, -wallH - 8, 16, WORLD_H + wallH + 32);
  }
  if (camX + viewW > WORLD_W - 32) {
    g.fillStyle = stage.borderColor;
    g.fillRect(WORLD_W, -wallH - 8, 16, WORLD_H + wallH + 32);
  }

  g.strokeStyle = stage.borderColor;
  g.lineWidth = 4;
  g.setLineDash([18, 12]);
  g.strokeRect(2, 2, WORLD_W - 4, WORLD_H - 4);
  g.restore();
}

function drawLandmarks(
  g: CanvasRenderingContext2D,
  landmarks: WorldLandmark[],
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
): void {
  const pad = 130;
  for (const lm of landmarks) {
    if (lm.x < camX - pad || lm.x > camX + viewW + pad || lm.y < camY - pad || lm.y > camY + viewH + pad) {
      continue;
    }
    g.save();
    g.translate(lm.x, lm.y);
    g.rotate(lm.rotation);
    g.scale(lm.scale, lm.scale);

    switch (lm.kind) {
      case 'coffee':
        g.strokeStyle = 'rgba(120, 53, 15, 0.16)';
        g.lineWidth = 7;
        g.beginPath();
        g.arc(0, 0, 44, 0, Math.PI * 2);
        g.stroke();
        break;
      case 'tree':
        g.strokeStyle = 'rgba(21, 128, 61, 0.34)';
        g.fillStyle = 'rgba(134, 239, 172, 0.2)';
        g.lineWidth = 2.4;
        g.beginPath();
        g.arc(0, -14, 22, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.strokeStyle = 'rgba(120, 53, 15, 0.35)';
        g.beginPath();
        g.moveTo(0, 8);
        g.lineTo(0, 28);
        g.stroke();
        break;
      case 'rock':
        g.fillStyle = 'rgba(148, 163, 184, 0.2)';
        g.strokeStyle = 'rgba(71, 85, 105, 0.35)';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(0, 0, 24, 14, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        break;
      case 'doodleStar':
        g.strokeStyle = 'rgba(250, 204, 21, 0.35)';
        g.lineWidth = 2.4;
        g.beginPath();
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i * Math.PI * 4) / 5;
          const px = Math.cos(a) * 18;
          const py = Math.sin(a) * 18;
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
        g.stroke();
        break;
      case 'tape':
        g.fillStyle = 'rgba(253, 224, 71, 0.2)';
        g.strokeStyle = 'rgba(202, 138, 4, 0.26)';
        g.lineWidth = 1.5;
        g.fillRect(-34, -10, 68, 20);
        g.strokeRect(-34, -10, 68, 20);
        break;
      case 'paperclip':
        g.strokeStyle = 'rgba(148, 163, 184, 0.34)';
        g.lineWidth = 2.2;
        g.beginPath();
        g.roundRect(-16, -7, 32, 14, 7);
        g.stroke();
        break;
      case 'formula':
        g.fillStyle = 'rgba(241, 245, 249, 0.22)';
        g.font = 'italic 700 22px Georgia, serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(lm.text ?? 'π', 0, 0);
        break;
      case 'chalkSmudge':
        g.fillStyle = 'rgba(255, 255, 255, 0.06)';
        g.beginPath();
        g.ellipse(0, 0, 48, 20, 0, 0, Math.PI * 2);
        g.fill();
        break;
      case 'blueprintCircle':
        g.strokeStyle = 'rgba(186, 230, 253, 0.22)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(0, 0, 38, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.moveTo(-48, 0);
        g.lineTo(48, 0);
        g.moveTo(0, -48);
        g.lineTo(0, 48);
        g.stroke();
        break;
      case 'gear':
        g.strokeStyle = 'rgba(125, 211, 252, 0.22)';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(0, 0, 22, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.arc(0, 0, 9, 0, Math.PI * 2);
        g.stroke();
        break;
      case 'zeroStamp':
        g.strokeStyle = 'rgba(220, 38, 38, 0.26)';
        g.fillStyle = 'rgba(220, 38, 38, 0.24)';
        g.lineWidth = 2.8;
        g.beginPath();
        g.arc(0, 0, 28, 0, Math.PI * 2);
        g.stroke();
        g.font = '900 18px "Microsoft JhengHei", system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(lm.text ?? '0分', 0, 1);
        break;
      case 'redCheck':
        g.strokeStyle = 'rgba(220, 38, 38, 0.25)';
        g.lineWidth = 4;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-16, -16);
        g.lineTo(16, 16);
        g.moveTo(16, -16);
        g.lineTo(-16, 16);
        g.stroke();
        break;
    }
    g.restore();
  }
}

function drawStickmanFigure(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  color: string,
  lineWidth: number,
  animPhase: number,
  isMoving: boolean,
  headFill: string,
  opts: {
    headband?: boolean;
    facing?: number;
    bossKind?: BossKind;
    hatId?: HatId;
    characterId?: CharacterId;
    isNapping?: boolean;
    flash?: boolean;
    slowed?: boolean;
    isShooter?: boolean;
    isBomber?: boolean;
    hopZ?: number;
    squash?: number;
    swingKind?: 'woodensword' | 'scissors' | null;
    swingAngle?: number;
    swingProgress?: number;
    swingDir?: number;
    hasWoodenSword?: boolean;
    woodenSwordEvolved?: boolean;
    swordAimAngle?: number;
    meleeHitFlash?: boolean;
    bossAttacking?: boolean;
    hitTilt?: number;
    recoilProg?: number;
    airborne?: boolean;
    jumpVz?: number;
    jumpSquash?: number;
    skipShadow?: boolean;
  } = {}
): void {
  const stroke = opts.flash ? '#fef08a' : opts.slowed ? '#38bdf8' : color;
  const swing = isMoving ? Math.sin(animPhase) * 0.68 : 0.12;
  const armSwing = isMoving ? Math.sin(animPhase + Math.PI) * 0.62 : 0.22;
  const recoilBob = opts.recoilProg !== undefined ? Math.abs(Math.sin(opts.recoilProg * Math.PI * 2)) * 3.2 : 0;
  const bob = opts.airborne ? 0 : (isMoving ? Math.abs(Math.sin(animPhase)) * 2.8 : Math.sin(animPhase * 0.6) * 1.1) + recoilBob;
  const hopZ = opts.hopZ ?? 0;
  const sq = opts.squash ?? 0;
  const jSq = opts.jumpSquash ?? 0;
  const sx = 1 + sq * 0.42 + jSq * 0.55;
  const sy = 1 - sq * 0.32 - jSq * 0.45;
  const f = opts.facing ?? 1;

  // Anchored 2.5D contact shadow + directional cast shadow on floor
  if (!opts.skipShadow) {
    const shScale = Math.max(0.45, 1 - hopZ / 120);
    g.save();
    g.translate(x, y + 20 * scale);
    g.scale(scale * shScale, scale * shScale);
    // Soft directional sunlit cast shadow
    g.fillStyle = 'rgba(15, 23, 42, 0.13)';
    g.beginPath();
    g.ellipse(8 + hopZ * 0.16, 2, 14, 5.2, 0.2, 0, Math.PI * 2);
    g.fill();
    // Crisp dark contact shadow under feet
    g.fillStyle = 'rgba(15, 23, 42, 0.26)';
    g.beginPath();
    g.ellipse(0, 0, 10, 4.2, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  g.save();
  // Pivot from feet so squash-and-stretch, hit tilt, and air-leap lean stay grounded!
  const footY = y + 20 * scale;
  g.translate(x, footY - bob * scale - hopZ);
  if (opts.airborne) {
    const airLean = Math.max(-0.28, Math.min(0.28, -(opts.jumpVz ?? 0) / 1450)) * f;
    g.rotate(airLean);
  } else if (opts.hitTilt) {
    g.rotate(opts.hitTilt);
  }
  g.scale(scale * sx, scale * sy);
  g.translate(0, -20);

  g.strokeStyle = stroke;
  g.lineWidth = lineWidth;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // Head
  g.fillStyle = opts.flash ? '#fff' : headFill;
  g.beginPath();
  g.arc(0, -14, 8.5, 0, Math.PI * 2);
  g.fill();
  g.stroke();

  if (opts.headband) {
    g.strokeStyle = opts.flash ? '#fff' : '#ef4444';
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(-8.5, -17);
    g.lineTo(8.5, -17);
    g.stroke();
    g.beginPath();
    g.moveTo(-8 * f, -17);
    g.quadraticCurveTo(
      -17 * f,
      -15 + Math.sin(animPhase * 1.4) * 4,
      -23 * f,
      -11 + Math.cos(animPhase * 1.2) * 5
    );
    g.stroke();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  }

  if (opts.bossKind === 'bully') {
    g.fillStyle = '#dc2626';
    g.strokeStyle = '#7f1d1d';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(0, -17, 8.8, Math.PI, 0);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-7 * f, -17);
    g.lineTo(-16 * f, -15);
    g.lineWidth = 2.8;
    g.stroke();
    g.strokeStyle = '#1e293b';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(-5, -16);
    g.lineTo(-1, -13.5);
    g.moveTo(5, -16);
    g.lineTo(1, -13.5);
    g.stroke();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  } else if (opts.bossKind === 'monitor') {
    g.fillStyle = '#fef3c7';
    g.strokeStyle = '#7c3aed';
    g.lineWidth = 1.6;
    g.fillRect(-7.5, -36, 15, 13);
    g.strokeRect(-7.5, -36, 15, 13);
    g.fillStyle = '#5b21b6';
    g.fillRect(-3.5, -38, 7, 3);
    g.fillStyle = '#7c3aed';
    g.font = '900 9px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('記', 0, -29.2);
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  } else if (opts.bossKind === 'homeroom') {
    g.fillStyle = '#334155';
    g.strokeStyle = '#0f172a';
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(-4 * f, -23.5, 4.2, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.65)';
    g.strokeStyle = '#1e293b';
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(-3.5, -14, 2.8, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(3.5, -14, 2.8, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-0.7, -14);
    g.lineTo(0.7, -14);
    g.stroke();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  } else if (opts.bossKind === 'dean') {
    g.strokeStyle = '#1e293b';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(-6, -17.5);
    g.lineTo(-1, -15);
    g.moveTo(6, -17.5);
    g.lineTo(1, -15);
    g.stroke();
    g.fillStyle = '#f97316';
    g.strokeStyle = '#7c2d12';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(-6, -28);
    g.lineTo(6, -33);
    g.lineTo(6, -23);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#fef3c7';
    g.fillRect(-9, -29.5, 4, 3);
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  } else if (opts.bossKind === 'instructor') {
    g.fillStyle = '#166534';
    g.strokeStyle = '#052e16';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(-9, -19);
    g.lineTo(-11, -28);
    g.lineTo(0, -31);
    g.lineTo(11, -28);
    g.lineTo(9, -19);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#052e16';
    g.beginPath();
    g.moveTo(-10, -19);
    g.lineTo(10, -19);
    g.lineTo(11 * f, -16);
    g.lineTo(-8 * f, -16);
    g.closePath();
    g.fill();
    g.fillStyle = '#facc15';
    g.beginPath();
    g.arc(0, -25, 2.6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  } else if (opts.bossKind === 'auntie') {
    g.fillStyle = '#f472b6';
    g.strokeStyle = '#9d174d';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(0, -21, 9.5, Math.PI, 0);
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = '#be185d';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-6, -24);
    g.lineTo(6, -24);
    g.stroke();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  } else if (opts.bossKind === 'science') {
    g.fillStyle = '#2dd4bf';
    g.strokeStyle = '#115e59';
    g.lineWidth = 1.6;
    g.fillRect(-8.5, -17, 17, 6);
    g.strokeRect(-8.5, -17, 17, 6);
    g.fillStyle = '#fef08a';
    g.beginPath();
    g.arc(5 * f, -27, 3.2, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  } else if (opts.bossKind === 'principal') {
    g.fillStyle = '#facc15';
    g.strokeStyle = '#854d0e';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(-9, -22);
    g.lineTo(-10, -32);
    g.lineTo(-3, -26);
    g.lineTo(0, -34);
    g.lineTo(4, -26);
    g.lineTo(10, -32);
    g.lineTo(9, -22);
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  }

  // Body
  g.beginPath();
  g.moveTo(0, -5.5);
  g.lineTo(0, 7);
  g.stroke();

  // Arms
  g.beginPath();
  g.moveTo(0, -2);
  g.lineTo(Math.sin(armSwing) * 12 + (opts.isShooter ? 5 : 0), 6 + Math.cos(armSwing) * 4);
  g.moveTo(0, -2);
  g.lineTo(-Math.sin(armSwing) * 12, 6 + Math.cos(armSwing) * 4);
  g.stroke();

  // Physical Held Melee Weapon (Wooden Sword always held in ready stance + dynamic swings!)
  if (opts.swingKind === 'woodensword' && opts.swingProgress !== undefined) {
    const t = opts.swingProgress;
    const dir = opts.swingDir ?? 1;
    // Fast ease-out whip sweep across the arc!
    const ease = 1 - Math.pow(1 - t, 3);
    const sweep = (opts.swingAngle ?? 0) + (ease - 0.5) * 2.1 * dir;
    const flash = Boolean(opts.meleeHitFlash);
    const evo = Boolean(opts.woodenSwordEvolved);
    g.save();
    g.translate(0, -1);
    g.rotate(sweep);
    // Wrapped handle (tsuka)
    g.fillStyle = evo ? '#7c2d12' : '#1e293b';
    g.fillRect(-10, -2.5, 13, 5);
    // Round wooden guard (tsuba)
    g.fillStyle = evo ? '#facc15' : '#78350f';
    g.beginPath();
    g.roundRect(2, -6, 4, 12, 2);
    g.fill();
    // Curved cedar wooden blade (bokken)
    g.fillStyle = flash ? '#ffffff' : evo ? '#f97316' : '#d97706';
    g.strokeStyle = flash ? '#fef08a' : evo ? '#fef08a' : '#78350f';
    g.lineWidth = flash ? 2.4 : 1.7;
    g.beginPath();
    g.moveTo(6, -3.5);
    g.quadraticCurveTo(28, -5.2, 46, -2.5);
    g.lineTo(48, 0.2);
    g.quadraticCurveTo(28, 1.5, 6, 3.2);
    g.closePath();
    g.fill();
    g.stroke();
    // Crisp light bevel ridge along blade edge
    g.strokeStyle = flash ? '#fef08a' : evo ? '#fef08a' : '#fde68a';
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(8, -2.2);
    g.quadraticCurveTo(28, -3.6, 45, -1.6);
    g.stroke();
    g.restore();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  } else if (opts.swingKind && opts.swingProgress !== undefined) {
    const t = opts.swingProgress; // 0 (start) -> 1 (end)
    g.save();
    g.translate(0, -1);
    const swingAng = opts.swingAngle ?? 0;
    if (opts.swingKind === 'scissors') {
      const sweep = swingAng + (t - 0.5) * 2.1;
      g.rotate(sweep);
      g.fillStyle = '#e2e8f0';
      g.strokeStyle = '#475569';
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(8, -2);
      g.lineTo(36, -5);
      g.lineTo(38, 0);
      g.lineTo(8, 2);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#f43f5e';
      g.beginPath();
      g.arc(9, -4, 4, 0, Math.PI * 2);
      g.arc(9, 4, 4, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  } else if (opts.hasWoodenSword) {
    // Ready stance holding the wooden sword (木刀)
    const evo = Boolean(opts.woodenSwordEvolved);
    const stanceAng = (opts.swordAimAngle ?? 0) - 0.55 * f;
    g.save();
    g.translate(4 * f, -1);
    g.rotate(stanceAng);
    g.fillStyle = evo ? '#7c2d12' : '#1e293b';
    g.fillRect(-6, -2.2, 10, 4.4);
    g.fillStyle = evo ? '#facc15' : '#78350f';
    g.beginPath();
    g.roundRect(3, -5, 3.5, 10, 1.5);
    g.fill();
    g.fillStyle = evo ? '#f97316' : '#d97706';
    g.strokeStyle = evo ? '#fef08a' : '#78350f';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(6.5, -2.8);
    g.quadraticCurveTo(22, -4.4, 36, -2);
    g.lineTo(37.5, 0.2);
    g.quadraticCurveTo(22, 1.4, 6.5, 2.8);
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = evo ? '#fef08a' : '#fde68a';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(8, -1.7);
    g.quadraticCurveTo(22, -3, 35, -1.2);
    g.stroke();
    g.restore();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  }

  // Player unlockable hats
  if (!opts.bossKind && opts.hatId && opts.hatId !== 'none') {
    if (opts.hatId === 'sunglasses') {
      g.fillStyle = '#0f172a';
      g.fillRect(-7.5, -16.5, 6.2, 4.4);
      g.fillRect(1.3, -16.5, 6.2, 4.4);
      g.fillRect(-1.5, -15.5, 3, 1.5);
    } else if (opts.hatId === 'afro') {
      g.fillStyle = '#1e293b';
      g.beginPath();
      g.arc(0, -21.5, 11.5, Math.PI * 0.9, Math.PI * 2.1);
      g.fill();
      g.arc(-8, -19, 5, 0, Math.PI * 2);
      g.arc(8, -19, 5, 0, Math.PI * 2);
      g.fill();
    } else if (opts.hatId === 'gradcap') {
      g.fillStyle = '#0f172a';
      g.beginPath();
      g.moveTo(0, -29);
      g.lineTo(13, -24);
      g.lineTo(0, -19);
      g.lineTo(-13, -24);
      g.closePath();
      g.fill();
      g.strokeStyle = '#facc15';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(10, -24);
      g.lineTo(12, -16);
      g.stroke();
    } else if (opts.hatId === 'crownMini') {
      g.fillStyle = '#facc15';
      g.strokeStyle = '#854d0e';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(-7, -21.5);
      g.lineTo(-8, -29);
      g.lineTo(-2.5, -24.5);
      g.lineTo(0, -31);
      g.lineTo(2.5, -24.5);
      g.lineTo(8, -29);
      g.lineTo(7, -21.5);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  }

  if (opts.isNapping) {
    g.fillStyle = '#a855f7';
    g.font = '900 10px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('Zzz', 10, -27);
  }

  // Boss torso accessories
  if (opts.bossKind === 'monitor') {
    g.fillStyle = '#dc2626';
    g.fillRect(Math.sin(armSwing) * 6 - 3, 1.5 + Math.cos(armSwing) * 2, 6, 3.6);
  } else if (opts.bossKind === 'dean') {
    g.fillStyle = '#facc15';
    g.beginPath();
    g.arc(0, -1, 2.8, 0, Math.PI * 2);
    g.fill();
  } else if (opts.bossKind === 'auntie') {
    g.fillStyle = '#be185d';
    g.beginPath();
    g.moveTo(-4, -3);
    g.lineTo(4, -3);
    g.lineTo(6, 7);
    g.lineTo(-6, 7);
    g.closePath();
    g.fill();
  } else if (opts.bossKind === 'principal') {
    g.fillStyle = '#dc2626';
    g.beginPath();
    g.moveTo(0, -5);
    g.lineTo(-2.6, 2.5);
    g.lineTo(0, 6.2);
    g.lineTo(2.6, 2.5);
    g.closePath();
    g.fill();
  }

  // Signature Handheld Weapons for all 8 Campus Bosses!
  if (opts.bossKind) {
    const atk = Boolean(opts.bossAttacking);
    const wAng = atk ? Math.sin(animPhase * 3.5) * 0.45 - 0.15 : Math.sin(armSwing) * 0.16;
    g.save();
    g.translate(6 * f, 1);
    g.scale(f, 1);
    g.rotate(wAng);
    if (opts.bossKind === 'bully') {
      // Wooden baseball bat
      g.fillStyle = '#b45309';
      g.strokeStyle = '#451a03';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-2, -1.6);
      g.lineTo(22, -4.4);
      g.quadraticCurveTo(27, -4.4, 27, 0);
      g.quadraticCurveTo(27, 4.4, 22, 4.4);
      g.lineTo(-2, 1.6);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#1e293b';
      g.fillRect(-2, -1.6, 7, 3.2);
    } else if (opts.bossKind === 'monitor') {
      // Clipboard + red discipline pen
      g.fillStyle = '#fde68a';
      g.strokeStyle = '#5b21b6';
      g.lineWidth = 1.4;
      g.fillRect(0, -9, 13, 16);
      g.strokeRect(0, -9, 13, 16);
      g.fillStyle = '#ef4444';
      g.fillRect(7, -14, 2.6, 15);
    } else if (opts.bossKind === 'homeroom') {
      // Bamboo teacher pointer / love-hand wand
      g.strokeStyle = '#dc2626';
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(-2, 0);
      g.lineTo(26, -6);
      g.stroke();
      g.fillStyle = '#fca5a5';
      g.beginPath();
      g.arc(27, -6.3, 3.2, 0, Math.PI * 2);
      g.fill();
    } else if (opts.bossKind === 'dean') {
      // Megaphone horn
      g.fillStyle = '#f97316';
      g.strokeStyle = '#7c2d12';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, -3);
      g.lineTo(15, -9);
      g.lineTo(15, 7);
      g.lineTo(0, 1);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#fff';
      g.fillRect(14, -9, 2.5, 16);
    } else if (opts.bossKind === 'auntie') {
      // Giant silver tea-egg soup ladle
      g.strokeStyle = '#94a3b8';
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(-2, 0);
      g.lineTo(21, -3);
      g.stroke();
      g.fillStyle = '#cbd5e1';
      g.strokeStyle = '#334155';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(23, -1, 5.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    } else if (opts.bossKind === 'instructor') {
      // Big inspection scissors
      g.strokeStyle = '#e2e8f0';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(2, 0);
      g.lineTo(22, -6);
      g.moveTo(2, 0);
      g.lineTo(22, 5);
      g.stroke();
      g.fillStyle = '#dc2626';
      g.beginPath();
      g.arc(1, -3.5, 3, 0, Math.PI * 2);
      g.arc(1, 3.5, 3, 0, Math.PI * 2);
      g.fill();
    } else if (opts.bossKind === 'science') {
      // Bubbling Erlenmeyer flask
      g.fillStyle = '#ccfbf1';
      g.strokeStyle = '#0f766e';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(4, -9);
      g.lineTo(10, -9);
      g.lineTo(16, 6);
      g.lineTo(-2, 6);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#2dd4bf';
      g.beginPath();
      g.moveTo(1, 0);
      g.lineTo(13, 0);
      g.lineTo(15.5, 5.5);
      g.lineTo(-1.5, 5.5);
      g.closePath();
      g.fill();
    } else if (opts.bossKind === 'principal') {
      // Golden assembly microphone
      g.fillStyle = '#1e293b';
      g.fillRect(2, -2, 12, 4);
      g.fillStyle = '#facc15';
      g.strokeStyle = '#854d0e';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(16, 0, 5.2, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.strokeStyle = '#1e293b';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(2, 2);
      g.quadraticCurveTo(-4, 10, -2, 16);
      g.stroke();
    }
    g.restore();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  }

  if (opts.isBomber) {
    g.fillStyle = '#fb923c';
    g.beginPath();
    g.arc(0, 0, 5.5, 0, Math.PI * 2);
    g.fill();
  }

  // Legs (dynamic tucked leap in mid-air / rhythmic stumble on backward recoil / normal stride)
  g.beginPath();
  if (opts.airborne) {
    // Front knee tucked forward-up, back leg trailing dynamically!
    g.moveTo(0, 7);
    g.lineTo(8 * f, 12);
    g.lineTo(4 * f, 19);
    g.moveTo(0, 7);
    g.lineTo(-9 * f, 14);
    g.lineTo(-14 * f, 18);
  } else if (opts.recoilProg !== undefined) {
    const step = Math.sin(opts.recoilProg * Math.PI * 2);
    // Braced front foot + stumbling rear foot catching balance
    g.moveTo(0, 7);
    g.lineTo((7 + step * 3) * f, 19);
    g.moveTo(0, 7);
    g.lineTo((-9 - step * 3) * f, 18.5);
  } else {
    g.moveTo(0, 7);
    g.lineTo(Math.sin(swing) * 11, 20);
    g.moveTo(0, 7);
    g.lineTo(-Math.sin(swing) * 11, 20);
  }
  g.stroke();

  // Eyes
  g.fillStyle = opts.flash ? '#0f172a' : stroke;
  g.beginPath();
  g.arc(f * 2.2 - 2.2, -13.5, 1.35, 0, Math.PI * 2);
  g.arc(f * 2.2 + 2.8, -13.5, 1.35, 0, Math.PI * 2);
  g.fill();

  g.restore();
}

function drawSpringpad(g: CanvasRenderingContext2D, d: MapObstacle, time: number): void {
  const ready = d.cooldown <= 0;
  const bounce = ready ? Math.sin(time * 7 + d.id) * 2.5 : 0;
  g.save();
  // Cast ground shadow
  g.fillStyle = 'rgba(15, 23, 42, 0.2)';
  g.beginPath();
  g.roundRect(d.x + 4, d.y + 6, d.w, d.h, 10);
  g.fill();
  // Extruded side thickness
  g.fillStyle = ready ? '#ca8a04' : '#64748b';
  g.beginPath();
  g.roundRect(d.x, d.y + 4, d.w, d.h, 10);
  g.fill();
  // Top pad surface
  g.fillStyle = ready ? '#facc15' : '#94a3b8';
  g.strokeStyle = ready ? '#1e40af' : '#475569';
  g.lineWidth = 2.8;
  g.beginPath();
  g.roundRect(d.x, d.y - 4 + bounce, d.w, d.h - 2, 10);
  g.fill();
  g.stroke();
  // Blue eraser sleeve
  g.fillStyle = ready ? '#2563eb' : '#64748b';
  g.fillRect(d.x + 4, d.y - 4 + bounce + d.h * 0.52, d.w - 8, d.h * 0.34);
  g.fillStyle = '#fff';
  g.font = '900 13px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(ready ? '▲ 彈跳 ▲' : '充能中', d.x + d.w / 2, d.y - 4 + bounce + d.h * 0.3);
  g.restore();
}

function drawSingleObstacle25D(g: CanvasRenderingContext2D, d: MapObstacle, time: number): void {
  g.save();
  const flash = d.hitFlash > 0;

  if (d.kind === 'desk') {
    const ext = 18;
    const palette =
      d.style === 'chalk'
        ? { top: '#6d5844', front: '#4a3b2e', leg: '#334155', edge: '#cbd5e1', chair: '#475569' }
        : d.style === 'drafting'
          ? { top: '#254a76', front: '#172f4d', leg: '#0f172a', edge: '#7dd3fc', chair: '#334155' }
          : d.style === 'exam'
            ? { top: '#ebd9b8', front: '#c2a67a', leg: '#78350f', edge: '#78350f', chair: '#64748b' }
            : { top: '#dfa96e', front: '#b37d47', leg: '#713f12', edge: '#713f12', chair: '#64748b' };

    // Ground directional cast shadow
    g.fillStyle = 'rgba(15, 23, 42, 0.22)';
    g.beginPath();
    g.roundRect(d.x + 8, d.y + 8, d.w, d.h + 4, 6);
    g.fill();

    // Wooden legs touching floor
    g.fillStyle = palette.leg;
    g.fillRect(d.x + 7, d.y + d.h - ext, 7, ext);
    g.fillRect(d.x + d.w - 14, d.y + d.h - ext, 7, ext);

    // Front chair backrest peeking from bottom edge
    const cw = Math.round(d.w * 0.42);
    const cx = d.x + (d.w - cw) / 2;
    g.fillStyle = palette.chair;
    g.strokeStyle = palette.edge;
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(cx, d.y + d.h - 14, cw, 16, 4);
    g.fill();
    g.stroke();

    // Extruded desk drawer front face
    g.fillStyle = flash ? '#fde047' : palette.front;
    g.strokeStyle = palette.edge;
    g.lineWidth = 2.2;
    g.beginPath();
    g.roundRect(d.x, d.y + d.h - ext - 12, d.w, 16, 3);
    g.fill();
    g.stroke();
    // Drawer slot highlight
    g.fillStyle = 'rgba(15, 23, 42, 0.32)';
    g.fillRect(d.x + 14, d.y + d.h - ext - 6, d.w - 28, 5);

    // Elevated desk top surface
    const topY = d.y - ext;
    g.fillStyle = flash ? '#fef08a' : palette.top;
    g.strokeStyle = d.fragile ? '#f59e0b' : palette.edge;
    g.lineWidth = d.fragile ? 3 : 2.6;
    g.beginPath();
    g.roundRect(d.x, topY, d.w, d.h - 6, 6);
    g.fill();
    g.stroke();

    // Top specular rim highlight
    g.fillStyle = 'rgba(255, 255, 255, 0.22)';
    g.fillRect(d.x + 4, topY + 2, d.w - 8, 4);

    // Paper sheet on desk top
    g.fillStyle = d.style === 'drafting' ? 'rgba(224,242,254,0.88)' : 'rgba(255,255,255,0.86)';
    g.fillRect(d.x + 14, topY + 9, 26, 26);

    if (d.style === 'exam' && d.seatNo !== undefined) {
      g.fillStyle = '#991b1b';
      g.font = '900 12px system-ui, sans-serif';
      g.textAlign = 'right';
      g.textBaseline = 'middle';
      g.fillText(`#${String(d.seatNo).padStart(2, '0')}`, d.x + d.w - 10, topY + (d.h - 6) / 2);
    }
    if (d.fragile) {
      const shine = 0.55 + 0.45 * Math.sin(time * 5 + d.id);
      g.fillStyle = `rgba(250, 204, 21, ${shine})`;
      g.fillRect(d.x + d.w / 2 - 14, topY + d.h - 11, 28, 4);
    }
  } else if (d.kind === 'bookshelf') {
    const ext = 34;
    g.fillStyle = 'rgba(15, 23, 42, 0.26)';
    g.beginPath();
    g.roundRect(d.x + 10, d.y + 8, d.w, d.h + 4, 6);
    g.fill();

    // Front tall bookcase cabinet
    g.fillStyle = flash ? '#fde047' : '#78350f';
    g.strokeStyle = '#451a03';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(d.x, d.y + d.h - ext - 12, d.w, ext + 12, 4);
    g.fill();
    g.stroke();

    // Two shelves of colorful book spines
    const colors = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#fb923c', '#06b6d4'];
    const shelfY1 = d.y + d.h - ext - 5;
    const shelfY2 = shelfY1 + 20;
    g.fillStyle = '#451a03';
    g.fillRect(d.x + 6, shelfY1, d.w - 12, 16);
    g.fillRect(d.x + 6, shelfY2, d.w - 12, 16);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = colors[(i + d.id) % colors.length];
      g.fillRect(d.x + 9 + i * 12.2, shelfY1 + 2, 9.5, 13);
      g.fillStyle = colors[(i + d.id + 3) % colors.length];
      g.fillRect(d.x + 9 + i * 12.2, shelfY2 + 2, 9.5, 13);
    }

    // Top flat wood cap
    g.fillStyle = flash ? '#fef08a' : '#92400e';
    g.strokeStyle = '#451a03';
    g.lineWidth = 2.6;
    g.beginPath();
    g.roundRect(d.x, d.y - ext, d.w, 22, 4);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(d.x + 4, d.y - ext + 3, d.w - 8, 4);
  } else if (d.kind === 'vending') {
    const ext = 38;
    g.fillStyle = 'rgba(15, 23, 42, 0.28)';
    g.beginPath();
    g.roundRect(d.x + 10, d.y + 8, d.w, d.h + 4, 8);
    g.fill();

    // Tall body
    g.fillStyle = flash ? '#fde047' : '#be185d';
    g.strokeStyle = '#831843';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(d.x, d.y - ext + 16, d.w, d.h + ext - 16, 6);
    g.fill();
    g.stroke();

    // Glass display & tiny cans
    g.fillStyle = '#fdf2f8';
    g.fillRect(d.x + 8, d.y - ext + 22, d.w - 16, 36);
    const canColors = ['#ef4444', '#38bdf8', '#22c55e', '#facc15'];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        g.fillStyle = canColors[(c + r) % canColors.length];
        g.fillRect(d.x + 12 + c * 10, d.y - ext + 27 + r * 15, 7, 11);
      }
    }
    // Dispenser slot
    g.fillStyle = '#1e293b';
    g.fillRect(d.x + 10, d.y + d.h - 14, d.w - 20, 9);

    // Top roof cap
    g.fillStyle = flash ? '#fef08a' : '#f472b6';
    g.strokeStyle = '#831843';
    g.lineWidth = 2.6;
    g.beginPath();
    g.roundRect(d.x, d.y - ext, d.w, 19, 6);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.3)';
    g.fillRect(d.x + 5, d.y - ext + 3, d.w - 10, 4);
  } else if (d.kind === 'watercooler') {
    const cx = d.x + d.w / 2;
    g.fillStyle = 'rgba(15, 23, 42, 0.24)';
    g.beginPath();
    g.ellipse(cx + 6, d.y + d.h, d.w * 0.48, 10, 0, 0, Math.PI * 2);
    g.fill();
    // White cabinet body
    g.fillStyle = flash ? '#fef08a' : '#e2e8f0';
    g.strokeStyle = '#0284c7';
    g.lineWidth = 2.6;
    g.beginPath();
    g.roundRect(d.x + 4, d.y - 2, d.w - 8, d.h + 2, 5);
    g.fill();
    g.stroke();
    // Red & Blue taps
    g.fillStyle = '#ef4444';
    g.fillRect(cx - 10, d.y + 12, 6, 8);
    g.fillStyle = '#2563eb';
    g.fillRect(cx + 4, d.y + 12, 6, 8);
    // 3D translucent water jug on top
    g.fillStyle = '#38bdf8';
    g.strokeStyle = '#0369a1';
    g.lineWidth = 2.2;
    g.beginPath();
    g.roundRect(d.x + 6, d.y - 30, d.w - 12, 30, 11);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.65)';
    g.beginPath();
    g.ellipse(cx - 5, d.y - 20 + Math.sin(time * 4 + d.id) * 1.5, 4, 8, -0.2, 0, Math.PI * 2);
    g.fill();
  } else if (d.kind === 'trashcan') {
    const cx = d.x + d.w / 2;
    const baseY = d.y + d.h - 4;
    const r = d.w * 0.44;
    g.fillStyle = 'rgba(15, 23, 42, 0.24)';
    g.beginPath();
    g.ellipse(cx + 7, baseY + 2, r * 1.08, 9, 0, 0, Math.PI * 2);
    g.fill();
    // Cylinder body
    g.fillStyle = flash ? '#fef08a' : '#64748b';
    g.strokeStyle = '#1e293b';
    g.lineWidth = 2.6;
    g.beginPath();
    g.roundRect(cx - r, baseY - 26, r * 2, 26, 7);
    g.fill();
    g.stroke();
    // Top rim ellipse
    g.fillStyle = '#94a3b8';
    g.beginPath();
    g.ellipse(cx, baseY - 24, r, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // Crumpled paper balls inside
    g.fillStyle = '#f8fafc';
    g.beginPath();
    g.arc(cx - 6, baseY - 25, 5.5, 0, Math.PI * 2);
    g.arc(cx + 6, baseY - 23, 5, 0, Math.PI * 2);
    g.fill();
    g.font = '12px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('💨踢', cx, baseY - 39);
  } else if (d.kind === 'alcohollamp') {
    const cx = d.x + d.w / 2;
    const baseY = d.y + d.h - 4;
    g.fillStyle = 'rgba(15, 23, 42, 0.22)';
    g.beginPath();
    g.ellipse(cx + 5, baseY + 2, 18, 7, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = flash ? '#fef08a' : '#fff7ed';
    g.strokeStyle = '#ea580c';
    g.lineWidth = 2.6;
    g.beginPath();
    g.roundRect(cx - 15, baseY - 18, 30, 18, 8);
    g.fill();
    g.stroke();
    const fl = Math.sin(time * 16 + d.id) * 2;
    g.font = '22px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🔥', cx, baseY - 25 + fl);
  } else if (d.kind === 'beaker') {
    const cx = d.x + d.w / 2;
    const baseY = d.y + d.h - 4;
    g.fillStyle = 'rgba(15, 23, 42, 0.22)';
    g.beginPath();
    g.ellipse(cx + 5, baseY + 2, 18, 7, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = flash ? '#fef08a' : '#ccfbf1';
    g.strokeStyle = '#0d9488';
    g.lineWidth = 2.6;
    g.beginPath();
    g.roundRect(cx - 15, baseY - 22, 30, 22, 6);
    g.fill();
    g.stroke();
    g.fillStyle = '#2dd4bf';
    g.beginPath();
    g.ellipse(cx, baseY - 20, 13, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.font = '18px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🧪', cx, baseY - 13);
  } else if (d.kind === 'extinguisher') {
    const cx = d.x + d.w / 2;
    const baseY = d.y + d.h - 4;
    const r = d.w * 0.4;
    g.fillStyle = 'rgba(15, 23, 42, 0.24)';
    g.beginPath();
    g.ellipse(cx + 6, baseY + 2, r * 1.1, 8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = flash ? '#fef08a' : '#dc2626';
    g.strokeStyle = '#7f1d1d';
    g.lineWidth = 2.4;
    g.beginPath();
    g.roundRect(cx - r, baseY - 30, r * 2, 30, 8);
    g.fill();
    g.stroke();
    g.fillStyle = '#f8fafc';
    g.fillRect(cx - r + 2, baseY - 18, r * 2 - 4, 8);
    g.strokeStyle = '#0f172a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx, baseY - 30);
    g.lineTo(cx, baseY - 36);
    g.lineTo(cx + 12, baseY - 34);
    g.stroke();
    g.font = '14px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('❄️', cx, baseY - 14);
  } else if (d.kind === 'waxfloor') {
    return;
  } else {
    // dustcan (3D red explosive drum)
    const cx = d.x + d.w / 2;
    const baseY = d.y + d.h - 4;
    const r = d.w * 0.44;
    const pulse = 0.65 + 0.35 * Math.sin(time * 6 + d.id);
    g.fillStyle = 'rgba(15, 23, 42, 0.26)';
    g.beginPath();
    g.ellipse(cx + 7, baseY + 2, r * 1.1, 9, 0, 0, Math.PI * 2);
    g.fill();
    // Drum wall
    g.fillStyle = flash ? '#fef08a' : '#b91c1c';
    g.strokeStyle = `rgba(254, 240, 138, ${pulse})`;
    g.lineWidth = 2.8;
    g.beginPath();
    g.roundRect(cx - r, baseY - 28, r * 2, 28, 7);
    g.fill();
    g.stroke();
    // Yellow hazard band
    g.fillStyle = '#facc15';
    g.fillRect(cx - r + 2, baseY - 15, r * 2 - 4, 5);
    // Drum top cap
    g.fillStyle = flash ? '#fef08a' : '#ef4444';
    g.beginPath();
    g.ellipse(cx, baseY - 26, r, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#fef08a';
    g.font = '900 17px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('!', cx, baseY - 26);
  }

  // HP bar floating above damaged obstacle
  if (d.hp < d.maxHp) {
    const bw = Math.max(32, d.w - 10);
    const barY = d.y - (d.kind === 'bookshelf' || d.kind === 'vending' ? 46 : d.kind === 'desk' ? 28 : 38);
    g.fillStyle = 'rgba(15, 23, 42, 0.5)';
    g.fillRect(d.x + (d.w - bw) / 2, barY, bw, 4.5);
    g.fillStyle = d.kind === 'dustcan' ? '#ef4444' : d.kind === 'watercooler' ? '#38bdf8' : '#facc15';
    g.fillRect(d.x + (d.w - bw) / 2, barY, bw * Math.max(0, d.hp / d.maxHp), 4.5);
  }

  g.restore();
}

function drawChest3D(g: CanvasRenderingContext2D, pk: Pickup, time: number): void {
  const bob = Math.sin(time * 5 + pk.bobPhase) * 3.5;
  const glow = 1 + Math.sin(time * 8) * 0.1;
  g.save();
  // Ground shadow
  g.fillStyle = 'rgba(15, 23, 42, 0.28)';
  g.beginPath();
  g.ellipse(pk.x + 2, pk.y + 12, 18, 6.5, 0, 0, Math.PI * 2);
  g.fill();

  g.translate(pk.x, pk.y + bob);
  // Rotating golden aura rays
  g.save();
  g.rotate(time * 1.4);
  g.fillStyle = 'rgba(250, 204, 21, 0.24)';
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-5, -28);
    g.lineTo(5, -28);
    g.closePath();
    g.fill();
  }
  g.restore();

  g.scale(glow, glow);
  // 3D golden pencil box body
  g.fillStyle = '#d97706';
  g.strokeStyle = '#78350f';
  g.lineWidth = 2.6;
  g.beginPath();
  g.roundRect(-16, -6, 32, 16, 4);
  g.fill();
  g.stroke();
  // Lid top face
  g.fillStyle = '#facc15';
  g.beginPath();
  g.roundRect(-17, -14, 34, 11, 4);
  g.fill();
  g.stroke();
  // Silver clasp
  g.fillStyle = '#f8fafc';
  g.fillRect(-4, -5, 8, 6);
  g.restore();
}

export function renderGameFrame(
  g: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  state: RenderState
): void {
  const { camX, camY, shakeX, shakeY, player, stage, zoom, worldViewW, worldViewH } = state;

  g.save();
  g.scale(zoom, zoom);
  g.translate(-camX + shakeX, -camY + shakeY);

  drawStageBackground(g, stage, camX, camY, worldViewW, worldViewH);
  drawLandmarks(g, state.landmarks, camX, camY, worldViewW, worldViewH);

  // Floor watercooler zones
  for (const wz of state.waterZones) {
    if (wz.x < camX - wz.radius || wz.x > camX + worldViewW + wz.radius) continue;
    const alpha = Math.min(1, wz.life / Math.min(0.8, wz.maxLife));
    const ripple = Math.sin(state.time * 4 + wz.x) * 4;
    g.save();
    g.globalAlpha = alpha * 0.42;
    g.fillStyle = '#38bdf8';
    g.beginPath();
    g.ellipse(wz.x, wz.y, wz.radius + ripple, (wz.radius + ripple) * 0.72, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#e0f2fe';
    g.lineWidth = 3;
    g.stroke();
    if (!wz.healedPlayer) {
      g.globalAlpha = alpha * 0.9;
      g.fillStyle = '#0369a1';
      g.font = '900 13px "Microsoft JhengHei", system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('💧 +HP', wz.x, wz.y + 4);
    }
    g.restore();
  }

  // Floor hazard zones (fire, acid & frost)
  for (const hz of state.hazardZones) {
    if (hz.x < camX - hz.radius || hz.x > camX + worldViewW + hz.radius) continue;
    const alpha = Math.min(1, hz.life / Math.min(0.8, hz.maxLife));
    const pulse = Math.sin(state.time * 8 + hz.x) * 6;
    g.save();
    g.globalAlpha = alpha * (hz.kind === 'fire' ? 0.36 : hz.kind === 'frost' ? 0.38 : 0.34);
    g.fillStyle = hz.kind === 'fire' ? '#f97316' : hz.kind === 'frost' ? '#38bdf8' : '#2dd4bf';
    g.beginPath();
    g.ellipse(hz.x, hz.y, hz.radius + pulse, (hz.radius + pulse) * 0.78, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = alpha * 0.85;
    g.strokeStyle = hz.hurtsPlayer
      ? '#ef4444'
      : hz.kind === 'fire'
        ? '#fef08a'
        : hz.kind === 'frost'
          ? '#e0f2fe'
          : '#99f6e4';
    g.lineWidth = hz.hurtsPlayer ? 3.5 : 2.5;
    g.stroke();
    g.font = '20px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(hz.kind === 'fire' ? '🔥' : hz.kind === 'frost' ? '❄️' : '🧪', hz.x, hz.y);
    g.restore();
  }

  // Waxed slippery floors
  for (const ob of state.obstacles) {
    if (ob.kind !== 'waxfloor') continue;
    if (ob.x + ob.w < camX - 40 || ob.x > camX + worldViewW + 40 || ob.y + ob.h < camY - 40 || ob.y > camY + worldViewH + 40) continue;
    g.save();
    g.fillStyle = 'rgba(125, 211, 252, 0.24)';
    g.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    g.lineWidth = 2.5;
    g.setLineDash([10, 6]);
    g.beginPath();
    g.roundRect(ob.x, ob.y, ob.w, ob.h, 14);
    g.fill();
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = 'rgba(255, 255, 255, 0.35)';
    g.beginPath();
    g.moveTo(ob.x + 22, ob.y + 4);
    g.lineTo(ob.x + 58, ob.y + 4);
    g.lineTo(ob.x + 30, ob.y + ob.h - 4);
    g.lineTo(ob.x + 6, ob.y + ob.h - 4);
    g.closePath();
    g.fill();
    g.fillStyle = stage.darkTheme ? '#e0f2fe' : '#0369a1';
    g.font = '900 13px "Microsoft JhengHei", system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('✨ 剛打蠟很滑', ob.x + ob.w / 2, ob.y + ob.h / 2 + 4);
    g.restore();
  }

  // Black Market Vendor Cart & 3 floor purchase pads
  if (state.blackMarket) {
    const bm = state.blackMarket;
    g.save();
    g.fillStyle = 'rgba(15, 23, 42, 0.28)';
    g.beginPath();
    g.ellipse(bm.x, bm.y + 16, 46, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3b0764';
    g.strokeStyle = '#c084fc';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(bm.x - 34, bm.y - 26, 68, 38, 9);
    g.fill();
    g.stroke();
    g.fillStyle = '#fef08a';
    g.font = '900 12px "Microsoft JhengHei", system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(`🕶️ 黑市 ${Math.ceil(bm.timeLeft)}s`, bm.x, bm.y - 34);
    g.font = '24px system-ui, sans-serif';
    g.textBaseline = 'middle';
    g.fillText('🛒', bm.x, bm.y - 6);

    for (const offer of bm.offers) {
      const ox = bm.x + offer.offsetX;
      const oy = bm.y + offer.offsetY;
      g.globalAlpha = offer.bought ? 0.35 : 0.96;
      g.fillStyle = offer.bought ? '#334155' : 'rgba(88, 28, 135, 0.85)';
      g.strokeStyle = offer.bought ? '#64748b' : '#facc15';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(ox, oy, 28, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffff';
      g.font = '18px system-ui, sans-serif';
      g.fillText(offer.icon, ox, oy - 7);
      g.font = '900 11px "Microsoft JhengHei", system-ui, sans-serif';
      g.fillStyle = offer.bought ? '#cbd5e1' : '#fef08a';
      g.fillText(offer.bought ? '✓ 已購' : `${offer.cost}🪙`, ox, oy + 12);
      g.fillStyle = '#f8fafc';
      g.fillText(offer.name, ox, oy + 38);
    }
    g.restore();
  }

  // Nerd Ultimate: Falling giant textbook landing indicators
  for (const bd of state.bookDrops) {
    if (bd.impacted) continue;
    const prog = 1 - Math.max(0, bd.delay / Math.max(0.01, bd.maxDelay));
    g.save();
    g.strokeStyle = 'rgba(239, 68, 68, 0.78)';
    g.fillStyle = 'rgba(239, 68, 68, 0.14)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(bd.x, bd.y, bd.radius, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(bd.x, bd.y, bd.radius * prog, 0, Math.PI * 2);
    g.stroke();
    const fallY = bd.y - (1 - prog) * 380;
    g.font = '56px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('📘', bd.x, fallY);
    g.restore();
  }

  // Tape traps
  for (const t of state.tapeTraps) {
    if (t.x < camX - 100 || t.x > camX + worldViewW + 100 || t.y < camY - 100 || t.y > camY + worldViewH + 100) continue;
    const alpha = Math.min(1, t.life / Math.min(0.8, t.maxLife));
    g.save();
    g.translate(t.x, t.y);
    g.rotate(t.angle);
    g.globalAlpha = alpha * 0.72;
    g.fillStyle = '#fde047';
    g.strokeStyle = t.evolved ? '#0f172a' : '#ca8a04';
    g.lineWidth = t.evolved ? 3 : 2;
    g.fillRect(-t.width / 2, -t.height / 2, t.width, t.height);
    if (t.evolved) {
      g.fillStyle = '#0f172a';
      for (let x = -t.width / 2 + 8; x < t.width / 2; x += 22) {
        g.fillRect(x, -t.height / 2, 10, t.height);
      }
    }
    g.strokeRect(-t.width / 2, -t.height / 2, t.width, t.height);
    g.restore();
  }

  // Ink puddles
  for (const pd of state.inkPuddles) {
    if (pd.x < camX - pd.radius || pd.x > camX + worldViewW + pd.radius) continue;
    const isBlackhole = (pd.pullForce ?? 0) > 0;
    const alpha = Math.min(1, pd.life / Math.min(0.6, pd.maxLife)) * (isBlackhole ? 0.65 : stage.darkTheme ? 0.52 : 0.42);
    g.save();
    if (isBlackhole) {
      g.fillStyle = `rgba(46, 16, 101, ${alpha})`;
      g.beginPath();
      g.ellipse(pd.x, pd.y, pd.radius, pd.radius * 0.76, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = `rgba(192, 132, 252, ${Math.min(1, alpha + 0.25)})`;
      g.lineWidth = 3.5;
      g.beginPath();
      g.arc(pd.x, pd.y, pd.radius * 0.58, state.time * 5, state.time * 5 + Math.PI * 1.4);
      g.stroke();
    } else {
      g.fillStyle = stage.darkTheme ? `rgba(196, 181, 253, ${alpha * 0.55})` : `rgba(15, 23, 42, ${alpha})`;
      g.beginPath();
      g.ellipse(pd.x, pd.y, pd.radius, pd.radius * 0.72, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = stage.darkTheme ? `rgba(221, 214, 254, ${alpha})` : `rgba(30, 41, 59, ${alpha * 1.1})`;
      g.lineWidth = 2;
      g.stroke();
    }
    g.restore();
  }

  // Campus Broadcast Event floor overlays (quiz circles & sweep telegraph)
  if (state.campusEvent?.kind === 'popQuiz' && state.campusEvent.quizCircles) {
    for (const c of state.campusEvent.quizCircles) {
      const pulse = 1 + Math.sin(state.time * 5 + c.x) * 0.04;
      g.save();
      g.translate(c.x, c.y);
      g.fillStyle = c.holdTimer > 0 ? 'rgba(56, 189, 248, 0.28)' : 'rgba(250, 204, 21, 0.18)';
      g.strokeStyle = '#facc15';
      g.lineWidth = 4;
      g.setLineDash([10, 6]);
      g.beginPath();
      g.arc(0, 0, c.radius * pulse, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.setLineDash([]);
      if (c.holdTimer > 0) {
        const pct = Math.min(1, c.holdTimer / 1.25);
        g.strokeStyle = '#22c55e';
        g.lineWidth = 6;
        g.beginPath();
        g.arc(0, 0, c.radius - 6, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = stage.darkTheme ? '#fef08a' : '#0f172a';
      g.font = '900 22px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(c.label, 0, -10);
      g.font = '900 15px "Microsoft JhengHei", system-ui, sans-serif';
      g.fillText(c.text, 0, 14);
      g.restore();
    }
  }
  if (state.campusEvent?.kind === 'cleaningSweep' && state.campusEvent.sweeps) {
    for (const sw of state.campusEvent.sweeps) {
      g.save();
      if (sw.telegraph > 0) {
        g.fillStyle = 'rgba(239, 68, 68, 0.16)';
        g.strokeStyle = 'rgba(239, 68, 68, 0.72)';
        g.lineWidth = 3;
        g.setLineDash([14, 10]);
        g.fillRect(camX, sw.y - sw.h / 2, worldViewW, sw.h);
        g.strokeRect(camX, sw.y - sw.h / 2, worldViewW, sw.h);
        g.fillStyle = '#ef4444';
        g.font = '900 18px "Microsoft JhengHei", system-ui, sans-serif';
        g.textAlign = 'center';
        g.fillText(`🧹 巨型掃把即將橫掃 (${sw.telegraph.toFixed(1)}s)`, camX + worldViewW / 2, sw.y + 6);
      } else {
        g.fillStyle = 'rgba(217, 119, 6, 0.9)';
        g.strokeStyle = '#78350f';
        g.lineWidth = 4;
        g.beginPath();
        g.roundRect(sw.x - sw.w / 2, sw.y - sw.h / 2, sw.w, sw.h, 12);
        g.fill();
        g.stroke();
        g.font = '44px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('🧹', sw.x, sw.y);
      }
      g.restore();
    }
  }

  // Floor springpads
  for (const ob of state.obstacles) {
    if (ob.kind !== 'springpad') continue;
    if (ob.x + ob.w < camX - 40 || ob.x > camX + worldViewW + 40 || ob.y + ob.h < camY - 40 || ob.y > camY + worldViewH + 40) continue;
    drawSpringpad(g, ob, state.time);
  }

  // Boss dash telegraph lines (floor layer)
  for (const e of state.enemies) {
    if (
      e.isBoss &&
      e.telegraphTimer > 0 &&
      (e.bossKind === 'bully' ||
        e.bossKind === 'homeroom' ||
        e.bossKind === 'auntie' ||
        e.bossKind === 'principal')
    ) {
      g.save();
      g.strokeStyle = 'rgba(239, 68, 68, 0.58)';
      g.lineWidth = 10;
      g.setLineDash([12, 8]);
      g.beginPath();
      g.moveTo(e.x, e.y);
      g.lineTo(e.x + Math.cos(e.telegraphAngle) * 280, e.y + Math.sin(e.telegraphAngle) * 280);
      g.stroke();
      g.restore();
    }
  }

  // Magnet ring (floor perspective ellipse)
  g.save();
  g.strokeStyle = stage.darkTheme ? 'rgba(125, 211, 252, 0.14)' : 'rgba(37, 99, 235, 0.08)';
  g.lineWidth = 1.5;
  g.setLineDash([6, 10]);
  g.beginPath();
  g.arc(player.x, player.y, state.magnetRadius, 0, Math.PI * 2);
  g.stroke();
  g.restore();

  // Floor pickups (xp, coin, heal, magnet) with soft shadows
  for (const pk of state.pickups) {
    if (pk.kind === 'chest') continue; // chests render in Y-sorted 3D layer!
    if (pk.x < camX - 30 || pk.x > camX + worldViewW + 30 || pk.y < camY - 30 || pk.y > camY + worldViewH + 30) continue;
    const bob = Math.sin(state.time * 5 + pk.bobPhase) * 2.5;
    g.save();
    g.fillStyle = 'rgba(15, 23, 42, 0.18)';
    g.beginPath();
    g.ellipse(pk.x + 1, pk.y + 8, pk.kind === 'heal' || pk.kind === 'magnet' ? 9 : 6, 2.8, 0, 0, Math.PI * 2);
    g.fill();
    if (pk.kind === 'xp') {
      const size = pk.value >= 25 ? 8.5 : 6.5;
      g.fillStyle = pk.value >= 25 ? '#a855f7' : '#3b82f6';
      g.strokeStyle = '#fff';
      g.lineWidth = 1.6;
      g.translate(pk.x, pk.y + bob);
      g.rotate(Math.PI / 4);
      g.fillRect(-size / 2, -size / 2, size, size);
      g.strokeRect(-size / 2, -size / 2, size, size);
    } else if (pk.kind === 'coin') {
      g.translate(pk.x, pk.y + bob);
      g.fillStyle = '#facc15';
      g.strokeStyle = '#a16207';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, 7, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#854d0e';
      g.font = '900 8px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('$', 0, 0.5);
    } else if (pk.kind === 'heal') {
      g.font = '20px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🍗', pk.x, pk.y + bob);
    } else {
      g.font = '20px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🧲', pk.x, pk.y + bob);
    }
    g.restore();
  }

  // Dash & Fever afterimages
  for (const dg of state.dashGhosts) {
    const a = Math.max(0, dg.life / dg.maxLife) * 0.48;
    g.save();
    g.globalAlpha = a;
    drawStickmanFigure(
      g,
      dg.x,
      dg.y,
      1.05,
      dg.color ?? '#38bdf8',
      3.1,
      dg.animPhase,
      true,
      stage.bgColor,
      { facing: dg.facing, skipShadow: true }
    );
    g.restore();
  }

  // === True 2.5D Y-Sorted Depth Layer ===
  type DepthItem = { sortY: number; draw: () => void };
  const depthItems: DepthItem[] = [];

  for (const ob of state.obstacles) {
    if (!ob.solid) continue;
    if (ob.x + ob.w < camX - 60 || ob.x > camX + worldViewW + 60 || ob.y + ob.h < camY - 60 || ob.y > camY + worldViewH + 80) continue;
    depthItems.push({
      sortY: ob.y + ob.h,
      draw: () => drawSingleObstacle25D(g, ob, state.time),
    });
  }

  for (const pk of state.pickups) {
    if (pk.kind !== 'chest') continue;
    if (pk.x < camX - 40 || pk.x > camX + worldViewW + 40 || pk.y < camY - 40 || pk.y > camY + worldViewH + 40) continue;
    depthItems.push({
      sortY: pk.y + 12,
      draw: () => drawChest3D(g, pk, state.time),
    });
  }

  if (state.campusEvent?.kind === 'lunchCart' && state.campusEvent.lunchCart) {
    const ct = state.campusEvent.lunchCart;
    depthItems.push({
      sortY: ct.y + 24,
      draw: () => {
        g.save();
        g.fillStyle = 'rgba(15, 23, 42, 0.25)';
        g.beginPath();
        g.ellipse(ct.x + 6, ct.y + 22, 34, 10, 0, 0, Math.PI * 2);
        g.fill();
        g.translate(ct.x, ct.y);
        // 3D cart sides
        g.fillStyle = ct.hitFlash > 0 ? '#fde047' : '#d97706';
        g.strokeStyle = '#78350f';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(-34, -12, 68, 30, 8);
        g.fill();
        g.stroke();
        // Elevated tray top
        g.fillStyle = ct.hitFlash > 0 ? '#fef08a' : '#facc15';
        g.beginPath();
        g.roundRect(-34, -28, 68, 22, 8);
        g.fill();
        g.stroke();
        g.font = '26px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('🍱', 0, -17);
        // Wheels
        g.fillStyle = '#0f172a';
        g.beginPath();
        g.arc(-20, 20, 6, 0, Math.PI * 2);
        g.arc(20, 20, 6, 0, Math.PI * 2);
        g.fill();
        // HP bar
        g.fillStyle = 'rgba(0,0,0,0.45)';
        g.fillRect(-30, -40, 60, 6);
        g.fillStyle = '#22c55e';
        g.fillRect(-30, -40, 60 * Math.max(0, ct.hp / ct.maxHp), 6);
        g.restore();
      },
    });
  }

  for (const e of state.enemies) {
    if (e.x < camX - 100 || e.x > camX + worldViewW + 100 || e.y < camY - 100 || e.y > camY + worldViewH + 100) continue;
    const scale = e.isBoss ? e.radius / 15 : e.radius / 14;
    depthItems.push({
      sortY: e.y + 18 * scale,
      draw: () => {
        // Boss Phase 2 rage aura
        if (e.isBoss && e.phase2) {
          g.save();
          const pr = e.radius + 14 + Math.sin(state.time * 14) * 5;
          g.strokeStyle = 'rgba(239, 68, 68, 0.85)';
          g.lineWidth = 4.5;
          g.beginPath();
          g.arc(e.x, e.y - e.hopZ, pr, 0, Math.PI * 2);
          g.stroke();
          g.restore();
        }
        // Mutant elite indicator rings
        if (e.eliteVariant === 'splitter') {
          g.save();
          g.strokeStyle = 'rgba(248, 250, 252, 0.85)';
          g.lineWidth = 3;
          g.setLineDash([6, 5]);
          g.beginPath();
          g.arc(e.x, e.y - e.hopZ, e.radius + 8, state.time * 2, state.time * 2 + Math.PI * 2);
          g.stroke();
          g.restore();
        } else if (e.eliteVariant === 'pressure') {
          g.save();
          g.strokeStyle = 'rgba(220, 38, 38, 0.72)';
          g.lineWidth = 3.5;
          g.beginPath();
          g.arc(e.x, e.y - e.hopZ, e.radius + 9 + Math.sin(state.time * 10) * 3, 0, Math.PI * 2);
          g.stroke();
          g.restore();
        }

        drawStickmanFigure(
          g,
          e.x,
          e.y,
          scale,
          e.color,
          e.lineWidth / Math.max(0.8, scale * 0.7),
          e.animPhase,
          true,
          stage.bgColor,
          {
            facing: e.facing,
            bossKind: e.isBoss ? e.bossKind : undefined,
            bossAttacking: e.isBoss && (e.telegraphTimer > 0 || e.dashTimer > 0),
            flash: e.hitFlash > 0 || (e.fuseTimer > 0 && Math.floor(state.time * 16) % 2 === 0),
            slowed: e.slowTimer > 0,
            isShooter: e.kind === 'shooter',
            isBomber: e.kind === 'bomber',
            hopZ: e.hopZ,
            squash: e.squash,
            hitTilt: e.hitTilt,
            recoilProg: e.recoilTimer > 0 ? 1 - e.recoilTimer / Math.max(0.01, e.recoilMax) : undefined,
          }
        );

        if (e.hp < e.maxHp && !e.isBoss) {
          const bw = Math.max(24, e.radius * 1.8);
          const bh = 4;
          const by = e.y - e.radius - 18 - e.hopZ;
          g.fillStyle = stage.darkTheme ? 'rgba(255,255,255,0.28)' : 'rgba(15, 23, 42, 0.32)';
          g.fillRect(e.x - bw / 2, by, bw, bh);
          g.fillStyle = '#ef4444';
          g.fillRect(e.x - bw / 2, by, bw * Math.max(0, e.hp / e.maxHp), bh);
        }

        if (e.stunTimer > 0) {
          g.save();
          const sy = e.y - e.radius - (e.isBoss ? 38 : 26) - e.hopZ;
          for (let k = 0; k < 3; k++) {
            const a = state.time * 7 + (k * Math.PI * 2) / 3;
            const sx = e.x + Math.cos(a) * (e.isBoss ? 28 : 16);
            const oy = sy + Math.sin(a) * 6;
            g.font = e.isBoss ? '18px system-ui, sans-serif' : '12px system-ui, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText('⭐', sx, oy);
          }
          g.restore();
        }

        if (e.eliteVariant === 'shield') {
          g.save();
          g.translate(e.x + e.facing * (e.radius * 0.72), e.y - e.hopZ - 4);
          g.fillStyle = '#92400e';
          g.strokeStyle = '#facc15';
          g.lineWidth = 2.6;
          g.beginPath();
          g.roundRect(-7, -20, 14, 40, 4);
          g.fill();
          g.stroke();
          g.fillStyle = '#1e293b';
          g.fillRect(e.facing > 0 ? 1 : -5, -18, 4, 36);
          g.restore();
        } else if (e.eliteVariant === 'pressure') {
          g.save();
          g.font = '18px system-ui, sans-serif';
          g.textAlign = 'center';
          g.fillText('💢', e.x + e.radius * 0.55, e.y - e.radius - 14 - e.hopZ);
          g.restore();
        }

        if (e.frozenTimer && e.frozenTimer > 0) {
          g.save();
          g.fillStyle = 'rgba(125, 211, 252, 0.45)';
          g.strokeStyle = '#e0f2fe';
          g.lineWidth = 2.2;
          g.beginPath();
          g.roundRect(e.x - e.radius - 3, e.y - e.radius - 16 - e.hopZ, e.radius * 2 + 6, e.radius * 2 + 24, 6);
          g.fill();
          g.stroke();
          g.restore();
        }
        if (e.confusedTimer && e.confusedTimer > 0) {
          g.save();
          g.font = '16px system-ui, sans-serif';
          g.textAlign = 'center';
          g.fillText('🪙💫', e.x, e.y - e.radius - 26 - e.hopZ + Math.sin(state.time * 10) * 3);
          g.restore();
        }

        // Boss comic taunt speech bubble!
        if (e.isBoss && e.tauntTimer > 0 && e.tauntText) {
          g.save();
          const fade = Math.min(1, e.tauntTimer / 0.45);
          g.globalAlpha = fade;
          g.font = '900 15px "Microsoft JhengHei", system-ui, sans-serif';
          const tw = Math.max(88, g.measureText(e.tauntText).width + 24);
          const th = 30;
          const bx = e.x - tw / 2;
          const by = e.y - e.radius - 88 - e.hopZ;
          g.fillStyle = '#ffffff';
          g.strokeStyle = '#0f172a';
          g.lineWidth = 2.6;
          g.beginPath();
          g.roundRect(bx, by, tw, th, 12);
          g.fill();
          g.stroke();
          // Speech bubble tail triangle
          g.beginPath();
          g.moveTo(e.x - 6, by + th - 1);
          g.lineTo(e.x, by + th + 9);
          g.lineTo(e.x + 6, by + th - 1);
          g.closePath();
          g.fill();
          g.stroke();
          g.fillStyle = '#0f172a';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(e.tauntText, e.x, by + th / 2 + 0.5);
          g.restore();
        }
      },
    });
  }

  // Player in depth sort (lifts above desks when vaulting or jumping!)
  depthItems.push({
    sortY: player.y + (player.jumpZ > 14 ? 52 : state.vaultingDesk ? 48 : 20),
    draw: () => {
      const moving = Math.hypot(player.vx, player.vy) > 10;
      const blink = player.invulnTimer > 0 && player.dashTimer <= 0 && Math.floor(state.time * 18) % 2 === 0;
      const isDashing = player.dashTimer > 0;
      const swingDur = state.meleeSwingKind === 'woodensword' ? 0.22 : 0.24;
      const swingProg = state.meleeSwingTimer > 0 ? 1 - Math.max(0, state.meleeSwingTimer / swingDur) : undefined;
      const px = player.x + state.playerLungeX;
      const py = player.y + state.playerLungeY;

      // Air-rush speed lines under player while jumping upward!
      if (player.jumpZ > 6 && player.jumpVz > 60) {
        g.save();
        g.strokeStyle = stage.darkTheme ? 'rgba(226, 232, 240, 0.5)' : 'rgba(100, 116, 139, 0.42)';
        g.lineWidth = 2;
        g.lineCap = 'round';
        for (const ox of [-10, 0, 10]) {
          g.beginPath();
          g.moveTo(px + ox, py + 16 - player.jumpZ);
          g.lineTo(px + ox, py + 28 - player.jumpZ * 0.65);
          g.stroke();
        }
        g.restore();
      }

      g.save();
      if (state.vaultingDesk) {
        g.fillStyle = 'rgba(15, 23, 42, 0.22)';
        g.beginPath();
        g.ellipse(px, py + 24, 16, 6, 0, 0, Math.PI * 2);
        g.fill();
        g.translate(px, py - 12);
        g.scale(1.18, 1.18);
        g.rotate(player.facing * 0.36);
        g.translate(-px, -py);
      } else if (isDashing) {
        g.translate(px, py);
        g.rotate(player.facing * 0.34);
        g.translate(-px, -py);
      }
      if (state.feverActive) {
        g.save();
        g.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(px, py - player.jumpZ, 26 + Math.sin(state.time * 16) * 4, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      if (state.perfectDodgeCrit) {
        g.save();
        g.strokeStyle = 'rgba(56, 189, 248, 0.9)';
        g.lineWidth = 3;
        g.setLineDash([6, 4]);
        g.beginPath();
        g.arc(px, py - player.jumpZ, 30, state.time * 6, state.time * 6 + Math.PI * 2);
        g.stroke();
        g.restore();
      }
      if (state.ultActiveTimer > 0) {
        g.save();
        g.strokeStyle = 'rgba(249, 115, 22, 0.85)';
        g.lineWidth = 5;
        g.beginPath();
        g.arc(px, py - player.jumpZ, 34 + Math.sin(state.time * 20) * 4, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      drawStickmanFigure(
        g,
        px,
        py,
        1.05,
        isDashing ? '#0284c7' : state.feverActive ? '#f59e0b' : blink ? '#ef4444' : stage.heroColor,
        3.1,
        player.animPhase,
        moving,
        stage.bgColor,
        {
          headband: true,
          facing: player.facing,
          hatId: state.hatId,
          characterId: state.characterId,
          isNapping: state.isNapping,
          flash: player.hurtFlash > 0,
          hopZ: player.jumpZ,
          airborne: player.jumpZ > 4,
          jumpVz: player.jumpVz,
          jumpSquash: player.jumpSquash,
          swingKind: state.meleeSwingKind,
          swingAngle: state.meleeSwingAngle,
          swingProgress: swingProg,
          swingDir: state.meleeSwingDir,
          hasWoodenSword: state.hasWoodenSword,
          woodenSwordEvolved: state.woodenSwordEvolved,
          swordAimAngle: state.swordAimAngle,
          meleeHitFlash: state.meleeHitFlash > 0,
          skipShadow: state.vaultingDesk,
        }
      );
      g.restore();

      if (!state.isMenu) {
        const bw = 42;
        const bh = 5;
        const by = py + 28;
        const ratio = Math.max(0, Math.min(1, player.hp / player.maxHp));
        g.fillStyle = stage.darkTheme ? 'rgba(255,255,255,0.28)' : 'rgba(15, 23, 42, 0.42)';
        g.fillRect(px - bw / 2, by, bw, bh);
        g.fillStyle = ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
        g.fillRect(px - bw / 2, by, bw * ratio, bh);
      }
    },
  });

  // Campus Pet Companion in depth sort
  if (!state.isMenu && state.pet.id !== 'none') {
    const pt = state.pet;
    depthItems.push({
      sortY: pt.y + 14,
      draw: () => {
        const bob = Math.sin(pt.animPhase) * 3;
        g.save();
        g.fillStyle = 'rgba(15, 23, 42, 0.2)';
        g.beginPath();
        g.ellipse(pt.x, pt.y + 10, 12, 4.5, 0, 0, Math.PI * 2);
        g.fill();
        g.translate(pt.x, pt.y + bob);
        g.scale(pt.facing, 1);
        g.font = '24px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        if (pt.id === 'dog') {
          g.fillText('🐕', 0, -2);
        } else if (pt.id === 'paperplane') {
          g.fillStyle = '#f8fafc';
          g.strokeStyle = '#0284c7';
          g.lineWidth = 2.2;
          g.beginPath();
          g.moveTo(14, 0);
          g.lineTo(-12, -9);
          g.lineTo(-7, 0);
          g.lineTo(-12, 9);
          g.closePath();
          g.fill();
          g.stroke();
        } else {
          g.fillStyle = '#fdf2f8';
          g.strokeStyle = '#ec4899';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(0, -2, 11, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.fillText('🧚', 0, -2);
        }
        g.restore();
      },
    });
  }

  depthItems.sort((a, b) => a.sortY - b.sortY);
  for (const item of depthItems) item.draw();

  // Flying kicked trashcans (bowling props)
  for (const fp of state.flyingProps) {
    g.save();
    g.fillStyle = 'rgba(15, 23, 42, 0.22)';
    g.beginPath();
    g.ellipse(fp.x + 4, fp.y + 12, fp.radius * 0.9, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.translate(fp.x, fp.y - 6);
    g.rotate(fp.angle);
    g.fillStyle = '#64748b';
    g.strokeStyle = '#0f172a';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, fp.radius, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.strokeStyle = '#f8fafc';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, fp.radius - 6, 0, Math.PI * 1.4);
    g.stroke();
    g.font = '18px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🗑️', 0, 1);
    g.restore();
  }

  // Boss laser telegraphs & active beams
  for (const bm of state.beams) {
    g.save();
    g.translate(bm.x, bm.y);
    g.rotate(bm.angle);
    if (bm.telegraph > 0) {
      g.fillStyle = 'rgba(239, 68, 68, 0.18)';
      g.strokeStyle = 'rgba(248, 113, 113, 0.78)';
      g.lineWidth = 2;
      g.setLineDash([12, 8]);
      g.fillRect(0, -bm.width / 2, bm.length, bm.width);
      g.strokeRect(0, -bm.width / 2, bm.length, bm.width);
    } else {
      g.fillStyle = 'rgba(56, 189, 248, 0.85)';
      g.fillRect(0, -bm.width / 2, bm.length, bm.width);
      g.fillStyle = '#fff';
      g.fillRect(0, -bm.width / 4, bm.length, bm.width / 2);
    }
    g.restore();
  }

  // 3D Orbiting Erasers with curved motion trail arcs
  const eraserSlot = state.weapons.find((w) => w.id === 'eraser');
  if (eraserSlot && eraserSlot.activeTimer > 0) {
    const s = eraserSlot.evolved
      ? WEAPON_MAP.eraser.evolution.stats
      : WEAPON_MAP.eraser.levels[eraserSlot.level - 1];
    const orbR = s.radius * (state.characterId === 'artist' ? 1.25 : 1);
    for (let i = 0; i < s.count; i++) {
      const a = eraserSlot.orbitAngle + (i * Math.PI * 2) / s.count;
      // Motion trail arc
      g.save();
      g.strokeStyle = eraserSlot.evolved ? 'rgba(56, 189, 248, 0.48)' : 'rgba(59, 130, 246, 0.3)';
      g.lineWidth = eraserSlot.evolved ? 12 : 8;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(player.x, player.y, orbR, a - 0.55, a - 0.05);
      g.stroke();
      g.restore();

      const ex = player.x + Math.cos(a) * orbR;
      const ey = player.y + Math.sin(a) * orbR;
      g.save();
      g.fillStyle = 'rgba(15, 23, 42, 0.2)';
      g.beginPath();
      g.ellipse(ex + 2, ey + 10, 12, 4, 0, 0, Math.PI * 2);
      g.fill();
      g.translate(ex, ey - 4);
      g.rotate(a + Math.PI / 2);
      // 3D bottom thickness
      g.fillStyle = eraserSlot.evolved ? '#0369a1' : '#1d4ed8';
      g.beginPath();
      g.roundRect(-13, -4, 26, 16, 3);
      g.fill();
      // Top surface
      g.fillStyle = eraserSlot.evolved ? '#e0f2fe' : '#3b82f6';
      g.strokeStyle = eraserSlot.evolved ? '#0284c7' : stage.darkTheme ? '#fff' : '#1e293b';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(-13, -9, 26, 15, 3);
      g.fill();
      g.stroke();
      g.fillStyle = '#fff';
      g.fillRect(-13, -9, 9, 15);
      g.restore();
    }
  }

  // Protractor expanding waves
  for (const wv of state.waveEffects) {
    const alpha = Math.max(0, wv.life / wv.maxLife);
    g.save();
    g.translate(wv.x, wv.y);
    g.strokeStyle = wv.evolved
      ? `rgba(250, 204, 21, ${alpha})`
      : `rgba(34, 211, 238, ${alpha})`;
    g.lineWidth = (wv.evolved ? 15 : 11) * alpha + 4;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, 0, wv.radius, wv.angle - wv.arc / 2, wv.angle + wv.arc / 2);
    g.stroke();
    g.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.8})`;
    g.lineWidth = 3;
    g.stroke();
    g.restore();
  }

  // Anime Tapered Crescent Melee Slashes
  for (const sl of state.slashEffects) {
    const t = 1 - Math.max(0, sl.life / sl.maxLife);
    const alpha = Math.max(0, 1 - t * t);
    const dir = sl.dir ?? 1;
    const sweepStart = sl.angle - (sl.arc / 2) * dir;
    const sweepEnd = sl.angle + (sl.arc / 2) * dir;
    const outerR = sl.radius * (0.88 + t * 0.16);
    const innerR = outerR * (0.42 + t * 0.44);
    const ccw = dir < 0;

    g.save();
    g.translate(sl.x, sl.y);
    if (sl.wooden) {
      // Rich amber-wood + ivory-white kinetic crescent slash (double-arc on 3rd-hit finisher!)
      g.fillStyle = sl.evolved
        ? `rgba(249, 115, 22, ${alpha * 0.85})`
        : sl.finisher
          ? `rgba(245, 158, 11, ${alpha * 0.88})`
          : `rgba(217, 119, 6, ${alpha * 0.72})`;
      g.beginPath();
      g.arc(0, 0, outerR, sweepStart, sweepEnd, ccw);
      g.arc(0, 0, innerR, sweepEnd, sweepStart, !ccw);
      g.closePath();
      g.fill();

      // Secondary outer shock arc on 3rd-hit heavy finisher!
      if (sl.finisher) {
        g.strokeStyle = sl.evolved
          ? `rgba(254, 240, 138, ${alpha * 0.92})`
          : `rgba(255, 251, 235, ${alpha * 0.92})`;
        g.lineWidth = 7 * alpha + 2;
        g.lineCap = 'round';
        g.beginPath();
        g.arc(0, 0, outerR + 8 + t * 14, sweepStart, sweepEnd, ccw);
        g.stroke();
      }
    } else {
      g.fillStyle = sl.evolved
        ? `rgba(250, 204, 21, ${alpha * 0.78})`
        : `rgba(244, 63, 94, ${alpha * 0.72})`;
      g.beginPath();
      g.arc(0, 0, outerR, sweepStart, sweepEnd, ccw);
      g.arc(0, 0, innerR, sweepEnd, sweepStart, !ccw);
      g.closePath();
      g.fill();
    }

    // Hot white razor leading edge
    g.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    g.lineWidth = sl.finisher || sl.evolved ? 6.5 * alpha + 2 : 4.5 * alpha + 1.5;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, 0, outerR - 1, sweepStart, sweepEnd, ccw);
    g.stroke();

    // Trailing glint spark at blade tip
    const tipX = Math.cos(sweepEnd) * outerR;
    const tipY = Math.sin(sweepEnd) * outerR;
    g.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    g.beginPath();
    g.arc(tipX, tipY, sl.finisher || sl.evolved ? 10 * alpha : 6 * alpha, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // Player projectiles with 2.5D hover/parabolic shadows
  for (const p of state.projectiles) {
    if (p.x < camX - 40 || p.x > camX + worldViewW + 40 || p.y < camY - 40 || p.y > camY + worldViewH + 40) continue;
    let z = 12;
    if (p.kind === 'inkbomb') {
      const prog = 1 - Math.max(0, p.life / p.maxLife);
      z = Math.sin(prog * Math.PI) * 68;
    }

    // Soft ground shadow beneath airborne projectile
    g.save();
    g.fillStyle = 'rgba(15, 23, 42, 0.2)';
    g.beginPath();
    g.ellipse(p.x + 2, p.y + 8, p.kind === 'ruler' ? 14 : 6, 3, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();

    g.save();
    g.translate(p.x, p.y - z);
    g.rotate(p.angle);
    if (p.kind === 'pencil') {
      g.fillStyle = p.evolved ? '#38bdf8' : '#facc15';
      g.strokeStyle = p.evolved ? '#0f172a' : '#1e293b';
      g.lineWidth = 1.6;
      g.fillRect(-14, -3.5, 22, 7);
      g.strokeRect(-14, -3.5, 22, 7);
      g.fillStyle = p.evolved ? '#e0f2fe' : '#fed7aa';
      g.beginPath();
      g.moveTo(8, -3.5);
      g.lineTo(15, 0);
      g.lineTo(8, 3.5);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = p.evolved ? '#facc15' : '#fb7185';
      g.fillRect(-17, -3.5, 4, 7);
    } else if (p.kind === 'staple') {
      g.strokeStyle = p.evolved ? '#facc15' : stage.darkTheme ? '#e2e8f0' : '#334155';
      g.lineWidth = p.evolved ? 3.6 : 3;
      g.beginPath();
      g.moveTo(-7, -4);
      g.lineTo(7, -4);
      g.lineTo(7, 4);
      g.moveTo(-7, -4);
      g.lineTo(-7, 4);
      g.stroke();
    } else if (p.kind === 'compass') {
      g.fillStyle = p.evolved ? '#facc15' : '#0ea5e9';
      g.strokeStyle = p.evolved ? '#78350f' : '#fff';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(14, 0);
      g.lineTo(-10, -8);
      g.lineTo(-6, 0);
      g.lineTo(-10, 8);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (p.kind === 'swordwave') {
      g.strokeStyle = '#fef08a';
      g.fillStyle = 'rgba(250, 204, 21, 0.6)';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(-6, 0, p.radius, -1.05, 1.05);
      g.arc(-14, 0, p.radius * 0.85, 0.95, -0.95, true);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (p.kind === 'ruler') {
      g.fillStyle = p.evolved ? '#facc15' : '#5eead4';
      g.strokeStyle = p.evolved ? '#92400e' : '#0f766e';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(p.evolved ? -28 : -22, p.evolved ? -7 : -6, p.evolved ? 56 : 44, p.evolved ? 14 : 12, 3);
      g.fill();
      g.stroke();
      g.strokeStyle = p.evolved ? '#78350f' : '#115e59';
      g.lineWidth = 1.4;
      for (let t = -16; t <= 16; t += 8) {
        g.beginPath();
        g.moveTo(t, -6);
        g.lineTo(t, 0);
        g.stroke();
      }
    } else {
      g.fillStyle = stage.darkTheme ? '#475569' : '#1e293b';
      g.strokeStyle = stage.darkTheme ? '#f8fafc' : '#0f172a';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, 10, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#ef4444';
      g.beginPath();
      g.arc(0, -10, 3.5, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  // Enemy bullets
  for (const b of state.enemyBullets) {
    if (b.x < camX - 20 || b.x > camX + worldViewW + 20 || b.y < camY - 20 || b.y > camY + worldViewH + 20) continue;
    g.save();
    g.fillStyle = b.color;
    g.strokeStyle = '#fff';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
  }

  // Lightning FX
  for (const lx of state.lightnings) {
    const alpha = Math.max(0, lx.life / lx.maxLife);
    g.save();
    g.globalAlpha = alpha;
    g.strokeStyle = lx.evolved ? 'rgba(250, 204, 21, 0.55)' : 'rgba(168, 85, 247, 0.45)';
    g.fillStyle = lx.evolved ? 'rgba(254, 240, 138, 0.28)' : 'rgba(216, 180, 254, 0.22)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(lx.x, lx.y, lx.radius, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.strokeStyle = lx.evolved ? '#f59e0b' : '#a855f7';
    g.lineWidth = 6;
    g.beginPath();
    lx.points.forEach((pt, idx) => {
      if (idx === 0) g.moveTo(pt.x, pt.y);
      else g.lineTo(pt.x, pt.y);
    });
    g.stroke();
    g.strokeStyle = '#fef08a';
    g.lineWidth = 2.5;
    g.stroke();
    g.restore();
  }

  // Hit-Feel Impact Sparks, Crosses & Rings
  for (const im of state.impacts) {
    const t = 1 - Math.max(0, im.life / im.maxLife);
    const alpha = Math.max(0, 1 - t);
    g.save();
    g.translate(im.x, im.y);
    g.globalAlpha = alpha;
    if (im.kind === 'flash') {
      const r = im.radius * (0.65 + t * 0.65);
      const grad = g.createRadialGradient(0, 0, 1, 0, 0, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.42, im.color);
      grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.fill();
    } else if (im.kind === 'cut') {
      g.rotate(im.angle);
      const half = im.radius * (0.55 + t * 0.6);
      const thick = Math.max(1, (1 - t) * 7.5);
      // Outer amber/colored glow line
      g.strokeStyle = im.color;
      g.lineWidth = thick + 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-half, 0);
      g.lineTo(half, 0);
      g.stroke();
      // Razor white core scar slicing through monster!
      g.strokeStyle = '#ffffff';
      g.lineWidth = thick * 0.7;
      g.beginPath();
      g.moveTo(-half * 0.92, 0);
      g.lineTo(half * 0.92, 0);
      g.stroke();
    } else if (im.kind === 'cross') {
      g.rotate(im.angle);
      const len = im.radius * (0.7 + t * 0.7);
      g.strokeStyle = im.color;
      g.lineWidth = 4.5 * alpha + 1.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-len, 0);
      g.lineTo(len, 0);
      g.moveTo(0, -len * 0.55);
      g.lineTo(0, len * 0.55);
      g.stroke();
    } else if (im.kind === 'spark') {
      g.rotate(im.angle);
      const len = im.radius * (0.6 + t * 0.9);
      const inner = len * 0.22;
      g.fillStyle = im.color;
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const r = k % 2 === 0 ? len : inner;
        const a = (k * Math.PI) / 4;
        if (k === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
    } else {
      g.scale(1, 0.72);
      g.strokeStyle = im.color;
      g.lineWidth = 5 * alpha + 1;
      g.beginPath();
      g.arc(0, 0, im.radius * (0.25 + t * 0.85), 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }

  // Particles
  for (const pt of state.particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = pt.color;
    g.beginPath();
    g.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // Floating Damage / Coin / Heal Text (bouncy pop-in for heavy melee crits!)
  for (const ft of state.floatingTexts) {
    const prog = 1 - Math.max(0, ft.life / ft.maxLife);
    const alpha = Math.max(0, ft.life / ft.maxLife);
    const pop = ft.crit && prog < 0.22 ? 1.48 - (prog / 0.22) * 0.48 : 1;
    g.save();
    g.globalAlpha = alpha;
    g.translate(ft.x, ft.y);
    g.scale(pop, pop);
    g.font = `900 ${ft.size}px "Microsoft JhengHei", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.strokeStyle = stage.darkTheme ? '#0f172a' : '#fff';
    g.lineWidth = ft.crit ? 4.2 : 3;
    g.strokeText(ft.text, 0, 0);
    g.fillStyle = ft.color;
    g.fillText(ft.text, 0, 0);
    g.restore();
  }

  g.restore();

  // Classroom Blackout Event flashlight overlay + glowing enemy eyes!
  if (!state.isMenu && state.campusEvent?.kind === 'blackout') {
    const px = (player.x - camX) * zoom;
    const py = (player.y - camY) * zoom;
    const darkGrad = g.createRadialGradient(px, py, 145 * zoom, px, py, 290 * zoom);
    darkGrad.addColorStop(0, 'rgba(2, 6, 23, 0)');
    darkGrad.addColorStop(0.55, 'rgba(2, 6, 23, 0.72)');
    darkGrad.addColorStop(1, 'rgba(2, 6, 23, 0.92)');
    g.fillStyle = darkGrad;
    g.fillRect(0, 0, viewW, viewH);

    // Glowing red eyes for enemies lurking in the dark
    for (const e of state.enemies) {
      const ex = (e.x - camX) * zoom;
      const ey = (e.y - e.hopZ - camY) * zoom - 8 * zoom;
      if (ex < -20 || ex > viewW + 20 || ey < -20 || ey > viewH + 20) continue;
      if (Math.hypot(ex - px, ey - py) < 135 * zoom) continue;
      const eyeR = e.isBoss ? 4.5 : 2.6;
      const gap = e.isBoss ? 7 : 4;
      g.fillStyle = e.isBoss ? '#facc15' : '#ef4444';
      g.beginPath();
      g.arc(ex - gap, ey, eyeR, 0, Math.PI * 2);
      g.arc(ex + gap, ey, eyeR, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Subtle screen-space 2.5D lighting vignette (warm top-left, cool soft edge shade)
  if (!state.isMenu) {
    const vig = g.createRadialGradient(
      viewW * 0.35,
      viewH * 0.32,
      Math.min(viewW, viewH) * 0.28,
      viewW * 0.5,
      viewH * 0.5,
      Math.max(viewW, viewH) * 0.72
    );
    vig.addColorStop(0, 'rgba(255, 251, 235, 0.04)');
    vig.addColorStop(1, stage.darkTheme ? 'rgba(0, 0, 0, 0.28)' : 'rgba(15, 23, 42, 0.08)');
    g.fillStyle = vig;
    g.fillRect(0, 0, viewW, viewH);

    drawOffscreenBossArrow(g, viewW, viewH, camX, camY, zoom, state.enemies, state.time);
    drawMinimap(g, viewW, viewH, state);
    if (state.joystick.fixedMode || state.joystick.active) {
      drawVirtualJoystick(g, state.joystick, state.stage.darkTheme);
    }
  }
}

function drawOffscreenBossArrow(
  g: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  camX: number,
  camY: number,
  zoom: number,
  enemies: Enemy[],
  time: number
): void {
  const boss = enemies.find((e) => e.isBoss);
  if (!boss) return;
  const sx = (boss.x - camX) * zoom;
  const sy = (boss.y - camY) * zoom;
  if (sx >= 24 && sx <= viewW - 24 && sy >= 24 && sy <= viewH - 24) return;

  const isMobile = viewW <= 640;
  const cx = viewW / 2;
  const cy = viewH / 2;
  const angle = Math.atan2(sy - cy, sx - cx);
  const edgeX = Math.max(34, Math.min(viewW - 34, cx + Math.cos(angle) * (Math.min(viewW, viewH) * 0.42)));
  const edgeY = Math.max(isMobile ? 108 : 76, Math.min(viewH - 96, cy + Math.sin(angle) * (Math.min(viewW, viewH) * 0.42)));
  const pulse = 1 + Math.sin(time * 9) * 0.14;

  g.save();
  g.translate(edgeX, edgeY);
  g.rotate(angle);
  g.scale(pulse, pulse);
  g.fillStyle = '#dc2626';
  g.strokeStyle = '#fff';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(16, 0);
  g.lineTo(-10, -11);
  g.lineTo(-6, 0);
  g.lineTo(-10, 11);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

function drawMinimap(
  g: CanvasRenderingContext2D,
  viewW: number,
  _viewH: number,
  state: RenderState
): void {
  const isMobile = viewW <= 640;
  const size = isMobile ? 80 : 124;
  const mx = isMobile ? 10 : 12;
  const my = isMobile ? 92 : 58;
  const sx = size / WORLD_W;
  const sy = size / WORLD_H;

  g.save();
  g.fillStyle = state.stage.darkTheme ? 'rgba(15, 23, 42, 0.85)' : 'rgba(252, 251, 247, 0.88)';
  g.strokeStyle = state.stage.darkTheme ? '#94a3b8' : '#334155';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(mx, my, size, size, 8);
  g.fill();
  g.stroke();

  g.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  g.lineWidth = 1.2;
  g.strokeRect(
    mx + Math.max(0, state.camX * sx),
    my + Math.max(0, state.camY * sy),
    Math.min(size, state.worldViewW * sx),
    Math.min(size, state.worldViewH * sy)
  );

  for (const ob of state.obstacles) {
    if (ob.kind === 'dustcan') g.fillStyle = 'rgba(239, 68, 68, 0.85)';
    else if (ob.kind === 'watercooler') g.fillStyle = 'rgba(56, 189, 248, 0.85)';
    else if (ob.kind === 'springpad') g.fillStyle = 'rgba(34, 197, 94, 0.85)';
    else if (ob.kind === 'trashcan') g.fillStyle = 'rgba(148, 163, 184, 0.8)';
    else if (ob.kind === 'bookshelf') g.fillStyle = 'rgba(217, 119, 6, 0.85)';
    else if (ob.kind === 'vending') g.fillStyle = 'rgba(236, 72, 153, 0.9)';
    else if (ob.kind === 'alcohollamp') g.fillStyle = 'rgba(249, 115, 22, 0.9)';
    else if (ob.kind === 'beaker') g.fillStyle = 'rgba(45, 212, 191, 0.9)';
    else if (ob.kind === 'extinguisher') g.fillStyle = 'rgba(220, 38, 38, 0.92)';
    else if (ob.kind === 'waxfloor') g.fillStyle = 'rgba(125, 211, 252, 0.6)';
    else g.fillStyle = ob.fragile ? 'rgba(250, 204, 21, 0.7)' : 'rgba(180, 83, 9, 0.6)';
    g.fillRect(mx + ob.x * sx, my + ob.y * sy, Math.max(2, ob.w * sx), Math.max(1.8, ob.h * sy));
  }

  for (const pk of state.pickups) {
    if (pk.kind === 'xp') continue;
    if (pk.kind === 'chest') {
      g.fillStyle = '#facc15';
      g.strokeStyle = '#b45309';
      g.lineWidth = 1.2;
      g.fillRect(mx + pk.x * sx - 3.5, my + pk.y * sy - 3.5, 7, 7);
      g.strokeRect(mx + pk.x * sx - 3.5, my + pk.y * sy - 3.5, 7, 7);
      continue;
    }
    g.fillStyle = pk.kind === 'heal' ? '#22c55e' : pk.kind === 'coin' ? '#facc15' : '#a855f7';
    g.beginPath();
    g.arc(mx + pk.x * sx, my + pk.y * sy, 2.2, 0, Math.PI * 2);
    g.fill();
  }

  if (state.campusEvent?.lunchCart) {
    const ct = state.campusEvent.lunchCart;
    g.fillStyle = '#fb923c';
    g.fillRect(mx + ct.x * sx - 3.5, my + ct.y * sy - 3.5, 7, 7);
  }
  if (state.blackMarket) {
    const bm = state.blackMarket;
    g.fillStyle = '#c084fc';
    g.beginPath();
    g.arc(mx + bm.x * sx, my + bm.y * sy, 4.2, 0, Math.PI * 2);
    g.fill();
  }

  for (const e of state.enemies) {
    if (e.isBoss) {
      const p = 3.6 + Math.sin(state.time * 10) * 1.4;
      g.fillStyle = e.isStageBoss ? '#ef4444' : '#f97316';
      g.beginPath();
      g.arc(mx + e.x * sx, my + e.y * sy, p, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillStyle = state.stage.darkTheme ? 'rgba(248,250,252,0.45)' : 'rgba(15,23,42,0.45)';
      g.fillRect(mx + e.x * sx - 1, my + e.y * sy - 1, 2, 2);
    }
  }

  g.fillStyle = '#2563eb';
  g.strokeStyle = '#fff';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(mx + state.player.x * sx, my + state.player.y * sy, 3.8, 0, Math.PI * 2);
  g.fill();
  g.stroke();

  g.fillStyle = state.stage.darkTheme ? '#cbd5e1' : '#475569';
  g.font = '800 11.5px system-ui, sans-serif';
  g.textAlign = 'right';
  g.fillText(`${state.stage.icon} 3600²`, mx + size - 4, my + size - 4);
  g.restore();
}

function drawVirtualJoystick(
  g: CanvasRenderingContext2D,
  joy: JoystickState,
  darkTheme: boolean
): void {
  const r = joy.radius || 46;
  const knobTravel = Math.max(20, r - 16);
  const kx = joy.originX + joy.dx * knobTravel;
  const ky = joy.originY + joy.dy * knobTravel;

  g.save();
  g.globalAlpha = joy.active ? 0.96 : joy.fixedMode ? 0.72 : 0.85;

  g.fillStyle = darkTheme ? 'rgba(15, 23, 42, 0.42)' : 'rgba(255, 255, 255, 0.56)';
  g.strokeStyle = darkTheme ? 'rgba(248, 250, 252, 0.72)' : 'rgba(30, 41, 59, 0.55)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(joy.originX, joy.originY, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();

  g.strokeStyle = darkTheme ? 'rgba(248, 250, 252, 0.22)' : 'rgba(30, 41, 59, 0.16)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(joy.originX - r + 14, joy.originY);
  g.lineTo(joy.originX + r - 14, joy.originY);
  g.moveTo(joy.originX, joy.originY - r + 14);
  g.lineTo(joy.originX, joy.originY + r - 14);
  g.stroke();

  const arrowDist = r - 11;
  const arrowSize = 6;
  const dirs = [
    { a: -Math.PI / 2, lit: joy.dy < -0.25 },
    { a: Math.PI / 2, lit: joy.dy > 0.25 },
    { a: Math.PI, lit: joy.dx < -0.25 },
    { a: 0, lit: joy.dx > 0.25 },
  ];
  for (const d of dirs) {
    g.save();
    g.translate(
      joy.originX + Math.cos(d.a) * arrowDist,
      joy.originY + Math.sin(d.a) * arrowDist
    );
    g.rotate(d.a);
    g.fillStyle = d.lit
      ? '#2563eb'
      : darkTheme
        ? 'rgba(248, 250, 252, 0.72)'
        : 'rgba(30, 41, 59, 0.55)';
    g.beginPath();
    g.moveTo(arrowSize, 0);
    g.lineTo(-arrowSize * 0.75, -arrowSize * 0.85);
    g.lineTo(-arrowSize * 0.75, arrowSize * 0.85);
    g.closePath();
    g.fill();
    g.restore();
  }

  g.fillStyle = joy.active ? 'rgba(37, 99, 235, 0.9)' : 'rgba(37, 99, 235, 0.65)';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(kx, ky, joy.fixedMode ? 21 : 18, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.restore();
}
