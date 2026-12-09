(function () {
  if (window.__uwGithubGrab) return;
  window.__uwGithubGrab = true;

  const api = window.UwGithubCapture;
  if (!api) return;

  const buffer = [];

  function emit(items) {
    if (!items || !items.length) return;
    for (let i = 0; i < items.length; i++) buffer.push(items[i]);
    if (buffer.length > 50) buffer.splice(0, buffer.length - 50);
    post();
  }

  function post() {
    if (!buffer.length) return;
    window.postMessage({
      source: "uw-github-grab",
      type: "found",
      items: buffer.slice()
    }, location.origin);
  }

  function note(value) {
    if (!value || typeof value !== "string") return;
    if (value.length > 1500000 || !/github/i.test(value)) return;
    emit(api.scanText(value, "card"));
  }

  function inspectPayload(text) {
    try {
      note(text);
    } catch (e) {
      /* ignore malformed payloads */
    }
  }

  function hookSetter(prototype, property) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, property);
    if (!descriptor || !descriptor.set || !descriptor.configurable) return;
    Object.defineProperty(prototype, property, {
      configurable: true,
      enumerable: descriptor.enumerable,
      get: descriptor.get,
      set: function (value) {
        try { note(value); } catch (e) { /* keep the page working */ }
        return descriptor.set.call(this, value);
      }
    });
  }

  const originalSetAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    try {
      if (String(name).toLowerCase() === "href") this.__uwGithubHref = value;
      note(value);
    } catch (e) { /* keep the page working */ }
    return originalSetAttribute.apply(this, arguments);
  };

  const originalRemoveAttribute = Element.prototype.removeAttribute;
  Element.prototype.removeAttribute = function (name) {
    try { note(this.getAttribute(name)); } catch (e) { /* keep the page working */ }
    return originalRemoveAttribute.apply(this, arguments);
  };

  if (Element.prototype.insertAdjacentHTML) {
    const originalInsert = Element.prototype.insertAdjacentHTML;
    Element.prototype.insertAdjacentHTML = function (position, html) {
      try { note(html); } catch (e) { /* keep the page working */ }
      return originalInsert.apply(this, arguments);
    };
  }

  hookSetter(Element.prototype, "innerHTML");
  hookSetter(Element.prototype, "outerHTML");
  if (typeof HTMLAnchorElement !== "undefined") hookSetter(HTMLAnchorElement.prototype, "href");

  function stringsFrom(value, out, depth, seen) {
    if (out.length > 40 || depth > 4 || value == null) return;
    if (typeof value === "string") {
      if (value.length && value.length < 800) out.push(value);
      return;
    }
    if (typeof value !== "object") return;
    try {
      if (seen.has(value)) return;
      seen.add(value);
    } catch (e) {
      return;
    }
    let keys = [];
    try { keys = Object.keys(value); } catch (e) { return; }
    const skip = { parent: 1, vnode: 1, subTree: 1, appContext: 1, provides: 1, proxy: 1, root: 1, ctx: 1, $: 1 };
    const limit = Math.min(keys.length, 30);
    for (let i = 0; i < limit; i++) {
      if (skip[keys[i]]) continue;
      try { stringsFrom(value[keys[i]], out, depth + 1, seen); } catch (e) { /* proxy traps */ }
    }
  }

  function inspectFramework(el) {
    const bag = [];
    const seen = new Set();
    let node = el;
    for (let depth = 0; node && depth < 7; depth++) {
      try {
        const vue = node.__vueParentComponent || node.__vue__;
        if (vue) {
          stringsFrom(vue.props, bag, 0, seen);
          stringsFrom(vue.setupState, bag, 0, seen);
          stringsFrom(vue.attrs, bag, 0, seen);
          stringsFrom(vue.data, bag, 0, seen);
        }
      } catch (e) { /* framework internals can throw */ }
      let names = [];
      try { names = Object.getOwnPropertyNames(node); } catch (e) { names = []; }
      for (let i = 0; i < names.length; i++) {
        if (names[i].indexOf("__reactProps") === 0 || names[i].indexOf("__reactFiber") === 0) {
          try { stringsFrom(node[names[i]], bag, 0, seen); } catch (e) { /* ignore */ }
        }
      }
      node = node.parentElement;
    }
    for (let i = 0; i < bag.length; i++) note(bag[i]);
  }

  function scanVisibleLinks() {
    let nodes = [];
    try {
      nodes = document.querySelectorAll("a, button, [role='link']");
    } catch (e) {
      return;
    }
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      if (!/view profile/i.test(text)) continue;
      const href = el.getAttribute("href") || el.__uwGithubHref || "";
      const link = api.exactGithubUrl(href);
      if (link) {
        emit([{
          githubName: "",
          githubLogin: link.githubLogin,
          githubUrl: link.githubUrl,
          source: "anchor"
        }]);
      }
    }
  }

  const originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    window.fetch = function () {
      const response = originalFetch.apply(this, arguments);
      return Promise.resolve(response).then(function (res) {
        try {
          const type = (res.headers && res.headers.get && res.headers.get("content-type")) || "";
          if (/json|text|javascript|xml|html/i.test(type) || !type) {
            res.clone().text().then(inspectPayload).catch(function () {});
          }
        } catch (e) {
          /* ignore body clones the page does not allow */
        }
        return res;
      });
    };
  }

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function () {
    this.__uwGithubGrab = true;
    return originalOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (this.__uwGithubGrab) {
      this.addEventListener("load", function () {
        try {
          if (this.responseType === "" || this.responseType === "text") inspectPayload(this.responseText);
          else if (this.responseType === "json" && this.response) inspectPayload(JSON.stringify(this.response));
        } catch (e) {
          /* ignore unreadable responses */
        }
      });
    }
    return originalSend.apply(this, arguments);
  };

  let scans = 0;
  const timer = setInterval(function () {
    scans += 1;
    try { scanVisibleLinks(); } catch (e) { /* ignore */ }
    post();
    if (scans >= 30) clearInterval(timer);
  }, 400);
})();
