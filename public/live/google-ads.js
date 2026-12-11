(() => {
  if (location.pathname.replace(/\/$/, "") !== "/google-ads") return;

  const byId = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const form = byId("ga-form");
  const query = byId("ga-query");
  const brand = params.get("brand") || "";

  function website(value) {
    const trimmed = value.trim();
    if (!/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#]|$)/i.test(trimmed)) return "";
    try {
      return new URL(/^https?:/i.test(trimmed) ? trimmed : "https://" + trimmed).hostname;
    } catch {
      return "";
    }
  }

  query.value = website(params.get("q") || "");
  document.querySelector(".skip").href = "#google-ads-workspace";
  if (/^(?:[a-z0-9-]{1,80}-)?\d{1,30}$/.test(brand)) {
    byId("ga-meta-tab").href = `/paid-media/${brand}/meta/ads`;
    byId("ga-organic-tab").href = `/organic-social/${brand}/instagram`;
    byId("ga-brand-tabs").querySelector('[aria-current="page"]').href = location.pathname + location.search;
    byId("ga-brand-tabs").hidden = false;
  }

  query.addEventListener("input", () => query.setCustomValidity(""));
  form.addEventListener("submit", event => {
    const domain = website(query.value);
    if (!domain) {
      event.preventDefault();
      query.setCustomValidity("Enter a website like example.co.uk.");
      query.reportValidity();
      return;
    }
    query.value = domain;
  });
})();
