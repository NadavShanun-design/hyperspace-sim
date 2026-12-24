// User-built multi-star itineraries: an ordered list of catalog bodies flown
// as consecutive straight-line jumps. Unlike planRoute, the caller chooses
// every stop; this module only canonicalises names, measures the legs and
// optionally closes the path into a round trip.

import { STARS, findStar } from '../data/stars.js';
import { starPosition } from './coords.js';
import { SUN_NAME } from './route.js';

/**
 * @typedef {Object} RouteLeg
 * @property {string} from
 * @property {string} to
 * @property {number} distanceLy
 */

/**
 * @typedef {Object} Itinerary
 * @property {string[]} path          canonical names, origin first
 * @property {RouteLeg[]} legs
 * @property {number} totalLy
 * @property {boolean} roundTrip      true when the flown path returns to the origin
 * @property {boolean} closedByPlanner true when roundTrip was requested and the return legs were appended
 */

function requireName(name, label) {
  if (typeof name !== 'string') {
    throw new TypeError(`${label} must be a string, got ${typeof name}`);
  }
  const key = name.trim();
  if (key === '') throw new RangeError(`${label} must not be empty`);
  return key;
}

/**
 * Canonical catalog name of a body a route may visit: "Sun" or a star name.
 * Matching is trimmed and case-insensitive, like findStar.
 * @param {string} name
 * @returns {string}
 * @throws {TypeError} If name is not a string.
 * @throws {RangeError} If the name is empty or unknown.
 */
export function canonicalBody(name) {
  const key = requireName(name, 'name');
  if (key.toLowerCase() === SUN_NAME.toLowerCase()) return SUN_NAME;
  const star = findStar(key);
  if (!star) throw new RangeError(`unknown star: ${name}`);
  return star.name;
}

/**
 * Cartesian position of a catalog body in light years (Sun at the origin).
 * @param {string} name
 * @returns {{name: string, x: number, y: number, z: number}}
 */
export function bodyPosition(name) {
  const canonical = canonicalBody(name);
  if (canonical === SUN_NAME) return { name: SUN_NAME, x: 0, y: 0, z: 0 };
  const star = findStar(canonical);
  const pos = starPosition(star);
  return { name: canonical, x: pos.x, y: pos.y, z: pos.z };
}

function separationLy(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function collapseConsecutive(names) {
  const path = [];
  for (const name of names) {
    const canonical = canonicalBody(name);
    if (path.length === 0 || path[path.length - 1] !== canonical) path.push(canonical);
  }
  return path;
}

function legsOf(path) {
  const legs = [];
  let totalLy = 0;
  for (let i = 1; i < path.length; i++) {
    const a = bodyPosition(path[i - 1]);
    const b = bodyPosition(path[i]);
    const distanceLy = separationLy(a, b);
    legs.push({ from: a.name, to: b.name, distanceLy });
    totalLy += distanceLy;
  }
  return { legs, totalLy };
}

/**
 * Close an outbound path into a round trip by retracing every stop back to
 * the origin. A path that already ends at its origin is left unchanged.
 * A single-body path stays a zero-length stay.
 * @param {string[]} path Canonical names.
 * @returns {string[]}
 */
export function closeRoundTrip(path) {
  if (!Array.isArray(path)) throw new TypeError('path must be an array of body names');
  if (path.length < 2) return path.slice();
  if (path[0] === path[path.length - 1]) return path.slice();
  const closed = path.slice();
  for (let i = path.length - 2; i >= 0; i--) closed.push(path[i]);
  return closed;
}

/**
 * Build a flyable itinerary from an ordered waypoint list.
 *
 * Consecutive duplicate names are collapsed. With `roundTrip: true` the
 * outbound path is retraced back to the first stop, which is the reunion
 * required by the twin paradox. `maxJumpLy`, when given, does not rewrite
 * the path: legs longer than the cap are listed in `overLimitLegs` so the
 * cockpit can warn without blocking a user-chosen hop.
 *
 * @param {string[]} waypoints Ordered body names, at least one.
 * @param {object} [options]
 * @param {boolean} [options.roundTrip=false]
 * @param {number} [options.maxJumpLy] Optional longest-jump cap, light years (> 0).
 * @returns {Itinerary & {overLimitLegs: RouteLeg[]}}
 * @throws {TypeError} If waypoints is not an array, a name is not a string,
 *   roundTrip is not a boolean, or maxJumpLy is not a finite number.
 * @throws {RangeError} If waypoints is empty, a name is unknown, or maxJumpLy <= 0.
 */
export function routeFromWaypoints(waypoints, options = {}) {
  if (!Array.isArray(waypoints)) {
    throw new TypeError('waypoints must be an array of body names');
  }
  if (waypoints.length === 0) throw new RangeError('waypoints must not be empty');
  if (options === null || typeof options !== 'object') {
    throw new TypeError('options must be an object');
  }
  const { roundTrip = false, maxJumpLy } = options;
  if (typeof roundTrip !== 'boolean') {
    throw new TypeError(`roundTrip must be a boolean, got ${typeof roundTrip}`);
  }
  if (maxJumpLy !== undefined) {
    if (typeof maxJumpLy !== 'number' || !Number.isFinite(maxJumpLy)) {
      throw new TypeError(`maxJumpLy must be a finite number, got ${String(maxJumpLy)}`);
    }
    if (maxJumpLy <= 0) throw new RangeError(`maxJumpLy must be > 0, got ${maxJumpLy}`);
  }

  const outbound = collapseConsecutive(waypoints);
  const path = roundTrip ? closeRoundTrip(outbound) : outbound;
  const { legs, totalLy } = legsOf(path);
  const overLimitLegs = maxJumpLy === undefined
    ? []
    : legs.filter((leg) => leg.distanceLy > maxJumpLy * (1 + 1e-12));
  return {
    path,
    legs,
    totalLy,
    roundTrip: path.length >= 2 && path[0] === path[path.length - 1],
    closedByPlanner: roundTrip && outbound.length >= 2 && outbound[0] !== outbound[outbound.length - 1],
    overLimitLegs,
  };
}

/**
 * Every body the itinerary planner can visit: the Sun, then the catalog.
 * @returns {string[]}
 */
export function itineraryBodies() {
  return [SUN_NAME, ...STARS.map((s) => s.name)];
}
