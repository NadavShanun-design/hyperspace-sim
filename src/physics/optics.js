// Relativistic optics as seen from a ship: Doppler shift of starlight and
// aberration of a star that sits 90 degrees off the heading in the rest frame.
// Thin wrappers around relativity.js so the HUD and the mission computer share
// one set of numbers.

import { aberrationAngle, dopplerFactor, lorentzFactor } from './relativity.js';

function requireBeta(beta) {
  if (typeof beta !== 'number' || !Number.isFinite(beta)) {
    throw new TypeError(`beta must be a finite number, got ${String(beta)}`);
  }
  if (beta < 0 || beta >= 1) {
    throw new RangeError(`beta must be in [0, 1), got ${beta}`);
  }
  return beta;
}

/**
 * Optical readout at a given ship speed.
 *
 * Doppler angles follow relativity.dopplerFactor: theta is the ship-frame
 * angle between the heading and the star. theta = 0 is a star dead ahead
 * (blueshift), theta = pi is a star dead astern (redshift), theta = pi/2 is
 * the transverse Doppler redshift 1 / gamma.
 *
 * aberration90Rad is the apparent angle of a star whose rest-frame angle
 * from the heading is pi/2. At beta = 0.5 that star appears at pi/3.
 *
 * @param {number} beta Ship speed as a fraction of c, in [0, 1).
 * @returns {{beta: number, gamma: number, headOnDoppler: number, aftDoppler: number,
 *   transverseDoppler: number, aberration90Rad: number}}
 * @throws {TypeError} If beta is not a finite number.
 * @throws {RangeError} If beta is outside [0, 1).
 */
export function opticalReadout(beta) {
  requireBeta(beta);
  const gamma = lorentzFactor(beta);
  return {
    beta,
    gamma,
    headOnDoppler: dopplerFactor(beta, 0),
    aftDoppler: dopplerFactor(beta, Math.PI),
    transverseDoppler: dopplerFactor(beta, Math.PI / 2),
    aberration90Rad: aberrationAngle(beta, Math.PI / 2),
  };
}

/**
 * Optical readout for a warp cruise: the ship sits at rest inside the bubble,
 * so beta = 0, every Doppler factor is 1 and there is no aberration.
 * @returns {ReturnType<typeof opticalReadout>}
 */
export function warpOpticalReadout() {
  return opticalReadout(0);
}
