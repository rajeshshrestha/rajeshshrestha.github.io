// All six experiments use independent uniforms from a reproducible local stream.
// Replaying a seed makes a parameter change a paired comparison.
export function randomStream(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let z = Math.imul(state ^ (state >>> 15), 1 | state);
    z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296 + 0.5 / 4294967296;
  };
}

function normals(random) {
  const radius = Math.sqrt(-2 * Math.log(random()));
  const angle = 2 * Math.PI * random();
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
}

export const quantile = (u, rate) => -Math.log1p(-u) / rate;

export function normal(x, mu, sigma) {
  return (
    Math.exp(-0.5 * ((x - mu) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI))
  );
}

const spread = 0.7;
export const mixture = (x) =>
  (normal(x, -2, spread) + normal(x, 2, spread)) / 2;

// On x >= 0 the positive component divided by q is bounded by its
// analytic maximum. The negative component's ratio decreases from x=0.
// Symmetry covers the other half-line. All proposal widths exceed spread.
export function envelope(width, slack) {
  const peak = Math.exp(2 / (width ** 2 - spread ** 2));
  const atZero = Math.exp(-2 / spread ** 2);
  return (slack * width * (peak + atZero)) / (2 * spread);
}

export function gaussian(rho) {
  const along = 20 * (1 + rho);
  const across = 20 * (1 - rho);
  const scale = 1 / (20 * (1 - rho * rho));
  return {
    along,
    across,
    scale,
    rho,
    potential: (x, y) => 0.25 * ((x + y) ** 2 / along + (x - y) ** 2 / across),
  };
}

// Unit mass, fixed integration time, and a fresh momentum at every proposal.
// Save the substeps only for the most recent trajectory on screen.
export function leapfrog(target, x, y, px, py, epsilon, steps, path) {
  const { rho, scale, potential } = target;
  const energy = () => potential(x, y) + 0.5 * (px * px + py * py);
  const original = energy();
  const half = epsilon * scale * 0.5;
  for (let i = 0; i < steps; i++) {
    px -= half * (x - rho * y);
    py -= half * (y - rho * x);
    x += epsilon * px;
    y += epsilon * py;
    px -= half * (x - rho * y);
    py -= half * (y - rho * x);
    if (path) path.push([x, y]);
  }
  return { x, y, px: -px, py: -py, delta: energy() - original };
}

function gibbs({ rho, along, across }, x, y, a, b, rotated) {
  if (rotated) {
    const u = Math.sqrt(along) * a;
    const v = Math.sqrt(across) * b;
    const oldV = (x - y) * Math.SQRT1_2;
    return {
      mid: [(u + oldV) * Math.SQRT1_2, (u - oldV) * Math.SQRT1_2],
      x: (u + v) * Math.SQRT1_2,
      y: (u - v) * Math.SQRT1_2,
      delta: 0,
    };
  }
  const sd = Math.sqrt(20 * (1 - rho * rho));
  const first = rho * y + sd * a;
  return { mid: [first, y], x: first, y: rho * first + sd * b, delta: 0 };
}

function chain(method, p, count, random) {
  const target = gaussian(p.rho);
  const points = [];
  let x = 0,
    y = 0,
    accepted = 0,
    mean = 0,
    m2 = 0;
  let last, path;
  for (let i = 0; i < count; i++) {
    if (method === "metropolis") {
      const r = p.radius * Math.sqrt(random());
      const angle = 2 * Math.PI * random();
      const nextX = x + r * Math.cos(angle);
      const nextY = y + r * Math.sin(angle);
      last = {
        x: nextX,
        y: nextY,
        delta: target.potential(nextX, nextY) - target.potential(x, y),
      };
    } else {
      const [a, b] = normals(random);
      if (method === "gibbs") {
        last = gibbs(target, x, y, a, b, p.rotated);
      } else {
        if (i === count - 1) path = [[x, y]];
        last = leapfrog(target, x, y, a, b, p.epsilon, p.steps, path);
      }
    }
    const u = random();
    last.accept = Number.isFinite(last.delta) && Math.log(u) < -last.delta;
    if (last.accept) {
      x = last.x;
      y = last.y;
      accepted++;
    }
    // A rejection adds the previous state again, including in the variance.
    const projection = (x + y) * Math.SQRT1_2;
    const difference = projection - mean;
    mean += difference / (i + 1);
    m2 += difference * (projection - mean);
    points.push({ x, y, mid: last.mid, projection });
  }
  return {
    points,
    last,
    path,
    accepted,
    target,
    variance: count ? m2 / count : null,
  };
}

export function simulate(method, p, count, seed, edits = new Map()) {
  const random = randomStream(seed);
  if ("rho" in p) return chain(method, p, count, random);
  const points = [];
  const M = method === "rejection" ? envelope(p.width, p.slack) : null;
  let sum = 0,
    accepted = 0,
    totalWeight = 0,
    squareWeight = 0,
    maxWeight = 0;
  for (let i = 0; i < count; i++) {
    if (method === "inverse") {
      const draw = random();
      const u = edits.get(i) ?? draw;
      const x = quantile(u, p.rate);
      sum += x;
      points.push({ u, x });
    } else if (method === "rejection") {
      const x = normals(random)[0] * p.width;
      const y = random() * M * normal(x, 0, p.width);
      const accept = y <= mixture(x);
      accepted += Number(accept);
      points.push({ x, y, accept });
    } else {
      const x = p.mu + p.width * normals(random)[0];
      const w = mixture(x) / normal(x, p.mu, p.width);
      totalWeight += w;
      squareWeight += w * w;
      maxWeight = Math.max(maxWeight, w);
      sum += x * w;
      points.push({ x, w });
    }
  }
  return {
    points,
    last: points.at(-1),
    M,
    accepted,
    totalWeight,
    maxWeight,
    mean: count ? sum / (totalWeight || count) : null,
    ess: squareWeight ? totalWeight ** 2 / squareWeight : 0,
  };
}
