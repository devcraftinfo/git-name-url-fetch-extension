const currentEl = document.getElementById("current");
const whoEl = document.getElementById("who");
const historyEl = document.getElementById("history");
const historyWrap = document.getElementById("history-wrap");

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function copyButton(text, label) {
  const button = el("button", "", label);
  button.type = "button";
  button.addEventListener("click", async function () {
    await navigator.clipboard.writeText(text);
    const original = button.textContent;
    button.textContent = "Copied";
    setTimeout(function () { button.textContent = original; }, 1200);
  });
  return button;
}

function renderCurrent(payload) {
  currentEl.replaceChildren();
  const capture = payload && payload.capture;
  if (!capture) {
    whoEl.textContent = "";
    currentEl.append(el("p", "muted", "Open an Upwork freelancer profile. The GitHub name and link are saved as soon as they flash on the page."));
    return;
  }
  whoEl.textContent = capture.personName || "";
  const hasData = !!(capture.githubName || capture.githubUrl);
  if (!hasData) {
    currentEl.append(el("p", "muted", capture.watching
      ? "Watching this profile. Upwork only shows the GitHub details for a moment."
      : "No GitHub name or link captured on this page yet."));
    return;
  }

  const shownName = capture.githubName || capture.githubLogin;
  if (shownName) {
    const row = el("div", "row");
    row.append(el("div", "label", "Name"), el("div", "value", shownName));
    if (capture.githubLogin && capture.githubName && capture.githubLogin.toLowerCase() !== capture.githubName.toLowerCase()) {
      row.append(el("div", "login", "@" + capture.githubLogin));
    }
    currentEl.append(row);
  }

  if (capture.githubUrl) {
    const row = el("div", "row");
    const link = el("a", "url", capture.githubUrl);
    link.href = capture.githubUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    row.append(el("div", "label", "Profile URL"), link);
    currentEl.append(row);
  } else {
    currentEl.append(el("p", "muted", "Profile URL has not appeared yet."));
  }

  const actions = el("div", "actions");
  if (shownName) actions.append(copyButton(shownName, "Copy name"));
  if (capture.githubUrl) actions.append(copyButton(capture.githubUrl, "Copy URL"));
  currentEl.append(actions);
}

function renderHistory(items, activeUrl) {
  const list = (items || []).filter(function (item) {
    return item && (item.githubName || item.githubUrl) && item.pageUrl !== activeUrl;
  });
  historyEl.replaceChildren();
  historyWrap.hidden = list.length === 0;
  list.forEach(function (item) {
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = item.pageUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.append(
      el("div", "hist-name", item.githubName || item.githubLogin || "GitHub"),
      el("div", "hist-meta", item.personName || item.githubUrl || item.pageUrl)
    );
    li.append(link);
    historyEl.append(li);
  });
}

async function load() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let payload = null;
  if (tab && tab.id) {
    try {
      payload = await chrome.tabs.sendMessage(tab.id, { type: "get-capture" });
    } catch (e) {
      payload = null;
    }
  }
  renderCurrent(payload);
  const stored = await chrome.storage.local.get({ history: [] });
  const activeUrl = payload && payload.capture ? payload.capture.pageUrl : "";
  renderHistory(stored.history, activeUrl);
}

load();
