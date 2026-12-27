(() => {
  const work = document.querySelector(".rs-featured");
  if (!work) return;

  // Keep the examples and their sources readable without JavaScript.
  work.querySelectorAll(".rs-expand").forEach((button) => {
    const panel = document.getElementById(button.getAttribute("aria-controls"));
    const setExpanded = (open) => {
      panel.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
    };
    setExpanded(location.hash === "#" + panel.id);
    button.hidden = false;
    button.addEventListener("click", () => {
      setExpanded(panel.hidden);
      if (!panel.hidden) panel.scrollIntoView({ block: "nearest" });
    });
  });

  const contributionLink = work.querySelector(".work-recommendations");
  contributionLink.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    work.querySelector('[aria-controls="pipeline"]').click();
  });

  const split = work.querySelector("#split");
  const pair = work.querySelector(".rs-pair");
  function compare() {
    const percent = Number(split.value);
    pair.style.setProperty("--cut", percent + "%");
    split.setAttribute(
      "aria-valuetext",
      percent + "% input, " + (100 - percent) + "% restoration",
    );
  }

  // The six thumbnail frames are the six experiments in Figure 5a.
  const images = work.querySelectorAll(".work-prompt");
  const prompts = work.querySelector("#prompts");
  const frame = work.querySelector("#pair-frame");
  const volcanoes = work.querySelector("#vol");
  const spaniel = work.querySelector("#dog");
  function switchPrompt() {
    const index = Number(prompts.value);
    const percent = Math.round((100 * index) / (images.length - 1));
    volcanoes.textContent = 100 - percent + "% volcanoes";
    spaniel.textContent = percent + "% spaniel";
    const label = volcanoes.textContent + ", " + spaniel.textContent;
    prompts.setAttribute("aria-valuetext", label);
    frame.alt = "Two generated images with " + label;
    frame.src = images[index].getAttribute("href");
  }

  split.addEventListener("input", compare);
  prompts.addEventListener("input", switchPrompt);
  compare();
  switchPrompt();
  work
    .querySelectorAll('input[type="range"], .rs-instruction')
    .forEach((element) => {
      element.hidden = false;
    });
})();
