// Tests for the HUD optical readout built on the relativity toolkit.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { opticalReadout, warpOpticalReadout } from '../src/physics/optics.js';

function near(actual, expected, tol = 1e-12) {
  assert.ok(Math.abs(actual - expected) <= tol, `expected ${expected}, got ${actual}`);
}

test('opticalReadout at rest: gamma 1, Doppler 1, no aberration', () => {
  const view = opticalReadout(0);
  assert.equal(view.gamma, 1);
  assert.equal(view.headOnDoppler, 1);
  assert.equal(view.aftDoppler, 1);
  assert.equal(view.transverseDoppler, 1);
  near(view.aberration90Rad, Math.PI / 2);
});

test('opticalReadout at 0.6 c matches the closed forms', () => {
  const beta = 0.6;
  const view = opticalReadout(beta);
  near(view.gamma, 1.25);
  near(view.headOnDoppler, Math.sqrt((1 + beta) / (1 - beta)));
  near(view.aftDoppler, Math.sqrt((1 - beta) / (1 + beta)));
  near(view.headOnDoppler * view.aftDoppler, 1);
  near(view.transverseDoppler, 1 / 1.25);
});

test('a rest-frame 90° star appears at 60° when beta = 0.5', () => {
  near(opticalReadout(0.5).aberration90Rad, Math.PI / 3);
});

test('warpOpticalReadout is the rest-frame view', () => {
  assert.deepEqual(warpOpticalReadout(), opticalReadout(0));
});

test('opticalReadout validation', () => {
  for (const bad of [NaN, Infinity, '0.5', null]) {
    assert.throws(() => opticalReadout(bad), TypeError);
  }
  assert.throws(() => opticalReadout(-0.1), RangeError);
  assert.throws(() => opticalReadout(1), RangeError);
});
