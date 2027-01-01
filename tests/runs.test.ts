import { describe, it, expect } from 'vitest';
import { LEVELS, ARCHETYPES, UPGRADES, LAYOUT, wavesForLevel } from '../src/config';
import { defaultSave, loadSave, computeLoadout, reachedLevel } from '../src/save';
import { dailyRun, endlessWave, endlessRefill, endlessGreed, endlessRun, campaignRun, levelRun, isStorm, modLoadout, wavesForRun, starsFor, recordRun, totalStars, Score, MODS, ModId, todayKey, STAR_FOOD } from '../src/runs';
import { aroundTent, TENT_KEEP_OUT } from '../src/raccoon/path';

const days = Array.from({ length: 60 }, (_, i) => todayKey(new Date(2027, 0, 1 + i)));

describe('old saves', () => {
  it('load with progress intact and the new records empty', () => {
    const old = { version: 1, supplies: 210, night: 4, upgrades: { semiauto: 1, hopper: 2 }, paint: 'cyan', bestNight: 3, totalDeterred: 88, seenIntro: true, settings: { volume: 0.4, sensitivity: 1.2 } };
    const s = loadSave({ getItem: () => JSON.stringify(old) });
    expect(s).toMatchObject({ supplies: 210, night: 4, upgrades: old.upgrades, paint: 'cyan', bestNight: 3, totalDeterred: 88 });
    expect(s.settings.volume).toBe(0.4);
    expect(s.settings.brightness).toBe(1);
    expect(s.records).toEqual({});
    expect(totalStars(s)).toBe(0);
    expect(reachedLevel(s)).toBe(4);
  });
});

describe('level 5', () => {
  const lv = LEVELS[4];
  it('is a stormy night on the truck with armadillos from the first encounter to the last', () => {
    expect(lv.post.id).toBe('truck');
    expect(isStorm(campaignRun({ ...defaultSave(), night: 5 }))).toBe(true);
    for (const w of wavesForLevel(lv)) expect(w.spawns.some((s) => s.type === 'armadillo'), w.name).toBe(true);
    for (const l of LEVELS.slice(0, 4)) expect(wavesForLevel(l).some((w) => w.spawns.some((s) => s.type === 'armadillo'))).toBe(false);
  });
  it('opens new gear', () => {
    expect(UPGRADES.filter((u) => u.unlock?.includes(5)).map((u) => u.id).sort()).toEqual(['rockets', 'snakecan']);
    const s = { ...defaultSave(), upgrades: { snakecan: 2, rockets: 1 } };
    expect(computeLoadout(s)).toMatchObject({ snakes: 2, rockets: 2 });
  });
});

describe('stars and records', () => {
  it('gives a star for sunrise and more for a fuller cooler', () => {
    expect([starsFor(false, 90), starsFor(true, 1), starsFor(true, STAR_FOOD[1]), starsFor(true, STAR_FOOD[2])]).toEqual([0, 1, 2, 3]);
  });
  it('only ever improves a level’s record, and keeps them per level', () => {
    const s = defaultSave();
    expect(recordRun(s, campaignRun(s), { won: true, score: 900, stars: 2, wave: 6 })).toEqual({ newBest: true, previous: 0, firstClear: true });
    expect(recordRun(s, campaignRun(s), { won: false, score: 300, stars: 0, wave: 2 })).toMatchObject({ newBest: false, previous: 900 });
    recordRun(s, levelRun({ ...s, night: 3 }, 2), { won: true, score: 50, stars: 3, wave: 6 });
    expect(s.records).toEqual({ tent: { stars: 2, best: 900 }, table: { stars: 3, best: 50 } });
    expect(totalStars(s)).toBe(5);
  });
  it('pays the nightly bonus once a day', () => {
    const s = defaultSave();
    const run = dailyRun('2027-01-01');
    expect(recordRun(s, run, { won: true, score: 10, stars: 1, wave: 3 }).firstClear).toBe(true);
    expect(recordRun(s, run, { won: true, score: 20, stars: 1, wave: 3 }).firstClear).toBe(false);
    expect(recordRun(s, dailyRun('2027-01-02'), { won: true, score: 5, stars: 1, wave: 3 })).toEqual({ newBest: true, previous: 0, firstClear: true });
  });
  it('replays tonight’s own level as the campaign, and older ones as replays', () => {
    const s = { ...defaultSave(), night: 2 };
    expect(levelRun(s, 2).mode).toBe('campaign');
    expect(levelRun(s, 1)).toMatchObject({ mode: 'replay', night: 1 });
  });
});

describe('nightly challenge', () => {
  it('is the same for everyone on a date, with two different twists', () => {
    for (const d of days) {
      const run = dailyRun(d);
      expect(run).toEqual(dailyRun(d));
      expect(wavesForRun(run)).toEqual(wavesForRun(run));
      expect(new Set(run.mods).size).toBe(2);
      if (run.level.weather) expect(run.mods).not.toContain('stormFront');
      const waves = wavesForRun(run);
      expect(waves).toHaveLength(3);
      expect(waves[2].isBoss).toBe(true);
    }
  });
  it('gets to every level and every twist', () => {
    expect(new Set(days.map((d) => dailyRun(d).level.level)).size).toBe(LEVELS.length);
    expect(new Set(days.flatMap((d) => dailyRun(d).mods)).size).toBe(Object.keys(MODS).length);
  });
  it('every twist changes something', () => {
    const L = computeLoadout(defaultSave());
    const gear: ModId[] = ['batteries', 'shortHopper', 'slimPickings'];
    for (const m of gear) expect(modLoadout(L, [m])).not.toEqual(L);
    const base = { ...dailyRun(days[0]), mods: [] as ModId[] };
    for (const m of ['heavyHitters', 'squirrelSeason'] as ModId[]) {
      expect(wavesForRun({ ...base, mods: [m] }).flatMap((w) => w.spawns).length).toBeGreaterThan(wavesForRun(base).flatMap((w) => w.spawns).length);
    }
    expect(isStorm({ ...endlessRun(), mods: ['stormFront'] })).toBe(true);
  });
});

describe('the endless night', () => {
  it('keeps getting harder, with Earl every fifth wave', () => {
    for (let i = 0; i < 40; i++) {
      const w = endlessWave(i);
      expect(w.isBoss).toBeFalsy(); // never ends at sunrise
      expect(w.spawns.some((s) => s.type === 'boss')).toBe(i % 5 === 4);
      for (const s of w.spawns) expect(ARCHETYPES[s.type]).toBeDefined();
      expect(w).toEqual(endlessWave(i));
      expect(endlessGreed(i + 1)).toBeGreaterThan(endlessGreed(i));
      expect(endlessRefill(i + 1)).toBeLessThanOrEqual(endlessRefill(i));
    }
    expect(endlessWave(12).spawns.length).toBeGreaterThan(endlessWave(0).spawns.length * 2);
    expect(endlessRefill(30)).toBe(0);
  });
});

describe('score', () => {
  it('builds a multiplier from quick tags and drops it on a pause or a steal', () => {
    const s = new Score();
    expect(s.tag(5)).toEqual({ points: 10, long: false });
    s.tag(5);
    expect(s.tag(5).points).toBe(20);
    expect(s.mult).toBe(2);
    s.tick(7);
    expect(s.mult).toBe(1);
    for (let i = 0; i < 40; i++) s.tag(5);
    expect(s.mult).toBe(5);
    s.breakChain();
    expect(s.mult).toBe(1);
  });
  it('pays extra for long shots and for food left at sunrise', () => {
    const s = new Score();
    expect(s.tag(20)).toEqual({ points: 35, long: true });
    expect(s.finish(80)).toBe(800);
    expect(s.total).toBe(835);
  });
});

describe('walking around the tent', () => {
  const walk = (from: { x: number; z: number }, dest: { x: number; z: number }) => {
    const p = { ...from };
    for (let i = 0; i < 800; i++) {
      const n = aroundTent(p, dest), d = Math.hypot(n.x - p.x, n.z - p.z);
      if (Math.hypot(dest.x - p.x, dest.z - p.z) < 0.15) return i;
      const step = Math.min(0.05, d);
      p.x += ((n.x - p.x) / d) * step; p.z += ((n.z - p.z) / d) * step;
      // the same keep-out the game applies
      const H = TENT_KEEP_OUT;
      if (Math.abs(p.x) < H && Math.abs(p.z) < H) { if (H - Math.abs(p.x) < H - Math.abs(p.z)) p.x = Math.sign(p.x || 1) * H; else p.z = Math.sign(p.z || 1) * H; }
    }
    return -1;
  };
  it('reaches every opening from every side instead of pressing against the wall', () => {
    const out = LAYOUT.tentHalf + 0.5;
    for (const dest of [{ x: 0, z: -out }, { x: 0, z: out }, { x: out, z: 0 }, { x: -out, z: 0 }]) {
      for (let a = 0; a < 360; a += 5) {
        const r = (a * Math.PI) / 180;
        expect(walk({ x: Math.sin(r) * 8, z: Math.cos(r) * 8 }, dest), `${a}° to ${dest.x},${dest.z}`).toBeGreaterThan(0);
        expect(walk({ x: Math.sin(r) * 2.1, z: Math.cos(r) * 2.1 }, dest)).toBeGreaterThanOrEqual(0);
      }
      expect(walk({ x: 0, z: 1.43 }, dest)).toBeGreaterThan(0);
    }
  });
  it('leaves a clear line alone', () => {
    const dest = { x: 5, z: 5 };
    expect(aroundTent({ x: 5, z: -5 }, dest)).toBe(dest);
  });
});
