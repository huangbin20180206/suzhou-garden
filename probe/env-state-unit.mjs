// Pure environment-state edge tests: season + day-of-year normalization and smooth material channels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneParams, mixInto } from '../src/12a-presets.js';
import { SEASON_DOY, resolveSeasonDoy, seasonMaterialTargets } from '../src/12g-phenology.js';
import { doyOf } from '../src/12h-solar.js';

test('when season and doy conflict, the explicit doy is authoritative', () => {
  assert.deepEqual(resolveSeasonDoy('winter', doyOf(7, 10)), {
    season: 'summer', doy: SEASON_DOY.summer,
  });
  assert.deepEqual(resolveSeasonDoy('summer', doyOf(1, 22)), {
    season: 'winter', doy: SEASON_DOY.winter,
  });
});

test('season-only updates still snap to that season’s representative date', () => {
  assert.deepEqual(resolveSeasonDoy('winter'), {
    season: 'winter', doy: SEASON_DOY.winter,
  });
});

test('doy-only updates derive the matching season', () => {
  assert.deepEqual(resolveSeasonDoy('spring', doyOf(10, 12)), {
    season: 'autumn', doy: SEASON_DOY.autumn,
  });
});

test('material transition targets preserve existing seasonal endpoints', () => {
  assert.deepEqual(seasonMaterialTargets('spring'), {
    willowLeafBrightness: 1.30,
    bambooLeafBrightness: 1.35,
    bambooDeepLeafBrightness: 1.25,
    bananaEnvMapIntensity: 0.5,
    bananaRoughness: 0.7,
    bananaDry: 0,
  });
  assert.deepEqual(seasonMaterialTargets('summer'), {
    willowLeafBrightness: 1.0,
    bambooLeafBrightness: 1.0,
    bambooDeepLeafBrightness: 1.0,
    bananaEnvMapIntensity: 0.5,
    bananaRoughness: 0.7,
    bananaDry: 0,
  });
  assert.deepEqual(seasonMaterialTargets('winter'), {
    willowLeafBrightness: 1.0,
    bambooLeafBrightness: 1.0,
    bambooDeepLeafBrightness: 1.0,
    bananaEnvMapIntensity: 0.05,
    bananaRoughness: 0.96,
    bananaDry: 1,
  });
});

test('material channels interpolate through the existing environment mixer', () => {
  const from = seasonMaterialTargets('summer');
  const to = seasonMaterialTargets('spring');
  const cur = cloneParams(from);
  mixInto(cur, from, to, 0.5);
  assert.equal(cur.willowLeafBrightness, 1.15);
  assert.equal(cur.bambooLeafBrightness, 1.175);
  assert.equal(cur.bambooDeepLeafBrightness, 1.125);
  assert.equal(cur.bananaEnvMapIntensity, 0.5);
  assert.equal(cur.bananaRoughness, 0.7);
});

test('winter banana material values interpolate instead of jumping at season assignment', () => {
  const from = seasonMaterialTargets('autumn');
  const to = seasonMaterialTargets('winter');
  const cur = cloneParams(from);
  mixInto(cur, from, to, 0.5);
  assert.equal(cur.bananaEnvMapIntensity, 0.275);
  assert.equal(cur.bananaRoughness, 0.83);
  /* 芭蕉冬态浓度（2026-12-03）：秋 0.35 → 冬 1.0，中点 0.675 —— 枯黄是渐变不是闪现。 */
  assert.equal(cur.bananaDry, 0.675);
});
