import { simulate } from "./sampling-models.js";
import { plot } from "./sampling-plots.js";

const rho = ["rho", "Correlation ρ", 0, 0.995, 0.005, 0.995];
const labs = [
  {
    id: "inverse",
    name: "Inverse transform",
    count: 180,
    unit: "draw",
    prompt:
      "Move u toward 1 and watch the orange marker travel into the tail. Change the rate to remap every draw.",
    legend: ["Histogram", "Exact curves", "Last draw"],
    controls: [
      ["u", "Uniform draw u", 0.001, 0.999, 0.001, 0.5],
      ["rate", "Rate λ", 0.5, 3, 0.1, 1],
    ],
  },
  {
    id: "rejection",
    name: "Rejection sampling",
    count: 240,
    unit: "proposal",
    prompt:
      "Raise the envelope while keeping the target fixed. How many proposals still land below the teal curve?",
    legend: ["Envelope", "Target · kept", "× Rejected"],
    controls: [
      ["width", "Proposal width σ", 1.5, 4, 0.1, 2.3],
      ["slack", "Envelope scale", 1, 2.5, 0.05, 1],
    ],
  },
  {
    id: "importance",
    name: "Importance sampling",
    count: 240,
    unit: "draw",
    prompt:
      "Try μ = 0 and σ = 0.6, then move μ to −2. Can a high effective sample size hide a missing peak?",
    legend: ["Proposal", "Target", "Weighted mean"],
    controls: [
      ["mu", "Proposal mean μ", -2.5, 2.5, 0.1, -1],
      ["width", "Proposal width σ", 0.6, 4, 0.1, 1.6],
    ],
  },
  {
    id: "metropolis",
    name: "Random-walk Metropolis",
    count: 120,
    unit: "step",
    prompt:
      "Increase the radius of the orange disk. Compare the acceptance rate with the variance along the ridge.",
    legend: ["Contours", "Chain", "Proposal disk"],
    controls: [rho, ["radius", "Disk radius", 0.1, 8, 0.1, 0.3]],
  },
  {
    id: "gibbs",
    name: "Gibbs sampling",
    count: 120,
    unit: "sweep",
    prompt:
      "Compare the same random draws in the original and rotated coordinates. Then lower the correlation.",
    legend: ["Contours", "Chain", "Last move"],
    controls: [rho, ["rotated", "Update axes"]],
  },
  {
    id: "hmc",
    name: "Hamiltonian Monte Carlo",
    count: 120,
    unit: "step",
    prompt:
      "Shorten the trajectory to one leapfrog step. Then restore 100 steps and increase ε to see when the integrator becomes unstable.",
    legend: ["Contours", "Chain", "Latest trajectory"],
    controls: [
      rho,
      ["epsilon", "Step size ε", 0.01, 0.8, 0.01, 0.05],
      ["steps", "Leapfrog steps", 1, 120, 1, 100],
    ],
  },
];

const fixed = (n, digits = 2) => (n == null ? "—" : n.toFixed(digits));
const pct = (x) => (x == null ? "—" : fixed(100 * x, 1) + "%");
const rate = (s) => (s.points.length ? pct(s.accepted / s.points.length) : "—");
const MAX_DRAWS = 3000;
const initialSeed = 2026;

function describe(id, p, s) {
  const n = s.points.length;
  const { last } = s;
  const empty =
    "Press Step to see the first draw or Play to run the experiment.";
  if (id === "inverse") {
    return {
      metrics: [
        ["Mapped x", fixed(last?.x, 3)],
        ["Sample mean", fixed(s.mean)],
        ["Exact mean", fixed(1 / p.rate)],
      ],
      note: last
        ? `The last draw maps u = ${fixed(last.u, 3)} to x = ${fixed(
            last.x,
            3,
          )}. Moving u replaces just this draw.`
        : empty,
    };
  }
  if (id === "rejection") {
    return {
      metrics: [
        ["Kept", `${s.accepted} / ${n}`],
        ["Acceptance", rate(s)],
        ["Expected", pct(1 / s.M)],
      ],
      note: last
        ? `${last.accept ? "Kept" : "Rejected"} the proposal at x = ${fixed(
            last.x,
          )}. The envelope multiplier M is ${fixed(
            s.M,
          )}. All proposals count, including those outside the plot.`
        : empty,
    };
  }
  if (id === "importance") {
    const oneSide =
      n >= 20 && s.points.every((pt) => Math.sign(pt.x) === Math.sign(last.x));
    return {
      metrics: [
        ["Weighted mean", fixed(s.mean)],
        ["Effective draws", fixed(s.ess, 1)],
        ["Largest weight", pct(n ? s.maxWeight / s.totalWeight : null)],
      ],
      note: oneSide
        ? "All the draws landed on one side of zero. The weights can look balanced even though the other peak is missing. Try widening the proposal."
        : last
          ? `Last x = ${fixed(last.x)} carries ${pct(
              last.w / s.totalWeight,
            )} of the weight. The bars group weights by position. The true mean is 0.`
          : empty,
    };
  }
  let metric = ["Acceptance", rate(s)];
  let note;
  if (id === "gibbs") {
    metric = ["Lag 1 · theory", fixed(p.rotated ? 0 : p.rho ** 2, 3)];
    note = p.rotated
      ? "After rotation the two coordinates are independent. Each full sweep gives a fresh draw."
      : "The orange path shows both updates. At stationarity, the second coordinate has lag-one correlation ρ².";
  } else if (last) {
    const decision = last.accept ? "Accepted" : "Rejected";
    if (id === "metropolis") {
      note = last.accept
        ? "Accepted. The orange dot moves to the proposed position."
        : "Rejected. The cross marks the proposal. The chain records the previous position again.";
    } else {
      const error = last.delta;
      const unstable = p.epsilon >= 2 * Math.sqrt(s.target.across);
      const delta = !Number.isFinite(error)
        ? "overflow"
        : Math.abs(error) > 999 || (error !== 0 && Math.abs(error) < 0.001)
          ? error.toExponential(1)
          : fixed(error, 3);
      note =
        `${decision} · ΔH = ${delta}. ` +
        (unstable
          ? "Unstable integration along the narrow axis. Reduce ε."
          : "The acceptance test corrects for the change in energy along this path.");
    }
  }
  return {
    metrics: [
      metric,
      ["Chain variance", fixed(s.variance)],
      ["Target variance", fixed(s.target.along)],
    ],
    note: n ? note : empty,
  };
}

function control([key, name, min, max, step, value], id) {
  const ident = `sl-${id}-${key}`;
  if (key === "rotated")
    return `<div class="sl-control">
    <label for="${ident}">${name}</label>
    <select id="${ident}" name="${key}"><option value="original">Original · x₁, x₂</option><option value="rotated">Diagonal · u, v</option></select>
  </div>`;
  return `<div class="sl-control">
    <label for="${ident}">${name}</label><output aria-live="off" for="${ident}"></output>
    <input type="range" name="${key}" id="${ident}" min="${min}" max="${max}" step="${step}" value="${value}">
  </div>`;
}

let stopActive;
function mount(lab, index) {
  const { id, name, controls, unit } = lab;
  const root = document.getElementById("lab-" + id);
  if (!root) return;
  const next = labs[index + 1];
  root.className = "sampling-lab";
  root.setAttribute("role", "region");
  root.setAttribute("aria-labelledby", "sl-title-" + id);
  root.innerHTML = `
    <div class="sl-head">
      <span class="sl-num">0${index + 1}</span>
      <h3 id="sl-title-${id}">${name}</h3>
      <button type="button" class="sl-reset" data-action="reset" aria-label="Reset" title="Restore the original parameters and draws">↺ Reset</button>
    </div>
    <p class="sl-prompt">${lab.prompt}</p>
    <div class="sl-board">
      <div class="sl-plot">
        <canvas role="img" aria-label="${name} simulation" aria-describedby="sl-summary-${id}" class="${
          controls[0] === rho ? "sl-chain" : "sl-density"
        }"></canvas>
        <div class="sl-legend">${lab.legend
          .map((item) => `<span>${item}</span>`)
          .join("")}</div>
      </div>
      <div class="sl-metrics"></div>
    </div>
    <div class="sl-controls">${controls
      .map((c) => control(c, id))
      .join("")}</div>
    <div class="sl-actions">
      <button type="button" class="sl-run" data-action="run" aria-label="Play">Play</button>
      <button type="button" data-action="step">Step</button>
      <button type="button" data-action="batch">+100</button>
      <button type="button" data-action="clear" title="Start at zero with fresh random numbers and keep these settings">New run</button>
      <span class="sl-count"></span>
    </div>
    <p class="sl-note"></p>
    <div class="sl-sr" id="sl-summary-${id}" role="status" aria-atomic="true"></div>
    <div class="sl-links"><a href="#sampling-experiments">↑ All demos</a>${
      next ? `<a href="#lab-${next.id}">${next.name} →</a>` : ""
    }</div>`;
  const get = (selector) => root.querySelector(selector);
  const canvas = get("canvas");
  const run = get(".sl-run");
  const status = get(".sl-sr");
  const fields = [...root.querySelectorAll("input, select")];
  const stats = get(".sl-metrics");
  let seed, count, p, result, timer;
  const edits = new Map();
  function paint() {
    plot(canvas, id, p, result);
  }
  function report() {
    status.textContent = [
      get(".sl-count").textContent,
      ...Array.from(stats.children, (item) =>
        item.innerText.replace(/\s+/g, " "),
      ),
      get(".sl-note").textContent,
    ].join(". ");
  }
  function render() {
    result = simulate(id, p, count, seed, edits);
    const { metrics, note } = describe(id, p, result);
    if (!stats.childElementCount) {
      stats.innerHTML = metrics
        .map(([label]) => `<div><span>${label}</span><strong></strong></div>`)
        .join("");
    }
    metrics.forEach(
      ([, value], i) =>
        (stats.children[i].lastElementChild.textContent = value),
    );
    if (id === "inverse") fields[0].value = result.last?.u ?? 0.5;
    for (const field of fields) {
      if (field.type !== "range") continue;
      const decimals = (field.step.split(".")[1] || "").length;
      const value = field.name === "u" ? result.last?.u : field.valueAsNumber;
      field.previousElementSibling.value = fixed(value, decimals);
      field.style.setProperty(
        "--sl-fill",
        (100 * (field.valueAsNumber - Number(field.min))) /
          (Number(field.max) - Number(field.min)) +
          "%",
      );
    }
    const full = count >= MAX_DRAWS;
    get('[data-action="batch"]').textContent =
      "+" + Math.min(100, MAX_DRAWS - count || 100);
    get(".sl-count").textContent = `${count.toLocaleString("en-US")} ${unit}${
      count === 1 ? "" : "s"
    }`;
    get(".sl-note").textContent = full
      ? "Run complete. Choose New run for fresh draws or adjust the parameters to compare."
      : note;
    for (const key of ["run", "step", "batch"])
      get(`[data-action="${key}"]`).disabled = full;
    if (full) pause();
    paint();
    if (!timer) report();
  }
  function pause() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
    run.textContent = "Play";
    run.setAttribute("aria-label", "Play");
    run.classList.remove("sl-playing");
    stopActive = null;
    report();
  }
  function advance(n) {
    count = Math.min(MAX_DRAWS, count + n);
    render();
  }
  function reset() {
    count = lab.count;
    seed = initialSeed;
    edits.clear();
    p = {};
    fields.forEach((field, i) => {
      if (field.name === "rotated") {
        field.selectedIndex = 0;
        p.rotated = false;
      } else {
        field.value = controls[i][5];
        if (field.name !== "u") p[field.name] = field.valueAsNumber;
      }
    });
    render();
  }
  root.addEventListener("input", (e) => {
    const field = e.target;
    if (!fields.includes(field)) return;
    pause();
    if (field.name === "u") {
      count = Math.max(1, count);
      edits.set(count - 1, field.valueAsNumber);
    } else
      p[field.name] =
        field.name === "rotated"
          ? field.value === "rotated"
          : field.valueAsNumber;
    render();
  });
  root.addEventListener("click", (e) => {
    const action = e.target.closest("button")?.dataset.action;
    if (!action) return;
    if (action === "run" && !timer) {
      stopActive?.();
      stopActive = pause;
      run.textContent = "Pause";
      run.setAttribute("aria-label", "Pause");
      run.classList.add("sl-playing");
      timer = setInterval(() => advance(1), 125);
      advance(1);
      return;
    }
    pause();
    if (action === "reset") reset();
    if (action === "step") advance(1);
    if (action === "batch") advance(100);
    if (action === "clear") {
      seed = (seed + 1) >>> 0;
      count = 0;
      edits.clear();
      render();
    }
  });
  reset();
  new ResizeObserver(paint).observe(canvas);
  new MutationObserver(paint).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) pause();
  }).observe(root);
}

const guide = document.getElementById("sampling-experiments");
if (guide) {
  guide.innerHTML = `<nav aria-label="Sampling experiments">
    <strong>Try the six methods</strong>
    <p>These demos use fresh simulations. Each starts with a short run. Change a parameter to replay the same random draws. Choose <b>New run</b> to start from zero with fresh draws, then use <b>Step</b> or <b>Play</b>.</p>
    <div>${labs
      .map(
        (lab, i) =>
          `<a href="#lab-${lab.id}"><span>0${i + 1}</span>${lab.name}</a>`,
      )
      .join("")}</div>
  </nav>`;
  labs.forEach(mount);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopActive?.();
  });
  if (labs.some((lab) => location.hash === "#lab-" + lab.id))
    document.getElementById(location.hash.slice(1)).scrollIntoView();
}
