import { WEAPON_MAP } from './data/weapons';
import {
  WORLD_H,
  WORLD_W,
  type BeamTelegraph,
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
  type InkPuddle,
  type JoystickState,
  type LightningFx,
  type MapObstacle,
  type Particle,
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
  characterId: CharacterId;
  hatId: HatId;
  isNapping: boolean;
  feverActive: boolean;
  campusEvent: CampusEventState | null;
  landmarks: WorldLandmark[];
  joystick: JoystickState;
  isMenu: boolean;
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
  g.fillRect(camX - 40, camY - 40, viewW + 80, viewH + 80);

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
  g.lineWidth = 1.5;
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

  // Dashed border wall
  g.save();
  g.strokeStyle = stage.borderColor;
  g.lineWidth = 6;
  g.setLineDash([20, 14]);
  g.strokeRect(0, 0, WORLD_W, WORLD_H);
  g.restore();

  // Out-of-bounds shade
  g.save();
  g.fillStyle = stage.darkTheme ? 'rgba(0, 0, 0, 0.35)' : 'rgba(15, 23, 42, 0.08)';
  if (camX < 0) g.fillRect(camX - 40, camY - 40, Math.abs(camX) + 40, viewH + 80);
  if (camX + viewW > WORLD_W) g.fillRect(WORLD_W, camY - 40, camX + viewW - WORLD_W + 40, viewH + 80);
  if (camY < 0) g.fillRect(0, camY - 40, WORLD_W, Math.abs(camY) + 40);
  if (camY + viewH > WORLD_H) g.fillRect(0, WORLD_H, WORLD_W, camY + viewH - WORLD_H + 40);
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
  } = {}
): void {
  const stroke = opts.flash ? '#fef08a' : opts.slowed ? '#38bdf8' : color;
  const swing = isMoving ? Math.sin(animPhase) * 0.68 : 0.12;
  const armSwing = isMoving ? Math.sin(animPhase + Math.PI) * 0.62 : 0.22;
  const bob = isMoving ? Math.abs(Math.sin(animPhase)) * 2.8 : Math.sin(animPhase * 0.6) * 1.1;

  g.save();
  g.translate(x, y - bob * scale);
  g.scale(scale, scale);

  // Ground shadow
  g.fillStyle = 'rgba(0, 0, 0, 0.2)';
  g.beginPath();
  g.ellipse(0, 20 + bob, 11, 4.5, 0, 0, Math.PI * 2);
  g.fill();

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

  const f = opts.facing ?? 1;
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
    // Backward red cap + angry brow
    g.fillStyle = '#dc2626';
    g.strokeStyle = '#7f1d1d';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(0, -17, 8.8, Math.PI, 0);
    g.closePath();
    g.fill();
    g.stroke();
    // Backward brim
    g.beginPath();
    g.moveTo(-7 * f, -17);
    g.lineTo(-16 * f, -15);
    g.lineWidth = 2.8;
    g.stroke();
    // Angry brow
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
    // Mini clipboard with '記' above head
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
    // Hair bun
    g.fillStyle = '#334155';
    g.strokeStyle = '#0f172a';
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(-4 * f, -23.5, 4.2, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // Round teacher glasses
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
    // Stern heavy brows
    g.strokeStyle = '#1e293b';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(-6, -17.5);
    g.lineTo(-1, -15);
    g.moveTo(6, -17.5);
    g.lineTo(1, -15);
    g.stroke();
    // Megaphone badge above head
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
    // Dark green military peaked cap with gold star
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
    // Cap visor
    g.fillStyle = '#052e16';
    g.beginPath();
    g.moveTo(-10, -19);
    g.lineTo(10, -19);
    g.lineTo(11 * f, -16);
    g.lineTo(-8 * f, -16);
    g.closePath();
    g.fill();
    // Gold star emblem
    g.fillStyle = '#facc15';
    g.beginPath();
    g.arc(0, -25, 2.6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
  } else if (opts.bossKind === 'auntie') {
    // Pink hairnet puff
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
    // Lab safety goggles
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
    // Golden crown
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

  // Character / unlockable hats for player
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

  // Boss torso accessories (armband / necktie / whistle badge / apron)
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

  // Bomber white tape dot on chest
  if (opts.isBomber) {
    g.fillStyle = '#fb923c';
    g.beginPath();
    g.arc(0, 0, 5.5, 0, Math.PI * 2);
    g.fill();
  }

  // Legs
  g.beginPath();
  g.moveTo(0, 7);
  g.lineTo(Math.sin(swing) * 11, 20);
  g.moveTo(0, 7);
  g.lineTo(-Math.sin(swing) * 11, 20);
  g.stroke();

  // Eyes
  g.fillStyle = opts.flash ? '#0f172a' : stroke;
  g.beginPath();
  g.arc(f * 2.2 - 2.2, -13.5, 1.35, 0, Math.PI * 2);
  g.arc(f * 2.2 + 2.8, -13.5, 1.35, 0, Math.PI * 2);
  g.fill();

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

  // Icy watercooler splash zones (floor-level)
  for (const wz of state.waterZones) {
    if (wz.x < camX - wz.radius || wz.x > camX + worldViewW + wz.radius) continue;
    const alpha = Math.min(1, wz.life / Math.min(0.8, wz.maxLife));
    const ripple = Math.sin(state.time * 4 + wz.x) * 4;
    g.save();
    g.globalAlpha = alpha * 0.42;
    g.fillStyle = '#38bdf8';
    g.beginPath();
    g.ellipse(wz.x, wz.y, wz.radius + ripple, (wz.radius + ripple) * 0.82, 0, 0, Math.PI * 2);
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

  // Lab hazard zones (alcohol lamp fire & beaker acid mist)
  for (const hz of state.hazardZones) {
    if (hz.x < camX - hz.radius || hz.x > camX + worldViewW + hz.radius) continue;
    const alpha = Math.min(1, hz.life / Math.min(0.8, hz.maxLife));
    const pulse = Math.sin(state.time * 8 + hz.x) * 6;
    g.save();
    g.globalAlpha = alpha * (hz.kind === 'fire' ? 0.36 : 0.34);
    g.fillStyle = hz.kind === 'fire' ? '#f97316' : '#2dd4bf';
    g.beginPath();
    g.arc(hz.x, hz.y, hz.radius + pulse, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = alpha * 0.85;
    g.strokeStyle = hz.hurtsPlayer ? '#ef4444' : hz.kind === 'fire' ? '#fef08a' : '#99f6e4';
    g.lineWidth = hz.hurtsPlayer ? 3.5 : 2.5;
    g.stroke();
    g.font = '20px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(hz.kind === 'fire' ? '🔥' : '🧪', hz.x, hz.y);
    g.restore();
  }

  // Campus Broadcast Event floor/world overlays
  if (state.campusEvent) {
    const ev = state.campusEvent;
    if (ev.kind === 'popQuiz' && ev.quizCircles) {
      for (const c of ev.quizCircles) {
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
    if (ev.kind === 'lunchCart' && ev.lunchCart) {
      const ct = ev.lunchCart;
      g.save();
      g.translate(ct.x, ct.y);
      g.fillStyle = ct.hitFlash > 0 ? '#fef08a' : '#f59e0b';
      g.strokeStyle = '#78350f';
      g.lineWidth = 3.2;
      g.beginPath();
      g.roundRect(-34, -24, 68, 48, 10);
      g.fill();
      g.stroke();
      g.font = '26px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🍱', 0, 1);
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(-30, -35, 60, 6);
      g.fillStyle = '#22c55e';
      g.fillRect(-30, -35, 60 * Math.max(0, ct.hp / ct.maxHp), 6);
      g.restore();
    }
    if (ev.kind === 'cleaningSweep' && ev.sweeps) {
      for (const sw of ev.sweeps) {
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
  }

  drawObstacles(g, state.obstacles, camX, camY, worldViewW, worldViewH, state.time);

  // Flying kicked trashcans (bowling props)
  for (const fp of state.flyingProps) {
    g.save();
    g.translate(fp.x, fp.y);
    g.rotate(fp.angle);
    g.fillStyle = 'rgba(15, 23, 42, 0.22)';
    g.beginPath();
    g.arc(3, 5, fp.radius, 0, Math.PI * 2);
    g.fill();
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

  // Tape traps
  for (const t of state.tapeTraps) {
    if (t.x < camX - 100 || t.x > camX + worldViewW + 100 || t.y < camY - 100 || t.y > camY + worldViewH + 100) continue;
    const alpha = Math.min(1, t.life / Math.min(0.8, t.maxLife));
    g.save();
    g.translate(t.x, t.y);
    g.rotate(t.angle);
    g.globalAlpha = alpha * 0.72;
    g.fillStyle = t.evolved ? '#fde047' : stage.darkTheme ? '#fef08a' : '#fde047';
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
      g.ellipse(pd.x, pd.y, pd.radius, pd.radius * 0.85, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = `rgba(192, 132, 252, ${Math.min(1, alpha + 0.25)})`;
      g.lineWidth = 3.5;
      g.beginPath();
      g.arc(pd.x, pd.y, pd.radius * 0.58, state.time * 5, state.time * 5 + Math.PI * 1.4);
      g.stroke();
    } else {
      g.fillStyle = stage.darkTheme ? `rgba(196, 181, 253, ${alpha * 0.55})` : `rgba(15, 23, 42, ${alpha})`;
      g.beginPath();
      g.ellipse(pd.x, pd.y, pd.radius, pd.radius * 0.78, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = stage.darkTheme ? `rgba(221, 214, 254, ${alpha})` : `rgba(30, 41, 59, ${alpha * 1.1})`;
      g.lineWidth = 2;
      g.stroke();
    }
    g.restore();
  }

  // Pickups
  for (const pk of state.pickups) {
    if (pk.x < camX - 30 || pk.x > camX + worldViewW + 30 || pk.y < camY - 30 || pk.y > camY + worldViewH + 30) continue;
    const bob = Math.sin(state.time * 5 + pk.bobPhase) * 2.5;
    g.save();
    if (pk.kind === 'xp') {
      const size = pk.value >= 25 ? 8 : 6;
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
    } else if (pk.kind === 'chest') {
      const glow = 1 + Math.sin(state.time * 8) * 0.14;
      g.translate(pk.x, pk.y + bob);
      g.scale(glow, glow);
      g.fillStyle = 'rgba(250, 204, 21, 0.35)';
      g.beginPath();
      g.arc(0, 0, 24, 0, Math.PI * 2);
      g.fill();
      g.font = '28px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🎁', 0, 1);
    } else {
      g.font = '20px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🧲', pk.x, pk.y + bob);
    }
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

  // Enemies & Bosses
  for (const e of state.enemies) {
    if (e.x < camX - 100 || e.x > camX + worldViewW + 100 || e.y < camY - 100 || e.y > camY + worldViewH + 100) continue;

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

    const scale = e.isBoss ? e.radius / 15 : e.radius / 14;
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
        flash: e.hitFlash > 0 || (e.fuseTimer > 0 && Math.floor(state.time * 16) % 2 === 0),
        slowed: e.slowTimer > 0,
        isShooter: e.kind === 'shooter',
        isBomber: e.kind === 'bomber',
      }
    );

    if (e.hp < e.maxHp && !e.isBoss) {
      const bw = Math.max(24, e.radius * 1.8);
      const bh = 4;
      const by = e.y - e.radius - 18;
      g.fillStyle = stage.darkTheme ? 'rgba(255,255,255,0.28)' : 'rgba(15, 23, 42, 0.32)';
      g.fillRect(e.x - bw / 2, by, bw, bh);
      g.fillStyle = '#ef4444';
      g.fillRect(e.x - bw / 2, by, bw * Math.max(0, e.hp / e.maxHp), bh);
    }

    // Orbiting stun stars when Boss crashes into a desk!
    if (e.stunTimer > 0) {
      g.save();
      const sy = e.y - e.radius - (e.isBoss ? 38 : 26);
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
  }

  // Magnet ring
  g.save();
  g.strokeStyle = stage.darkTheme ? 'rgba(125, 211, 252, 0.14)' : 'rgba(37, 99, 235, 0.08)';
  g.lineWidth = 1.5;
  g.setLineDash([6, 10]);
  g.beginPath();
  g.arc(player.x, player.y, state.magnetRadius, 0, Math.PI * 2);
  g.stroke();
  g.restore();

  // Dash slide afterimages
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
      {
        facing: dg.facing,
      }
    );
    g.restore();
  }

  // Player Stickman
  const moving = Math.hypot(player.vx, player.vy) > 10;
  const blink = player.invulnTimer > 0 && player.dashTimer <= 0 && Math.floor(state.time * 18) % 2 === 0;
  const isDashing = player.dashTimer > 0;
  g.save();
  if (state.vaultingDesk) {
    // Vaulting leap shadow & lift scale
    g.fillStyle = 'rgba(15, 23, 42, 0.2)';
    g.beginPath();
    g.ellipse(player.x, player.y + 24, 16, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.translate(player.x, player.y - 10);
    g.scale(1.18, 1.18);
    g.rotate(player.facing * 0.36);
    g.translate(-player.x, -player.y);
  } else if (isDashing) {
    g.translate(player.x, player.y);
    g.rotate(player.facing * 0.34);
    g.translate(-player.x, -player.y);
  }
  if (state.feverActive) {
    g.save();
    g.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(player.x, player.y, 26 + Math.sin(state.time * 16) * 4, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }
  drawStickmanFigure(
    g,
    player.x,
    player.y,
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
    }
  );
  g.restore();

  // Under-foot HP bar
  if (!state.isMenu) {
    const bw = 42;
    const bh = 5;
    const by = player.y + 28;
    const ratio = Math.max(0, Math.min(1, player.hp / player.maxHp));
    g.fillStyle = stage.darkTheme ? 'rgba(255,255,255,0.28)' : 'rgba(15, 23, 42, 0.42)';
    g.fillRect(player.x - bw / 2, by, bw, bh);
    g.fillStyle = ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
    g.fillRect(player.x - bw / 2, by, bw * ratio, bh);
  }

  // Orbiting erasers
  const eraserSlot = state.weapons.find((w) => w.id === 'eraser');
  if (eraserSlot && eraserSlot.activeTimer > 0) {
    const s = eraserSlot.evolved
      ? WEAPON_MAP.eraser.evolution.stats
      : WEAPON_MAP.eraser.levels[eraserSlot.level - 1];
    const orbR = s.radius * (state.characterId === 'artist' ? 1.25 : 1);
    for (let i = 0; i < s.count; i++) {
      const a = eraserSlot.orbitAngle + (i * Math.PI * 2) / s.count;
      const ex = player.x + Math.cos(a) * orbR;
      const ey = player.y + Math.sin(a) * orbR;
      g.save();
      g.translate(ex, ey);
      g.rotate(a + Math.PI / 2);
      g.fillStyle = eraserSlot.evolved ? '#e0f2fe' : '#3b82f6';
      g.strokeStyle = eraserSlot.evolved ? '#0284c7' : stage.darkTheme ? '#fff' : '#1e293b';
      g.lineWidth = eraserSlot.evolved ? 2.6 : 2;
      g.beginPath();
      g.roundRect(-13, -8, 26, 16, 3);
      g.fill();
      g.stroke();
      g.fillStyle = '#fff';
      g.fillRect(-13, -8, 9, 16);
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

  // Scissor slash arcs
  for (const sl of state.slashEffects) {
    const alpha = Math.max(0, sl.life / sl.maxLife);
    g.save();
    g.translate(sl.x, sl.y);
    g.fillStyle = sl.evolved
      ? `rgba(250, 204, 21, ${alpha * 0.36})`
      : `rgba(244, 63, 94, ${alpha * 0.34})`;
    g.strokeStyle = sl.evolved
      ? `rgba(245, 158, 11, ${alpha})`
      : `rgba(225, 29, 72, ${alpha})`;
    g.lineWidth = sl.evolved ? 5 : 4;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, sl.radius, sl.angle - sl.arc / 2, sl.angle + sl.arc / 2);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }

  // Player projectiles
  for (const p of state.projectiles) {
    if (p.x < camX - 40 || p.x > camX + worldViewW + 40 || p.y < camY - 40 || p.y > camY + worldViewH + 40) continue;
    g.save();
    g.translate(p.x, p.y);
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

  // Floating Damage / Coin / Heal Text
  for (const ft of state.floatingTexts) {
    const alpha = Math.max(0, ft.life / ft.maxLife);
    g.save();
    g.globalAlpha = alpha;
    g.font = `900 ${ft.size}px "Microsoft JhengHei", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.strokeStyle = stage.darkTheme ? '#0f172a' : '#fff';
    g.lineWidth = 3;
    g.strokeText(ft.text, ft.x, ft.y);
    g.fillStyle = ft.color;
    g.fillText(ft.text, ft.x, ft.y);
    g.restore();
  }

  g.restore();

  if (!state.isMenu) {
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

function drawObstacles(
  g: CanvasRenderingContext2D,
  obstacles: MapObstacle[],
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  for (const d of obstacles) {
    if (d.x + d.w < camX - 40 || d.x > camX + viewW + 40 || d.y + d.h < camY - 40 || d.y > camY + viewH + 40) {
      continue;
    }

    g.save();
    if (d.kind === 'springpad') {
      const ready = d.cooldown <= 0;
      const bounce = ready ? Math.sin(time * 7 + d.id) * 2 : 0;
      g.fillStyle = ready ? '#facc15' : '#94a3b8';
      g.strokeStyle = ready ? '#1e40af' : '#475569';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(d.x, d.y + bounce, d.w, d.h, 10);
      g.fill();
      g.stroke();

      // Blue chalkboard eraser sleeve
      g.fillStyle = ready ? '#2563eb' : '#64748b';
      g.fillRect(d.x + 4, d.y + bounce + d.h * 0.56, d.w - 8, d.h * 0.36);
      g.fillStyle = '#fff';
      g.font = '900 13px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(ready ? '▲ 彈跳 ▲' : '充能中', d.x + d.w / 2, d.y + bounce + d.h * 0.36);
      g.restore();
      continue;
    }

    // Drop shadow for solid props
    g.fillStyle = 'rgba(15, 23, 42, 0.22)';
    g.beginPath();
    g.roundRect(d.x + 4, d.y + 7, d.w, d.h, 6);
    g.fill();

    if (d.kind === 'desk') {
      const palette =
        d.style === 'chalk'
          ? { top: '#5c4b3b', edge: '#cbd5e1', grain: 'rgba(255,255,255,0.12)', chair: '#475569' }
          : d.style === 'drafting'
            ? { top: '#1e3a5f', edge: '#7dd3fc', grain: 'rgba(186,230,253,0.18)', chair: '#334155' }
            : d.style === 'exam'
              ? { top: '#e7d5b5', edge: '#78350f', grain: 'rgba(120,53,15,0.12)', chair: '#64748b' }
              : { top: '#d6a46c', edge: '#713f12', grain: 'rgba(113,63,18,0.16)', chair: '#64748b' };

      const cw = Math.round(d.w * 0.44);
      const cx = d.x + (d.w - cw) / 2;
      g.fillStyle = palette.chair;
      g.strokeStyle = palette.edge;
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(cx, d.y + d.h - 4, cw, 16, 4);
      g.fill();
      g.stroke();

      g.fillStyle = d.hitFlash > 0 ? '#fef08a' : palette.top;
      g.strokeStyle = d.fragile ? '#f59e0b' : palette.edge;
      g.lineWidth = d.fragile ? 3 : 2.6;
      g.beginPath();
      g.roundRect(d.x, d.y, d.w, d.h, 6);
      g.fill();
      g.stroke();

      g.fillStyle = d.style === 'drafting' ? 'rgba(224,242,254,0.85)' : 'rgba(255,255,255,0.78)';
      g.fillRect(d.x + 14, d.y + 10, 26, 30);

      if (d.style === 'exam' && d.seatNo !== undefined) {
        g.fillStyle = '#991b1b';
        g.font = '900 12px system-ui, sans-serif';
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.fillText(`#${String(d.seatNo).padStart(2, '0')}`, d.x + d.w - 10, d.y + d.h / 2);
      }
      if (d.fragile) {
        const shine = 0.55 + 0.45 * Math.sin(time * 5 + d.id);
        g.fillStyle = `rgba(250, 204, 21, ${shine})`;
        g.fillRect(d.x + d.w / 2 - 14, d.y + d.h - 6, 28, 5);
      }
    } else if (d.kind === 'bookshelf') {
      g.fillStyle = d.hitFlash > 0 ? '#fef08a' : '#78350f';
      g.strokeStyle = '#451a03';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(d.x, d.y, d.w, d.h, 5);
      g.fill();
      g.stroke();
      const colors = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#fb923c', '#06b6d4'];
      for (let i = 0; i < 8; i++) {
        g.fillStyle = colors[(i + d.id) % colors.length];
        g.fillRect(d.x + 8 + i * 12.5, d.y + 7, 10, d.h - 14);
      }
    } else if (d.kind === 'watercooler') {
      g.fillStyle = d.hitFlash > 0 ? '#fef08a' : '#f1f5f9';
      g.strokeStyle = '#0284c7';
      g.lineWidth = 2.8;
      g.beginPath();
      g.roundRect(d.x, d.y, d.w, d.h, 8);
      g.fill();
      g.stroke();
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      g.fillStyle = '#38bdf8';
      g.beginPath();
      g.arc(cx, cy, 15, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.beginPath();
      g.arc(cx - 5, cy - 5 + Math.sin(time * 4 + d.id) * 1.5, 4, 0, Math.PI * 2);
      g.fill();
    } else if (d.kind === 'trashcan') {
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      g.fillStyle = d.hitFlash > 0 ? '#fef08a' : '#64748b';
      g.strokeStyle = '#1e293b';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(cx, cy, d.w * 0.46, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#e2e8f0';
      g.beginPath();
      g.arc(cx - 6, cy - 4, 6, 0, Math.PI * 2);
      g.arc(cx + 6, cy + 3, 5.5, 0, Math.PI * 2);
      g.fill();
      g.font = '12px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('💨踢', cx, d.y - 4);
    } else if (d.kind === 'vending') {
      g.fillStyle = d.hitFlash > 0 ? '#fef08a' : '#ec4899';
      g.strokeStyle = '#831843';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(d.x, d.y, d.w, d.h, 8);
      g.fill();
      g.stroke();
      g.fillStyle = '#fdf2f8';
      g.fillRect(d.x + 8, d.y + 8, d.w - 16, d.h * 0.5);
      g.font = '18px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🥤', d.x + d.w / 2, d.y + d.h * 0.34);
    } else if (d.kind === 'alcohollamp') {
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      g.fillStyle = d.hitFlash > 0 ? '#fef08a' : '#fff7ed';
      g.strokeStyle = '#ea580c';
      g.lineWidth = 2.8;
      g.beginPath();
      g.arc(cx, cy, d.w * 0.44, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.font = '20px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🔥', cx, cy);
    } else if (d.kind === 'beaker') {
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      g.fillStyle = d.hitFlash > 0 ? '#fef08a' : '#ecfeff';
      g.strokeStyle = '#0d9488';
      g.lineWidth = 2.8;
      g.beginPath();
      g.arc(cx, cy, d.w * 0.44, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.font = '20px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🧪', cx, cy);
    } else {
      // dustcan (explosive chalk dust barrel)
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      const pulse = 0.65 + 0.35 * Math.sin(time * 6 + d.id);
      g.fillStyle = d.hitFlash > 0 ? '#fef08a' : '#dc2626';
      g.strokeStyle = `rgba(254, 240, 138, ${pulse})`;
      g.lineWidth = 3.2;
      g.beginPath();
      g.arc(cx, cy, d.w * 0.46, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#fef08a';
      g.font = '900 18px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('!', cx, cy + 1);
    }

    // Cracks when damaged
    if (d.fragile || 1 - d.hp / d.maxHp > 0.28) {
      g.strokeStyle = 'rgba(15, 23, 42, 0.52)';
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(d.x + d.w * 0.58, d.y + 5);
      g.lineTo(d.x + d.w * 0.45, d.y + d.h * 0.5);
      g.lineTo(d.x + d.w * 0.62, d.y + d.h * 0.85);
      g.stroke();
    }

    if (d.hp < d.maxHp) {
      const bw = d.w - 10;
      g.fillStyle = 'rgba(15, 23, 42, 0.45)';
      g.fillRect(d.x + 5, d.y - 8, bw, 4);
      g.fillStyle = d.kind === 'dustcan' ? '#ef4444' : d.kind === 'watercooler' ? '#38bdf8' : '#facc15';
      g.fillRect(d.x + 5, d.y - 8, bw * Math.max(0, d.hp / d.maxHp), 4);
    }

    g.restore();
  }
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

  // Outer pad circle
  g.fillStyle = darkTheme ? 'rgba(15, 23, 42, 0.42)' : 'rgba(255, 255, 255, 0.56)';
  g.strokeStyle = darkTheme ? 'rgba(248, 250, 252, 0.72)' : 'rgba(30, 41, 59, 0.55)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(joy.originX, joy.originY, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();

  // Subtle cross guide lines
  g.strokeStyle = darkTheme ? 'rgba(248, 250, 252, 0.22)' : 'rgba(30, 41, 59, 0.16)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(joy.originX - r + 14, joy.originY);
  g.lineTo(joy.originX + r - 14, joy.originY);
  g.moveTo(joy.originX, joy.originY - r + 14);
  g.lineTo(joy.originX, joy.originY + r - 14);
  g.stroke();

  // Cardinal direction triangles (Up, Down, Left, Right)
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

  // Thumb knob
  g.fillStyle = joy.active ? 'rgba(37, 99, 235, 0.9)' : 'rgba(37, 99, 235, 0.65)';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(kx, ky, joy.fixedMode ? 21 : 18, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.restore();
}
