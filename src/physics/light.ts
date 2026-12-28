/**
 * How bright a fire looks from far away at night. Metres, seconds, candelas, lux.
 *
 * Every constant that is a judgement rather than a measurement says so.
 */

/** Heat given off per square metre of burning wood pile, in kW. A judgement: large timber fires run at 0.5 to 1.5 MW/m². */
const HEAT_PER_AREA = 1000;
/** Brightness of a wood flame, cd/m². A judgement: about half that of a candle flame, since big fires hide in their own smoke. */
export const FLAME_LUMINANCE = 5000;
/** Useful heat in a kilogram of dry wood burning in the open, in kJ. */
const HEAT_PER_KG = 12_000;

export interface Fire {
  /** Width of the pile, metres. */
  readonly width: number;
  readonly flameHeight: number;
  readonly candela: number;
  readonly tonnesPerHour: number;
}

export function fire(width: number): Fire {
  const area = (Math.PI * width * width) / 4;
  const heat = HEAT_PER_AREA * area;
  // Heskestad's flame height for a pool of fire.
  const flameHeight = Math.max(0.5, 0.235 * heat ** 0.4 - 1.02 * width);
  // Seen from the side a flame is roughly a triangle.
  const candela = FLAME_LUMINANCE * 0.5 * width * flameHeight;
  return { width, flameHeight, candela, tonnesPerHour: ((heat / HEAT_PER_KG) * 3600) / 1000 };
}

/** Clean air still scatters. This is its share at sea level in green-yellow light, per metre. */
const CLEAN = 1.05e-5;
const CLEAN_SCALE = 8000;
/** Haze hugs the ground and thins to a third by this height. A judgement: 1 to 2 km is usual. */
export const HAZE_SCALE = 1200;

/** Haze at sea level, per metre, when a dark hill is just lost to sight by day at `visibility` metres. */
export const hazeFor = (visibility: number): number => Math.max(0, Math.log(20) / visibility - CLEAN);

/** Light lost per metre at an altitude. */
export const extinction = (haze: number, altitude: number): number => {
  const z = Math.max(0, altitude);
  return CLEAN * Math.exp(-z / CLEAN_SCALE) + haze * Math.exp(-z / HAZE_SCALE);
};

/** Allard's law: light at the eye, in lux, after `opticalDepth` of air. */
export const illuminance = (candela: number, metres: number, opticalDepth: number): number =>
  (candela / (metres * metres)) * Math.exp(-opticalDepth);

/** The light of a star of magnitude 0 outside the eye, in lux. */
const MAGNITUDE_ZERO = 2.54e-6;
export const magnitude = (lux: number): number => -2.5 * Math.log10(lux / MAGNITUDE_ZERO);

/** The figure used to rate lighthouses at night with no background light. */
export const PLAIN = 2e-7;
/** Ten times fainter, a star near magnitude 5: there for a dark-adapted eye that knows where to look. */
export const FAINT = 2e-8;

export type Brightness = 'plain' | 'faint' | 'lost';
export const brightness = (lux: number): Brightness => (lux >= PLAIN ? 'plain' : lux >= FAINT ? 'faint' : 'lost');
