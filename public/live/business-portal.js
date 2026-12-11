(() => {
  const hero = document.querySelector(".portal-hero");
  const eyes = hero?.querySelector(".portal-eyes");
  if (!eyes) return;

  const canTrackPointer = matchMedia("(min-width: 721px) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  const track = (distance, range) => Math.round(Math.max(-1, Math.min(1, distance / range)) * 10) + "px";
  hero.addEventListener("pointermove", event => {
    if (!canTrackPointer.matches || event.pointerType !== "mouse") return;
    const rect = eyes.getBoundingClientRect();
    const offsetX = event.clientX - (rect.left + rect.width / 2);
    const offsetY = event.clientY - (rect.top + rect.height / 2);
    hero.style.setProperty("--portal-x", track(offsetX, 320));
    hero.style.setProperty("--portal-y", track(offsetY, 130));
  }, { passive: true });
  hero.addEventListener("pointerleave", () => {
    hero.style.removeProperty("--portal-x");
    hero.style.removeProperty("--portal-y");
  });
})();
