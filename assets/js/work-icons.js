// Work icons have a complete static drawing even if scripts are disabled.
(() => {
  const icons = document.querySelectorAll(".work-icon");
  const toggle = document.getElementById("work-motion");
  if (!icons.length || !toggle) return;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const key = "research-motion";
  let preference;
  try {
    preference = localStorage.getItem(key);
  } catch (error) {
    // Keep the setting for this page when storage is unavailable.
  }

  const enabled = () => (preference ? preference === "play" : !reduced.matches);
  function update() {
    const playing = enabled();
    if (playing) document.documentElement.classList.add("work-ready");
    document.documentElement.classList.toggle("work-playing", playing);
    toggle.title = playing ? "Pause animations" : "Play animations";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.hidden = false;
  }

  toggle.addEventListener("click", () => {
    preference = enabled() ? "pause" : "play";
    try {
      localStorage.setItem(key, preference);
    } catch (error) {
      // The control still works in private browsing.
    }
    update();
  });
  reduced.addEventListener("change", () => {
    preference = null;
    try {
      localStorage.removeItem(key);
    } catch (error) {}
    update();
  });

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        target.classList.toggle("work-visible", isIntersecting);
      }
    });
    icons.forEach((icon) => observer.observe(icon));
  } else {
    icons.forEach((icon) => icon.classList.add("work-visible"));
  }
  update();
})();
