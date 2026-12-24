// Tests for the nearby-star chart projection, hit testing and drawing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARS } from '../src/data/stars.js';
import {
  chartBodies, starRadiusPx, spectralColor, projectChart, hitTestChart, drawStarChart,
} from '../src/render/starchart.js';

function recordingContext() {
  const calls = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
  };
  for (const method of ['save', 'restore', 'fillRect', 'beginPath', 'arc', 'fill', 'stroke', 'moveTo', 'lineTo', 'fillText']) {
    ctx[method] = (...args) => { calls.push([method, ...args]); };
  }
  ctx.calls = calls;
  return ctx;
}

test('chartBodies: Sun first, then every catalog star', () => {
  const bodies = chartBodies();
  assert.equal(bodies.length, STARS.length + 1);
  assert.equal(bodies[0].name, 'Sun');
  assert.equal(bodies[0].x, 0);
  assert.equal(bodies[0].y, 0);
  assert.deepEqual(bodies.slice(1).map((b) => b.name), STARS.map((s) => s.name));
});

test('starRadiusPx grows as magnitude falls and stays in range', () => {
  assert.ok(starRadiusPx(-1.46) > starRadiusPx(11.13));
  assert.ok(starRadiusPx(-26.74) <= 6.2);
  assert.ok(starRadiusPx(20) >= 1.6);
  assert.throws(() => starRadiusPx(NaN), TypeError);
});

test('spectralColor maps the main classes', () => {
  assert.equal(spectralColor('A1V'), '#e8f0ff');
  assert.equal(spectralColor('G2V'), '#ffe08a');
  assert.equal(spectralColor('M5.5Ve'), '#ff7a6a');
  assert.equal(spectralColor(''), '#c9dcff');
});

test('projectChart: +y is up, uniform scale, bodies stay inside the padded box', () => {
  const bodies = [
    { name: 'A', x: 0, y: 0 },
    { name: 'B', x: 10, y: 0 },
    { name: 'C', x: 0, y: 10 },
  ];
  const projected = projectChart(bodies, 200, 200, 20);
  const byName = Object.fromEntries(projected.map((b) => [b.name, b]));
  assert.ok(byName.C.cy < byName.A.cy, '+y plots upward');
  assert.ok(byName.B.cx > byName.A.cx, '+x plots right');
  for (const body of projected) {
    assert.ok(body.cx >= 20 && body.cx <= 180);
    assert.ok(body.cy >= 20 && body.cy <= 180);
  }
});

test('hitTestChart picks the nearest body inside the radius', () => {
  const projected = [
    { name: 'Sun', cx: 50, cy: 50 },
    { name: 'Proxima Centauri', cx: 80, cy: 50 },
  ];
  assert.equal(hitTestChart(projected, 51, 50, 10).name, 'Sun');
  assert.equal(hitTestChart(projected, 78, 52, 10).name, 'Proxima Centauri');
  assert.equal(hitTestChart(projected, 10, 10, 10), null);
  assert.throws(() => hitTestChart(null, 0, 0), TypeError);
});

test('drawStarChart paints the panel, the route and every body', () => {
  const projected = projectChart(chartBodies(), 320, 220, 18);
  const ctx = recordingContext();
  const n = drawStarChart(ctx, {
    width: 320, height: 220, projected, path: ['Sun', 'Proxima Centauri'],
  });
  assert.equal(n, projected.length);
  assert.equal(ctx.calls[0][0], 'save');
  assert.equal(ctx.calls[1][0], 'fillRect');
  assert.ok(ctx.calls.some((c) => c[0] === 'lineTo'));
  assert.equal(ctx.calls.filter((c) => c[0] === 'fill').length, projected.length);
  assert.ok(ctx.calls.some((c) => c[0] === 'fillText' && c[1] === 'Sun'));
  assert.ok(ctx.calls.some((c) => c[0] === 'fillText' && c[1] === 'Proxima'));
  assert.equal(ctx.calls.at(-1)[0], 'restore');
});

test('drawStarChart validation', () => {
  const ctx = recordingContext();
  assert.throws(() => drawStarChart(null, { width: 10, height: 10, projected: [] }), TypeError);
  assert.throws(() => drawStarChart(ctx, { width: 0, height: 10, projected: [] }), RangeError);
  assert.throws(() => projectChart([], 100, 100), TypeError);
});
