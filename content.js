(function () {
  const api = window.UwGithubCapture;
  if (!api) return;

  const HOST_ID = "uw-github-grab-root";
  let capture = emptyCapture();
  let collapsed = false;
  let savedSignature = "";
  const memory = new Map();

  const host = document.createElement("div");
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = [
    "<style>",
    ":host { all: initial; }",
    ".wrap { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; font-family: Inter, Segoe UI, Helvetica, Arial, sans-serif; color: #1f2328; }",
    ".card, .pill { background: #fff; border: 1px solid #d8dee4; border-radius: 12px; box-shadow: 0 8px 28px rgba(16, 24, 40, .16); }",
    ".card { width: 300px; padding: 12px 12px 10px; }",
    ".head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }",
    ".mark { width: 22px; height: 22px; border-radius: 6px; background: #108a00; color: #fff; font-size: 11px; font-weight: 700; display: grid; place-items: center; }",
    ".title { font-size: 13px; font-weight: 700; line-height: 1.2; }",
    ".who { font-size: 12px; color: #57606a; }",
    ".spacer { flex: 1; }",
    "button.icon { border: 0; background: transparent; color: #57606a; cursor: pointer; font-size: 16px; line-height: 1; padding: 2px 4px; }",
    ".row { margin-top: 8px; }",
    ".label { font-size: 11px; font-weight: 600; color: #57606a; text-transform: uppercase; letter-spacing: .03em; }",
    ".value { margin-top: 2px; font-size: 14px; font-weight: 650; word-break: break-word; }",
    ".url { font-size: 13px; font-weight: 500; color: #0969da; text-decoration: none; word-break: break-all; }",
    ".url:hover { text-decoration: underline; }",
    ".login { margin-top: 2px; font-size: 12px; color: #57606a; }",
    ".actions { display: flex; gap: 6px; margin-top: 10px; }",
    ".actions button, .pill { cursor: pointer; }",
    ".actions button { border: 1px solid #d0d7de; background: #f6f8fa; border-radius: 8px; padding: 5px 8px; font: inherit; font-size: 12px; font-weight: 600; color: #1f2328; }",
    ".actions button:hover { background: #eef1f4; }",
    ".wait { margin-top: 4px; font-size: 12px; line-height: 1.4; color: #57606a; }",
    ".pill { display: flex; align-items: center; gap: 6px; padding: 8px 10px; font-size: 12px; font-weight: 700; }",
    "</style>",
    "<div class='wrap'></div>"
  ].join("");

  const wrap = shadow.querySelector(".wrap");

  function emptyCapture() {
    return {
      pageUrl: pageUrl(),
      personName: "",
      githubName: "",
      githubLogin: "",
      githubUrl: "",
      sources: {},
      updatedAt: 0
    };
  }

  function pageUrl() {
    const url = new URL(location.href);
    url.hash = "";
    url.search = "";
    return url.origin + url.pathname.replace(/\/$/, "");
  }

  function isProfilePath(url) {
    try {
      return /\/freelancers\/[^/]+/i.test(new URL(url).pathname);
    } catch (e) {
      return false;
    }
  }

  function readPersonName() {
    const headings = document.querySelectorAll("h1");
    for (let i = 0; i < headings.length; i++) {
      if (headings[i].closest && headings[i].closest("#" + HOST_ID)) continue;
      const text = (headings[i].textContent || "").replace(/\s+/g, " ").trim();
      if (text && text.length <= 80 && !/upwork/i.test(text)) return text;
    }
    return "";
  }

  function signature(item) {
    return [item.pageUrl, item.personName, item.githubName, item.githubLogin, item.githubUrl].join("|");
  }

  function applyFindings(items) {
    if (!items || !items.length) return;
    let changed = false;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item) continue;
      const before = signature(capture);
      capture = api.mergeCapture(capture, item);
      capture.pageUrl = pageUrl();
      if (!capture.personName) capture.personName = readPersonName();
      if (signature(capture) !== before) {
        capture.updatedAt = Date.now();
        changed = true;
      }
    }
    if (!changed) return;
    memory.set(capture.pageUrl, capture);
    schedulePublish();
  }

  let publishScheduled = false;
  function schedulePublish() {
    if (publishScheduled) return;
    publishScheduled = true;
    queueMicrotask(function () {
      publishScheduled = false;
      render();
      persist();
    });
  }

  function persist() {
    const hasData = !!(capture.githubName || capture.githubUrl);
    const sign = signature(capture);
    const title = hasData
      ? "GitHub: " + (capture.githubName || capture.githubLogin || capture.githubUrl)
      : "Upwork GitHub Capture";
    chrome.runtime.sendMessage({
      type: "badge",
      text: hasData ? "GH" : "",
      title: title
    }).catch(function () {});
    if (!hasData || sign === savedSignature) return;
    savedSignature = sign;
    chrome.storage.local.get({ history: [] }, function (stored) {
      const history = Array.isArray(stored.history) ? stored.history : [];
      const entry = {
        pageUrl: capture.pageUrl,
        personName: capture.personName,
        githubName: capture.githubName,
        githubLogin: capture.githubLogin,
        githubUrl: capture.githubUrl,
        sources: capture.sources,
        updatedAt: capture.updatedAt
      };
      const next = [entry].concat(history.filter(function (item) {
        return item.pageUrl !== entry.pageUrl;
      })).slice(0, 25);
      chrome.storage.local.set({ history: next });
    });
  }

  function restore(url) {
    const cached = memory.get(url);
    if (cached) {
      capture = Object.assign(emptyCapture(), cached, { pageUrl: url });
      savedSignature = signature(capture);
      render();
      return;
    }
    capture = emptyCapture();
    savedSignature = "";
    chrome.storage.local.get({ history: [] }, function (stored) {
      if (pageUrl() !== url) return;
      const history = Array.isArray(stored.history) ? stored.history : [];
      const saved = history.find(function (item) { return item.pageUrl === url; });
      if (!saved) {
        render();
        updateBadge();
        return;
      }
      if (saved.sources && saved.sources.githubUrl === "guess") {
        saved = Object.assign({}, saved, { githubUrl: "", githubLogin: "" });
      }
      capture = api.mergeCapture(capture, {
        githubName: saved.githubName,
        githubLogin: saved.githubLogin,
        githubUrl: saved.githubUrl,
        source: "json"
      });
      if (!capture.personName) capture.personName = saved.personName || "";
      capture.pageUrl = url;
      capture.updatedAt = capture.updatedAt || saved.updatedAt || 0;
      memory.set(url, capture);
      savedSignature = signature(capture);
      render();
      updateBadge();
    });
  }

  function updateBadge() {
    const hasData = !!(capture.githubName || capture.githubUrl);
    chrome.runtime.sendMessage({
      type: "badge",
      text: hasData ? "GH" : "",
      title: hasData ? "GitHub: " + (capture.githubName || capture.githubLogin || capture.githubUrl) : "Upwork GitHub Capture"
    }).catch(function () {});
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function copyButton(text, label) {
    const button = el("button", "", label);
    button.type = "button";
    button.addEventListener("click", function () {
      copyText(text).then(function () {
        const original = button.textContent;
        button.textContent = "Copied";
        setTimeout(function () { button.textContent = original; }, 1200);
      });
    });
    return button;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return fallbackCopy(text); });
    }
    fallbackCopy(text);
    return Promise.resolve();
  }

function fallbackCopy(text) {
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    (document.documentElement || document.body).appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  } catch (e) {
    /* clipboard can be unavailable until the page is focused */
  }
}

  function render() {
    const hasData = !!(capture.githubName || capture.githubUrl);
    const watching = isProfilePath(location.href);
    wrap.replaceChildren();
    if (!hasData && !watching) return;
    if (!hasData && collapsed) return;

    if (collapsed && hasData) {
      const pill = el("button", "pill", "");
      pill.type = "button";
      pill.append(
        el("span", "mark", "GH"),
        el("span", "", capture.githubName || capture.githubLogin || "GitHub link")
      );
      pill.addEventListener("click", function () {
        collapsed = false;
        render();
      });
      wrap.append(pill);
      return;
    }

    const card = el("section", "card");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Captured GitHub profile");

    const head = el("div", "head");
    const titles = el("div", "");
    titles.append(el("div", "title", "GitHub"));
    if (capture.personName) titles.append(el("div", "who", capture.personName));
    const close = el("button", "icon", hasData ? "–" : "×");
    close.type = "button";
    close.setAttribute("aria-label", hasData ? "Minimize" : "Hide");
    close.addEventListener("click", function () {
      if (hasData) {
        collapsed = true;
        render();
      } else {
        collapsed = true;
        wrap.replaceChildren();
      }
    });
    head.append(el("div", "mark", "GH"), titles, el("div", "spacer"), close);
    card.append(head);

    if (hasData) {
      const shownName = capture.githubName || capture.githubLogin;
      if (shownName) {
        const row = el("div", "row");
        row.append(el("div", "label", "Name"), el("div", "value", shownName));
        if (capture.githubLogin && capture.githubName && capture.githubLogin.toLowerCase() !== capture.githubName.toLowerCase()) {
          row.append(el("div", "login", "@" + capture.githubLogin));
        }
        card.append(row);
      }
      const urlRow = el("div", "row");
      urlRow.append(el("div", "label", "Profile URL"));
      if (capture.githubUrl) {
        const link = el("a", "url", capture.githubUrl);
        link.href = capture.githubUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        urlRow.append(link);
      } else {
        urlRow.append(el("div", "wait", "Not on the page yet. Still watching."));
      }
      card.append(urlRow);

      const actions = el("div", "actions");
      if (shownName) actions.append(copyButton(shownName, "Copy name"));
      if (capture.githubUrl) actions.append(copyButton(capture.githubUrl, "Copy URL"));
      card.append(actions);
    } else {
      card.append(el("div", "wait", "Watching this profile. The GitHub name and link are saved as soon as they appear."));
    }

    wrap.append(card);
  }

  function mount() {
    const parent = document.documentElement || document.body;
    if (parent && !host.isConnected) parent.appendChild(host);
  }

  function scanCurrent() {
    applyFindings(api.scanRoot(document));
  }

  function watchDom() {
    const target = document.documentElement;
    if (!target) return;
    const observer = new MutationObserver(function (records) {
      applyFindings(api.handleMutationRecords(records));
    });
    observer.observe(target, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeOldValue: true,
      characterData: true,
      characterDataOldValue: true
    });
    scanCurrent();
    let scans = 0;
    const scanTimer = setInterval(function () {
      scans += 1;
      scanCurrent();
      if (scans >= 20 || capture.githubUrl) clearInterval(scanTimer);
    }, 500);
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (!data || data.source !== "uw-github-grab" || data.type !== "found") return;
    applyFindings(data.items);
  });

  chrome.runtime.onMessage.addListener(function (message, _sender, sendResponse) {
    if (!message || message.type !== "get-capture") return;
    sendResponse({
      capture: {
        pageUrl: capture.pageUrl,
        personName: capture.personName || readPersonName(),
        githubName: capture.githubName,
        githubLogin: capture.githubLogin,
        githubUrl: capture.githubUrl,
        updatedAt: capture.updatedAt,
        watching: isProfilePath(location.href)
      }
    });
  });

  let lastHref = location.href;
  setInterval(function () {
    mount();
    if (location.href === lastHref) return;
    lastHref = location.href;
    collapsed = false;
    restore(pageUrl());
    scanCurrent();
  }, 500);

  function start() {
    mount();
    restore(pageUrl());
    watchDom();
  }

  if (document.documentElement) start();
  else {
    const boot = new MutationObserver(function () {
      if (!document.documentElement) return;
      boot.disconnect();
      start();
    });
    boot.observe(document, { childList: true });
  }
})();
