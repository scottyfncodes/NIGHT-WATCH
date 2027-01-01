import { ArchetypeId, LEVELS, LevelDef, PostId, SpawnDef, WaveDef, levelForNight, wavesForLevel } from './config';
import { Loadout, SaveData } from './save';

// ─────────────────────────────────────────────────────────────
// Ways to play a night, and what it was worth. Pure rules: no three.js, no DOM.
// ─────────────────────────────────────────────────────────────

export type RunMode = 'campaign' | 'replay' | 'daily' | 'endless';

export interface Run {
  mode: RunMode;
  /** drives speed and loop scaling, exactly like a campaign night */
  night: number;
  level: LevelDef;
  mods: ModId[];
  /** local day of a nightly challenge, yyyy-mm-dd */
  date?: string;
}

// ─── Nightly challenge twists ──────────────────────────────

export type ModId = 'batteries' | 'shortHopper' | 'slimPickings' | 'halfCooler' | 'quickPaws' | 'stormFront' | 'heavyHitters' | 'squirrelSeason';

export const MODS: Record<ModId, { name: string; desc: string }> = {
  batteries: { name: 'Dead Batteries', desc: 'The flashlight is good for 15 seconds.' },
  shortHopper: { name: 'Short Hopper', desc: '8 balls a load, whatever you own.' },
  slimPickings: { name: 'Slim Pickings', desc: 'Half the paint.' },
  halfCooler: { name: 'Half a Cooler', desc: 'You start with 60% of the food.' },
  quickPaws: { name: 'Quick Paws', desc: 'Everything moves 20% faster.' },
  stormFront: { name: 'Storm Front', desc: 'Rain, thunder and lightning.' },
  heavyHitters: { name: 'Heavy Hitters', desc: 'An extra Tank in every encounter.' },
  squirrelSeason: { name: 'Squirrel Season', desc: 'Extra flying squirrels all night.' },
};

/** Small deterministic generator, so a date or a wave number always gives the same night. */
function seeded(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const campaignRun = (save: SaveData): Run => ({ mode: 'campaign', night: save.night, level: levelForNight(save.night), mods: [] });

/** Play a level you've already reached again. Tonight's own level is still the campaign. */
export function levelRun(save: SaveData, lv: number): Run {
  const level = LEVELS[lv - 1];
  return level === levelForNight(save.night) ? campaignRun(save) : { mode: 'replay', night: lv, level, mods: [] };
}

/** One post and two twists, the same for everybody on the same date. */
export function dailyRun(date = todayKey()): Run {
  const r = seeded(date);
  const level = LEVELS[Math.floor(r() * LEVELS.length)];
  const pool = (Object.keys(MODS) as ModId[]).filter((m) => !(m === 'stormFront' && level.weather === 'storm'));
  const first = pool.splice(Math.floor(r() * pool.length), 1)[0];
  const second = pool[Math.floor(r() * pool.length)];
  return { mode: 'daily', night: level.level, level, mods: [first, second], date };
}

/** The longest night: always out on the picnic table, so scores compare. */
export const endlessRun = (): Run => ({ mode: 'endless', night: 2, level: LEVELS[1], mods: [] });

export const isStorm = (run: Run) => run.level.weather === 'storm' || run.mods.includes('stormFront');

export function modLoadout(L: Loadout, mods: ModId[]): Loadout {
  const out = { ...L };
  if (mods.includes('batteries')) out.battery = 15;
  if (mods.includes('shortHopper')) out.hopper = 8;
  if (mods.includes('slimPickings')) out.reserve = Math.round(L.reserve / 2);
  return out;
}

export function wavesForRun(run: Run): WaveDef[] {
  if (run.mode === 'endless') return [endlessWave(0)];
  const all = wavesForLevel(run.level);
  if (run.mode !== 'daily') return all;
  // a nightly is a short one: two encounters, then Earl
  const waves = [all[2], all[3], { ...all[5], duration: 75 }].map((w, i) => ({ ...w, resupply: i === 0 ? 0 : w.resupply, spawns: w.spawns.filter((s) => s.at < 75) }));
  const r = seeded(`${run.date}-sides`);
  waves.forEach((w) => {
    const turn = Math.round(r() * 360);
    w.spawns = w.spawns.map((s) => (s.side === undefined ? s : { ...s, side: (s.side + turn) % 360 }));
    if (run.mods.includes('heavyHitters')) w.spawns.push({ type: 'tank', at: 11, side: Math.round(r() * 360) });
    if (run.mods.includes('squirrelSeason')) for (const at of [4, 10, 16]) w.spawns.push({ type: 'squirrel', at, side: Math.round(r() * 360) });
    w.spawns.sort((a, b) => a.at - b.at);
  });
  return waves;
}

// ─── The endless night ─────────────────────────────────────

/** Which wave each critter first shows up on (0-based), so the night keeps introducing trouble. */
const ENDLESS_POOL: [ArchetypeId, number][] = [
  ['scout', 0], ['bandit', 0], ['squirrel', 2], ['distraction', 2], ['possum', 3], ['tank', 4], ['armadillo', 5], ['acrobat', 6], ['sneak', 6],
];
const ENDLESS_NAMES = ['First Knock', 'Word Gets Out', 'Second Helpings', 'Full House', 'Big Earl', 'No Vacancy', 'Here Comes the County', 'Bottomless Pit', 'Standing Room Only', 'Earl Again'];

export function endlessWave(i: number): WaveDef {
  const r = seeded(`endless-${i}`);
  const boss = i % 5 === 4;
  const count = Math.min(24, 4 + Math.floor(i * 1.3)) - (boss ? 2 : 0);
  const pool = ENDLESS_POOL.filter(([, from]) => i >= from).map(([t]) => t);
  const newest = ENDLESS_POOL.find(([, from]) => from === i)?.[0];
  const gap = Math.max(0.9, 2.8 - i * 0.14);
  const spawns: SpawnDef[] = boss ? [{ type: 'boss', at: 2 }] : [];
  for (let k = 0; k < count; k++) {
    const type = k === 0 && newest ? newest : pool[Math.floor(r() * pool.length)];
    spawns.push({ type, at: 1 + k * gap, side: Math.round(r() * 360) });
  }
  spawns.sort((a, b) => a.at - b.at);
  // the clock crawls: it is always the dead of night
  return {
    id: 100 + i, name: ENDLESS_NAMES[i % ENDLESS_NAMES.length], flavor: boss ? 'He heard there was no sunrise.' : 'Still no sunrise.',
    clockStart: 120 + i * 6, clockEnd: 125 + i * 6, resupply: i === 0 ? 0 : 50, spawns,
  };
}

/** Food topped back up after clearing endless wave i (0-based). The camper runs out too. */
export const endlessRefill = (i: number) => Math.max(0, 12 - i);
/** Everything gets hungrier the longer the night goes on. */
export const endlessGreed = (i: number) => 1 + i * 0.07;

// ─── Scoring ───────────────────────────────────────────────

export const POINTS: Record<ArchetypeId, number> = {
  visitor: 50, scout: 60, bandit: 80, sneak: 100, distraction: 80, acrobat: 120, tank: 150, squirrel: 90, possum: 110, armadillo: 120, boss: 600,
};
const TAG = 10;
const LONG_SHOT = 25;
const LONG_SHOT_M = 14;
const CHAIN_SECONDS = 6;
const CHAIN_STEP = 3; // tags per multiplier step
const MAX_MULT = 5;

/** Tonight's points. Tags in quick succession build a multiplier; a few quiet seconds (or a stolen snack) drop it. */
export class Score {
  total = 0;
  private chain = 0;
  private window = 0;

  get mult() { return Math.min(MAX_MULT, 1 + Math.floor(this.chain / CHAIN_STEP)); }

  tick(dt: number) {
    if (this.window > 0 && (this.window -= dt) <= 0) this.chain = 0;
  }
  breakChain() { this.chain = 0; this.window = 0; }

  tag(distance: number): { points: number; long: boolean } {
    this.chain++;
    this.window = CHAIN_SECONDS;
    const long = distance >= LONG_SHOT_M;
    return { points: this.add((TAG + (long ? LONG_SHOT : 0)) * this.mult), long };
  }
  deter(id: ArchetypeId): number { return this.add(POINTS[id] * this.mult); }
  recover(): number { return this.add(40); }
  /** Food still in the cooler at sunrise. */
  finish(food: number): number { return this.add(Math.round(food) * 10); }

  private add(n: number) { this.total += n; return n; }
}

/** Food (percent) you need at sunrise for each star. */
export const STAR_FOOD = [0, 45, 75] as const;

export function starsFor(won: boolean, food: number): number {
  return won ? STAR_FOOD.filter((need) => food >= need).length : 0;
}

export interface RecordResult { newBest: boolean; previous: number; firstClear: boolean }

/** Write a finished night into the save's records. Only ever improves them. */
export function recordRun(save: SaveData, run: Run, r: { won: boolean; score: number; stars: number; wave: number }): RecordResult {
  const { score, won, stars } = r;
  if (run.mode === 'endless') {
    const previous = save.endless.best;
    save.endless = { best: Math.max(previous, score), wave: Math.max(save.endless.wave, r.wave) };
    return { newBest: score > previous, previous, firstClear: false };
  }
  if (run.mode === 'daily') {
    const today = save.daily.date === run.date ? save.daily : { date: run.date!, best: 0, cleared: false };
    const previous = today.best;
    save.daily = { date: today.date, best: Math.max(previous, score), cleared: today.cleared || won };
    return { newBest: score > previous, previous, firstClear: won && !today.cleared };
  }
  const id: PostId = run.level.post.id;
  const old = save.records[id] ?? { stars: 0, best: 0 };
  save.records[id] = { stars: Math.max(old.stars, stars), best: Math.max(old.best, score) };
  return { newBest: score > old.best, previous: old.best, firstClear: won && old.stars === 0 };
}

export const totalStars = (save: SaveData) => LEVELS.reduce((n, l) => n + (save.records[l.post.id]?.stars ?? 0), 0);

/** Supplies on top of (or instead of) the campaign's usual pay. */
export const DAILY_BONUS = 80;
export const REPLAY_PAY = 0.5;
/** The most one endless night can pay, or nobody would ever see the campaign again. */
export const ENDLESS_PAY_CAP = 600;
