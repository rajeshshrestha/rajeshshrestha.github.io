import { normal, mixture } from "./sampling-models.js";

// Work in CSS pixels so ticks and line weights stay legible on small screens.
function surface(canvas) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const ratio = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const style = getComputedStyle(canvas);
  const family =
    style.getPropertyValue("--rs-sans").trim() || "system-ui, sans-serif";
  const colors = {};
  for (const key of [
    "ink",
    "muted",
    "grid",
    "teal",
    "purple",
    "orange",
    "paper",
  ]) {
    colors[key] = style.getPropertyValue("--sl-" + key).trim();
  }
  function line(points, color, width = 1.5, dash = [], opacity = 1) {
    ctx.beginPath();
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = opacity;
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  function dot(x, y, color, r = 3, opacity = 1, ring = false) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    if (ring) {
      ctx.strokeStyle = colors.paper;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  function label(
    text,
    x,
    y,
    align = "center",
    color = colors.muted,
    weight = 400,
  ) {
    ctx.fillStyle = color;
    ctx.font = weight + " 12px " + family;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }
  return { ctx, w, h, line, dot, label, ...colors };
}

function axes(g, [xmin, xmax], [ymin, ymax], ticks, yTicks, top, bottom) {
  const left = 33,
    right = g.w - 14;
  const X = (x) => left + ((right - left) * (x - xmin)) / (xmax - xmin);
  const Y = (y) => bottom - ((bottom - top) * (y - ymin)) / (ymax - ymin);
  for (const x of ticks) {
    g.line(
      [
        [X(x), top],
        [X(x), bottom],
      ],
      g.grid,
      1,
    );
    g.label(x, X(x), bottom + 15);
  }
  for (const y of yTicks) {
    g.line(
      [
        [left, Y(y)],
        [right, Y(y)],
      ],
      g.grid,
      1,
    );
    g.label(y, left - 7, Y(y), "right");
  }
  g.line(
    [
      [left, top],
      [left, bottom],
      [right, bottom],
    ],
    g.muted,
    1,
    [],
    0.6,
  );
  const curve = (fn, color, dash = []) => {
    const points = [];
    for (let i = 0; i <= 240; i++) {
      const x = xmin + ((xmax - xmin) * i) / 240;
      points.push([X(x), Y(fn(x))]);
    }
    g.line(points, color, 2.2, dash);
  };
  return { X, Y, curve, left, right };
}

function inverse(g, p, s) {
  const { points, last } = s;
  const domain = Math.max(
    4,
    Math.ceil(4 / p.rate),
    Math.ceil((last?.x || 0) * 1.05),
  );
  const step = Math.ceil(domain / 5);
  const ticks = Array.from(
    { length: Math.floor(domain / step) + 1 },
    (_, i) => i * step,
  );
  const top = 26,
    split = Math.round(g.h * 0.49);
  const { X, Y, curve, left, right } = axes(
    g,
    [0, domain],
    [0, 1],
    [],
    [0, 0.5, 1],
    top,
    split,
  );
  g.label("Cumulative probability", left, 9, "left", g.ink, 500);
  curve((x) => 1 - Math.exp(-p.rate * x), g.teal);
  const bins = Array(25).fill(0),
    width = domain / bins.length;
  for (const { x } of points) if (x < domain) bins[Math.floor(x / width)]++;
  const density = bins.map((n) => n / ((points.length || 1) * width));
  const max = Math.max(p.rate, ...density) * 1.08;
  const floor = g.h - 26;
  const chart = axes(g, [0, domain], [0, max], ticks, [], split + 37, floor);
  g.label("Sample density", left, split + 21, "left", g.ink, 500);
  g.label("x", right, split + 21, "right");
  for (let i = 0; i < bins.length; i++) {
    g.ctx.fillStyle = g.purple;
    g.ctx.globalAlpha = 0.45;
    g.ctx.fillRect(
      X(i * width) + 0.5,
      chart.Y(density[i]),
      X(width) - left - 1,
      floor - chart.Y(density[i]),
    );
  }
  g.ctx.globalAlpha = 1;
  chart.curve((x) => p.rate * Math.exp(-p.rate * x), g.teal);
  if (!last) return;
  const x = X(last.x),
    y = Y(last.u);
  g.line(
    [
      [left, y],
      [x, y],
      [x, split],
    ],
    g.orange,
    1.7,
    [4, 4],
  );
  g.line(
    [
      [x, split + 37],
      [x, floor],
    ],
    g.orange,
    1.7,
    [4, 4],
  );
  g.dot(left, y, g.orange, 4, 1, true);
  g.dot(x, y, g.orange, 5.2, 1, true);
  g.dot(x, floor, g.orange, 4.3, 1, true);
}

function densities(g, p, s, rejection) {
  const { points, last } = s;
  const q = (x) => normal(x, p.mu || 0, p.width) * (s.M || 1);
  const max = Math.max(q(p.mu || 0), mixture(2)) * 1.14;
  const spacing = max > 0.85 ? 0.4 : max > 0.45 ? 0.2 : 0.1;
  const ticks = Array.from(
    { length: Math.floor(max / spacing) + 1 },
    (_, i) => +(i * spacing).toFixed(1),
  );
  const bottom = g.h - (rejection ? 27 : 98);
  const { X, Y, curve, left, right } = axes(
    g,
    [-6, 6],
    [0, max],
    [-6, -4, -2, 0, 2, 4, 6],
    ticks,
    26,
    bottom,
  );
  g.label("Density", left, 10, "left", g.ink, 500);
  g.label("x", right, 10, "right");
  if (rejection) {
    for (const { x, y, accept } of points) {
      if (Math.abs(x) > 6) continue;
      if (accept) g.dot(X(x), Y(y), g.teal, 2.4, 0.68);
      else {
        const px = X(x),
          py = Y(y);
        g.line(
          [
            [px - 1.7, py - 1.7],
            [px + 1.7, py + 1.7],
          ],
          g.orange,
          1.3,
          [],
          0.63,
        );
        g.line(
          [
            [px - 1.7, py + 1.7],
            [px + 1.7, py - 1.7],
          ],
          g.orange,
          1.3,
          [],
          0.63,
        );
      }
    }
    if (last && Math.abs(last.x) <= 6) {
      g.line(
        [
          [X(last.x), Y(last.y)],
          [X(last.x), bottom],
        ],
        g.ink,
        1,
        [3, 3],
      );
      g.dot(X(last.x), Y(last.y), g.ink, 5, 1, true);
    }
  } else {
    // Each bar integrates to the fraction of normalized weight in that bin.
    const bins = Array(40).fill(0),
      bw = 12 / bins.length;
    for (const pt of points) {
      if (pt.x >= -6 && pt.x < 6)
        bins[Math.floor((pt.x + 6) / bw)] += pt.w / s.totalWeight;
    }
    const floor = g.h - 9,
      highest = Math.max(...bins, 0.000001);
    g.label("Weight per bin", left, bottom + 41, "left", g.ink, 500);
    g.label(
      "Peak " + (100 * Math.max(...bins)).toFixed(1) + "%",
      right,
      bottom + 41,
      "right",
    );
    g.line(
      [
        [left, floor],
        [right, floor],
      ],
      g.grid,
      1,
    );
    g.ctx.fillStyle = g.purple;
    bins.forEach((value, i) => {
      const height = ((floor - bottom - 51) * value) / highest;
      g.ctx.fillRect(
        X(i * bw - 6) + 1,
        floor - height,
        X(bw) - X(0) - 2,
        height,
      );
    });
    if (last) {
      if (Math.abs(last.x) <= 6)
        g.dot(X(last.x), Y(q(last.x)), g.purple, 5, 1, true);
      g.line(
        [
          [X(s.mean), 26],
          [X(s.mean), bottom],
        ],
        g.orange,
        1.7,
        [3, 3],
      );
      g.dot(X(s.mean), bottom, g.orange, 4.5, 1, true);
    }
  }
  curve(q, g.purple, [6, 4]);
  curve(mixture, g.teal);
}

function chain(g, method, p, s) {
  const { points, last, target } = s;
  const top = 20,
    bottom = g.h - 101;
  const size = Math.min(bottom - top, g.w - 48);
  const unit = size / 26,
    cx = (g.w + 14) / 2,
    cy = (bottom + top) / 2;
  const X = (x) => cx + x * unit,
    Y = (y) => cy - y * unit;
  const xy = ([x, y]) => [X(x), Y(y)];
  const limit = (g.w - 48) / (2 * unit);
  const left = X(-limit),
    right = X(limit);
  for (let v = -10; v <= 10; v += 5) {
    g.line(
      [
        [X(v), top],
        [X(v), bottom],
      ],
      g.grid,
      v ? 1 : 1.6,
    );
    g.line(
      [
        [left, Y(v)],
        [right, Y(v)],
      ],
      g.grid,
      v ? 1 : 1.6,
    );
    g.label(v, X(v), bottom + 14);
    g.label(v, left - 6, Y(v), "right");
  }
  g.label("x₂", left - 6, top - 8, "right", g.ink, 500);
  g.label("x₁", right + 1, bottom + 14, "right", g.ink, 500);
  const ctx = g.ctx;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, right - left, bottom - top);
  ctx.clip();
  for (const k of [3, 2, 1]) {
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      k * Math.sqrt(target.along) * unit,
      k * Math.sqrt(target.across) * unit,
      -Math.PI / 4,
      0,
      2 * Math.PI,
    );
    ctx.fillStyle = g.purple;
    ctx.globalAlpha = 0.055;
    ctx.fill();
    ctx.strokeStyle = g.purple;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const trail = [[cx, cy]];
  for (const pt of points) {
    if (pt.mid) trail.push(xy(pt.mid));
    trail.push([X(pt.x), Y(pt.y)]);
  }
  g.line(trail, g.teal, 1.2, [], 0.53);
  for (const pt of points) g.dot(X(pt.x), Y(pt.y), g.teal, 1.8, 0.7);
  const prev = points.at(-2) || { x: 0, y: 0 };
  const current = points.at(-1) || { x: 0, y: 0 };
  const start = [X(prev.x), Y(prev.y)];
  if (method === "metropolis") {
    ctx.beginPath();
    ctx.arc(...start, p.radius * unit, 0, 2 * Math.PI);
    ctx.fillStyle = g.orange;
    ctx.globalAlpha = 0.1;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = g.orange;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (last) {
    let segment;
    if (s.path) {
      segment = [];
      for (const xyValue of s.path) {
        segment.push(xy(xyValue));
        // Do not send unbounded coordinates from an unstable integrator to the canvas.
        if (Math.max(...xyValue.map(Math.abs)) > 50) break;
      }
    } else {
      segment = [start];
      if (last.mid) segment.push(xy(last.mid));
      segment.push([X(last.x), Y(last.y)]);
    }
    g.line(segment, g.orange, 2.6, last.accept ? [] : [4, 3]);
    g.dot(...start, g.ink, 3.3, 1, true);
    if (!last.accept && Math.abs(last.x) < limit && Math.abs(last.y) < 13) {
      const x = X(last.x),
        y = Y(last.y);
      g.line(
        [
          [x - 4, y - 4],
          [x + 4, y + 4],
        ],
        g.orange,
        2,
      );
      g.line(
        [
          [x + 4, y - 4],
          [x - 4, y + 4],
        ],
        g.orange,
        2,
      );
    }
  }
  g.dot(X(current.x), Y(current.y), g.orange, 5.1, 1, true);
  ctx.restore();

  const baseline = g.h - 30;
  const amplitude = Math.max(
    20,
    Math.ceil(Math.max(0, ...points.map((pt) => Math.abs(pt.projection))) / 5) *
      5,
  );
  g.label("Along the diagonal", left, bottom + 39, "left", g.ink, 500);
  g.label("Time →", right, bottom + 39, "right");
  g.line(
    [
      [left, baseline],
      [right, baseline],
    ],
    g.grid,
    1.2,
  );
  g.label(amplitude, left - 6, baseline - 21, "right");
  g.label(-amplitude, left - 6, baseline + 21, "right");
  const trace = [[left, baseline]];
  points.forEach(({ projection }, i) =>
    trace.push([
      left + ((right - left) * (i + 1)) / points.length,
      baseline - (23 * projection) / amplitude,
    ]),
  );
  g.line(trace, g.teal, 1.35);
  g.dot(...trace.at(-1), g.orange, 3);
}

export function plot(canvas, method, p, result) {
  if (!canvas.clientWidth) return;
  const g = surface(canvas);
  if (method === "inverse") inverse(g, p, result);
  else if ("rho" in p) chain(g, method, p, result);
  else densities(g, p, result, method === "rejection");
}
