/* Prompt Guard — 화면 조작과 렌더링.
   탐지·마스킹·복원은 assets/core/patterns.js, 문구는 i18n.js, 샘플은 samples.js 에 맡깁니다. */
(function () {
  "use strict";

  var state = { uiLang: "ko", tab: "mask", map: [] };
  var CAT_IDS = ["email", "phone", "rrn", "finance", "secret", "ip", "keyword"];
  var CAT_INPUTS = {
    email: "catEmail", phone: "catPhone", rrn: "catRrn", finance: "catFinance",
    secret: "catSecret", ip: "catIp", keyword: "catKeyword"
  };
  var NOTE_BLANK = "\u00a0";

  function el(id) {
    return document.getElementById(id);
  }

  function T(key, params) {
    return MGI18N.t(state.uiLang, key, params);
  }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function clearNotes() {
    var a = el("copyNoteMasked"), b = el("copyNoteRestored");
    if (a) { a.textContent = NOTE_BLANK; }
    if (b) { b.textContent = NOTE_BLANK; }
  }

  function readOptions() {
    var enabled = {};
    for (var i = 0; i < CAT_IDS.length; i++) {
      var key = CAT_IDS[i];
      var box = el(CAT_INPUTS[key]);
      enabled[key] = !!(box && box.checked);
    }
    return { enabled: enabled, keywords: el("customKeywords").value };
  }

  function renderBadges(counts) {
    var html = "";
    var any = false;
    for (var i = 0; i < MGGuard.TOKEN_ORDER.length; i++) {
      var token = MGGuard.TOKEN_ORDER[i];
      var n = counts.byToken[token] || 0;
      if (n > 0) {
        any = true;
        html += '<span class="count-chip">' + esc(T("token." + token)) + " <b>" + n + "</b></span>";
      }
    }
    if (!any) {
      html = '<span class="count-none">' + esc(T("badge.none")) + "</span>";
    }
    el("countBadges").innerHTML = html;
  }

  function renderItems(items, counts) {
    var body = "";
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      body += "<tr>" +
        '<td class="ph">' + esc(it.placeholder) + "</td>" +
        '<td class="type">' + esc(T("token." + it.token)) + "</td>" +
        '<td class="val">' + esc(it.value) + "</td>" +
        '<td class="cnt">' + esc(T("items.occurrences", { n: it.count })) + "</td>" +
        "</tr>";
    }
    el("itemsBody").innerHTML = body;
    el("itemsEmpty").hidden = items.length > 0;
    el("itemCount").textContent = items.length
      ? T("items.count", { n: counts.unique, m: counts.total })
      : "";
  }

  function renderAlert(counts, truncated, allOff, hasInput) {
    var box = el("alertBox");
    var msgs = [];
    if (allOff && hasInput) { msgs.push(T("alert.allOff")); }
    if (truncated) { msgs.push(T("alert.truncated")); }
    if (!msgs.length) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    var html = "";
    for (var i = 0; i < msgs.length; i++) { html += (i ? " " : "") + esc(msgs[i]); }
    box.innerHTML = html;
    box.hidden = false;
  }

  function formatUnknown(unknown) {
    var parts = [];
    var max = 6;
    for (var i = 0; i < unknown.length && i < max; i++) {
      parts.push("[" + unknown[i].key + "]");
    }
    var list = parts.join(", ");
    if (unknown.length > max) { list += " …"; }
    return list;
  }

  function updateUnmaskMap() {
    var map = state.map;
    el("mapSummary").textContent = map.length
      ? T("unmask.mapReady", { n: map.length })
      : T("unmask.mapEmpty");
    var chips = "";
    var shown = 0;
    for (var i = 0; i < map.length; i++) {
      if (shown >= 12) { break; }
      chips += "<li>" + esc(map[i].placeholder) + "</li>";
      shown += 1;
    }
    if (map.length > shown) {
      chips += "<li>+" + (map.length - shown) + "</li>";
    }
    el("mapChips").innerHTML = chips;
  }

  function restoreNow() {
    var response = el("responseText").value;
    var status = el("restoreStatus");
    if (!response) {
      el("restoredText").value = "";
      status.setAttribute("data-tone", "info");
      status.textContent = T("unmask.statusIdle");
      return { replaced: 0, unknown: [] };
    }
    var r = MGGuard.restore(response, state.map);
    el("restoredText").value = r.restored;
    if (r.replaced > 0) {
      var msg = T("unmask.restored", { n: r.replaced });
      if (r.unknown.length) {
        msg += " " + T("unmask.unknown", { n: r.unknown.length, list: formatUnknown(r.unknown) });
        status.setAttribute("data-tone", "warn");
      } else {
        status.setAttribute("data-tone", "ok");
      }
      status.textContent = msg;
    } else if (r.unknown.length) {
      status.setAttribute("data-tone", "warn");
      status.textContent = T("unmask.unknown", { n: r.unknown.length, list: formatUnknown(r.unknown) });
    } else {
      status.setAttribute("data-tone", "info");
      status.textContent = T("unmask.nothing");
    }
    return r;
  }

  function render() {
    var text = el("inputText").value;
    var opts = readOptions();
    var result = MGGuard.analyze(text, opts);
    state.map = result.items;

    el("inputCount").textContent = T("count.chars", { n: text.length });
    el("maskedText").value = result.masked;
    el("totalBadge").textContent = T("badge.total", { n: result.counts.total });

    var allOff = true;
    for (var i = 0; i < CAT_IDS.length; i++) {
      if (opts.enabled[CAT_IDS[i]]) { allOff = false; break; }
    }
    renderAlert(result.counts, result.truncated, allOff, text.length > 0);
    renderBadges(result.counts);
    renderItems(result.items, result.counts);
    updateUnmaskMap();
    restoreNow();
    return result;
  }

  function setTab(name) {
    var tab = name === "unmask" ? "unmask" : "mask";
    state.tab = tab;
    el("tabMask").setAttribute("aria-selected", tab === "mask" ? "true" : "false");
    el("tabUnmask").setAttribute("aria-selected", tab === "unmask" ? "true" : "false");
    el("panelMask").hidden = tab !== "mask";
    el("panelUnmask").hidden = tab !== "unmask";
    if (tab === "unmask") { restoreNow(); }
  }

  function loadSample(name) {
    var lang = state.uiLang === "en" ? "en" : "ko";
    var key = name === "dev" ? "dev" : "meeting";
    el("inputText").value = MGSAMPLES[key][lang];
    el("customKeywords").value = MGSAMPLES.keywords[key][lang];
    el("responseText").value = "";
    el("restoredText").value = "";
    clearNotes();
    setTab("mask");
    render();
  }

  function clearAll() {
    el("inputText").value = "";
    el("customKeywords").value = "";
    el("responseText").value = "";
    el("restoredText").value = "";
    clearNotes();
    render();
  }

  function copyText(text, noteEl, fallbackEl) {
    if (!text) {
      noteEl.textContent = T("copy.empty");
      return "";
    }
    function ok() { noteEl.textContent = T("copy.done"); }
    function fallback() {
      var okFallback = false;
      try {
        if (fallbackEl && fallbackEl.focus) { fallbackEl.focus(); }
        if (fallbackEl && fallbackEl.select) { fallbackEl.select(); }
        if (document.execCommand) { okFallback = document.execCommand("copy"); }
      } catch (e) { okFallback = false; }
      noteEl.textContent = T(okFallback === false && !fallbackEl ? "copy.fail" : "copy.manual");
    }
    try {
      if (typeof navigator !== "undefined" && navigator && navigator.clipboard && navigator.clipboard.writeText) {
        var p = navigator.clipboard.writeText(text);
        if (p && typeof p.then === "function") { p.then(ok, fallback); } else { ok(); }
      } else {
        fallback();
      }
    } catch (e) {
      fallback();
    }
    return text;
  }

  function copyMasked() {
    return copyText(el("maskedText").value, el("copyNoteMasked"), el("maskedText"));
  }

  function copyRestored() {
    return copyText(el("restoredText").value, el("copyNoteRestored"), el("restoredText"));
  }

  function applyLang(lang) {
    state.uiLang = lang === "en" ? "en" : "ko";
    document.documentElement.lang = state.uiLang;
    document.title = T("meta.title");
    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = T(nodes[i].getAttribute("data-i18n"));
    }
    var htmls = document.querySelectorAll("[data-i18n-html]");
    for (var j = 0; j < htmls.length; j++) {
      htmls[j].innerHTML = T(htmls[j].getAttribute("data-i18n-html"));
    }
    var phs = document.querySelectorAll("[data-i18n-placeholder]");
    for (var p = 0; p < phs.length; p++) {
      phs[p].setAttribute("placeholder", T(phs[p].getAttribute("data-i18n-placeholder")));
    }
    var arias = document.querySelectorAll("[data-i18n-aria]");
    for (var a = 0; a < arias.length; a++) {
      arias[a].setAttribute("aria-label", T(arias[a].getAttribute("data-i18n-aria")));
    }
    el("langKo").setAttribute("aria-pressed", state.uiLang === "ko" ? "true" : "false");
    el("langEn").setAttribute("aria-pressed", state.uiLang === "en" ? "true" : "false");
    clearNotes();
    render();
  }

  function bindEvents() {
    var onInput = function () { clearNotes(); render(); };
    var inputs = ["inputText", "customKeywords", "responseText"].concat(
      ["catEmail", "catPhone", "catRrn", "catFinance", "catSecret", "catIp", "catKeyword"]
    );
    for (var i = 0; i < inputs.length; i++) {
      var node = el(inputs[i]);
      if (!node) { continue; }
      node.addEventListener("input", onInput);
      node.addEventListener("change", onInput);
    }
    el("sampleMeeting").addEventListener("click", function () { loadSample("meeting"); });
    el("sampleDev").addEventListener("click", function () { loadSample("dev"); });
    el("clearBtn").addEventListener("click", clearAll);
    el("copyMaskedBtn").addEventListener("click", copyMasked);
    el("copyRestoredBtn").addEventListener("click", copyRestored);
    el("restoreBtn").addEventListener("click", function () { clearNotes(); restoreNow(); });
    el("tabMask").addEventListener("click", function () { setTab("mask"); });
    el("tabUnmask").addEventListener("click", function () { setTab("unmask"); });
    el("tabMask").addEventListener("keydown", function (ev) {
      if (ev && (ev.key === "ArrowRight" || ev.key === "ArrowDown")) { setTab("unmask"); if (el("tabUnmask").focus) { el("tabUnmask").focus(); } }
    });
    el("tabUnmask").addEventListener("keydown", function (ev) {
      if (ev && (ev.key === "ArrowLeft" || ev.key === "ArrowUp")) { setTab("mask"); if (el("tabMask").focus) { el("tabMask").focus(); } }
    });
    el("langKo").addEventListener("click", function () { applyLang("ko"); });
    el("langEn").addEventListener("click", function () { applyLang("en"); });

    var openers = document.querySelectorAll("[data-open-tab]");
    for (var k = 0; k < openers.length; k++) {
      (function (node) {
        node.addEventListener("click", function () { setTab(node.getAttribute("data-open-tab")); });
      })(openers[k]);
    }
  }

  function initialLang() {
    return document.documentElement.getAttribute("data-ui-lang") === "en" ? "en" : "ko";
  }

  function init() {
    bindEvents();
    var boxIds = ["catEmail", "catPhone", "catRrn", "catFinance", "catSecret", "catIp", "catKeyword"];
    for (var i = 0; i < boxIds.length; i++) {
      if (el(boxIds[i])) { el(boxIds[i]).checked = true; }
    }
    var start = initialLang();
    el("inputText").value = MGSAMPLES.meeting[start];
    el("customKeywords").value = MGSAMPLES.keywords.meeting[start];
    setTab("mask");
    applyLang(start);
  }

  init();

  /* 테스트에서 직접 부를 수 있게 최소한만 노출 */
  window.MGAPP = {
    render: render,
    setTab: setTab,
    loadSample: loadSample,
    clearAll: clearAll,
    copyMasked: copyMasked,
    copyRestored: copyRestored,
    restoreNow: restoreNow,
    applyLang: applyLang,
    readOptions: readOptions
  };
})();
