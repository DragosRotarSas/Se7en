// The Orbit ticket code, shared by the ticket (event/orbit.ts) and the staff
// scanner (staff/scan/decode.ts), so the two always agree on the layout.
//
// Taken from Orbit.html: the code's bits sit on rings of 48 sectors. Each bit
// moves its light mark slightly outward (1) or inward (0) from the ring's centre
// line. The first 16 bits give the UTF-8 byte length of the code, then the bytes
// follow, most significant bit first. Sector 0 points straight up and sectors run
// clockwise. Units are the ticket's 900-unit drawing, centred on the pattern.
// Slots after the code are filled from the code's own seeded random sequence, so
// the scanner can replay the field to check a read. Only the server can authorize
// the signed token the code carries.
export const sectors = 48;
const inner = 104,
  span = 174,
  shift = 0.21;

export function encode(code: string) {
  const bytes = new TextEncoder().encode(code);
  const data = [bytes.length >> 8, bytes.length & 255, ...bytes];
  return data.flatMap((n) =>
    Array.from({ length: 8 }, (_, k) => (n >> (7 - k)) & 1),
  );
}

/** How many rings a code of this many bits needs. */
export const ringCount = (bits: number) =>
  Math.max(3, Math.ceil(bits / sectors));

/** Radius of ring j's centre line. */
export const ringRadius = (j: number, rings: number) =>
  inner + ((j + 0.5) * span) / rings;

/** How far a bit moves its mark from the ring's centre line. */
export const bitShift = (rings: number) => (shift * span) / rings;

/** Angle of sector k on screen (y points down). */
export const sectorAngle = (k: number) =>
  (2 * Math.PI * k) / sectors - Math.PI / 2;

export type Point = {
  x: number;
  y: number;
  z: number;
  color: number;
  size: number;
  alpha: number;
  group: number;
  offset: number;
  delay: number;
};

/**
 * Builds Orbit.html's seeded particle field for a code. Every random draw happens
 * in the same order as in Orbit.html. With keep = false only the draws are made,
 * which is enough to learn the filler bits after the code, and fast.
 */
export function field(code: string, keep = true) {
  let seed = 2166136261;
  for (const ch of code) seed = Math.imul(seed ^ ch.codePointAt(0)!, 16777619);
  function random() {
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  }
  const { sin, cos, sqrt, PI } = Math,
    tau = 2 * PI;
  const normal = () => random() + random() + random() - 1.5;
  const phase = Array.from({ length: 12 }, () => random() * tau);
  const dust: Point[] = [];
  // Each point's offset and delay are drawn after its other values.
  function dot(
    x: number,
    y: number,
    z: number,
    color: number,
    size: number,
    alpha: number,
    group: number,
  ) {
    const offset = random() * tau,
      delay = random() * 0.65;
    if (keep) dust.push({ x, y, z, color, size, alpha, group, offset, delay });
  }
  // Fold a spherical shell into fine, rippling sheets of luminous particles.
  for (let i = 0; i < 24800; i++) {
    const u = random() * tau,
      v = 2 * random() - 1;
    const spread = normal() * (random() < 0.86 ? 10 : 50);
    const color = v < -0.2 ? 0 : random() < 0.52 ? 1 : 2;
    const size = 0.65 + random() ** 3 * 2.35,
      alpha = 0.22 + random() * 0.66;
    let x = 0,
      y = 0,
      z = 0;
    if (keep) {
      const w = sqrt(1 - v * v),
        a = w * cos(u),
        b = w * sin(u);
      const f =
        sin(4 * a + 3 * v + phase[0]) +
        sin(5 * b - 4 * v + phase[1]) +
        0.55 * cos(7 * a - 4 * b + phase[2]);
      const r = 277 + 26 * f + 8 * sin(9 * v + 6 * b) + spread;
      [x, y, z] = [a * r, b * r, v * r];
    }
    dot(x, y, z, color, size, alpha, 0);
  }
  // Filaments gather in distinct bands, with gaps and knots set by the code.
  for (let j = 0; j < 9; j++) {
    const p = phase[j],
      q = phase[(j + 3) % 12],
      base = 84 + j * 22;
    const count = 750 + j * 155;
    for (let i = 0; i < count; i++) {
      const u = tau * random(),
        lane = normal(),
        drift = normal();
      const size = 0.8 + random() ** 3 * 2,
        alpha = 0.24 + 0.58 * random();
      let x = 0,
        y = 0,
        z = 0;
      if (keep) {
        const flow = sin(3 * u + p) + 0.5 * sin(5 * u + q);
        const r =
          base + 24 * flow + lane * (14 + 12 * cos(3 * u + q)) + drift * 4;
        const ang = u + 0.086 * sin(4 * u + p) + lane * 0.033;
        [x, y, z] = [
          r * cos(ang),
          r * sin(ang),
          90 * sin(2 * u + q) + lane * 24,
        ];
      }
      dot(x, y, z, j % 3 === 0 ? 3 : 2, size, alpha, 1);
    }
  }
  // Stable data marks. Each bit selects one of two radial offsets in a sector.
  const bits = encode(code);
  const rings = ringCount(bits.length);
  const filler: number[] = [];
  for (let j = 0; j < rings; j++) {
    for (let k = 0; k < sectors; k++) {
      let bit = bits[j * sectors + k];
      if (bit === undefined) filler.push((bit = random() > 0.5 ? 1 : 0));
      const a = sectorAngle(k);
      const r = ringRadius(j, rings) + (bit ? 1 : -1) * bitShift(rings);
      for (let i = 0; i < 23; i++) {
        const angle = a + 0.042 * normal(),
          d = r + normal() * 8;
        const size = i === 0 ? 4.8 : 1 + random() * 2,
          alpha = 0.45 + random() * 0.52;
        dot(d * cos(angle), d * sin(angle), 0, 3, size, alpha, 2);
      }
    }
  }
  if (keep)
    for (let i = 0; i < 1850; i++) {
      const a = random() * tau,
        r = 295 + random() ** 2 * 142;
      const z = normal() * 140,
        color = random() < 0.6 ? 1 : 2,
        size = 0.7 + random() ** 4 * 2.7,
        alpha = (1 - (r - 295) / 145) * random() * 0.8;
      dot(r * cos(a), r * sin(a), z, color, size, alpha, 3);
    }
  return { dust, phase, random, normal, filler };
}

/**
 * The filler bits of field(code), without replaying every draw. The generator's
 * state moves by a fixed step per draw, so any draw can be computed from its
 * index; only the sphere's colour choice changes how many draws a point takes.
 * The draw counts below must match field() exactly.
 */
export function fillerBits(code: string) {
  let start = 2166136261;
  for (const ch of code)
    start = Math.imul(start ^ ch.codePointAt(0)!, 16777619);
  const draw = (n: number) => {
    const seed = (start + Math.imul(n + 1, 0x6d2b79f5)) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  let n = 12; // phases
  for (let i = 0; i < 24800; i++) {
    // u, v, spread (4), then a colour draw only when v ≥ -0.2, then size,
    // alpha, offset and delay.
    n += 2 * draw(n + 1) - 1 < -0.2 ? 10 : 11;
  }
  let filaments = 0;
  for (let j = 0; j < 9; j++) filaments += 750 + j * 155;
  n += 11 * filaments; // u, lane (3), drift (3), size, alpha, offset, delay
  const length = 16 + 8 * new TextEncoder().encode(code).length;
  const slots = ringCount(length) * sectors;
  const bits: number[] = [];
  for (let slot = 0; slot < slots; slot++) {
    if (slot >= length) bits.push(draw(n++) > 0.5 ? 1 : 0);
    n += 9 + 22 * 10; // 23 dots; the first has a fixed size
  }
  return bits;
}
