import { WORLD_H, WORLD_W, type StageId, type WorldLandmark } from './types';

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
