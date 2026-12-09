(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.UwGithubCapture = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const URL_ATTRS = ["href", "data-href", "data-url", "data-profile-url", "data-external-url"];
  const RANK = { anchor: 4, card: 3, json: 2, network: 2 };
  const RESERVED = new Set([
    "about", "account", "apps", "blog", "collections", "contact", "copilot",
    "customer-stories", "enterprise", "events", "explore", "features", "gist",
    "issues", "login", "logout", "marketplace", "new", "notifications", "orgs",
    "organizations", "pricing", "pulls", "readme", "search", "security",
    "settings", "signup", "site", "sponsors", "topics", "trending", "users"
  ]);
  const OTHER_NETWORK = /^(stackoverflow|stack overflow|dribbble|behance|deviantart|twitter|linkedin|facebook|instagram|medium|gitlab)$/i;

  function isLogin(login) {
    if (!login || RESERVED.has(String(login).toLowerCase())) return false;
    return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(login);
  }

  function decodeRepeated(value) {
    let s = String(value).trim();
    for (let i = 0; i < 2; i++) {
      try {
        const decoded = decodeURIComponent(s);
        if (decoded === s) break;
        s = decoded;
      } catch (e) {
        break;
      }
    }
    return s.replace(/&amp;/gi, "&");
  }

function normalizeGithub(input) {
  const exact = exactGithubUrl(input);
  if (!exact) return null;
  return {
    githubLogin: exact.githubLogin,
    githubUrl: exact.githubUrl
  };
}

function exactGithubUrl(input) {
  if (!input) return null;
  const s = decodeRepeated(input);
  const match = s.match(/https?:\/\/(?:www\.)?github\.com\/[A-Za-z0-9][^?\s"'<>#]*/i);
  if (!match) return null;
  const path = match[0]
    .replace(/^https?:\/\/(?:www\.)?github\.com/i, "")
    .replace(/[),.;]+$/g, "")
    .replace(/\/+$/g, "");
  const parts = path.split("/").filter(Boolean);
  if (!parts.length) return null;
  const login = /^users$/i.test(parts[0]) && parts[1] ? parts[1] : parts[0];
  if (!login || RESERVED.has(login.toLowerCase())) return null;
  const kept = /^users$/i.test(parts[0]) && parts[1] ? "/" + parts.slice(1).join("/") : path;
  return {
    githubLogin: login,
    githubUrl: "https://github.com" + kept
  };
}

function isViewProfileText(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.length > 0 && text.length < 80 && /view profile/i.test(text);
}

  function isGithubLabelLine(line) {
    return /^github(\s+since\s+(?:19|20)\d{2})?$/i.test(String(line || "").trim());
  }

  function looksLikeName(line) {
    const s = String(line || "").replace(/\s+/g, " ").trim();
    if (!s || s.length > 60) return false;
    if (s.split(" ").length > 8) return false;
    if (!/[A-Za-z0-9]/.test(s)) return false;
    if (isGithubLabelLine(s)) return false;
    if (/^since\s+(?:19|20)\d{2}$/i.test(s)) return false;
    if (/^view profile$/i.test(s)) return false;
    if (/^\d[\d,.\s]*\s+followers?$/i.test(s)) return false;
    if (/^linked accounts?$/i.test(s)) return false;
    if (/^https?:/i.test(s)) return false;
    if (OTHER_NETWORK.test(s)) return false;
    return true;
  }

  function isOwnNode(node) {
    let el = node && (node.nodeType === 1 ? node : node.parentElement);
    while (el) {
      if (el.id === "uw-github-grab-root") return true;
      el = el.parentElement;
    }
    return false;
  }

  function elementChildren(node) {
    const out = [];
    const kids = (node && node.childNodes) || [];
    for (let i = 0; i < kids.length; i++) {
      if (kids[i].nodeType === 1) out.push(kids[i]);
    }
    return out;
  }

  function collectLines(root) {
    const lines = [];
    walk(root);
    return lines;

    function walk(node) {
      if (!node || isOwnNode(node)) return;
      if (node.nodeType === 3) {
        const t = (node.nodeValue || "").replace(/\s+/g, " ").trim();
        if (t) lines.push(t);
        return;
      }
      if (node.nodeType !== 1 && node.nodeType !== 9 && node.nodeType !== 11) return;
      if (node.nodeType === 1) {
        const tag = node.tagName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT") return;
      }
      const kids = node.childNodes || [];
      for (let i = 0; i < kids.length; i++) walk(kids[i]);
    }
  }

  function hasOtherNetwork(lines) {
    return lines.some(function (line) {
      const s = line.trim();
      return OTHER_NETWORK.test(s) || /^(stackoverflow|dribbble|behance|deviantart|gitlab)\s+since\s+/i.test(s);
    });
  }

function eachUrlAttr(el, fn) {
  if (!el || el.nodeType !== 1) return;
  const attrs = el.attributes;
  if (attrs) {
    for (let i = 0; i < attrs.length; i++) {
      if (attrs[i].value) fn(attrs[i].value, attrs[i].name);
    }
  } else {
    for (let i = 0; i < URL_ATTRS.length; i++) {
      const value = el.getAttribute && el.getAttribute(URL_ATTRS[i]);
      if (value) fn(value, URL_ATTRS[i]);
    }
  }
}

  function countGithubLinks(root) {
    let count = 0;
    walk(root);
    return count;

    function walk(node) {
      if (!node || node.nodeType !== 1) return;
      let matched = false;
      eachUrlAttr(node, function (value) {
        if (!matched && normalizeGithub(value)) {
          matched = true;
          count++;
        }
      });
      const kids = elementChildren(node);
      for (let i = 0; i < kids.length; i++) walk(kids[i]);
    }
  }

  function nameFromLines(lines) {
    const cleaned = lines.map(function (line) { return line.trim(); });
    const viewIdx = cleaned.findIndex(function (line) { return /^view profile$/i.test(line); });
    if (viewIdx > 0) {
      for (let i = viewIdx - 1; i >= 0; i--) {
        if (looksLikeName(cleaned[i])) return cleaned[i];
      }
    }
    const candidates = cleaned.filter(looksLikeName);
    if (candidates.length === 1) return candidates[0];
    return "";
  }

  function titleName(block) {
    if (!block || block.nodeType !== 1) return "";
    const nodes = [block];
    if (block.querySelectorAll) {
      const titled = block.querySelectorAll("[title]");
      for (let i = 0; i < titled.length; i++) nodes.push(titled[i]);
    }
    for (let i = 0; i < nodes.length; i++) {
      const title = nodes[i].getAttribute && nodes[i].getAttribute("title");
      if (title && looksLikeName(title)) return title.replace(/\s+/g, " ").trim();
    }
    return "";
  }

  function expandBlock(start) {
    let best = start;
    let cursor = start;
    while (cursor && cursor.parentElement) {
      const parent = cursor.parentElement;
      if (isOwnNode(parent)) break;
      const lines = collectLines(parent);
      if (lines.join(" ").length > 700) break;
      if (hasOtherNetwork(lines)) break;
      if (countGithubLinks(parent) > 1) break;
      best = parent;
      cursor = parent;
    }
    return best;
  }

  function ancestorGithubBlock(el) {
    let node = el;
    for (let i = 0; node && i < 10; i++) {
      if (node.nodeType === 1) {
        const lines = collectLines(node);
        if (lines.join(" ").length > 700) break;
        if (hasOtherNetwork(lines)) break;
        if (lines.some(isGithubLabelLine)) return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  function finding(partial) {
    const name = partial.githubName && looksLikeName(partial.githubName) ? partial.githubName.replace(/\s+/g, " ").trim() : "";
    if (!partial.githubUrl && !name) return null;
    return {
      githubName: name,
      githubLogin: partial.githubLogin || "",
      githubUrl: partial.githubUrl || "",
      source: partial.source || "card"
    };
  }

  function findingsFromUrl(el, raw) {
    const norm = normalizeGithub(raw);
    if (!norm || !el) return [];
    const block = expandBlock(el.nodeType === 1 ? el : el.parentElement);
    if (!block) return [];
    const lines = collectLines(block);
    const hasLabel = lines.some(function (line) {
      return isGithubLabelLine(line) || /^github\b/i.test(line.trim());
    });
    const hasView = lines.some(function (line) { return /^view profile$/i.test(line.trim()); });
    if (!hasLabel && !hasView) return [];
    const named = finding({
      githubName: nameFromLines(lines) || titleName(block),
      githubLogin: norm.githubLogin,
      githubUrl: norm.githubUrl,
      source: isViewProfileText(el.textContent || "") ? "anchor" : "card"
    });
    return named ? [named] : [];
  }

  function findingsFromPlainText(textNode, raw) {
    const value = String(raw || "").replace(/\s+/g, " ").trim();
    if (!looksLikeName(value) || !textNode) return [];
    const parent = textNode.nodeType === 1 ? textNode : textNode.parentElement;
    const block = ancestorGithubBlock(parent);
    if (!block) return [];
    const named = finding({ githubName: value, source: "card" });
    return named ? [named] : [];
  }

  function viewProfileHref(anchor) {
  if (!anchor || anchor.nodeType !== 1) return "";
  const href = anchor.getAttribute && anchor.getAttribute("href");
  if (href && !/^(?:#|javascript:)/i.test(href.trim())) return href;
  return "";
}

function viewProfileFindings(root) {
  const out = [];
  function walk(node) {
    if (!node || isOwnNode(node)) return;
    if (node.nodeType !== 1 && node.nodeType !== 9 && node.nodeType !== 11) return;
    if (node.shadowRoot) walk(node.shadowRoot);
    if (node.nodeType === 1 && node.tagName === "A" && isViewProfileText(node.textContent || "")) {
      const href = viewProfileHref(node);
      const link = exactGithubUrl(href);
      if (link && closestLabelIsGithub(node)) {
        const named = finding({
          githubName: nameBeforeAnchor(node),
          githubLogin: link.githubLogin,
          githubUrl: link.githubUrl,
          source: "anchor"
        });
        if (named) out.push(named);
      }
    }
    const kids = elementChildren(node);
    for (let i = 0; i < kids.length; i++) walk(kids[i]);
  }
  walk(root);
  return out;
}

function closestLabelIsGithub(anchor) {
  let node = anchor;
  while (node) {
    let prev = node.previousElementSibling;
    while (prev) {
      const lines = collectLines(prev);
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i].trim();
        if (isGithubLabelLine(line)) return true;
        if (OTHER_NETWORK.test(line) || /^(stackoverflow|dribbble|behance|deviantart|gitlab)\b/i.test(line)) return false;
      }
      prev = prev.previousElementSibling;
    }
    node = node.parentElement;
    if (!node || (node.tagName === "BODY" || node.tagName === "HTML")) break;
  }
  return false;
}

function nameBeforeAnchor(anchor) {
  let node = anchor;
  while (node) {
    let prev = node.previousElementSibling;
    while (prev) {
      const lines = collectLines(prev);
      for (let i = lines.length - 1; i >= 0; i--) {
        if (isGithubLabelLine(lines[i])) return "";
        if (looksLikeName(lines[i])) return lines[i].trim();
      }
      prev = prev.previousElementSibling;
    }
    node = node.parentElement;
  }
  return "";
}

function viewProfileHrefsInText(text, source) {
  const src = unescapePayload(text);
  const re = /<a\b([^>]*)>([\s\S]{0,400}?)<\/a>/gi;
  const out = [];
  let match;
  while ((match = re.exec(src))) {
    const inner = match[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (!isViewProfileText(inner)) continue;
    const hrefMatch = match[1].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i);
    const href = hrefMatch && (hrefMatch[1] || hrefMatch[2] || hrefMatch[3]);
    const link = exactGithubUrl(href);
    if (!link) continue;
    const around = src.slice(Math.max(0, match.index - 700), match.index + match[0].length);
    const labels = around.match(/\b(github|stack\s*overflow|stackoverflow|dribbble|behance|deviantart|gitlab)\b/gi) || [];
    const nearest = labels.length ? labels[labels.length - 1] : "";
    if (!/^github$/i.test(nearest)) continue;
    const named = finding({
      githubLogin: link.githubLogin,
      githubUrl: link.githubUrl,
      source: source || "anchor"
    });
    if (named) out.push(named);
  }
  return out;
}

function scanScripts(root) {
  const out = [];
  if (!root || !root.querySelectorAll) {
      if (root && root.nodeType === 1 && root.tagName === "SCRIPT") {
        return scanText(root.textContent || "", "json");
      }
      return out;
    }
    const scripts = root.tagName === "SCRIPT" ? [root] : [root].concat(Array.prototype.slice.call(root.querySelectorAll("script")));
    for (let i = 0; i < scripts.length; i++) {
      const text = scripts[i].textContent || "";
      if (!text || text.length > 2000000 || !/github/i.test(text)) continue;
      const found = scanText(text, "json");
      for (let j = 0; j < found.length; j++) out.push(found[j]);
    }
    return out;
  }

  function scanRoot(root) {
    if (!root || isOwnNode(root)) return [];
    if (root.nodeType === 3) return findingsFromPlainText(root, root.nodeValue || "");
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return [];

    const out = [];
    const anchored = viewProfileFindings(root);
    for (let i = 0; i < anchored.length; i++) out.push(anchored[i]);
    const elements = [];
    if (root.nodeType === 1) elements.push(root);
    if (root.querySelectorAll) {
      const all = root.querySelectorAll("*");
      const list = all.length > 5000
        ? root.querySelectorAll("a, button, [href], [data-href], [data-url], script")
        : all;
      for (let i = 0; i < list.length; i++) elements.push(list[i]);
    }

    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (isOwnNode(el)) continue;
      if (el.shadowRoot) {
        const nested = scanRoot(el.shadowRoot);
        for (let j = 0; j < nested.length; j++) out.push(nested[j]);
      }
      eachUrlAttr(el, function (value) {
        if (!/github/i.test(value)) return;
        const found = findingsFromUrl(el, value);
        for (let j = 0; j < found.length; j++) out.push(found[j]);
      });
    }

    const text = root.textContent || "";
    if (text.length < 300000 && /github/i.test(text)) {
      const labeled = [];
      for (let i = 0; i < elements.length; i++) {
        const el = elements[i];
        if (!el || el.nodeType !== 1 || isOwnNode(el)) continue;
        const own = [];
        const kids = el.childNodes || [];
        for (let k = 0; k < kids.length; k++) {
          if (kids[k].nodeType === 3) {
            const t = (kids[k].nodeValue || "").replace(/\s+/g, " ").trim();
            if (t) own.push(t);
          }
        }
        if (own.some(isGithubLabelLine) || (el.childElementCount === 0 && collectLines(el).some(isGithubLabelLine))) {
          labeled.push(expandBlock(el));
        }
      }
      const seen = new Set();
      for (let i = 0; i < labeled.length; i++) {
        const block = labeled[i];
        if (!block || seen.has(block)) continue;
        seen.add(block);
        const lines = collectLines(block);
        if (hasOtherNetwork(lines)) continue;
        let url = null;
        walkForUrl(block);
        const named = finding({
          githubName: nameFromLines(lines) || titleName(block),
          githubLogin: url ? url.githubLogin : "",
          githubUrl: url ? url.githubUrl : "",
          source: "card"
        });
        if (named) out.push(named);

        function walkForUrl(node) {
          if (!node || node.nodeType !== 1 || url) return;
          eachUrlAttr(node, function (value) {
            if (!url) url = normalizeGithub(value);
          });
          const kids = elementChildren(node);
          for (let n = 0; n < kids.length && !url; n++) walkForUrl(kids[n]);
        }
      }
    }

    const scripts = scanScripts(root);
    for (let i = 0; i < scripts.length; i++) out.push(scripts[i]);
    return out;
  }

  function closestGithub(region, markerAt) {
  let best = null;
  let bestDistance = Infinity;
  const patterns = [
    /"userProfile"\s*:\s*"([^"]+)"/gi,
    /https?:\/\/(?:www\.)?github\.com\/[A-Za-z0-9][A-Za-z0-9-]{0,38}/gi
  ];
  for (let p = 0; p < patterns.length; p++) {
    let match;
    while ((match = patterns[p].exec(region))) {
      const raw = match[1] || match[0];
      let norm = normalizeGithub(raw);
      if (!norm && p === 0 && isLogin(raw)) {
        norm = { githubLogin: raw, githubUrl: "https://github.com/" + raw };
      }
      if (!norm) continue;
      const distance = Math.abs(match.index - markerAt);
      if (distance < bestDistance) {
        best = norm;
        bestDistance = distance;
      }
    }
  }
  return best;
}

function unescapePayload(text) {
  let s = String(text);
  for (let i = 0; i < 2; i++) {
    const next = s
      .replace(/\\u([0-9a-fA-F]{4})/g, function (_, hex) {
        return String.fromCharCode(parseInt(hex, 16));
      })
      .replace(/\\\//g, "/");
    if (next === s) break;
    s = next;
  }
  return s;
}

function collectProfileUrls(text, source) {
  const src = unescapePayload(text);
  const re = /(?:https?:\/\/|\/\/)?(?:www\.)?github\.com\/(?:users\/)?([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}[A-Za-z0-9])?)/gi;
  const out = [];
  let match;
  while ((match = re.exec(src))) {
    if (!isLogin(match[1])) continue;
    const after = src.slice(match.index + match[0].length);
    if (/^\/[A-Za-z0-9_.-]/.test(after)) continue;
    const window = src.slice(Math.max(0, match.index - 220), match.index + match[0].length + 80);
    const keyed = /"(?:userProfile|profileUrl|profile|url|link|href|externalUrl|profileLink|html_url|webUrl|accountUrl|vanityUrl|githubUrl)"\s*:/i.test(window);
    const labeled = /view profile|linked account|since\s+(?:19|20)\d{2}/i.test(window);
    if (!keyed && !labeled && src.length > 400) continue;
    const named = finding({
      githubLogin: match[1],
      githubUrl: "https://github.com/" + match[1],
      source: source || "network"
    });
    if (named) out.push(named);
  }
  return out;
}

  function scanText(text, source) {
    if (!text || !/github/i.test(text)) return [];
    const src = unescapePayload(text);
    const marker = /"(?:name|type|provider|network|service|accountType|externalAccountType)"\s*:\s*"github"/gi;
    const out = [];
    let match;
    while ((match = marker.exec(src))) {
      const before = src.slice(Math.max(0, match.index - 350), match.index);
      const after = src.slice(match.index, Math.min(src.length, match.index + 700));
      const region = before + after;
      const norm = closestGithub(region, before.length);
      let githubName = "";
      const nameRe = /"(?:displayName|username|login|nickname|handle|screenName|externalUsername|accountName|profileName|githubUsername)"\s*:\s*"([^"]{1,80})"/gi;
      let nameMatch;
      while ((nameMatch = nameRe.exec(after))) {
        const candidate = nameMatch[1].replace(/\\u002b/gi, "+").replace(/\\"/g, '"');
        if (looksLikeName(candidate) && !/^github$/i.test(candidate)) {
          githubName = candidate;
          break;
        }
      }
      const named = finding({
        githubName: githubName,
        githubLogin: norm ? norm.githubLogin : "",
        githubUrl: norm ? norm.githubUrl : "",
        source: source || "network"
      });
      if (named) out.push(named);
    }
    const loose = collectProfileUrls(src, source || "network");
    for (let i = 0; i < loose.length; i++) out.push(loose[i]);
    const anchors = viewProfileHrefsInText(text, "anchor");
    for (let i = 0; i < anchors.length; i++) out.push(anchors[i]);
    return out;
  }

  function eachNode(list, fn) {
    if (!list) return;
    for (let i = 0; i < list.length; i++) fn(list[i]);
  }

  function handleMutationRecords(records) {
    const out = [];
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      if (!rec || isOwnNode(rec.target)) continue;
      if (rec.type === "attributes") {
        const attrName = String(rec.attributeName || "").toLowerCase();
        const current = rec.target && rec.target.getAttribute && rec.attributeName && rec.target.getAttribute(rec.attributeName);
        if ((attrName === "class" || attrName === "style") && !/github/i.test(rec.oldValue || "") && !/github/i.test(current || "")) {
          continue;
        }
        if (rec.oldValue) pushAll(out, findingsFromUrl(rec.target, rec.oldValue));
        if (current) pushAll(out, findingsFromUrl(rec.target, current));
      } else if (rec.type === "characterData") {
        if (rec.oldValue) pushAll(out, findingsFromPlainText(rec.target, rec.oldValue));
        pushAll(out, scanRoot(rec.target && (rec.target.parentElement || rec.target)));
      } else if (rec.type === "childList") {
        eachNode(rec.addedNodes, function (node) { pushAll(out, scanRoot(node)); });
        eachNode(rec.removedNodes, function (node) { pushAll(out, scanRoot(node)); });
      }
    }
    return out;
  }

  function pushAll(target, items) {
    for (let i = 0; i < items.length; i++) target.push(items[i]);
  }

  function mergeCapture(prev, next) {
    const base = prev || { sources: {} };
    const out = Object.assign({}, base, { sources: Object.assign({}, base.sources || {}) });
    const fields = ["githubName", "githubLogin", "githubUrl"];
    for (let i = 0; i < fields.length; i++) {
      const field = fields[i];
      if (!next[field]) continue;
      const prevRank = RANK[out.sources[field]] || 0;
      const nextRank = RANK[next.source] || 0;
      if (!out[field] || nextRank > prevRank) {
        out[field] = next[field];
        out.sources[field] = next.source;
      }
    }
    if (next.githubUrl && (out.sources.githubUrl === next.source || !out.githubLogin)) {
      const norm = normalizeGithub(next.githubUrl);
      if (norm && (!out.githubLogin || (RANK[next.source] || 0) >= (RANK[out.sources.githubLogin] || 0))) {
        out.githubLogin = norm.githubLogin;
        out.sources.githubLogin = out.sources.githubUrl || next.source;
      }
    }
    return out;
  }

  return {
    normalizeGithub: normalizeGithub,
    exactGithubUrl: exactGithubUrl,
    looksLikeName: looksLikeName,
    scanRoot: scanRoot,
    scanText: scanText,
    findingsFromUrl: findingsFromUrl,
    findingsFromPlainText: findingsFromPlainText,
    handleMutationRecords: handleMutationRecords,
    mergeCapture: mergeCapture
  };
});
