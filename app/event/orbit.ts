import { field as orbitField } from "../orbitCode";
// Adapted from Orbit.html. Each opening restarts the same seeded particle field.
// The data marks carry the ticket; staff/scan/decode.ts reads them.
export function startOrbit(canvas: HTMLCanvasElement, code: string) {
  let scannedAt: number | undefined;
  const { sin, cos, PI } = Math,
    tau = 2 * PI;
  // The seeded field is shared with the scanner, which replays it to check reads.
  const { dust, phase, random, normal } = orbitField(code);
  const ctx = canvas.getContext("2d", { alpha: false })!;

  const field = canvas.parentElement!;
  let halfWidth = 0;
  let halfHeight = 0;

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const area = field.getBoundingClientRect();
    const diameter = Math.min(area.width, area.height);
    if (!diameter || !bounds.width || !bounds.height) return;

    // Keep the original 900-unit composition, independent of the drawing surface.
    const density = Math.min(
      devicePixelRatio,
      1200 / diameter,
      2400 / Math.max(bounds.width, bounds.height),
    );
    canvas.width = Math.round(bounds.width * density);
    canvas.height = Math.round(bounds.height * density);
    const scale = (diameter * density) / 900;
    const cx = (area.left - bounds.left + area.width / 2) * density;
    const cy = (area.top - bounds.top + area.height / 2) * density;
    ctx.setTransform(scale, 0, 0, scale, cx, cy);
    halfWidth = Math.ceil(Math.max(cx, canvas.width - cx) / scale);
    halfHeight = Math.ceil(Math.max(cy, canvas.height - cy) / scale);
  }
  resize();

  // Pre-render each point of light so the animation needs only sprite draws.
  const sprites = ["#1453ff", "#128bff", "#27ccff", "#abfaff"].map((color) => {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const pen = c.getContext("2d")!,
      g = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, color);
    g.addColorStop(0.21, color);
    g.addColorStop(0.29, color + "5c");
    g.addColorStop(0.49, color + "18");
    g.addColorStop(1, color + "00");
    pen.fillStyle = g;
    pen.fillRect(0, 0, 32, 32);
    return c;
  });
  // Each tick particle has a stable place along the stroke and its own orbit.
  function makeTick() {
    return dust.map(({ offset }, index) => {
      if (index % 6 !== 0) return null;
      const k = offset / tau;
      const x =
        k < 0.35 ? -218 + (151 * k) / 0.35 : -67 + (296 * (k - 0.35)) / 0.65;
      const y = k < 0.35 ? (153 * k) / 0.35 : 153 - (322 * (k - 0.35)) / 0.65;
      const wisp = random() < 0.22;
      const spread = wisp ? 94 : 35;
      return {
        x,
        y,
        k,
        dx: normal() * spread,
        dy: normal() * spread,
        dz: normal() * spread,
        phase: random() * tau,
        speed: 0.65 + random() * 1.25,
        drift: wisp ? 22 : 6,
        alpha: (wisp ? 0.35 : 0.85) * (0.4 + 0.6 * random()),
        size: 3.3 + random() ** 3 * 9,
        tone: Math.floor(random() * 3),
      };
    });
  }
  let tick: ReturnType<typeof makeTick> | undefined;
  const green = ["#22ed84", "#59ffac", "#08bd68"].map((color) => {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 32;
    const pen = sprite.getContext("2d")!;
    const glow = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, color);
    glow.addColorStop(0.24, color);
    glow.addColorStop(0.44, color + "60");
    glow.addColorStop(1, color + "00");
    pen.fillStyle = glow;
    pen.fillRect(0, 0, 32, 32);
    return sprite;
  });
  const tickGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, 380);
  tickGlow.addColorStop(0, "#00180f");
  tickGlow.addColorStop(1, "#000000");
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 435);
  halo.addColorStop(0, "#000719");
  halo.addColorStop(0.56, "#002043");
  halo.addColorStop(0.73, "#000f29");
  halo.addColorStop(1, "#000000");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let start: number | undefined,
    previous = -100;
  function render(now: number) {
    if (start === undefined) start = now;
    const t = reduced.matches ? 5 : (now - start) / 1000;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    const progress =
      scannedAt === undefined
        ? 0
        : reduced.matches
          ? 1
          : Math.min(1, Math.max(0, (now - scannedAt) / 850));
    const blend = progress * progress * (3 - 2 * progress);
    ctx.fillStyle = halo;
    ctx.fillRect(-halfWidth, -halfHeight, halfWidth * 2, halfHeight * 2);
    if (blend > 0) {
      ctx.globalAlpha = blend;
      ctx.fillStyle = tickGlow;
      ctx.fillRect(-halfWidth, -halfHeight, halfWidth * 2, halfHeight * 2);
    }
    ctx.globalCompositeOperation = "lighter";
    const drawTick = (
      target: NonNullable<ReturnType<typeof makeTick>[number]>,
      px = 0,
      py = 0,
      size = 0,
      alpha = 0,
    ) => {
      const phase = t * target.speed + target.phase;
      const swell = 1 + 0.22 * sin(t * 2.15 - target.k * 10);
      const depth = target.dx * sin(phase) + target.dz * cos(phase);
      const tx =
        target.x * breath +
        (target.dx * cos(phase) - target.dz * sin(phase)) * swell +
        target.drift * sin(phase * 0.87);
      const ty =
        target.y * breath +
        (target.dy * cos(0.32 * sin(t)) + depth * sin(0.32 * sin(t))) * swell +
        target.drift * cos(phase * 1.14);
      const sparkle = 0.84 + 0.16 * sin(phase * 2.2);
      const diameter = size + (target.size * sparkle - size) * blend;
      ctx.globalAlpha = alpha * (1 - blend) + target.alpha * sparkle * blend;
      ctx.drawImage(
        green[target.tone],
        px + (tx - px) * blend - diameter / 2,
        py + (ty - py) * blend - diameter / 2,
        diameter,
        diameter,
      );
    };
    const breath = 1 + 0.025 * sin(2.1 * t);
    if (blend === 1 && tick) {
      // Once the tick has formed there is no need to simulate the blue sphere.
      for (const particle of tick) if (particle) drawTick(particle);
      return;
    }
    const rotation = t * 0.17,
      cs = cos(rotation),
      sn = sin(rotation);
    const tilt = 0.33 * sin(0.5 * t),
      ct = cos(tilt),
      st = sin(tilt);
    for (let index = 0; index < dust.length; index++) {
      const d = dust[index];
      let { x, y, z, offset, group } = d;
      if (group === 0) {
        const h = x * cs + z * sn;
        z = z * cs - x * sn;
        x = h;
        const v = y * ct - z * st;
        z = z * ct + y * st;
        y = v;
      }
      const a = Math.atan2(y, x);
      const energy = sin(3 * a + z * 0.014 + t * 1.14 + phase[5]);
      const ripple = sin(5 * a - t * 0.87 + phase[7] + 0.012 * z);
      const drift =
        group === 2 ? 0 : group === 1 ? -0.115 * t : group === 3 ? 0.09 * t : 0;
      const progress = Math.min(1, Math.max(0, (t - d.delay) / 2.35));
      const scatter = (1 - progress) ** 3;
      const twist =
        drift +
        (group === 2 ? 0 : 0.052 * energy + 0.028 * ripple) +
        scatter * (1.9 + 0.38 * sin(offset));
      const u = cos(twist),
        v = sin(twist);
      const magnify =
        group === 2 ? 1 : breath * (1 + 0.049 * energy + 0.036 * ripple);
      const s = magnify * (1 + scatter * (0.7 + 0.66 * cos(offset)));
      const px = (x * u - y * v) * s + scatter * 75 * cos(offset);
      const py = (x * v + y * u) * s + scatter * 75 * sin(offset);
      const size = d.size * (group === 0 ? 1 + z * 0.00115 : 1) * 3.95;
      const pulse = 0.79 + 0.21 * sin(offset + t * 2.7);
      ctx.globalAlpha = Math.min(
        1,
        d.alpha *
          pulse *
          (group === 2 ? 1 : 0.8 + 0.24 * energy + 0.2 * ripple),
      );
      if (!blend) {
        ctx.drawImage(
          sprites[d.color],
          px - size / 2,
          py - size / 2,
          size,
          size,
        );
      } else {
        const target = tick?.[index];
        if (!target) {
          if (blend < 1) {
            ctx.globalAlpha *= (1 - blend) ** 3;
            ctx.drawImage(
              sprites[d.color],
              px - size / 2,
              py - size / 2,
              size,
              size,
            );
          }
          continue;
        }
        drawTick(target, px, py, size, ctx.globalAlpha);
      }
    }
  }

  let frame = 0;
  function animate(now: number) {
    if (now - previous >= 1000 / 30 - 1) {
      render(now);
      previous = now;
    }
    if (!reduced.matches) frame = requestAnimationFrame(animate);
  }
  function resume() {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    if (reduced.matches) render(performance.now());
    else frame = requestAnimationFrame(animate);
  }
  const observer = new ResizeObserver(() => {
    resize();
    resume();
  });
  observer.observe(canvas);
  observer.observe(field);
  reduced.addEventListener("change", resume);
  document.addEventListener("visibilitychange", resume);
  resume();
  return {
    confirm() {
      tick ??= makeTick();
      scannedAt = performance.now();
      resume();
    },
    stop() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reduced.removeEventListener("change", resume);
      document.removeEventListener("visibilitychange", resume);
      canvas.width = canvas.height = 1;
    },
  };
}
