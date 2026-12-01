// Sunny Plot · 阳光小园 — make.fun entry point (Node 22, standard library only).
//
// What it does:
//   1. Copies game/ (the playable static game) and screenshots/ into the output
//      directory ($MAKEFUN_OUTPUT_DIR, default /output).
//   2. Runs a fully deterministic 14-day garden simulation with a fixed
//      strategy and writes the action log to garden-log.json — the same input
//      always produces the same log, byte for byte.
//   3. Writes dossier.json with the vendored make.fun library.
//
// The game itself is plain static files: open game/index.html in a desktop
// browser and play, no network, no build step.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---------- deterministic garden simulation (mirrors game/game.js) ----------

type Crop = { id: string; cost: number; days: number; sell: number };
const CROPS: Crop[] = [
  { id: 'carrot', cost: 5, days: 2, sell: 12 },
  { id: 'lettuce', cost: 8, days: 3, sell: 20 },
  { id: 'sunflower', cost: 12, days: 3, sell: 30 },
  { id: 'tomato', cost: 15, days: 4, sell: 38 },
  { id: 'strawberry', cost: 20, days: 5, sell: 55 },
  { id: 'pumpkin', cost: 25, days: 6, sell: 80 },
];
const GOAL = 500;
const TOTAL_DAYS = 14;
const BEDS = 20;

// mulberry32: small deterministic PRNG, fixed seed, no Date/Math.random.
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Bed = { crop: number; age: number; watered: boolean; dry: number; wilted: boolean };

function simulateSeason(): Record<string, unknown> {
  const rng = mulberry32(20261201);
  const beds: Bed[] = Array.from({ length: BEDS }, () => ({ crop: -1, age: 0, watered: false, dry: 0, wilted: false }));
  const actions: string[] = [];
  let coins = 60;
  let earned = 0;
  let harvested = 0;
  let planted = 0;
  let weeded = 0;
  let sprayed = 0;
  let wateredTotal = 0;
  let weather = 'sunny';

  // Value of a seed: sale price per coin-day of garden time it occupies.
  const value = (c: Crop): number => c.sell / (c.cost + c.days * 2);
  const bestAffordable = (): number => {
    let best = -1;
    for (let i = 0; i < CROPS.length; i++) {
      if (CROPS[i].cost > coins) continue;
      if (best === -1 || value(CROPS[i]) > value(CROPS[best])) best = i;
    }
    return best;
  };

  for (let day = 1; day <= TOTAL_DAYS; day++) {
    // Weather: rain ~1 day in 4, never twice running; rain waters everything.
    const rainy = weather !== 'rainy' && rng() < 0.24;
    weather = rainy ? 'rainy' : 'sunny';
    // Morning: weeds sprout on empty beds, aphids on planted ones; clear them.
    const emptyIdx = beds.map((b, i) => (b.crop === -1 ? i : -1)).filter((i) => i >= 0);
    const weedCount = 1 + Math.floor(rng() * 2);
    const weeds = Math.min(weedCount, emptyIdx.length);
    weeded += weeds;
    if (weeds > 0) actions.push(`day ${day}: pulled ${weeds} weed(s)`);
    const plantedIdx = beds.map((b, i) => (b.crop !== -1 ? i : -1)).filter((i) => i >= 0);
    if (plantedIdx.length > 0 && rng() < 0.55) {
      sprayed += 1;
      actions.push(`day ${day}: sprayed aphids`);
    }
    // Harvest every ripe crop.
    for (let i = 0; i < BEDS; i++) {
      const b = beds[i];
      if (b.crop !== -1 && b.age >= CROPS[b.crop].days) {
        coins += CROPS[b.crop].sell;
        earned += CROPS[b.crop].sell;
        harvested += 1;
        actions.push(`day ${day}: harvested ${CROPS[b.crop].id} (+${CROPS[b.crop].sell})`);
        b.crop = -1; b.age = 0; b.watered = false; b.dry = 0;
      }
    }
    // Plant the best-value affordable seed in every empty bed.
    for (let i = 0; i < BEDS; i++) {
      if (beds[i].crop !== -1) continue;
      const pick = bestAffordable();
      if (pick === -1) break;
      coins -= CROPS[pick].cost;
      beds[i] = { crop: pick, age: 0, watered: false, dry: 0, wilted: false };
      planted += 1;
      actions.push(`day ${day}: planted ${CROPS[pick].id} (-${CROPS[pick].cost})`);
    }
    // Water every planted bed (rain does it for free).
    let wateredToday = 0;
    for (const b of beds) {
      if (b.crop === -1) continue;
      b.watered = true;
      wateredToday += 1;
    }
    wateredTotal += wateredToday;
    actions.push(`day ${day}: watered ${wateredToday} bed(s)${rainy ? ' (rain)' : ''}`);
    // Overnight: watered crops grow one stage; a dry crop wilts after 2 dry days.
    for (let i = 0; i < BEDS; i++) {
      const b = beds[i];
      if (b.crop === -1) continue;
      if (b.watered) {
        if (b.age < CROPS[b.crop].days) b.age += 1;
        b.dry = 0;
      } else {
        b.dry += 1;
        if (b.dry >= 2) { b.wilted = true; b.crop = -1; b.age = 0; }
      }
      b.watered = false;
    }
  }

  return {
    game: 'Sunny Plot',
    goal_coins: GOAL,
    days: TOTAL_DAYS,
    beds: BEDS,
    seed: 20261201,
    result: {
      coins,
      earned,
      harvested,
      planted,
      weeded,
      sprayed,
      watered: wateredTotal,
      goal_reached: earned >= GOAL,
    },
    actions,
  };
}

// ---------- hand the entry in ----------

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const log = simulateSeason();
writeFileSync(join(out, 'garden-log.json'), JSON.stringify(log, null, 2) + '\n');

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));

const r = log.result as Record<string, unknown>;
console.log(`Sunny Plot: 14-day sim earned ${r.earned} coins, harvested ${r.harvested}, planted ${r.planted}, goal reached: ${r.goal_reached}`);
console.log(`garden-log: ${(log.actions as string[]).length} actions written to garden-log.json`);
