import { field as orbitField, type Point } from "../orbitCode";
// Adapted from Orbit.html. Each opening restarts the same seeded particle field.
// The data marks carry the ticket; staff/scan/decode.ts reads them.
//
// The particles are drawn with WebGL2 when available: every particle's motion
// is computed on the graphics card from the time alone, in one draw call per
// frame. Without WebGL2 the same frame is drawn with the 2D canvas, one sprite
// per particle. Both follow exactly the same maths.

type Tick = {
  x: number;
  y: number;
  k: number;
  dx: number;
  dy: number;
  dz: number;
  phase: number;
  speed: number;
  drift: number;
  alpha: number;
  size: number;
  tone: number;
};
// The animation clock and everything derived from it, shared by both painters.
type Frame = {
  t: number;
  blend: number;
  breath: number;
  cs: number;
  sn: number;
  ct: number;
  st: number;
};
// Canvas pixels per 900-unit composition, and where its centre falls.
type View = {
  scale: number;
  cx: number;
  cy: number;
  halfWidth: number;
  halfHeight: number;
};
type Painter = {
  draw(frame: Frame, view: View): void;
  setTick(tick: (Tick | null)[]): void;
  dispose(): void;
};

const blue = ["#1453ff", "#128bff", "#27ccff", "#abfaff"];
const green = ["#22ed84", "#59ffac", "#08bd68"];

export function startOrbit(canvas: HTMLCanvasElement, code: string) {
  let scannedAt: number | undefined;
  const { sin, cos, PI } = Math,
    tau = 2 * PI;
  // The seeded field is shared with the scanner, which replays it to check reads.
  const { dust, phase, random, normal } = orbitField(code);
  const field = canvas.parentElement!;
  const view: View = { scale: 1, cx: 0, cy: 0, halfWidth: 0, halfHeight: 0 };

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
    view.scale = (diameter * density) / 900;
    view.cx = (area.left - bounds.left + area.width / 2) * density;
    view.cy = (area.top - bounds.top + area.height / 2) * density;
    view.halfWidth = Math.ceil(
      Math.max(view.cx, canvas.width - view.cx) / view.scale,
    );
    view.halfHeight = Math.ceil(
      Math.max(view.cy, canvas.height - view.cy) / view.scale,
    );
  }
  resize();

  // Each tick particle has a stable place along the stroke and its own orbit.
  function makeTick(): (Tick | null)[] {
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
  let tick: (Tick | null)[] | undefined;

  const painter =
    webglPainter(canvas, dust, phase, () => {
      painter.setTick(tick ?? []);
      resume();
    }) ?? canvasPainter(canvas, dust, phase);

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let start: number | undefined,
    previous = -100;
  function render(now: number) {
    if (start === undefined) start = now;
    const t = reduced.matches ? 5 : (now - start) / 1000;
    const progress =
      scannedAt === undefined
        ? 0
        : reduced.matches
          ? 1
          : Math.min(1, Math.max(0, (now - scannedAt) / 850));
    const rotation = t * 0.17,
      tilt = 0.33 * sin(0.5 * t);
    painter.draw(
      {
        t,
        blend: progress * progress * (3 - 2 * progress),
        breath: 1 + 0.025 * sin(2.1 * t),
        cs: cos(rotation),
        sn: sin(rotation),
        ct: cos(tilt),
        st: sin(tilt),
      },
      view,
    );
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
      painter.setTick(tick);
      scannedAt = performance.now();
      resume();
    },
    stop() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reduced.removeEventListener("change", resume);
      document.removeEventListener("visibilitychange", resume);
      painter.dispose();
      canvas.width = canvas.height = 1;
    },
  };
}

// ---------------------------------------------------------------------------
// WebGL2: all particle motion runs in the vertex shader.

const vertexShader = `#version 300 es
precision highp float;
layout(location = 0) in vec2 corner;
layout(location = 1) in vec4 dustA; // x, y, z, size
layout(location = 2) in vec4 dustB; // alpha, offset, delay, colour + 4 * group
layout(location = 3) in vec4 tickA; // x, y, k, size
layout(location = 4) in vec4 tickB; // dx, dy, dz, phase
layout(location = 5) in vec4 tickC; // speed, drift, alpha, tone (-1: none)
uniform float uT, uBlend, uBreath, uScale;
uniform vec4 uSpin; // cos and sin of the rotation, then of the tilt
uniform vec2 uPhase, uCenter, uViewport;
out vec2 vUv;
out float vAlpha;
flat out int vColour;

void main() {
  float x = dustA.x, y = dustA.y, z = dustA.z;
  float group = floor(dustB.w / 4.0);
  float colour = dustB.w - 4.0 * group;
  float offset = dustB.y;
  if (group == 0.0) {
    float h = x * uSpin.x + z * uSpin.y;
    z = z * uSpin.x - x * uSpin.y;
    x = h;
    float v = y * uSpin.z - z * uSpin.w;
    z = z * uSpin.z + y * uSpin.w;
    y = v;
  }
  float a = atan(y, x);
  float energy = sin(3.0 * a + z * 0.014 + uT * 1.14 + uPhase.x);
  float ripple = sin(5.0 * a - uT * 0.87 + uPhase.y + 0.012 * z);
  float drift = group == 1.0 ? -0.115 * uT : group == 3.0 ? 0.09 * uT : 0.0;
  float rest = 1.0 - clamp((uT - dustB.z) / 2.35, 0.0, 1.0);
  float scatter = rest * rest * rest;
  float twist = drift + (group == 2.0 ? 0.0 : 0.052 * energy + 0.028 * ripple)
    + scatter * (1.9 + 0.38 * sin(offset));
  float magnify = group == 2.0 ? 1.0 : uBreath * (1.0 + 0.049 * energy + 0.036 * ripple);
  float s = magnify * (1.0 + scatter * (0.7 + 0.66 * cos(offset)));
  vec2 p = vec2(x * cos(twist) - y * sin(twist), x * sin(twist) + y * cos(twist)) * s
    + scatter * 75.0 * vec2(cos(offset), sin(offset));
  float size = dustA.w * (group == 0.0 ? 1.0 + z * 0.00115 : 1.0) * 3.95;
  float pulse = 0.79 + 0.21 * sin(offset + uT * 2.7);
  float alpha = clamp(dustB.x * pulse * (group == 2.0 ? 1.0 : 0.8 + 0.24 * energy + 0.2 * ripple), 0.0, 1.0);
  int shade = int(colour);

  if (uBlend > 0.0) {
    if (tickC.w >= 0.0) {
      // This particle becomes part of the green tick.
      float ph = uT * tickC.x + tickB.w;
      float swell = 1.0 + 0.22 * sin(uT * 2.15 - tickA.z * 10.0);
      float depth = tickB.x * sin(ph) + tickB.z * cos(ph);
      float sway = 0.32 * sin(uT);
      vec2 target = vec2(
        tickA.x * uBreath + (tickB.x * cos(ph) - tickB.z * sin(ph)) * swell + tickC.y * sin(ph * 0.87),
        tickA.y * uBreath + (tickB.y * cos(sway) + depth * sin(sway)) * swell + tickC.y * cos(ph * 1.14));
      float sparkle = 0.84 + 0.16 * sin(ph * 2.2);
      p += (target - p) * uBlend;
      size += (tickA.w * sparkle - size) * uBlend;
      alpha = clamp(alpha * (1.0 - uBlend) + tickC.z * sparkle * uBlend, 0.0, 1.0);
      shade = 4 + int(tickC.w);
    } else {
      float fade = 1.0 - uBlend;
      alpha *= fade * fade * fade;
    }
  }
  if (alpha <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // nothing to draw
    return;
  }
  vec2 pixel = uCenter + (p + corner * size * 0.5) * uScale;
  gl_Position = vec4(pixel.x / uViewport.x * 2.0 - 1.0, 1.0 - pixel.y / uViewport.y * 2.0, 0.0, 1.0);
  vUv = corner;
  vAlpha = alpha;
  vColour = shade;
}`;

// The same radial glow as the 2D sprites, computed per pixel.
const fragmentShader = `#version 300 es
precision highp float;
in vec2 vUv;
in float vAlpha;
flat in int vColour;
uniform vec3 uPalette[7];
out vec4 colour;

void main() {
  float r = length(vUv);
  float glow;
  if (vColour < 4) {
    glow = r < 0.21 ? 1.0
      : r < 0.29 ? mix(1.0, 92.0 / 255.0, (r - 0.21) / 0.08)
      : r < 0.49 ? mix(92.0 / 255.0, 24.0 / 255.0, (r - 0.29) / 0.2)
      : r < 1.0 ? mix(24.0 / 255.0, 0.0, (r - 0.49) / 0.51) : 0.0;
  } else {
    glow = r < 0.24 ? 1.0
      : r < 0.44 ? mix(1.0, 96.0 / 255.0, (r - 0.24) / 0.2)
      : r < 1.0 ? mix(96.0 / 255.0, 0.0, (r - 0.44) / 0.56) : 0.0;
  }
  if (glow <= 0.0) discard;
  colour = vec4(uPalette[vColour] * glow * vAlpha, 0.0);
}`;

// Background: the blue halo, fading to the green glow as the tick forms.
const backgroundVertex = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;
const backgroundFragment = `#version 300 es
precision highp float;
uniform float uBlend, uScale;
uniform vec2 uCenter, uViewport;
out vec4 colour;

vec3 rgb(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
void main() {
  vec2 pixel = vec2(gl_FragCoord.x, uViewport.y - gl_FragCoord.y);
  float r = length(pixel - uCenter) / uScale;
  float h = r / 435.0;
  vec3 halo = h < 0.56 ? mix(rgb(0.0, 7.0, 25.0), rgb(0.0, 32.0, 67.0), h / 0.56)
    : h < 0.73 ? mix(rgb(0.0, 32.0, 67.0), rgb(0.0, 15.0, 41.0), (h - 0.56) / 0.17)
    : h < 1.0 ? mix(rgb(0.0, 15.0, 41.0), vec3(0.0), (h - 0.73) / 0.27) : vec3(0.0);
  vec3 glow = mix(rgb(0.0, 24.0, 15.0), vec3(0.0), min(1.0, r / 380.0));
  colour = vec4(mix(halo, glow, uBlend), 1.0);
}`;

function hex(colour: string) {
  return [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255);
}

function webglPainter(
  canvas: HTMLCanvasElement,
  dust: Point[],
  phase: number[],
  restored: () => void,
): Painter | undefined {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) return;
  const count = dust.length;
  let tickData: Float32Array | undefined;
  let lost = false;

  function program(vertex: string, fragment: string) {
    const p = gl!.createProgram()!;
    for (const [type, source] of [
      [gl!.VERTEX_SHADER, vertex],
      [gl!.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl!.createShader(type)!;
      gl!.shaderSource(shader, source);
      gl!.compileShader(shader);
      gl!.attachShader(p, shader);
    }
    gl!.linkProgram(p);
    if (!gl!.getProgramParameter(p, gl!.LINK_STATUS))
      throw new Error(gl!.getProgramInfoLog(p) ?? "Orbit shader failed");
    return p;
  }

  // Everything on the GPU is rebuilt here, also after a lost context.
  let particles!: WebGLProgram,
    background!: WebGLProgram,
    vao!: WebGLVertexArrayObject,
    tickBuffer!: WebGLBuffer,
    buffers: WebGLBuffer[] = [],
    uniforms!: Record<string, WebGLUniformLocation | null>,
    backgroundUniforms!: Record<string, WebGLUniformLocation | null>;

  function setup() {
    particles = program(vertexShader, fragmentShader);
    background = program(backgroundVertex, backgroundFragment);
    const names = ["uT", "uBlend", "uBreath", "uScale", "uSpin", "uPhase", "uCenter", "uViewport", "uPalette"];
    uniforms = Object.fromEntries(names.map((n) => [n, gl!.getUniformLocation(particles, n)]));
    backgroundUniforms = Object.fromEntries(
      ["uBlend", "uScale", "uCenter", "uViewport"].map((n) => [n, gl!.getUniformLocation(background, n)]),
    );
    vao = gl!.createVertexArray()!;
    gl!.bindVertexArray(vao);
    const attribute = (buffer: WebGLBuffer, location: number, stride: number, offset: number, divisor: number, size = 4) => {
      gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer);
      gl!.enableVertexAttribArray(location);
      gl!.vertexAttribPointer(location, size, gl!.FLOAT, false, stride * 4, offset * 4);
      gl!.vertexAttribDivisor(location, divisor);
    };
    const corners = gl!.createBuffer()!;
    buffers = [corners];
    gl!.bindBuffer(gl!.ARRAY_BUFFER, corners);
    gl!.bufferData(gl!.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl!.STATIC_DRAW);
    attribute(corners, 0, 2, 0, 0, 2);

    const data = new Float32Array(count * 8);
    dust.forEach((d, i) => {
      data.set([d.x, d.y, d.z, d.size, d.alpha, d.offset, d.delay, d.color + 4 * d.group], i * 8);
    });
    const dustBuffer = gl!.createBuffer()!;
    buffers.push(dustBuffer);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, dustBuffer);
    gl!.bufferData(gl!.ARRAY_BUFFER, data, gl!.STATIC_DRAW);
    attribute(dustBuffer, 1, 8, 0, 1);
    attribute(dustBuffer, 2, 8, 4, 1);

    tickBuffer = gl!.createBuffer()!;
    buffers.push(tickBuffer);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, tickBuffer);
    gl!.bufferData(gl!.ARRAY_BUFFER, tickData ?? noTick(), gl!.STATIC_DRAW);
    attribute(tickBuffer, 3, 12, 0, 1);
    attribute(tickBuffer, 4, 12, 4, 1);
    attribute(tickBuffer, 5, 12, 8, 1);
    gl!.bindVertexArray(null);

    gl!.useProgram(particles);
    gl!.uniform3fv(uniforms.uPalette, [...blue, ...green].flatMap(hex));
    gl!.uniform2f(uniforms.uPhase, phase[5], phase[7]);
  }
  function noTick() {
    const data = new Float32Array(count * 12);
    for (let i = 0; i < count; i++) data[i * 12 + 11] = -1;
    return data;
  }

  if (gl.isContextLost()) {
    lost = true; // draw once the browser gives the context back
  } else {
    try {
      setup();
    } catch {
      return; // fall back to the 2D canvas
    }
  }
  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
  };
  const onRestored = () => {
    lost = false;
    setup();
    restored();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  return {
    setTick(tick) {
      const data = noTick();
      tick.forEach((p, i) => {
        if (p)
          data.set([p.x, p.y, p.k, p.size, p.dx, p.dy, p.dz, p.phase, p.speed, p.drift, p.alpha, p.tone], i * 12);
      });
      tickData = data;
      if (lost) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, tickBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    },
    draw(frame, view) {
      if (lost) return;
      const { width, height } = canvas;
      gl.viewport(0, 0, width, height);
      gl.disable(gl.BLEND);
      gl.useProgram(background);
      gl.uniform1f(backgroundUniforms.uBlend, frame.blend);
      gl.uniform1f(backgroundUniforms.uScale, view.scale);
      gl.uniform2f(backgroundUniforms.uCenter, view.cx, view.cy);
      gl.uniform2f(backgroundUniforms.uViewport, width, height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Light adds up, like the 2D canvas's "lighter" mode.
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(particles);
      gl.uniform1f(uniforms.uT, frame.t);
      gl.uniform1f(uniforms.uBlend, frame.blend);
      gl.uniform1f(uniforms.uBreath, frame.breath);
      gl.uniform1f(uniforms.uScale, view.scale);
      gl.uniform4f(uniforms.uSpin, frame.cs, frame.sn, frame.ct, frame.st);
      gl.uniform2f(uniforms.uCenter, view.cx, view.cy);
      gl.uniform2f(uniforms.uViewport, width, height);
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.bindVertexArray(null);
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      // Free the GPU resources but keep the context: the ticket reuses this
      // canvas the next time it opens, and a lost context cannot come back.
      if (lost) return;
      gl.deleteProgram(particles);
      gl.deleteProgram(background);
      gl.deleteVertexArray(vao);
      for (const buffer of buffers) gl.deleteBuffer(buffer);
    },
  };
}

// ---------------------------------------------------------------------------
// 2D canvas fallback: the same frame, one sprite per particle.

function canvasPainter(canvas: HTMLCanvasElement, dust: Point[], phase: number[]): Painter {
  const context = canvas.getContext("2d", { alpha: false });
  // A canvas that has had a WebGL context can never draw in 2D.
  if (!context) return { draw() {}, setTick() {}, dispose() {} };
  const ctx = context;
  const { sin, cos } = Math;
  let tick: (Tick | null)[] | undefined;
  // Pre-render each point of light so the animation needs only sprite draws.
  const sprite = (colour: string, stops: [number, string][]) => {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const pen = c.getContext("2d")!,
      g = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
    for (const [at, suffix] of stops) g.addColorStop(at, colour + suffix);
    pen.fillStyle = g;
    pen.fillRect(0, 0, 32, 32);
    return c;
  };
  const sprites = blue.map((c) =>
    sprite(c, [[0, ""], [0.21, ""], [0.29, "5c"], [0.49, "18"], [1, "00"]]),
  );
  const greens = green.map((c) =>
    sprite(c, [[0, ""], [0.24, ""], [0.44, "60"], [1, "00"]]),
  );
  const tickGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, 380);
  tickGlow.addColorStop(0, "#00180f");
  tickGlow.addColorStop(1, "#000000");
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 435);
  halo.addColorStop(0, "#000719");
  halo.addColorStop(0.56, "#002043");
  halo.addColorStop(0.73, "#000f29");
  halo.addColorStop(1, "#000000");

  return {
    setTick(next) {
      tick = next;
    },
    dispose() {},
    draw({ t, blend, breath, cs, sn, ct, st }, view) {
      const { halfWidth, halfHeight } = view;
      ctx.setTransform(view.scale, 0, 0, view.scale, view.cx, view.cy);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.fillStyle = halo;
      ctx.fillRect(-halfWidth, -halfHeight, halfWidth * 2, halfHeight * 2);
      if (blend > 0) {
        ctx.globalAlpha = blend;
        ctx.fillStyle = tickGlow;
        ctx.fillRect(-halfWidth, -halfHeight, halfWidth * 2, halfHeight * 2);
      }
      ctx.globalCompositeOperation = "lighter";
      const drawTick = (target: Tick, px = 0, py = 0, size = 0, alpha = 0) => {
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
          greens[target.tone],
          px + (tx - px) * blend - diameter / 2,
          py + (ty - py) * blend - diameter / 2,
          diameter,
          diameter,
        );
      };
      if (blend === 1 && tick) {
        // Once the tick has formed there is no need to simulate the blue sphere.
        for (const particle of tick) if (particle) drawTick(particle);
        return;
      }
      for (let index = 0; index < dust.length; index++) {
        const d = dust[index];
        let { x, y, z } = d;
        const { offset, group } = d;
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
          ctx.drawImage(sprites[d.color], px - size / 2, py - size / 2, size, size);
        } else {
          const target = tick?.[index];
          if (!target) {
            if (blend < 1) {
              ctx.globalAlpha *= (1 - blend) ** 3;
              ctx.drawImage(sprites[d.color], px - size / 2, py - size / 2, size, size);
            }
            continue;
          }
          drawTick(target, px, py, size, ctx.globalAlpha);
        }
      }
    },
  };
}