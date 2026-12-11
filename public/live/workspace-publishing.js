(() => {
  "use strict";
  const channelName = platform => platform === "instagram" ? "Instagram" : "Facebook";
  const oauthMessages = {
    connected: "Meta connected.",
    cancelled: "Meta sign-in was cancelled.",
    "no-destinations": "Meta returned no Pages for this Facebook account. In Meta Business Settings, check that your account is assigned to the Page, then reconnect.",
    "portfolio-permission": "Meta didn't return any Pages. If your Page belongs to a Business Portfolio, allow Business Manager access when reconnecting.",
    "page-permissions": "Meta didn't grant the permissions to list and read your Pages. Reconnect and approve those permissions.",
    "page-access": "Meta listed your Pages without usable Page access. Check your Page access in Meta Business Settings, then reconnect.",
    failed: "Meta sign-in could not be completed. Try connecting again.",
  };
  let active;

  function mount(main, auth, identity) {
    if (active?.identity === identity && main.contains(active.root)) {
      active.auth = auth;
      return;
    }
    const root = document.createElement("div");
    const view = { root, identity, auth };
    active = view;
    root.className = "wp-publishing";
    root.innerHTML = `
      <div class="pw-heading-row">
        <h2>Your connected profiles</h2>
        <button type="button" class="pw-button secondary" data-pub="refresh" hidden>Refresh profiles</button>
      </div>
      <section class="pw-empty" aria-labelledby="pub-connect-heading">
        <h2 id="pub-connect-heading">Meta Business Suite</h2>
        <p data-pub="connection" id="pub-connection-status" role="status">Checking your connection…</p>
        <div class="pw-actions">
          <button type="button" class="pw-button" data-pub="connect" aria-describedby="pub-connection-status" disabled>Connect Meta Business Suite</button>
          <button type="button" class="pw-button secondary" data-pub="disconnect" hidden>Disconnect</button>
        </div>
        <ul class="wp-publishing-profiles" data-pub="profiles" aria-label="Connected business profiles" hidden></ul>
      </section>
      <p data-pub="status" class="wp-publishing-status" role="status"></p>
      <section class="wp-dashboard" data-pub="dashboard" hidden aria-label="Publishing dashboard"></section>
      <section class="pw-empty" data-pub="composer" hidden aria-labelledby="pub-composer-heading">
        <h2 id="pub-composer-heading">Create a post</h2>
        <form data-pub="form" class="wp-publishing-form">
          <label>Publish to<select name="destination" required></select></label>
          <label>Post text<textarea name="message" rows="5" maxlength="10000"></textarea></label>
          <label data-pub="link">Link to share <small>(optional)</small><input type="url" name="link" maxlength="2048" placeholder="https://example.com/page"></label>
          <label>Public photo URL <small data-pub="photo-help">(optional)</small><input type="url" name="imageUrl" maxlength="2048" placeholder="https://example.com/photo.jpg"></label>
          <label data-pub="schedule-field" hidden>Schedule for later <small>(optional, local time)</small>
            <input type="datetime-local" name="publishAt">
          </label>
          <button type="submit" class="pw-button">Review post</button>
        </form>
      </section>
      <section class="pw-recent" data-pub="history" hidden aria-labelledby="pub-history-heading">
        <h2 id="pub-history-heading">Recent publishing activity</h2>
        <ul class="wp-publishing-history" data-pub="history-list"></ul>
      </section>
      <dialog class="wp-publishing-dialog" aria-labelledby="pub-review-title" data-pub="review">
        <h2 id="pub-review-title" data-pub="review-title"></h2>
        <p data-pub="review-details"></p>
        <p data-pub="review-message" class="wp-publishing-preview"></p>
        <ul data-pub="review-media" class="wp-publishing-media"></ul>
        <div class="pw-actions">
          <button type="button" class="pw-button secondary" data-pub="cancel">Cancel</button>
          <button type="button" class="pw-button" data-pub="confirm">Publish now</button>
        </div>
      </dialog>`;
    main.replaceChildren(root);

    const get = key => root.querySelector('[data-pub="' + key + '"]');
    const message = text => { get("status").textContent = text; };
    const isCurrent = () => active === view && root.isConnected;
    const form = get("form");
    const fields = form.elements;
    const review = get("review");
    let channels = [];
    let busy = false;
    let connectAllowed = false;
    let pending;
    let lastAttempt;

    const dashboard = window.adsnoopPublishingDashboard.mount(get("dashboard"), request, get("composer"));

    async function request(method = "GET", data, query) {
      const token = await view.auth.token();
      if (!token || !isCurrent()) throw Error("Sign in again to open Meta publishing.");
      const response = await fetch("/api/publishing" + (query ? "?" + query : ""), {
        method, headers: { Authorization: "Bearer " + token, ...(data && { "Content-Type": "application/json" }) },
        body: data && JSON.stringify(data), cache: "no-store", signal: AbortSignal.timeout(50000),
      });
      const result = await response.json();
      if (!response.ok) {
        const error = Error(result.error || "Meta publishing is temporarily unavailable.");
        error.status = response.status;
        throw error;
      }
      return result;
    }

    function selected() {
      return channels.find(item => fields.destination.value === item.platform + ":" + item.id);
    }

    function adjustForm() {
      const instagram = selected()?.platform === "instagram";
      get("link").hidden = instagram;
      fields.link.disabled = instagram;
      fields.message.maxLength = instagram ? 2200 : 10000;
      fields.imageUrl.required = instagram;
      get("photo-help").textContent = instagram ? "(JPEG required)" : "(optional)";
    }

    function renderHistory(items) {
      get("history").hidden = !items.length;
      const statuses = { published: "Published", failed: "Failed", pending: "Unconfirmed", unknown: "Unconfirmed" };
      get("history-list").replaceChildren(...items.map(item => {
        const row = document.createElement("li");
        const title = document.createElement("strong");
        title.textContent = `${channelName(item.platform)} · ${item.destination_name} · ${statuses[item.status] || "Unconfirmed"}`;
        const text = document.createElement("p");
        text.textContent = item.message || "Post without a caption";
        const date = document.createElement("small");
        date.textContent = new Date(item.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
        if (item.remote_id) date.textContent += " · Meta ID " + item.remote_id;
        row.append(title, text, date);
        return row;
      }));
    }

    async function load() {
      if (busy) return;
      busy = true;
      connectAllowed = false;
      get("refresh").disabled = get("connect").disabled = get("disconnect").disabled = true;
      form.querySelector("button").disabled = true;
      try {
        const result = await request();
        if (!isCurrent()) return;
        const chosen = fields.destination.value;
        channels = result.channels;
        fields.destination.replaceChildren(...channels.filter(channel => channel.canPublish).map(channel => {
          const option = new Option(channelName(channel.platform) + " · " + channel.name, channel.platform + ":" + channel.id);
          option.selected = option.value === chosen;
          return option;
        }));
        adjustForm();
        const profiles = get("profiles");
        profiles.hidden = !channels.length;
        profiles.replaceChildren(...channels.map(channel => {
          const profile = document.createElement("li");
          const platform = document.createElement("small");
          platform.textContent = channelName(channel.platform) + (channel.canPublish ? "" : " · Insights only");
          const name = document.createElement("strong");
          name.textContent = channel.name;
          profile.append(platform, name);
          return profile;
        }));
        get("connection").textContent = result.expired ? "Your connection expired. Reconnect Meta to restore access."
          : result.connected ? (channels.length ? "Connected to your AdSnoop account."
            : oauthMessages[result.issue] || "Meta returned no eligible profiles.") : "Continue to Meta to sign in and select the business profiles you want to connect.";
        connectAllowed = true;
        get("refresh").hidden = !result.connected;
        get("refresh").textContent = "Refresh profiles";
        get("connect").textContent = result.connected || result.expired ? "Reconnect Meta Business Suite" : "Connect Meta Business Suite";
        get("disconnect").hidden = !result.connected && !result.expired;
        get("schedule-field").hidden = result.scheduling !== true;
        fields.publishAt.disabled = result.scheduling !== true;
        dashboard.profiles(channels);
        renderHistory(result.history);
      } catch (error) {
        if (!isCurrent()) return;
        get("connection").textContent = error.status === 503
          ? "Meta Business Login needs to be configured before you can connect."
          : error.message;
        connectAllowed = error.status !== 401 && error.status !== 503;
        get("refresh").hidden = error.status === 503;
        get("refresh").textContent = "Try again";
        dashboard.profiles([]);
        get("disconnect").hidden = get("profiles").hidden = true;
      } finally {
        busy = false;
        get("refresh").disabled = get("disconnect").disabled = false;
        get("connect").disabled = !connectAllowed;
        form.querySelector("button").disabled = false;
      }
    }

    const url = new URL(location.href);
    const callbackResult = url.searchParams.get("meta");
    const outcome = oauthMessages[callbackResult];
    if (outcome || callbackResult === "verify-account") {
      if (outcome) message(outcome);
      url.searchParams.delete("meta");
      history.replaceState(null, "", url);
    }
    get("refresh").onclick = () => { dashboard.profiles(channels, true); void load(); };
    get("connect").onclick = async () => {
      if (busy || !connectAllowed) return;
      busy = true;
      try {
        const result = await request("POST", { action: "connect" });
        if (isCurrent()) location.assign(result.url);
      } catch (error) {
        if (isCurrent()) message(error.message);
      } finally {
        busy = false;
      }
    };
    get("disconnect").onclick = async () => {
      if (busy || !window.confirm("Disconnect Meta from this workspace? Previously published posts will stay on Meta.")) return;
      busy = true;
      try {
        await request("DELETE");
        if (isCurrent()) {
          form.reset();
          message("Meta disconnected.");
        }
      } catch (error) {
        if (isCurrent()) message(error.message);
      } finally {
        busy = false;
        if (isCurrent()) void load();
      }
    };

    fields.destination.addEventListener("change", adjustForm);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (busy) return;
      const channel = selected();
      if (!channel) return;
      const messageText = fields.message.value.trim();
      const link = fields.link.disabled ? "" : fields.link.value.trim();
      const imageUrl = fields.imageUrl.value.trim();
      if (!messageText && !link && !imageUrl) { message("Add text, a link or a photo."); return; }
      if (link && imageUrl) { message("Use one attachment type per post."); return; }
      if (messageText.length > fields.message.maxLength) { message("Shorten your caption before publishing."); return; }
      const time = fields.publishAt.disabled || !fields.publishAt.value ? null : new Date(fields.publishAt.value);
      if (time && (!Number.isFinite(time.getTime()) || time.getTime() < Date.now() + 2 * 60_000)) {
        message("Choose a time at least two minutes ahead."); return;
      }
      const post = { platform: channel.platform, destination: channel.id, message: messageText, link, imageUrl,
        ...(time && { publishAt: time.toISOString() }) };
      const fingerprint = JSON.stringify(post);
      const requestId = lastAttempt?.fingerprint === fingerprint ? lastAttempt.requestId : crypto.randomUUID();
      pending = { action: time ? "schedule" : "publish", confirmed: true, requestId, ...post };
      get("confirm").textContent = lastAttempt?.requestId === requestId ? "Retry same request" : time ? "Schedule post" : "Publish now";
      get("review-title").textContent = `${time ? "Schedule on" : "Publish to"} ${channelName(channel.platform)}?`;
      get("review-details").textContent = time
        ? `This post is scheduled for ${channel.name} at ${time.toLocaleString("en-GB")}.`
        : `This post will go live on ${channel.name}.`;
      get("review-message").textContent = messageText;
      get("review-message").hidden = !messageText;
      get("review-media").replaceChildren(...[link, imageUrl].filter(Boolean).map(value => {
        const item = document.createElement("li");
        item.textContent = value;
        return item;
      }));
      review.showModal();
    });
    get("cancel").onclick = () => review.close();
    get("confirm").onclick = async () => {
      if (busy || !pending) return;
      busy = true;
      review.close();
      message(pending.action === "schedule" ? "Scheduling…" : "Publishing…");
      form.querySelector("button").disabled = true;
      try {
        const { action, confirmed, requestId, ...post } = pending;
        lastAttempt = { requestId, fingerprint: JSON.stringify(post) };
        const result = await request("POST", pending);
        lastAttempt = null;
        if (isCurrent()) {
          fields.message.value = fields.link.value = fields.imageUrl.value = fields.publishAt.value = "";
          message(result.publishAt ? "Post scheduled." : "Published to Meta. Post ID " + result.id + ".");
          if (result.publishAt) dashboard.showCalendar(result.publishAt);
        }
      } catch (error) {
        if (error.status >= 400 && error.status < 500 && error.status !== 409) lastAttempt = null;
        if (isCurrent()) message(error.name === "TimeoutError" || error instanceof TypeError
          ? "Publishing could not be confirmed. Check Meta before trying again." : error.message);
      } finally {
        pending = null;
        busy = false;
        if (isCurrent()) void load();
      }
    };
    async function initialise() {
      if (callbackResult === "verify-account") {
        message("Verifying your AdSnoop account…");
        try {
          await request("POST", { action: "finish-connect" });
          if (isCurrent()) message("Meta connected.");
        } catch (error) {
          if (isCurrent()) message(error.message);
        }
      }
      if (isCurrent()) await load();
    }
    void initialise();
  }

  window.adsnoopPublishing = { mount };
})();
