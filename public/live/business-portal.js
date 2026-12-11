(() => {
  const hero = document.querySelector(".portal-hero");
  if (!hero || !matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
  hero.addEventListener("pointermove", event => {
    const rect = hero.getBoundingClientRect();
    hero.style.setProperty("--portal-x", ((event.clientX - rect.left) / rect.width - .5) * 46 + "px");
    hero.style.setProperty("--portal-y", ((event.clientY - rect.top) / rect.height - .5) * 34 + "px");
  }, { passive: true });
  hero.addEventListener("pointerleave", () => {
    hero.style.removeProperty("--portal-x");
    hero.style.removeProperty("--portal-y");
  });
})();
