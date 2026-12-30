import { WORLD_H, WORLD_W, type DeskObstacle, type StageId, type WorldLandmark } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STAGE_SEED: Record<StageId, number> = {
  notebook: 202611,
  chalkboard: 202622,
  blueprint: 202633,
  exam: 202644,
};

const FORMULAS = ['a²+b²=c²', 'E=mc²', 'π ≈ 3.14', '∫f(x)dx', 'sin²θ+cos²θ=1', 'x = ?'];

export function generateWorldLandmarks(stageId: StageId): WorldLandmark[] {
  const rng = mulberry32(STAGE_SEED[stageId]);
  const items: WorldLandmark[] = [];

  for (let i = 0; i < 115; i++) {
    const x = 140 + rng() * (WORLD_W - 280);
    const y = 140 + rng() * (WORLD_H - 280);
    if (Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 220) continue;

    const r = rng();
    if (stageId === 'notebook') {
      const kind: WorldLandmark['kind'] =
        r < 0.16 ? 'coffee' : r < 0.36 ? 'tree' : r < 0.56 ? 'rock' : r < 0.74 ? 'doodleStar' : r < 0.88 ? 'tape' : 'paperclip';
      items.push({ kind, x, y, scale: 0.75 + rng() * 0.7, rotation: (rng() - 0.5) * 2.2 });
    } else if (stageId === 'chalkboard') {
      const kind: WorldLandmark['kind'] = r < 0.52 ? 'formula' : r < 0.8 ? 'chalkSmudge' : 'doodleStar';
      items.push({
        kind,
        x,
        y,
        scale: 0.8 + rng() * 0.65,
        rotation: (rng() - 0.5) * 0.45,
        text: kind === 'formula' ? FORMULAS[Math.floor(rng() * FORMULAS.length)] : undefined,
      });
    } else if (stageId === 'blueprint') {
      const kind: WorldLandmark['kind'] = r < 0.55 ? 'blueprintCircle' : r < 0.82 ? 'gear' : 'paperclip';
      items.push({ kind, x, y, scale: 0.75 + rng() * 0.85, rotation: (rng() - 0.5) * Math.PI });
    } else {
      const kind: WorldLandmark['kind'] =
        r < 0.35 ? 'zeroStamp' : r < 0.68 ? 'redCheck' : r < 0.86 ? 'coffee' : 'tape';
      items.push({
        kind,
        x,
        y,
        scale: 0.8 + rng() * 0.65,
        rotation: (rng() - 0.5) * 0.9,
        text: kind === 'zeroStamp' ? (rng() > 0.4 ? '0分' : '重修') : undefined,
      });
    }
  }

  return items;
}

function rectsClear(
  x: number,
  y: number,
  w: number,
  h: number,
  existing: DeskObstacle[],
  minGap: number
): boolean {
  for (const d of existing) {
    if (
      x < d.x + d.w + minGap &&
      x + w + minGap > d.x &&
      y < d.y + d.h + minGap &&
      y + h + minGap > d.y
    ) {
      return false;
    }
  }
  return true;
}

export function generateStageDesks(stageId: StageId): DeskObstacle[] {
  const rng = mulberry32(STAGE_SEED[stageId] + 777);
  const desks: DeskObstacle[] = [];
  let nextId = 1;
  const cx = WORLD_W / 2;
  const cy = WORLD_H / 2;

  const pushDesk = (
    x: number,
    y: number,
    w: number,
    h: number,
    style: DeskObstacle['style'],
    fragileChance: number,
    minGap: number,
    seatNo?: number
  ): boolean => {
    if (x < 180 || y < 180 || x + w > WORLD_W - 180 || y + h > WORLD_H - 180) return false;
    if (Math.hypot(x + w / 2 - cx, y + h / 2 - cy) < 285) return false;
    if (!rectsClear(x, y, w, h, desks, minGap)) return false;
    const fragile = rng() < fragileChance;
    const maxHp = fragile ? 75 : 260;
    desks.push({
      id: nextId++,
      x: Math.round(x),
      y: Math.round(y),
      w,
      h,
      hp: maxHp,
      maxHp,
      fragile,
      hitFlash: 0,
      style,
      seatNo,
    });
    return true;
  };

  if (stageId === 'notebook') {
    // ~24 scattered wooden desks with generous corridors
    let attempts = 0;
    while (desks.length < 24 && attempts < 220) {
      attempts++;
      const x = 220 + rng() * (WORLD_W - 520);
      const y = 220 + rng() * (WORLD_H - 500);
      pushDesk(x, y, 90, 52, 'wood', 0.35, 190);
    }
  } else if (stageId === 'chalkboard') {
    // Classroom tidy 2x2 / 3x2 desk clusters with wide aisles
    const clusters = [
      { ox: 640, oy: 660 },
      { ox: 1580, oy: 620 },
      { ox: 2560, oy: 680 },
      { ox: 620, oy: 1620 },
      { ox: 2520, oy: 1620 },
      { ox: 660, oy: 2580 },
      { ox: 1580, oy: 2560 },
      { ox: 2540, oy: 2540 },
    ];
    for (const cl of clusters) {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          pushDesk(cl.ox + c * 240, cl.oy + r * 200, 88, 50, 'chalk', 0.3, 120);
        }
      }
    }
  } else if (stageId === 'blueprint') {
    // Wide architectural drafting tables spaced across blueprint
    let attempts = 0;
    while (desks.length < 26 && attempts < 260) {
      attempts++;
      const x = 240 + rng() * (WORLD_W - 580);
      const y = 240 + rng() * (WORLD_H - 520);
      pushDesk(x, y, 106, 56, 'drafting', 0.3, 190);
    }
  } else {
    // Exam hall staggered checkerboard seating with seat numbers
    let seat = 1;
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 6; col++) {
        const stagger = row % 2 === 1 ? 150 : 0;
        const x = 380 + col * 470 + stagger;
        const y = 380 + row * 470;
        if (pushDesk(x, y, 88, 50, 'exam', 0.35, 160, seat)) {
          seat++;
        }
      }
    }
  }

  return desks;
}
