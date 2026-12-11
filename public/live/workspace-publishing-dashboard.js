(() => {
  "use strict";
  const dateText = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
  const monthText = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
  const numberText = new Intl.NumberFormat("en-GB");
  const metric = value => typeof value === "number" ? numberText.format(value) : "—";
  const date = value => value && Number.isFinite(new Date(value).getTime()) ? dateText.format(new Date(value)) : "";
  const channelName = item => (item.platform === "instagram" ? "Instagram" : "Facebook") + " · " + item.name;
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };

  function mount(root, request, compose) {
    root.innerHTML = `
      <nav class="wp-dashboard-nav" aria-label="Portal views">
        <button type="button" data-view="activity">Activity</button>
        <button type="button" data-view="calendar">Calendar</button>
        <button type="button" data-view="performance">Performance</button>
        <button type="button" data-view="compose">Create post</button>
      </nav>
      <div class="wp-dashboard-controls">
        <label data-dash="profiles">Profile <select aria-label="Filter by profile"></select></label>
        <div data-dash="months" hidden>
          <button type="button" data-month="-1" aria-label="Previous month">‹</button>
          <strong data-dash="month-name"></strong>
          <button type="button" data-month="1" aria-label="Next month">›</button>
        </div>
      </div>
      <section data-dash="content" aria-live="polite"></section>
      <button type="button" class="pw-button secondary" data-dash="more" hidden>Load older posts</button>`;
    const get = name => root.querySelector('[data-dash="' + name + '"]');
    const content = get("content");
    const select = get("profiles").querySelector("select");
    const more = get("more");
    let view = "activity";
    let channels = [];
    let requestNumber = 0;
    let cursor;
    const today = new Date();
    let month = new Date(today.getFullYear(), today.getMonth(), 1);

    function updateNav() {
      root.querySelectorAll("[data-view]").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.view === view));
      });
      get("profiles").hidden = view === "calendar" || view === "compose";
      get("months").hidden = view !== "calendar";
      get("month-name").textContent = monthText.format(month);
      content.hidden = view === "compose";
      compose.hidden = view !== "compose";
    }

    function postCard(post) {
      const card = element("article", "", "wp-activity-post");
      card.append(element("p", [post.format, date(post.date)].filter(Boolean).join(" · "), "pw-muted"));
      card.append(element("p", post.text || "Post without a caption", "wp-activity-copy"));
      const details = [post.reactions === null ? null : metric(post.reactions) + " reactions",
        post.comments === null ? null : metric(post.comments) + " comments",
        post.shares === null ? null : metric(post.shares) + " shares"].filter(Boolean).join(" · ");
      if (details) card.append(element("p", details, "pw-muted"));
      if (post.link) {
        const original = element("a", "View on Meta ↗");
        original.href = post.link;
        original.target = "_blank";
        original.rel = "noopener noreferrer";
        card.append(original);
      }
      return card;
    }

    function performanceTable() {
      const wrapper = element("div", "", "wp-performance-scroll");
      const table = element("table", "", "wp-performance-table");
      const row = table.createTHead().insertRow();
      for (const label of ["Post", "Views", "Reach", "Reactions", "Comments", "Shares"]) {
        const cell = element("th", label);
        cell.scope = "col";
        row.append(cell);
      }
      table.createTBody();
      wrapper.append(table);
      content.append(element("p", "Lifetime metrics per post as reported by Meta. Dashes indicate unavailable metrics.", "pw-muted"), wrapper);
      return table.tBodies[0];
    }

    function calendar(entries, number) {
      const list = element("section", "", "wp-calendar-details");
      const grid = element("div", "", "wp-calendar-grid");
      for (const name of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) grid.append(element("span", name));
      const year = month.getFullYear(), monthIndex = month.getMonth();
      const days = new Map();
      for (const entry of entries) {
        const time = new Date(entry.publish_at);
        if (time.getFullYear() !== year || time.getMonth() !== monthIndex) continue;
        const day = time.getDate();
        if (!days.has(day)) days.set(day, []);
        days.get(day).push(entry);
      }
      for (let i = 0; i < (month.getDay() + 6) % 7; i++) grid.append(element("span"));
      function dayDetails(day) {
        list.replaceChildren(element("h3", new Date(year, monthIndex, day).toLocaleDateString("en-GB", { dateStyle: "long" })));
        const items = days.get(day) || [];
        if (!items.length) list.append(element("p", "No posts in the calendar for this day."));
        for (const entry of items) {
          const card = element("article", "", "wp-activity-post");
          const status = { scheduled: "Scheduled", processing: "Publishing", published: "Published",
            cancelled: "Cancelled", failed: "Failed", unknown: "Unconfirmed", pending: "Unconfirmed" }[entry.status] || entry.status;
          card.append(element("strong", entry.destination_name + " · " + status),
            element("p", date(entry.publish_at), "pw-muted"),
            element("p", entry.message || "Post without a caption", "wp-activity-copy"));
          if (entry.error) card.append(element("p", entry.error));
          if (entry.status === "scheduled") {
            const button = element("button", "Cancel scheduled post", "pw-button secondary");
            button.type = "button";
            button.onclick = async () => {
              if (!window.confirm("Cancel this scheduled post?")) return;
              button.disabled = true;
              try {
                await request("POST", { action: "cancel-scheduled", requestId: entry.request_id });
                if (number === requestNumber) void load();
              } catch (error) {
                if (number === requestNumber) card.append(element("p", error.message));
                button.disabled = false;
              }
            };
            card.append(button);
          }
          list.append(card);
        }
      }
      for (let day = 1; day <= new Date(year, monthIndex + 1, 0).getDate(); day++) {
        const count = days.get(day)?.length || 0;
        const button = element("button", String(day));
        button.type = "button";
        button.setAttribute("aria-label", day + " " + monthText.format(month) + (count ? ", " + count + " posts" : ""));
        if (count) {
          button.classList.add("wp-calendar-has-posts");
          button.append(element("small", String(count)));
        }
        button.onclick = () => {
          for (const cell of grid.querySelectorAll("button")) cell.removeAttribute("aria-current");
          button.setAttribute("aria-current", "date");
          dayDetails(day);
        };
        grid.append(button);
      }
      content.append(element("p", "Posts scheduled or published from AdSnoop. Times use this device’s timezone.", "pw-muted"), grid, list);
      if (days.size) grid.querySelector(".wp-calendar-has-posts").click();
      else list.append(element("p", "No posts planned or published from AdSnoop this month."));
    }

    async function load(append = false) {
      const number = ++requestNumber;
      if (!append) {
        cursor = null;
        content.replaceChildren();
      }
      more.hidden = true;
      updateNav();
      if (view === "compose") return;
      const params = new URLSearchParams({ view });
      const profile = channels.find(item => select.value === item.platform + ":" + item.id);
      if (view === "calendar") {
        params.set("month", month.getFullYear() + "-" + String(month.getMonth() + 1).padStart(2, "0"));
      } else {
        if (!profile) return;
        params.set("platform", profile.platform);
        params.set("destination", profile.id);
        if (cursor) params.set("after", cursor);
      }
      const loading = element("p", "Loading " + view + "…");
      content.append(loading);
      try {
        const result = await request("GET", undefined, params);
        if (number !== requestNumber) return;
        if (view === "calendar") { calendar(result.entries, number); return; }
        if (!(result.rows || []).length && !append) {
          content.append(element("p", "Meta returned no posts for this profile."));
        } else if (view === "performance") {
          const body = content.querySelector("tbody") || performanceTable();
          for (const post of result.rows) {
            const row = body.insertRow();
            const first = row.insertCell();
            if (post.text) first.append(element("p", post.text.slice(0, 160)));
            first.append(element("small", date(post.date)));
            for (const value of [post.views, post.reach, post.reactions, post.comments, post.shares]) row.insertCell().textContent = metric(value);
          }
        } else {
          content.append(...result.rows.map(postCard));
        }
        cursor = result.next;
        more.hidden = !cursor;
      } catch (error) {
        if (number === requestNumber) content.append(element("p", error.message));
        more.hidden = !cursor;
      } finally {
        loading.remove();
      }
    }

    root.querySelectorAll("[data-view]").forEach(button => button.onclick = () => {
      view = button.dataset.view;
      void load();
    });
    root.querySelectorAll("[data-month]").forEach(button => button.onclick = () => {
      month = new Date(month.getFullYear(), month.getMonth() + Number(button.dataset.month), 1);
      void load();
    });
    select.onchange = () => { void load(); };
    more.onclick = () => { if (cursor) void load(true); };

    return {
      profiles(next, force = false) {
        const changed = JSON.stringify(channels) !== JSON.stringify(next);
        channels = next;
        const publishable = channels.some(item => item.canPublish);
        root.querySelector('[data-view="compose"]').hidden = !publishable;
        if (!publishable && view === "compose") view = "activity";
        root.hidden = !next.length;
        if (!next.length) { requestNumber++; compose.hidden = true; return; }
        if (changed) {
          const previous = select.value;
          select.replaceChildren(...channels.map(item => new Option(channelName(item), item.platform + ":" + item.id)));
          if ([...select.options].some(option => option.value === previous)) select.value = previous;
        }
        if (changed || force) void load();
      },
      showCalendar(publishAt) {
        const scheduled = new Date(publishAt);
        if (Number.isFinite(scheduled.getTime())) month = new Date(scheduled.getFullYear(), scheduled.getMonth(), 1);
        view = "calendar";
        void load();
      },
    };
  }

  window.adsnoopPublishingDashboard = { mount };
})();
