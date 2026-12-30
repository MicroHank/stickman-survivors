import {
  WORLD_H,
  WORLD_W,
  type MapObstacle,
  type ObstacleKind,
  type StageId,
  type WorldLandmark,
} from './types';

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
  coop: 202655,
  blueprint: 202633,
  lab: 202666,
  exam: 202644,
  endless: 202699,
};

const FORMULAS = ['a²+b²=c²', 'E=mc²', 'π ≈ 3.14', '∫f(x)dx', 'sin²θ+cos²θ=1', 'x = ?'];
const LAB_FORMULAS = ['H₂O', 'CO₂', 'NaCl', 'pH = 1', 'H₂SO₄', 'C₆H₁₂O₆'];
const COOP_SIGNS = ['茶葉蛋', '肉包', '麥香紅茶', '特價!', '排隊!', '完售'];
const ENDLESS_SIGNS = ['模擬考', '補課', '加課', '小考', '罰寫', '∞'];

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
    } else if (stageId === 'coop') {
      const kind: WorldLandmark['kind'] = r < 0.42 ? 'formula' : r < 0.7 ? 'coffee' : r < 0.86 ? 'doodleStar' : 'tape';
      items.push({
        kind,
        x,
        y,
        scale: 0.82 + rng() * 0.6,
        rotation: (rng() - 0.5) * 0.45,
        text: kind === 'formula' ? COOP_SIGNS[Math.floor(rng() * COOP_SIGNS.length)] : undefined,
      });
    } else if (stageId === 'blueprint') {
      const kind: WorldLandmark['kind'] = r < 0.55 ? 'blueprintCircle' : r < 0.82 ? 'gear' : 'paperclip';
      items.push({ kind, x, y, scale: 0.75 + rng() * 0.85, rotation: (rng() - 0.5) * Math.PI });
    } else if (stageId === 'lab') {
      const kind: WorldLandmark['kind'] = r < 0.48 ? 'formula' : r < 0.76 ? 'blueprintCircle' : 'chalkSmudge';
      items.push({
        kind,
        x,
        y,
        scale: 0.82 + rng() * 0.65,
        rotation: (rng() - 0.5) * 0.5,
        text: kind === 'formula' ? LAB_FORMULAS[Math.floor(rng() * LAB_FORMULAS.length)] : undefined,
      });
    } else if (stageId === 'endless') {
      const kind: WorldLandmark['kind'] = r < 0.45 ? 'zeroStamp' : r < 0.72 ? 'blueprintCircle' : 'doodleStar';
      items.push({
        kind,
        x,
        y,
        scale: 0.82 + rng() * 0.65,
        rotation: (rng() - 0.5) * 0.8,
        text: kind === 'zeroStamp' ? ENDLESS_SIGNS[Math.floor(rng() * ENDLESS_SIGNS.length)] : undefined,
      });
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

function stageStyle(stageId: StageId): MapObstacle['style'] {
  if (stageId === 'chalkboard') return 'chalk';
  if (stageId === 'blueprint') return 'drafting';
  if (stageId === 'exam') return 'exam';
  if (stageId === 'coop') return 'coop';
  if (stageId === 'lab' || stageId === 'endless') return 'lab';
  return 'wood';
}

function makeObstacle(
  id: number,
  kind: ObstacleKind,
  x: number,
  y: number,
  style: MapObstacle['style'],
  fragile: boolean,
  seatNo?: number
): MapObstacle {
  if (kind === 'desk') {
    const w = style === 'drafting' ? 106 : style === 'wood' ? 90 : 88;
    const h = style === 'drafting' ? 56 : style === 'wood' ? 52 : 50;
    const maxHp = fragile ? 75 : 250;
    return { id, kind, x: Math.round(x), y: Math.round(y), w, h, hp: maxHp, maxHp, solid: true, fragile, hitFlash: 0, cooldown: 0, style, seatNo };
  }
  if (kind === 'bookshelf') {
    return { id, kind, x: Math.round(x), y: Math.round(y), w: 116, h: 44, hp: 165, maxHp: 165, solid: true, fragile: false, hitFlash: 0, cooldown: 0, style };
  }
  if (kind === 'watercooler') {
    return { id, kind, x: Math.round(x), y: Math.round(y), w: 46, h: 46, hp: 68, maxHp: 68, solid: true, fragile: true, hitFlash: 0, cooldown: 0, style };
  }
  if (kind === 'trashcan') {
    return { id, kind, x: Math.round(x), y: Math.round(y), w: 46, h: 46, hp: 90, maxHp: 90, solid: true, fragile: false, hitFlash: 0, cooldown: 0, style };
  }
  if (kind === 'springpad') {
    return { id, kind, x: Math.round(x), y: Math.round(y), w: 72, h: 44, hp: 99999, maxHp: 99999, solid: false, fragile: false, hitFlash: 0, cooldown: 0, style };
  }
  if (kind === 'vending') {
    return { id, kind, x: Math.round(x), y: Math.round(y), w: 62, h: 52, hp: 92, maxHp: 92, solid: true, fragile: true, hitFlash: 0, cooldown: 0, style };
  }
  if (kind === 'alcohollamp') {
    return { id, kind, x: Math.round(x), y: Math.round(y), w: 46, h: 46, hp: 52, maxHp: 52, solid: true, fragile: true, hitFlash: 0, cooldown: 0, style };
  }
  if (kind === 'beaker') {
    return { id, kind, x: Math.round(x), y: Math.round(y), w: 46, h: 46, hp: 52, maxHp: 52, solid: true, fragile: true, hitFlash: 0, cooldown: 0, style };
  }
  if (kind === 'extinguisher') {
    return { id, kind, x: Math.round(x), y: Math.round(y), w: 44, h: 44, hp: 50, maxHp: 50, solid: true, fragile: true, hitFlash: 0, cooldown: 0, style };
  }
  if (kind === 'waxfloor') {
    return { id, kind, x: Math.round(x), y: Math.round(y), w: 170, h: 100, hp: 99999, maxHp: 99999, solid: false, fragile: false, hitFlash: 0, cooldown: 0, style };
  }
  // dustcan
  return { id, kind, x: Math.round(x), y: Math.round(y), w: 46, h: 46, hp: 48, maxHp: 48, solid: true, fragile: true, hitFlash: 0, cooldown: 0, style };
}

function rectsClear(
  x: number,
  y: number,
  w: number,
  h: number,
  existing: MapObstacle[],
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

export function createReplacementObstacle(
  stageId: StageId,
  x: number,
  y: number,
  id: number
): MapObstacle {
  const style = stageStyle(stageId);
  const r = Math.random();
  let kind: ObstacleKind = 'desk';
  if (stageId === 'coop') {
    kind = r < 0.28 ? 'vending' : r < 0.48 ? 'desk' : r < 0.62 ? 'watercooler' : r < 0.74 ? 'extinguisher' : r < 0.86 ? 'trashcan' : 'dustcan';
  } else if (stageId === 'lab') {
    kind = r < 0.25 ? 'alcohollamp' : r < 0.5 ? 'beaker' : r < 0.62 ? 'extinguisher' : r < 0.78 ? 'desk' : r < 0.89 ? 'dustcan' : 'watercooler';
  } else if (stageId === 'endless') {
    kind =
      r < 0.2
        ? 'desk'
        : r < 0.32
          ? 'vending'
          : r < 0.44
            ? 'alcohollamp'
            : r < 0.56
              ? 'beaker'
              : r < 0.68
                ? 'extinguisher'
                : r < 0.8
                  ? 'dustcan'
                  : r < 0.9
                    ? 'trashcan'
                    : 'watercooler';
  } else {
    kind =
      r < 0.3
        ? 'desk'
        : r < 0.46
          ? 'dustcan'
          : r < 0.58
            ? 'extinguisher'
            : r < 0.72
              ? 'watercooler'
              : r < 0.86
                ? 'trashcan'
                : 'bookshelf';
  }
  const isFragile =
    kind === 'desk' ||
    kind === 'dustcan' ||
    kind === 'watercooler' ||
    kind === 'vending' ||
    kind === 'alcohollamp' ||
    kind === 'beaker' ||
    kind === 'extinguisher';
  return makeObstacle(id, kind, x, y, style, isFragile);
}

export function generateStageObstacles(stageId: StageId): MapObstacle[] {
  const rng = mulberry32(STAGE_SEED[stageId] + 777);
  const style = stageStyle(stageId);
  const obstacles: MapObstacle[] = [];
  let nextId = 1;
  const cx = WORLD_W / 2;
  const cy = WORLD_H / 2;

  const tryPush = (kind: ObstacleKind, x: number, y: number, minGap: number, fragile = false, seatNo?: number): boolean => {
    const tmp = makeObstacle(nextId, kind, x, y, style, fragile, seatNo);
    if (tmp.x < 170 || tmp.y < 170 || tmp.x + tmp.w > WORLD_W - 170 || tmp.y + tmp.h > WORLD_H - 170) return false;
    if (Math.hypot(tmp.x + tmp.w / 2 - cx, tmp.y + tmp.h / 2 - cy) < 285) return false;
    if (!rectsClear(tmp.x, tmp.y, tmp.w, tmp.h, obstacles, minGap)) return false;
    obstacles.push(tmp);
    nextId++;
    return true;
  };

  // 1) Base stage-themed desks
  if (stageId === 'notebook' || stageId === 'coop') {
    let tries = 0;
    while (obstacles.length < 18 && tries < 240) {
      tries++;
      tryPush('desk', 220 + rng() * (WORLD_W - 520), 220 + rng() * (WORLD_H - 500), 150, rng() < 0.38);
    }
  } else if (stageId === 'chalkboard') {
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
          tryPush('desk', cl.ox + c * 230, cl.oy + r * 195, 115, rng() < 0.32);
        }
      }
    }
  } else if (stageId === 'blueprint' || stageId === 'lab' || stageId === 'endless') {
    let tries = 0;
    while (obstacles.length < 20 && tries < 260) {
      tries++;
      tryPush('desk', 240 + rng() * (WORLD_W - 580), 240 + rng() * (WORLD_H - 520), 145, rng() < 0.34);
    }
  } else {
    let seat = 1;
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 6; col++) {
        const stagger = row % 2 === 1 ? 150 : 0;
        if (tryPush('desk', 380 + col * 470 + stagger, 380 + row * 470, 140, rng() < 0.35, seat)) {
          seat++;
        }
      }
    }
  }

  // 2) Scatter rich interactive props around the map!
  const targetTotals: Array<{ kind: ObstacleKind; count: number; minGap: number }> = [
    { kind: 'bookshelf', count: 7, minGap: 120 },
    { kind: 'watercooler', count: 6, minGap: 115 },
    { kind: 'trashcan', count: 8, minGap: 115 },
    { kind: 'springpad', count: 7, minGap: 120 },
    { kind: 'dustcan', count: 8, minGap: 115 },
    { kind: 'extinguisher', count: 6, minGap: 115 },
    { kind: 'waxfloor', count: 5, minGap: 140 },
  ];

  if (stageId === 'coop') {
    targetTotals.push({ kind: 'vending', count: 10, minGap: 120 });
  } else if (stageId === 'lab') {
    targetTotals.push({ kind: 'alcohollamp', count: 9, minGap: 115 });
    targetTotals.push({ kind: 'beaker', count: 9, minGap: 115 });
  } else if (stageId === 'endless') {
    targetTotals.push({ kind: 'vending', count: 6, minGap: 120 });
    targetTotals.push({ kind: 'alcohollamp', count: 6, minGap: 115 });
    targetTotals.push({ kind: 'beaker', count: 6, minGap: 115 });
  }

  for (const spec of targetTotals) {
    let added = 0;
    let tries = 0;
    while (added < spec.count && tries < 240) {
      tries++;
      const x = 220 + rng() * (WORLD_W - 540);
      const y = 220 + rng() * (WORLD_H - 500);
      const fragile =
        spec.kind === 'dustcan' ||
        spec.kind === 'watercooler' ||
        spec.kind === 'vending' ||
        spec.kind === 'alcohollamp' ||
        spec.kind === 'beaker' ||
        spec.kind === 'extinguisher';
      if (tryPush(spec.kind, x, y, spec.minGap, fragile)) {
        added++;
      }
    }
  }

  return obstacles;
}
