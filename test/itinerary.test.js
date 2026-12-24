// Tests for user-built itineraries and round-trip closing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starPosition } from '../src/nav/coords.js';
import { findStar } from '../src/data/stars.js';
import {
  canonicalBody, bodyPosition, closeRoundTrip, routeFromWaypoints, itineraryBodies,
} from '../src/nav/itinerary.js';
import { SUN_NAME } from '../src/nav/route.js';
import { STARS } from '../src/data/stars.js';

function near(actual, expected, tol = 1e-12) {
  assert.ok(Math.abs(actual - expected) <= tol, `expected ${expected}, got ${actual}`);
}

test('canonicalBody: Sun and catalog names, case-insensitive', () => {
  assert.equal(canonicalBody('sun'), SUN_NAME);
  assert.equal(canonicalBody('  Proxima Centauri '), 'Proxima Centauri');
  assert.equal(canonicalBody('ALPHA CENTAURI A'), 'Alpha Centauri A');
  assert.throws(() => canonicalBody(1), TypeError);
  assert.throws(() => canonicalBody(''), RangeError);
  assert.throws(() => canonicalBody('Tatooine'), RangeError);
});

test('bodyPosition: Sun at the origin, Proxima at catalog distance', () => {
  assert.deepEqual(bodyPosition('Sun'), { name: 'Sun', x: 0, y: 0, z: 0 });
  const p = bodyPosition('proxima centauri');
  const star = findStar('Proxima Centauri');
  const q = starPosition(star);
  near(Math.hypot(p.x, p.y, p.z), star.distance_ly, 1e-12);
  near(p.x, q.x);
  near(p.y, q.y);
  near(p.z, q.z);
});

test('closeRoundTrip retraces the outbound path', () => {
  assert.deepEqual(closeRoundTrip(['Sun']), ['Sun']);
  assert.deepEqual(
    closeRoundTrip(['Sun', 'Proxima Centauri']),
    ['Sun', 'Proxima Centauri', 'Sun'],
  );
  assert.deepEqual(
    closeRoundTrip(['Sun', "Barnard's Star", 'Sirius A']),
    ['Sun', "Barnard's Star", 'Sirius A', "Barnard's Star", 'Sun'],
  );
  assert.deepEqual(
    closeRoundTrip(['Sun', 'Proxima Centauri', 'Sun']),
    ['Sun', 'Proxima Centauri', 'Sun'],
  );
  assert.throws(() => closeRoundTrip(null), TypeError);
});

test('routeFromWaypoints: consecutive duplicates collapse, legs match separations', () => {
  const route = routeFromWaypoints(['Sun', 'sun', 'Proxima Centauri']);
  assert.deepEqual(route.path, ['Sun', 'Proxima Centauri']);
  assert.equal(route.legs.length, 1);
  near(route.legs[0].distanceLy, 4.2465, 1e-9);
  near(route.totalLy, 4.2465, 1e-9);
  assert.equal(route.roundTrip, false);
  assert.equal(route.closedByPlanner, false);
});

test('routeFromWaypoints: round trip doubles the distance and reunites at the origin', () => {
  const route = routeFromWaypoints(['Sun', 'Proxima Centauri'], { roundTrip: true });
  assert.deepEqual(route.path, ['Sun', 'Proxima Centauri', 'Sun']);
  assert.equal(route.legs.length, 2);
  near(route.totalLy, 2 * 4.2465, 1e-9);
  assert.equal(route.roundTrip, true);
  assert.equal(route.closedByPlanner, true);
});

test('routeFromWaypoints: over-limit legs are reported, not rewritten', () => {
  const route = routeFromWaypoints(['Sun', 'Vega'], { maxJumpLy: 10 });
  assert.equal(route.legs.length, 1);
  assert.ok(route.legs[0].distanceLy > 10);
  assert.equal(route.overLimitLegs.length, 1);
  const ok = routeFromWaypoints(['Sun', 'Proxima Centauri'], { maxJumpLy: 10 });
  assert.equal(ok.overLimitLegs.length, 0);
});

test('routeFromWaypoints: validation', () => {
  assert.throws(() => routeFromWaypoints(null), TypeError);
  assert.throws(() => routeFromWaypoints([]), RangeError);
  assert.throws(() => routeFromWaypoints(['Sun'], null), TypeError);
  assert.throws(() => routeFromWaypoints(['Sun'], { roundTrip: 1 }), TypeError);
  assert.throws(() => routeFromWaypoints(['Sun'], { maxJumpLy: 0 }), RangeError);
  assert.throws(() => routeFromWaypoints(['Sun'], { maxJumpLy: NaN }), TypeError);
  assert.throws(() => routeFromWaypoints(['Sun', 'Nope']), RangeError);
});

test('itineraryBodies matches the cockpit catalog order', () => {
  assert.deepEqual(itineraryBodies(), [SUN_NAME, ...STARS.map((s) => s.name)]);
});
