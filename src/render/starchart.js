// Nearby-star chart: project catalog bodies onto a 2D canvas (looking down
// from the north celestial pole), hit-test clicks, and draw the current
// itinerary. Pure geometry is exported for Node tests; drawStarChart needs a
// Canvas 2D context.

import { STARS } from '../data/stars.js';
import { starPosition } from '../nav/coords.js';
import { SUN_NAME } from '../nav/route.js';

const CTX_METHODS = ['save', 'restore', 'fillRect', 'beginPath', 'arc', 'fill', 'stroke', 'moveTo', 'lineTo', 'fillText'];

function assertFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number, got ${String(value)}`);
  }
}

function assertObject(value, name) {
  if (value === null || typeof value !== 'object') {
    throw new TypeError(`${name} must be an object`);
  }
}

/**
 * Chart bodies: the Sun at the origin, then every catalog star, with
 * equatorial Cartesian coordinates in light years.
 * @param {ReadonlyArray} [stars=STARS]
 * @returns {Array<{name: string, x: number, y: number, z: number, magnitude: number, spectral: string}>}
 */
export function chartBodies(stars = STARS) {
  if (!Array.isArray(stars)) throw new TypeError('stars must be an array');
  const bodies = [{
    name: SUN_NAME, x: 0, y: 0, z: 0, magnitude: -26.74, spectral: 'G2V',
  }];
  for (const star of stars) {
    assertObject(star, 'star');
    const pos = starPosition(star);
    bodies.push({
      name: star.name,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      magnitude: star.apparent_magnitude,
      spectral: star.spectral_type,
    });
  }
  return bodies;
}

/**
 * Dot radius in CSS pixels from apparent magnitude. Brighter (smaller
 * magnitude) stars draw larger; the Sun is capped so it does not swallow
 * the chart.
 * @param {number} magnitude
 * @returns {number} Radius in [1.6, 6.2].
 */
export function starRadiusPx(magnitude) {
  assertFinite(magnitude, 'magnitude');
  const m = Math.max(-2, Math.min(14, magnitude));
  return 1.6 + (14 - m) * 0.22;
}

/**
 * Fill colour for a spectral type: blue-white for O/B/A, yellow for F/G,
 * orange for K, red for M. Unknown types fall back to the cockpit accent.
 * @param {string} spectral
 * @returns {string} CSS colour.
 */
export function spectralColor(spectral) {
  if (typeof spectral !== 'string' || spectral.length === 0) return '#c9dcff';
  const cls = spectral[0].toUpperCase();
  if (cls === 'O' || cls === 'B') return '#9ec4ff';
  if (cls === 'A') return '#e8f0ff';
  if (cls === 'F') return '#fff4c8';
  if (cls === 'G') return '#ffe08a';
  if (cls === 'K') return '#ffb066';
  if (cls === 'M') return '#ff7a6a';
  return '#c9dcff';
}

/**
 * Uniformly project chart bodies into a width x height rectangle with
 * padding. +x goes right and +y (RA 6h) goes up, so canvas y is flipped.
 * A degenerate all-coincident set is centred.
 * @param {Array<{name: string, x: number, y: number}>} bodies
 * @param {number} width
 * @param {number} height
 * @param {number} [padding=18]
 * @returns {Array<{name: string, x: number, y: number, cx: number, cy: number}>}
 *   Input fields plus canvas coordinates (cx, cy) in pixels.
 */
export function projectChart(bodies, width, height, padding = 18) {
  if (!Array.isArray(bodies) || bodies.length === 0) {
    throw new TypeError('bodies must be a non-empty array');
  }
  assertFinite(width, 'width');
  assertFinite(height, 'height');
  assertFinite(padding, 'padding');
  if (width <= 0) throw new RangeError(`width must be > 0, got ${width}`);
  if (height <= 0) throw new RangeError(`height must be > 0, got ${height}`);
  if (padding < 0) throw new RangeError(`padding must be >= 0, got ${padding}`);
  const innerW = Math.max(1, width - 2 * padding);
  const innerH = Math.max(1, height - 2 * padding);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const body of bodies) {
    assertObject(body, 'body');
    assertFinite(body.x, 'body.x');
    assertFinite(body.y, 'body.y');
    if (body.x < minX) minX = body.x;
    if (body.x > maxX) maxX = body.x;
    if (body.y < minY) minY = body.y;
    if (body.y > maxY) maxY = body.y;
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const scale = (spanX === 0 && spanY === 0)
    ? 1
    : Math.min(innerW / Math.max(spanX, 1e-9), innerH / Math.max(spanY, 1e-9));
  const usedW = spanX * scale;
  const usedH = spanY * scale;
  const originX = padding + (innerW - usedW) / 2;
  const originY = padding + (innerH - usedH) / 2;

  return bodies.map((body) => ({
    ...body,
    cx: originX + (body.x - minX) * scale,
    cy: originY + (maxY - body.y) * scale,
  }));
}

/**
 * Nearest projected body to a canvas point, if it lies within radiusPx.
 * @param {Array<{name: string, cx: number, cy: number}>} projected
 * @param {number} x Canvas x, pixels.
 * @param {number} y Canvas y, pixels.
 * @param {number} [radiusPx=12]
 * @returns {{name: string, cx: number, cy: number} | null}
 */
export function hitTestChart(projected, x, y, radiusPx = 12) {
  if (!Array.isArray(projected)) throw new TypeError('projected must be an array');
  assertFinite(x, 'x');
  assertFinite(y, 'y');
  assertFinite(radiusPx, 'radiusPx');
  if (radiusPx < 0) throw new RangeError(`radiusPx must be >= 0, got ${radiusPx}`);
  let best = null;
  let bestD = radiusPx;
  for (const body of projected) {
    const d = Math.hypot(body.cx - x, body.cy - y);
    if (d <= bestD) {
      best = body;
      bestD = d;
    }
  }
  return best;
}

function shortLabel(name) {
  if (name === SUN_NAME) return 'Sun';
  if (name.startsWith('Proxima')) return 'Proxima';
  if (name.startsWith("Barnard's")) return 'Barnard';
  if (name.startsWith('Alpha Centauri')) return name.endsWith('B') ? 'α Cen B' : 'α Cen A';
  return name.split(' ')[0];
}

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * Draw the star chart: dark panel, itinerary polyline, then every body.
 * Waypoints on the current path are ringed in the focus gold.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} view
 * @param {number} view.width
 * @param {number} view.height
 * @param {Array} view.projected Result of projectChart.
 * @param {string[]} [view.path] Canonical itinerary names, in fly order.
 * @returns {number} Number of bodies drawn.
 */
export function drawStarChart(ctx, view) {
  assertObject(ctx, 'ctx');
  for (const method of CTX_METHODS) {
    if (typeof ctx[method] !== 'function') {
      throw new TypeError(`ctx.${method} must be a function`);
    }
  }
  assertObject(view, 'view');
  const { width, height, projected, path = [] } = view;
  assertFinite(width, 'width');
  assertFinite(height, 'height');
  if (width <= 0) throw new RangeError(`width must be > 0, got ${width}`);
  if (height <= 0) throw new RangeError(`height must be > 0, got ${height}`);
  if (!Array.isArray(projected)) throw new TypeError('view.projected must be an array');
  if (!Array.isArray(path)) throw new TypeError('view.path must be an array');

  const byName = new Map(projected.map((body) => [body.name, body]));
  const onPath = new Set(path);

  ctx.save();
  ctx.fillStyle = '#050914';
  ctx.fillRect(0, 0, width, height);

  if (path.length >= 2) {
    ctx.beginPath();
    let started = false;
    for (const name of path) {
      const body = byName.get(name);
      if (!body) continue;
      if (!started) {
        ctx.moveTo(body.cx, body.cy);
        started = true;
      } else {
        ctx.lineTo(body.cx, body.cy);
      }
    }
    ctx.strokeStyle = 'rgba(143, 182, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.font = '10px system-ui, sans-serif';
  for (const body of projected) {
    const radius = starRadiusPx(body.magnitude ?? 8);
    ctx.beginPath();
    ctx.arc(body.cx, body.cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = spectralColor(body.spectral ?? '');
    ctx.fill();
    if (onPath.has(body.name)) {
      ctx.beginPath();
      ctx.arc(body.cx, body.cy, radius + 3, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffd479';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
  }
  const boxes = [];
  const labelOrder = [
    ...projected.filter((body) => body.name === SUN_NAME),
    ...projected.filter((body) => onPath.has(body.name) && body.name !== SUN_NAME),
  ];
  const seen = new Set();
  for (const body of labelOrder) {
    if (seen.has(body.name)) continue;
    seen.add(body.name);
    const radius = starRadiusPx(body.magnitude ?? 8);
    const text = shortLabel(body.name);
    const w = Math.max(18, text.length * 6);
    const h = 11;
    const candidates = [
      { x: body.cx + radius + 3, y: body.cy - 8 },
      { x: body.cx - radius - 3 - w, y: body.cy - 8 },
      { x: body.cx - w / 2, y: body.cy + radius + 3 },
      { x: body.cx - w / 2, y: body.cy - radius - 12 },
    ];
    const slot = candidates.find((c) => {
      const box = { x: c.x, y: c.y, w, h };
      return box.x >= 2 && box.y >= 2 && box.x + w <= width - 2 && box.y + h <= height - 2
        && !boxes.some((other) => overlaps(box, other));
    }) ?? candidates[0];
    ctx.fillStyle = 'rgba(230, 236, 255, 0.82)';
    ctx.fillText(text, slot.x, slot.y + 9);
    boxes.push({ x: slot.x, y: slot.y, w, h });
  }
  ctx.restore();
  return projected.length;
}
