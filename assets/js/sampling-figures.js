// Enhance the printed snapshots without changing the independent lab runs.
const comparison = document.getElementById("chain-comparison");
if (comparison) {
  const slider = comparison.querySelector("input");
  const count = comparison.querySelector("output");
  const chains = Array.from(
    comparison.querySelectorAll(".sf-chain"),
    (panel) => {
      const trace = panel.querySelector(".sf-trace");
      return {
        trace,
        name: panel.querySelector(".sf-heading").textContent,
        position: panel.querySelector(".sf-position"),
        points: trace.getAttribute("points").trim().split(/\s+/),
        states: panel.querySelectorAll(".sf-states circle"),
        end: panel.querySelector(".sf-end"),
        tip: panel.querySelector(".sf-tip"),
      };
    },
  );

  function replay() {
    const n = slider.valueAsNumber;
    count.value = n + " / " + slider.max;
    const summary = ["Proposal " + n + " of " + slider.max];
    for (const { name, position, trace, points, states, end, tip } of chains) {
      const value = states[n - 1].dataset.position;
      position.textContent = value.replace("-", "−");
      summary.push(name + " at " + value + " along the ridge");
      states.forEach((dot, index) => {
        dot.style.display = index < n ? "" : "none";
      });
      end.setAttribute("cx", states[n - 1].getAttribute("cx"));
      end.setAttribute("cy", states[n - 1].getAttribute("cy"));
      // The trace alone also includes the initial state at proposal zero.
      trace.setAttribute("points", points.slice(0, n + 1).join(" "));
      const [x, y] = points[n].split(",");
      tip.setAttribute("cx", x);
      tip.setAttribute("cy", y);
    }
    slider.setAttribute("aria-valuetext", summary.join(", "));
  }
  slider.addEventListener("input", replay);
  replay();
  slider.parentElement.hidden = false;
}

const energy = document.getElementById("energy-exchange");
if (energy) {
  const slider = energy.querySelector("input");
  const readout = energy.querySelector("output");
  // Exact solution of x' = r, r' = -x from (-2, 0). The plotted potential
  // U(x) = x²/2 has screen coordinates (190 + 76x, 191 - 33x²).
  function updateEnergy() {
    const t = (Math.PI * slider.valueAsNumber) / 180;
    const x = -2 * Math.cos(t);
    const u = (x * x) / 2;
    const k = 2 - u;
    const sx = 190 + 76 * x;
    const sy = 191 - 66 * u;
    energy
      .querySelector("#sf-puck")
      .setAttribute("transform", "translate(" + sx + " " + sy + ")");
    // The tangent intersection gives the exact quadratic subarc.
    const mx = (38 + sx) / 2;
    const my = 59 + ((mx - 38) * 132) / 76;
    energy
      .querySelector("#sf-trail")
      .setAttribute("d", "M38 59Q" + mx + " " + my + " " + sx + " " + sy);
    energy.querySelector("#sf-u").textContent = u.toFixed(2);
    energy.querySelector("#sf-k").textContent = k.toFixed(2);
    energy.querySelector("#sf-potential").style.width = u * 50 + "%";
    energy.querySelector("#sf-kinetic").style.width = k * 50 + "%";
    readout.value = "t = " + t.toFixed(2);
    slider.setAttribute(
      "aria-valuetext",
      "Time " +
        t.toFixed(2) +
        ", position " +
        (Math.abs(x) < 1e-10 ? 0 : x).toFixed(2) +
        ", potential energy " +
        u.toFixed(2) +
        ", kinetic energy " +
        k.toFixed(2),
    );
  }
  slider.addEventListener("input", updateEnergy);
  updateEnergy();
  slider.parentElement.hidden = false;
}
