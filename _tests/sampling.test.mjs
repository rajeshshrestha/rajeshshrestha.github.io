// Run with Node.js 22+ using node --test _tests/sampling.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  envelope,
  gaussian,
  leapfrog,
  mixture,
  normal,
  quantile,
  simulate,
} from "../assets/js/sampling-models.js";

function close(actual, expected, epsilon = 1e-10) {
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} vs ${expected}`);
}
const seed = 2026;

test("changing a quantile preserves the random stream, including subsequent draws", () => {
  const p = { rate: 2 };
  const base = simulate("inverse", p, 21, seed);
  const edited = simulate("inverse", p, 21, seed, new Map([[19, 0.8]]));
  close(quantile(0.8, 2), -Math.log(0.2) / 2);
  close(edited.points[19].x, quantile(0.8, 2));
  assert.deepEqual(base.last, edited.last);
  close(simulate("inverse", p, 20000, seed).mean, 0.5, 0.015);
});

test("the tightest allowed envelope covers the mixture for every proposal width", () => {
  for (let i = 15; i <= 40; i++) {
    const width = i / 10;
    for (let j = -1200; j <= 1200; j++) {
      const x = j / 100;
      assert.ok(mixture(x) <= envelope(width, 1) * normal(x, 0, width));
    }
  }
  const run = simulate("rejection", { width: 2.3, slack: 1 }, 30000, seed);
  close(run.accepted / run.points.length, 1 / run.M, 0.012);
  assert.ok(run.points.every((pt) => pt.accept === pt.y <= mixture(pt.x)));
});

test("importance weights recover the mean, and one draw has unit effective sample size", () => {
  const p = { mu: 0, width: 2.2 };
  const run = simulate("importance", p, 50000, seed);
  close(run.mean, 0, 0.04);
  close(simulate("importance", p, 1, seed).ess, 1);
  assert.ok(run.ess > 1 && run.ess < run.points.length);
  const narrow = simulate("importance", { mu: 0, width: 0.6 }, 240, seed);
  assert.ok(narrow.ess < 24);
});

test("effective sample size can look high if the proposal misses one peak", () => {
  const missed = simulate("importance", { mu: -2, width: 0.6 }, 240, seed);
  assert.ok(missed.points.every((pt) => pt.x < 0));
  assert.ok(missed.ess > 200);
  close(missed.mean, -2, 0.1);
});

test("Metropolis keeps rejected states and uses a disk with the requested radius", () => {
  const run = simulate("metropolis", { rho: 0.995, radius: 2 }, 2000, seed);
  let moved = 0,
    x = 0,
    y = 0;
  for (const pt of run.points) {
    const distance = Math.hypot(pt.x - x, pt.y - y);
    assert.ok(distance <= 2);
    if (distance > 0) moved++;
    x = pt.x;
    y = pt.y;
  }
  assert.equal(moved, run.accepted);
  assert.ok(moved > 0 && moved < run.points.length);
  const mean =
    run.points.reduce((sum, pt) => sum + pt.projection, 0) / run.points.length;
  close(
    run.variance,
    run.points.reduce((v, pt) => v + (pt.projection - mean) ** 2, 0) /
      run.points.length,
  );
});

test("a Gibbs sweep uses the just-updated first coordinate and the rotation decorrelates sweeps", () => {
  const rho = 0.995;
  for (const rotated of [false, true]) {
    const { points, variance } = simulate(
      "gibbs",
      { rho, rotated },
      50000,
      seed,
    );
    let prev = 0,
      cross = 0,
      squares = 0;
    for (const { x, y, mid } of points) {
      if (!rotated) assert.deepEqual(mid, [x, prev]);
      cross += y * prev;
      squares += prev ** 2;
      prev = y;
    }
    close(cross / squares, rotated ? 0 : rho * rho, 0.015);
    if (rotated) close(variance, 39.9, 0.8);
  }
});

test("leapfrog with a final momentum reversal is reversible and conserves energy to small error", () => {
  const target = gaussian(0.995);
  const start = [1, 0.8, -0.5, 0.25];
  const t = leapfrog(target, ...start, 0.01, 100);
  assert.ok(Math.abs(t.delta) < 0.001);
  const back = leapfrog(target, t.x, t.y, t.px, t.py, 0.01, 100);
  [back.x, back.y, back.px, back.py].forEach((v, i) => close(v, start[i]));
});

test("HMC saves only endpoints in the trace and rejects unstable proposals", () => {
  const p = { rho: 0.995, epsilon: 0.05, steps: 100 };
  const run = simulate("hmc", p, 10000, seed);
  assert.equal(run.path.length, 101);
  assert.equal(run.points.length, 10000);
  close(run.variance, 39.9, 3);
  const unstable = simulate(
    "hmc",
    { ...p, epsilon: 0.8, steps: 120 },
    120,
    seed,
  );
  assert.equal(unstable.accepted, 0);
  assert.equal(unstable.variance, 0);
});

test("the worked examples in the figures match the lab simulations", () => {
  const p = { rho: 0.995, radius: 0.3, epsilon: 0.05, steps: 100 };
  const walk = simulate("metropolis", p, 120, seed);
  const hmc = simulate("hmc", p, 120, seed);
  close(walk.points[4].projection, 0.45, 0.005);
  close(hmc.points[4].projection, 14.77, 0.005);
  assert.ok(hmc.points.some((t) => t.projection < -10));

  assert.deepEqual(
    [0.25, 0.5, 0.75].map((u) => +quantile(u, 1).toFixed(2)),
    [0.29, 0.69, 1.39],
  );
  const halfway = (x) => 0.5 * envelope(2.3, 1) * normal(x, 0, 2.3);
  assert.ok(halfway(-2) < mixture(-2));
  assert.ok(halfway(0) > mixture(0));

  const six = simulate("importance", { mu: -1, width: 1.6 }, 6, seed);
  const right = six.points.filter((t) => t.x > 0);
  assert.equal(right.length, 1);
  close(right[0].x, 1.42, 0.005);
  close(right[0].w / six.totalWeight, 0.45, 0.0005);
  close(six.ess, 3.19, 0.005);
});
