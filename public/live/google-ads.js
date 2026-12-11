(() => {
  if (location.pathname.replace(/\/$/, "") !== "/google-ads") return;

  const byId = id => document.getElementById(id);
  const form = byId("ga-form");
  const query = byId("ga-query");
  const status = byId("ga-status");
  const signIn = byId("ga-signin");
  const search = byId("ga-search");
  const more = byId("ga-more");
  const results = byId("ga-results");
  const params = new URLSearchParams(location.search);
  const brand = params.get("brand") || "";
  const dateFormat = new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC"
  });
  const formatNames = { text: "Text ad", image: "Image ad", video: "Video ad" };
  let accountState = "";
  let token;
  let ready = false;
  let request;
  let lastSearch;
  let cursor;
  let ads = new Map();

  query.value = (params.get("q") || "").slice(0, 160);
  document.querySelector(".skip").href = "#google-ads-workspace";
  if (/^(?:[a-z0-9-]{1,80}-)?\d{1,30}$/.test(brand)) {
    byId("ga-meta-tab").href = `/paid-media/${brand}/meta/ads`;
    byId("ga-organic-tab").href = `/organic-social/${brand}/instagram`;
    byId("ga-brand-tabs").querySelector('[aria-current="page"]').href = location.pathname + location.search;
    byId("ga-brand-tabs").hidden = false;
  }

  function updateSourceLink() {
    const source = new URL("https://adstransparency.google.com/?region=GB");
    const value = query.value.trim();
    if (/^AR\d{1,30}$/.test(value)) source.pathname = "/advertiser/" + value;
    else if (/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#]|$)/i.test(value)) {
      source.searchParams.set("domain", new URL(/^https?:/i.test(value) ? value : "https://" + value).hostname);
    }
    byId("ga-official").href = source.href;
  }

  function element(tag, content, className) {
    const item = document.createElement(tag);
    if (content) item.textContent = content;
    if (className) item.className = className;
    return item;
  }

  function card(ad) {
    const article = element("article", "", "ga-card");
    const visual = element("div", "", "ga-preview");
    if (ad.preview) {
      const image = element("img");
      image.alt = `Ad preview from ${ad.advertiser}`;
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => { visual.textContent = "Preview unavailable"; }, { once: true });
      image.src = ad.preview;
      visual.append(image);
    } else {
      visual.textContent = "Preview unavailable";
    }

    const detail = element("div", "", "ga-card-body");
    detail.append(element("p", formatNames[ad.format] || "Format unavailable"), element("h2", ad.advertiser));
    if (ad.domain) detail.append(element("p", ad.domain));
    if (ad.firstShown) detail.append(element("p", "First shown " + dateFormat.format(new Date(ad.firstShown))));
    if (ad.lastShown) detail.append(element("p", "Last shown " + dateFormat.format(new Date(ad.lastShown))));
    const advertiser = element("button", "See ads from this advertiser", "ga-advertiser");
    advertiser.type = "button";
    advertiser.addEventListener("click", () => {
      query.value = ad.advertiserId;
      updateSourceLink();
      form.requestSubmit();
    });
    const link = element("a", "View original ad ↗", "ga-source");
    link.href = ad.sourceUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    detail.append(advertiser, link);
    article.append(visual, detail);
    return article;
  }

  async function fetchAds(params, signal) {
    const bearer = await token();
    const response = await fetch("/api/google-ads?" + params, {
      signal, cache: "no-store", headers: bearer ? { Authorization: "Bearer " + bearer } : {}
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Google Ads is temporarily unavailable.");
    return data;
  }

  function clearAds() {
    ads = new Map();
    cursor = null;
    results.replaceChildren();
    more.hidden = true;
  }

  async function load(append = false) {
    if (!ready || (append && !cursor)) return;
    request?.abort();
    const current = new AbortController();
    request = current;
    if (!append) {
      lastSearch = new URLSearchParams(new FormData(form));
      clearAds();
    }
    const filters = new URLSearchParams(lastSearch);
    if (append) filters.set("cursor", cursor);
    search.disabled = more.disabled = true;
    results.setAttribute("aria-busy", "true");
    status.textContent = append ? "Loading more ads…" : "Searching UK Google ads…";
    try {
      const data = await fetchAds(filters, current.signal);
      if (request !== current) return;
      for (const ad of data.ads) {
        const key = ad.advertiserId + ":" + ad.id;
        if (ads.has(key)) continue;
        ads.set(key, ad);
        results.append(card(ad));
      }
      cursor = data.nextCursor;
      more.hidden = !cursor;
      status.textContent = ads.size
        ? `${ads.size} ${ads.size === 1 ? "ad" : "ads"} loaded from the UK results.`
        : "No ads found for this UK search. Try a website address or clear the filters.";
    } catch (error) {
      if (request === current) status.textContent = error.message;
    } finally {
      if (request === current) {
        search.disabled = more.disabled = false;
        results.removeAttribute("aria-busy");
      }
    }
  }

  window.adsnoopGoogleAds = {
    async account(checking, enabled, userId, getToken) {
      const state = JSON.stringify([checking, enabled, userId]);
      if (state === accountState) return;
      accountState = state;
      request?.abort();
      const current = new AbortController();
      request = current;
      ready = false;
      search.disabled = true;
      signIn.hidden = checking || !enabled || !!userId;
      results.removeAttribute("aria-busy");
      clearAds();
      if (checking) return;
      if (!userId) {
        status.textContent = enabled ? "Sign in with a pilot account to search inside AdSnoop." : "Google Ads API access is awaiting pilot setup.";
        return;
      }
      token = getToken;
      status.textContent = "Checking Google Ads pilot access…";
      try {
        const data = await fetchAds("", current.signal);
        if (request !== current) return;
        ready = data.ready === true;
        search.disabled = !ready;
        status.textContent = "Search by brand name or domain. A domain can help narrow down similar names.";
      } catch (error) {
        if (request === current) status.textContent = error.message;
      }
    },
  };
  updateSourceLink();
  query.addEventListener("input", updateSourceLink);
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!search.disabled) void load();
  });
  more.addEventListener("click", () => { void load(true); });
})();
