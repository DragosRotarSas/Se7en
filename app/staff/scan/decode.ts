import {
  bitShift,
  fillerBits,
  ringCount,
  ringRadius,
  sectorAngle,
  sectors,
} from "../../orbitCode";

// Reads the Orbit ticket (see orbitCode.ts) from camera frames.
// 1. Find the bright, near-white data marks among the blue dust.
// 2. Find the pattern's centre, size, rotation and tilt from where the marks sit.
// 3. For every ring and sector, measure whether the mark sits inward or outward.
// 4. Combine frames, then accept a token only if its length header, its character
//    set and the filler bits replayed from the token's own seed all agree.

type Peak = { x: number; y: number; w: number };
type Matrix = number[]; // 3×3, row-major: code units → image pixels

const { PI, atan2, cos, sin, exp, hypot, round, min, max, sqrt } = Math;
const step = (2 * PI) / sectors;
// Tickets carry 43-character tokens (32 signed bytes), which always fill 8 rings.
const tokenLength = 43;
const rings = ringCount(16 + 8 * tokenLength);
const alphabet = Array.from(
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",
  (c) => c.charCodeAt(0),
);

// Separable box blur with running sums. Edges repeat the border pixel. The
// vertical pass walks whole rows at a time, which keeps memory access in order.
function blur(src: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(src.length),
    out = new Float32Array(src.length),
    scale = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w,
      last = row + w - 1;
    let sum = src[row] * (r + 1);
    for (let x = 1; x <= r; x++) sum += src[row + min(x, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum * scale;
      const add = row + x + r + 1,
        drop = row + x - r;
      sum += src[add > last ? last : add] - src[drop < row ? row : drop];
    }
  }
  const acc = new Float32Array(w);
  for (let x = 0; x < w; x++) acc[x] = tmp[x] * (r + 1);
  for (let y = 1; y <= r; y++) {
    const row = min(y, h - 1) * w;
    for (let x = 0; x < w; x++) acc[x] += tmp[row + x];
  }
  for (let y = 0; y < h; y++) {
    const row = y * w,
      add = min(y + r + 1, h - 1) * w,
      drop = max(y - r, 0) * w;
    for (let x = 0; x < w; x++) {
      out[row + x] = acc[x] * scale;
      acc[x] += tmp[add + x] - tmp[drop + x];
    }
  }
  return out;
}

// The marks are near-white; the dust around them is blue, so the darkest
// channel of each pixel separates them well.
function brightness({ data, width: w, height: h }: ImageData) {
  const raw = new Float32Array(w * h);
  for (let i = 0, j = 0; i < raw.length; i++, j += 4) {
    const r = data[j],
      g = data[j + 1],
      b = data[j + 2];
    raw[i] = r < g ? (r < b ? r : b) : g < b ? g : b;
  }
  return blur(raw, w, h, 1);
}

function peaks(map: Float32Array, w: number, h: number) {
  // Marks are small bright spots on a darker surround. Measuring each spot
  // against its surroundings ignores evenly lit walls, however bright.
  const blurred = blur(map, w, h, 2),
    surround = blur(blurred, w, h, 6),
    smooth = new Float32Array(blurred.length);
  const histogram = new Uint32Array(256);
  for (let i = 0; i < smooth.length; i++) {
    const v = blurred[i] - surround[i];
    smooth[i] = v > 0 ? v : 0;
    histogram[v >= 255 ? 255 : v > 0 ? v | 0 : 0]++;
  }
  let level = 255,
    count = 0;
  while (level > 0 && (count += histogram[level]) < smooth.length * 0.003)
    level--;
  if (level < 12) return [];
  const floor = level * 0.3;
  const found: number[] = [];
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x,
        v = smooth[i];
      if (
        v < floor ||
        v < smooth[i - 1] ||
        v < smooth[i + 1] ||
        v < smooth[i - w] ||
        v < smooth[i + w] ||
        v < smooth[i - w - 1] ||
        v < smooth[i - w + 1] ||
        v < smooth[i + w - 1] ||
        v < smooth[i + w + 1]
      )
        continue;
      found.push(i);
    }
  // Brightest first: a bucket sort by contrast, finest at the top.
  const buckets: number[][] = Array.from({ length: 512 }, () => []);
  const top = level * 1.5;
  for (const i of found)
    buckets[min(511, ((smooth[i] / top) * 511) | 0)].push(i);
  found.length = 0;
  for (let b = 511; b >= 0; b--) {
    const bucket = buckets[b];
    if (bucket.length > 1) bucket.sort((x, y) => smooth[y] - smooth[x]);
    for (const i of bucket) found.push(i);
  }
  // Keep one peak per spot, brightest first, so flat saturated tops count once.
  const cell = 3,
    gw = Math.ceil(w / cell),
    taken = new Uint8Array(gw * Math.ceil(h / cell));
  const points: Peak[] = [];
  for (const i of found) {
    if (points.length >= 2500) break;
    const x = i % w,
      y = (i - x) / w,
      gx = (x / cell) | 0,
      gy = (y / cell) | 0;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++)
      for (let dx = -1; dx <= 1; dx++)
        if (taken[(gy + dy) * gw + gx + dx]) near = true;
    if (near) continue;
    taken[gy * gw + gx] = 1;
    let sx = 0,
      sy = 0,
      sw = 0;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const v = smooth[(y + dy) * w + x + dx] - floor;
        if (v <= 0) continue;
        sx += v * (x + dx);
        sy += v * (y + dy);
        sw += v;
      }
    points.push({ x: sx / sw, y: sy / sw, w: smooth[i] - floor });
  }
  return points;
}

function weightedMedian(values: number[], weights: number[]) {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b]);
  const half = weights.reduce((a, b) => a + b, 0) / 2;
  let sum = 0;
  for (const i of order) if ((sum += weights[i]) >= half) return values[i];
  return values[order[order.length - 1]];
}

// Centre, tilt and spread of the cloud of marks. A circle seen at an angle is an
// ellipse; normalising its covariance makes it round again.
function locate(points: Peak[]) {
  const weights = points.map((p) => p.w);
  let cx = weightedMedian(
      points.map((p) => p.x),
      weights,
    ),
    cy = weightedMedian(
      points.map((p) => p.y),
      weights,
    );
  let kept = points;
  for (let i = 0; i < 6; i++) {
    const d = points.map((p) => hypot(p.x - cx, p.y - cy));
    const limit = 1.8 * weightedMedian(d, weights);
    kept = points.filter((_, k) => d[k] < limit);
    let sx = 0,
      sy = 0,
      sw = 0;
    for (const p of kept) {
      sx += p.w * p.x;
      sy += p.w * p.y;
      sw += p.w;
    }
    cx = sx / sw;
    cy = sy / sw;
  }
  let a = 0,
    b = 0,
    c = 0,
    sw = 0;
  for (const p of kept) {
    const dx = p.x - cx,
      dy = p.y - cy;
    a += p.w * dx * dx;
    b += p.w * dx * dy;
    c += p.w * dy * dy;
    sw += p.w;
  }
  a /= sw;
  b /= sw;
  c /= sw;
  const mean = (a + c) / 2,
    spread = sqrt(((a - c) / 2) ** 2 + b * b);
  const l1 = mean + spread,
    l2 = max(1e-6, mean - spread);
  const angle = 0.5 * atan2(2 * b, a - c);
  // N = (l1·l2)^¼ · C^-½ keeps the area, so a round cloud stays the same size.
  const k = sqrt(sqrt(l1 * l2)),
    ca = cos(angle),
    sa = sin(angle);
  const i1 = k / sqrt(l1),
    i2 = k / sqrt(l2);
  const n = [
    ca * ca * i1 + sa * sa * i2,
    ca * sa * (i1 - i2),
    ca * sa * (i1 - i2),
    sa * sa * i1 + ca * ca * i2,
  ];
  const normal = kept.map((p) => {
    const dx = p.x - cx,
      dy = p.y - cy;
    const x = n[0] * dx + n[1] * dy,
      y = n[2] * dx + n[3] * dy;
    return { x, y, r: hypot(x, y), phi: atan2(y, x), w: p.w };
  });
  const rms = sqrt(
    normal.reduce((s, p) => s + p.w * p.r * p.r, 0) /
      normal.reduce((s, p) => s + p.w, 0),
  );
  // Sector phase: the marks repeat every 7.5°, so 48× their angle lines up.
  let ps = 0,
    pc = 0;
  for (const p of normal)
    if (p.r > 0.5 * rms && p.r < 1.5 * rms) {
      ps += p.w * sin(sectors * p.phi);
      pc += p.w * cos(sectors * p.phi);
    }
  const theta = atan2(ps, pc) / sectors;
  return { cx, cy, n, theta, rms, normal };
}

// Each sector's marks lie on a straight line through the centre, and a tilted
// photo keeps lines straight. So the centre is where the marks line up best by
// angle, even when perspective has moved it off the middle of the ellipse.
function spokes(
  normal: { x: number; y: number; w: number; r: number }[],
  rms: number,
) {
  const ring = normal.filter((p) => p.r > 0.4 * rms && p.r < 1.6 * rms);
  const bins = 720,
    hist = new Float32Array(bins);
  const sharpness = (ox: number, oy: number) => {
    hist.fill(0);
    for (const p of ring) {
      const a = atan2(p.y - oy, p.x - ox);
      hist[(((a / (2 * PI) + 1) * bins) | 0) % bins] += p.w;
    }
    let total = 0;
    for (let b = 0; b < bins; b++) {
      const v = hist[b] + hist[(b + 1) % bins];
      total += v * v;
    }
    return total;
  };
  let best = { ox: 0, oy: 0 },
    top = -1;
  for (const [span, count] of [
    [0.16 * rms, 13],
    [0.027 * rms, 9],
    [0.006 * rms, 7],
  ]) {
    const { ox, oy } = best;
    for (let i = 0; i < count; i++)
      for (let j = 0; j < count; j++) {
        const x = ox + span * ((2 * i) / (count - 1) - 1),
          y = oy + span * ((2 * j) / (count - 1) - 1);
        const v = sharpness(x, y);
        if (v > top) [top, best] = [v, { ox: x, oy: y }];
      }
  }
  return best;
}

// Fit the centre, size, turn and tilt of the ring lattice to the marks, coarse
// to fine. Each peak is one of a mark's dots, so it is scored against the ring's
// centre line with tolerances that cover the bit shift and the dots' spread.
// A tilted photo also makes the near side larger: (g, h) model that change.
type Pose = {
  dx: number;
  dy: number;
  s: number;
  turn: number;
  g: number;
  h: number;
};
function measure(
  normal: { x: number; y: number; w: number; r: number }[],
  theta: number,
  rms: number,
) {
  const sample = normal
    .slice()
    .sort((a, b) => b.w - a.w)
    .slice(0, (3 * rings * sectors) >> 1);
  const pitch = 174 / rings;
  const score = ({ dx, dy, s, turn, g, h }: Pose) => {
    let total = 0;
    for (const p of sample) {
      let x = p.x - dx,
        y = p.y - dy;
      const z = 1 + g * x + h * y;
      x /= z;
      y /= z;
      const u = hypot(x, y) / s;
      if (u < 70 || u > 315) continue;
      const psi = atan2(y, x) - turn;
      let delta = psi + PI / 2;
      delta -= step * round(delta / step);
      // Rings are evenly spaced, so a size one ring off also fits well. Marks
      // on a ring just inside or outside the pattern show that mistake.
      const j = max(-1, min(rings, round((u - 104) / pitch - 0.5)));
      const radial = u - ringRadius(j, rings),
        tangent = u * delta;
      const fit = p.w * exp(-(radial * radial) / 72 - (tangent * tangent) / 50);
      total += j < 0 || j >= rings ? -fit : fit;
    }
    return total;
  };
  let rmsUnits = 0;
  for (let j = 0; j < rings; j++)
    rmsUnits += ringRadius(j, rings) ** 2 + bitShift(rings) ** 2;
  const { ox, oy } = spokes(normal, rms);
  let best: Pose = {
    dx: ox,
    dy: oy,
    s: rms / sqrt(rmsUnits / rings),
    turn: theta,
    g: 0,
    h: 0,
  };
  const range = (a: number, b: number, n: number) =>
    Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
  // Try every combination of the given changes to the current best pose.
  const search = (changes: Partial<Record<keyof Pose, number[]>>) => {
    const base = best;
    let top = -Infinity;
    const keys = Object.keys(changes) as (keyof Pose)[];
    const visit = (i: number, pose: Pose) => {
      if (i === keys.length) {
        const v = score(pose);
        if (v > top) [top, best] = [v, pose];
        return;
      }
      const key = keys[i];
      for (const c of changes[key]!)
        visit(i + 1, {
          ...pose,
          [key]:
            key === "s"
              ? base.s * c
              : key === "dx" || key === "dy"
                ? base[key] + c * base.s
                : base[key] + c,
        });
    };
    visit(0, base);
  };
  const tilt = 0.1 / rms;
  search({ s: range(0.8, 1.25, 31) }); // size, in 1.5% steps
  search({
    g: range(-tilt, tilt, 7),
    h: range(-tilt, tilt, 7),
    s: range(0.97, 1.03, 3),
  });
  search({
    dx: range(-2, 2, 3),
    dy: range(-2, 2, 3),
    s: range(0.985, 1.015, 3),
  });
  search({
    g: range(-tilt / 8, tilt / 8, 5),
    h: range(-tilt / 8, tilt / 8, 5),
  });
  search({ turn: range(-0.02, 0.02, 9) }); // turn, in ¼° steps
  // Polish all six together: nudge each in turn, keep what helps, then halve
  // the nudges. The full perspective fit needs the outer ring to start within
  // about a third of a ring of its true place.
  const nudge: Pose = {
    dx: 2 * best.s,
    dy: 2 * best.s,
    s: 0.02,
    turn: 0.01,
    g: tilt / 8,
    h: tilt / 8,
  };
  let top = score(best);
  for (let round = 0; round < 6; round++) {
    for (const key of Object.keys(nudge) as (keyof Pose)[])
      for (const sign of [1, -1]) {
        const pose = {
          ...best,
          [key]:
            key === "s"
              ? best.s * (1 + sign * nudge.s)
              : best[key] + sign * nudge[key],
        };
        const v = score(pose);
        if (v > top) [top, best] = [v, pose];
      }
    for (const key of Object.keys(nudge) as (keyof Pose)[]) nudge[key] /= 2;
  }
  return best;
}

function apply(m: Matrix, x: number, y: number) {
  const z = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / z, (m[3] * x + m[4] * y + m[5]) / z];
}

function invert(m: Matrix): Matrix {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h,
    B = f * g - d * i,
    C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [
    A / det,
    (c * h - b * i) / det,
    (b * f - c * e) / det,
    B / det,
    (a * i - c * g) / det,
    (c * d - a * f) / det,
    C / det,
    (b * g - a * h) / det,
    (a * e - b * d) / det,
  ];
}

// Weighted least-squares homography from code units to image pixels.
function homography(
  pairs: { X: number; Y: number; x: number; y: number; w: number }[],
  cx: number,
  cy: number,
  scale: number,
): Matrix | undefined {
  // Normalise both sides so the equations are well conditioned.
  const M = Array.from({ length: 8 }, () => new Float64Array(9));
  for (const { X: X0, Y: Y0, x: x0, y: y0, w } of pairs) {
    const X = X0 / 300,
      Y = Y0 / 300,
      x = (x0 - cx) / scale,
      y = (y0 - cy) / scale;
    const rows = [
      [X, Y, 1, 0, 0, 0, -X * x, -Y * x, x],
      [0, 0, 0, X, Y, 1, -X * y, -Y * y, y],
    ];
    for (const r of rows)
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 9; j++) M[i][j] += w * r[i] * r[j];
  }
  for (let i = 0; i < 8; i++) {
    let p = i;
    for (let r = i + 1; r < 8; r++)
      if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    if (Math.abs(M[i][i]) < 1e-12) return;
    for (let r = 0; r < 8; r++) {
      if (r === i) continue;
      const f = M[r][i] / M[i][i];
      for (let j = i; j < 9; j++) M[r][j] -= f * M[i][j];
    }
  }
  const h = M.map((row, i) => row[8] / row[i]);
  // Undo the normalisation: image = T⁻¹ · H · S, with S = code/300.
  const H = [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  const S = 1 / 300;
  const out = [
    (H[0] * scale + cx * H[6]) * S,
    (H[1] * scale + cx * H[7]) * S,
    H[2] * scale + cx * H[8],
    (H[3] * scale + cy * H[6]) * S,
    (H[4] * scale + cy * H[7]) * S,
    H[5] * scale + cy * H[8],
    H[6] * S,
    H[7] * S,
    H[8],
  ];
  return out;
}

// Fit the lattice to the marks, refining from a similarity to a full perspective map.
function align(points: Peak[], guess: (x: number, y: number) => number[]) {
  let toCode = guess,
    best: Matrix | undefined;
  let matched = 0;
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length,
    cy = points.reduce((s, p) => s + p.y, 0) / points.length;
  const pitch = 174 / rings,
    shift = bitShift(rings);
  // Group the dots into marks and fit each mark's centre of light. Start with
  // the inner rings, where a tilt has moved the marks least, and reach further
  // out each time. Marks are first fitted to their ring's centre line, which is
  // unbiased because bits push marks inward and outward about equally often;
  // once the fit is close, each mark goes to the spot its bit puts it.
  for (const [reach, bits] of [
    [150, 0],
    [190, 0],
    [240, 0],
    [300, 0],
    [300, 0],
    [300, 1],
    [300, 1],
  ]) {
    const marks = new Map<
      number,
      { x: number; y: number; w: number; j: number; k: number }
    >();
    for (const p of points) {
      const [X, Y] = toCode(p.x, p.y);
      const u = hypot(X, Y);
      if (u < 85 || u > reach) continue;
      const psi = atan2(Y, X) + PI / 2;
      const k = round(psi / step),
        tangent = u * (psi - k * step);
      const j = min(rings - 1, max(0, round((u - 104) / pitch - 0.5)));
      if (
        Math.abs(u - ringRadius(j, rings)) > pitch / 2 ||
        Math.abs(tangent) > 9
      )
        continue;
      const id = j * sectors + (((k % sectors) + sectors) % sectors);
      const mark = marks.get(id) ?? { x: 0, y: 0, w: 0, j, k };
      mark.x += p.w * p.x;
      mark.y += p.w * p.y;
      mark.w += p.w;
      marks.set(id, mark);
    }
    const pairs = [];
    for (const { x, y, w, j, k } of marks.values()) {
      const px = x / w,
        py = y / w;
      const centre = ringRadius(j, rings);
      let target = centre;
      if (bits) {
        const [X, Y] = toCode(px, py);
        target += hypot(X, Y) > centre ? shift : -shift;
      }
      const a = sectorAngle(k);
      pairs.push({
        X: target * cos(a),
        Y: target * sin(a),
        x: px,
        y: py,
        w: sqrt(w),
      });
    }
    matched = marks.size;
    if (pairs.length < 24) return;
    const [a0, b0] = toCode(cx, cy),
      [a1, b1] = toCode(cx + 100, cy);
    const scale = (100 / max(1e-6, hypot(a1 - a0, b1 - b0))) * 300;
    const m = homography(pairs, cx, cy, scale);
    if (!m) return;
    best = m;
    const inverse = invert(m);
    toCode = (x, y) => apply(inverse, x, y);
  }
  // Most of the lattice should be accounted for before trusting the fit.
  if (!best || matched < 0.45 * rings * sectors) return;
  return best;
}

// For every mark: + when it sits outward of its ring's centre line, − inward.
function sense(map: Float32Array, w: number, h: number, m: Matrix) {
  const half = 87 / rings,
    shift = bitShift(rings),
    soft = new Float32Array(rings * sectors);
  const sample = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) return NaN;
    const x0 = x | 0,
      y0 = y | 0,
      fx = x - x0,
      fy = y - y0,
      i = y0 * w + x0;
    return (
      (map[i] * (1 - fx) + map[i + 1] * fx) * (1 - fy) +
      (map[i + w] * (1 - fx) + map[i + w + 1] * fx) * fy
    );
  };
  // Sample across the ring and weigh each sample by how close it is to the
  // outer or the inner spot, so glow from the neighbouring rings counts little.
  const offsets = Array.from({ length: 13 }, (_, i) => ((i - 6) / 6) * half);
  const near = (d: number) => exp(-(d * d) / 18);
  const outerWeight = offsets.map((e) => near(e - shift)),
    innerWeight = offsets.map((e) => near(e + shift));
  const values = new Float32Array(offsets.length);
  for (let j = 0; j < rings; j++) {
    const centre = ringRadius(j, rings);
    for (let k = 0; k < sectors; k++) {
      const a = sectorAngle(k),
        ca = cos(a),
        sa = sin(a);
      let lowest = Infinity;
      for (let e = 0; e < offsets.length; e++) {
        const r = centre + offsets[e];
        let sum = 0;
        for (const t of [-4, -2, 0, 2, 4]) {
          const [x, y] = apply(m, r * ca - t * sa, r * sa + t * ca);
          const v = sample(x, y);
          if (Number.isNaN(v)) return;
          sum += v;
        }
        values[e] = sum / 5;
        lowest = min(lowest, values[e]);
      }
      let outer = 0,
        inner = 0;
      for (let e = 0; e < offsets.length; e++) {
        outer += outerWeight[e] * (values[e] - lowest);
        inner += innerWeight[e] * (values[e] - lowest);
      }
      soft[j * sectors + k] = (outer - inner) / (outer + inner + 1);
    }
  }
  return soft;
}

function scanFrame(frame: ImageData) {
  const { width: w, height: h } = frame;
  const map = brightness(frame);
  const points = peaks(map, w, h);
  if (points.length < 150) return;
  const { cx, cy, n, theta, rms, normal } = locate(points);
  if (!(rms > 20) || !(n[0] * n[3] - n[1] * n[2])) return;
  const { dx, dy, s, turn, g: tiltX, h: tiltY } = measure(normal, theta, rms);
  // Image → code units for the first pass: undo the stretch, then the offset,
  // tilt, size and turn found above.
  const c = cos(-turn),
    sn = sin(-turn);
  const guess = (x: number, y: number) => {
    const ox = x - cx,
      oy = y - cy;
    let nx = n[0] * ox + n[1] * oy - dx,
      ny = n[2] * ox + n[3] * oy - dy;
    const z = (1 + tiltX * nx + tiltY * ny) * s;
    nx /= z;
    ny /= z;
    return [c * nx - sn * ny, sn * nx + c * ny];
  };
  const m = align(points, guess);
  if (!m) return;
  return sense(map, w, h, m);
}

const header = Array.from(
  { length: 16 },
  (_, i) => (tokenLength >> (15 - i)) & 1,
);
const fillerStart = 16 + 8 * tokenLength;

// Even a perfect photo shows a mark or two on the wrong side: each mark's dots
// scatter about as far as a bit moves it. So characters are chosen from the
// token alphabet by their soft bits, the least certain ones get second tries,
// and a token is accepted when its replayed filler bits match the read.
function decode(soft: Float32Array) {
  const orders: ((i: number) => number)[] = [];
  for (const mirrored of [false, true])
    for (let turn = 0; turn < sectors; turn++)
      orders.push((i: number) => {
        const j = (i / sectors) | 0,
          k = i % sectors;
        return soft[
          j * sectors +
            (mirrored ? (turn - k + sectors) % sectors : (k + turn) % sectors)
        ];
      });
  // The length header is known, so it shows which sector is first.
  const ranked = orders
    .map((at) => ({
      at,
      score: header.reduce((s, bit, i) => s + (bit ? at(i) : -at(i)), 0),
    }))
    .sort((a, b) => b.score - a.score);
  for (const { at, score } of ranked.slice(0, 2)) {
    if (score < 0.75 * ranked[0].score) break;
    // Score every alphabet character for every position. The cost of an
    // alternative is how much less likely it is than the best character.
    const codes: number[] = [];
    const alternatives: { at: number; code: number; cost: number }[] = [];
    for (let b = 0; b < tokenLength; b++) {
      const scored = alphabet
        .map((code) => {
          let score = 0;
          for (let i = 0; i < 8; i++) {
            const v = at(16 + 8 * b + i);
            score += (code >> (7 - i)) & 1 ? v : -v;
          }
          return { code, score };
        })
        .sort((x, y) => y.score - x.score);
      codes.push(scored[0].code);
      for (const { code, score } of scored.slice(1, 4))
        alternatives.push({ at: b, code, cost: scored[0].score - score });
    }
    alternatives.sort((a, b) => a.cost - b.cost);
    // Accept a token only if the whole read agrees with it: its replayed filler
    // bits, the length header and nearly every other bit. Correct reads in
    // testing never missed more than 1 filler bit or 5 bits in all.
    const check = (codes: number[]) => {
      const token = String.fromCharCode(...codes);
      const expected = [...header];
      for (const c of codes)
        for (let i = 0; i < 8; i++) expected.push((c >> (7 - i)) & 1);
      expected.push(...fillerBits(token));
      let wrong = 0,
        wrongHeader = 0,
        wrongFiller = 0;
      expected.forEach((bit, i) => {
        if ((at(i) > 0 ? 1 : 0) === bit) return;
        wrong++;
        if (i < 16) wrongHeader++;
        if (i >= fillerStart) wrongFiller++;
      });
      return wrongFiller <= 1 && wrongHeader <= 2 && wrong <= 12
        ? token
        : undefined;
    };
    const swap = (...picked: typeof alternatives) =>
      codes.map((c, b) => picked.find((p) => p.at === b)?.code ?? c);
    // The best reading, then the cheapest single and double changes.
    const tries = [codes, ...alternatives.slice(0, 32).map((a) => swap(a))];
    const cheap = alternatives.slice(0, 10);
    for (let a = 0; a < cheap.length; a++)
      for (let b = a + 1; b < cheap.length; b++)
        if (cheap[a].at !== cheap[b].at) tries.push(swap(cheap[a], cheap[b]));
    for (const attempt of tries) {
      const token = check(attempt);
      if (token) return token;
    }
  }
}

export function orbitReader() {
  let track: { time: number; sum: Float32Array; frames: number } | undefined;
  return (frame: ImageData, now: number) => {
    const soft = scanFrame(frame);
    if (!soft) return;
    if (!track || now - track.time > 650) {
      track = { time: now, sum: soft.slice(), frames: 1 };
    } else {
      // The ticket may have turned between frames: line the sectors up first.
      let bestTurn = 0,
        bestScore = -Infinity,
        norm = 0,
        normSoft = 0;
      for (const v of track.sum) norm += v * v;
      for (const v of soft) normSoft += v * v;
      for (let turn = 0; turn < sectors; turn++) {
        let score = 0;
        for (let j = 0; j < rings; j++)
          for (let k = 0; k < sectors; k++)
            score +=
              track.sum[j * sectors + k] *
              soft[j * sectors + ((k + turn) % sectors)];
        if (score > bestScore) [bestScore, bestTurn] = [score, turn];
      }
      if (bestScore < 0.3 * sqrt(norm * normSoft)) {
        track = { time: now, sum: soft.slice(), frames: 1 };
      } else {
        for (let j = 0; j < rings; j++)
          for (let k = 0; k < sectors; k++)
            track.sum[j * sectors + k] +=
              soft[j * sectors + ((k + bestTurn) % sectors)];
        track.time = now;
        track.frames++;
      }
    }
    return decode(track.sum) ?? (track.frames > 1 ? decode(soft) : undefined);
  };
}
