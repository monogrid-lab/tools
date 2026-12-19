/* AI API 비용 계산기 — 화면 조작과 렌더링.
   계산은 assets/core/calc.js, 문구는 i18n.js, CSV 는 csv.js, 공유 링크는 share.js 에 맡깁니다. */
(function () {
  var state = { uiLang: "ko" };
  var FALLBACK_URL = "https://monogrid-lab.github.io/tools/ai-cost-calc/";
  var DEFAULTS = {
    mode: "tokens", inputTokens: 2000, outputTokens: 500, requests: 10000,
    chars: 1200, lang: "ko", cacheRatio: 0, batch: false, fxRate: 1400,
    routeRatio: 30, baseId: "gpt-6.2-sol", routeId: "gpt-6-luna",
    provider: "all", sort: "cost"
  };
  var PRESETS = {
    chat: { mode: "tokens", inputTokens: 2000, outputTokens: 500, requests: 10000, cacheRatio: 40, batch: false, routeRatio: 40, baseId: "gpt-6.2-sol", routeId: "gpt-6-luna" },
    code: { mode: "tokens", inputTokens: 12000, outputTokens: 1500, requests: 1500, cacheRatio: 50, batch: false, routeRatio: 15, baseId: "claude-sonnet-5-5", routeId: "claude-haiku-5-5" },
    summary: { mode: "chars", chars: 6000, lang: "ko", outputTokens: 800, requests: 5000, cacheRatio: 0, batch: true, routeRatio: 0, baseId: "gemini-4-hydrogen", routeId: "gemini-3.1-flash-lite" },
    bulk: { mode: "chars", chars: 400, lang: "mixed", outputTokens: 60, requests: 200000, cacheRatio: 20, batch: true, routeRatio: 60, baseId: "gpt-6.1-terra", routeId: "gpt-6-luna" }
  };
  var FIELDS = ["inputTokens", "outputTokens", "requests", "charsInput", "cacheRatio", "fxRate", "routeRatio"];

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

  function comma(intStr) {
    return String(intStr).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function fmtNum(v) {
    if (v === null || v === undefined || !isFinite(v)) { return "—"; }
    var n = Number(v);
    var neg = n < 0;
    var s = String(Math.abs(n));
    var parts = s.split(".");
    parts[0] = comma(parts[0]);
    return (neg ? "-" : "") + parts.join(".");
  }

  function fmtUsd(v) {
    if (v === null || v === undefined || !isFinite(v)) { return "—"; }
    if (v === 0) { return "$0.00"; }
    var abs = Math.abs(v);
    var digits = abs >= 1 ? 2 : (abs >= 0.01 ? 4 : 6);
    var fixed = abs.toFixed(digits);
    if (Number(fixed) === 0 && abs > 0) { return (v < 0 ? "-" : "") + "<$0.000001"; }
    var parts = fixed.split(".");
    parts[0] = comma(parts[0]);
    return (v < 0 ? "-$" : "$") + parts.join(".");
  }

  function fmtRate(v) {
    if (v === null || v === undefined || !isFinite(v)) { return "—"; }
    var s = Number(v).toFixed(4);
    while (s.length > 0 && s.charAt(s.length - 1) === "0") { s = s.slice(0, -1); }
    if (s.charAt(s.length - 1) === ".") { s += "00"; }
    var parts = s.split(".");
    if (parts[1] && parts[1].length < 2) { parts[1] = parts[1] + "0"; }
    parts[0] = comma(parts[0]);
    return "$" + parts.join(".");
  }

  function fmtKrw(v) {
    if (v === null || v === undefined || !isFinite(v)) { return "—"; }
    return "₩" + comma(String(Math.round(v)));
  }

  function fmtPct(v) {
    if (v === null || v === undefined || !isFinite(v)) { return "—"; }
    return Number(v).toFixed(1) + "%";
  }

  function fmtCachePct(v) {
    if (v === null || v === undefined || !isFinite(v)) { return "0"; }
    var n = Number(v);
    return String(Math.round(n * 10) / 10);
  }

  function fmtMultiple(v) {
    if (v === null || v === undefined || !isFinite(v)) { return "—"; }
    return "×" + Number(v).toFixed(2);
  }

  function dateStamp() {
    var d = new Date();
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    return String(d.getFullYear()) + pad(d.getMonth() + 1) + pad(d.getDate());
  }

  function providerName(id) {
    for (var i = 0; i < MGMODELS.providers.length; i++) {
      if (MGMODELS.providers[i].id === id) { return MGMODELS.providers[i].name; }
    }
    return id;
  }

  function hasModel(id) {
    return !!MGCALC.findModel(MGMODELS.models, id);
  }

  function populateModelSelects() {
    var options = "";
    for (var i = 0; i < MGMODELS.models.length; i++) {
      var m = MGMODELS.models[i];
      options += '<option value="' + esc(m.id) + '">' + esc(providerName(m.provider) + " · " + m.name) + "</option>";
    }
    el("baseModel").innerHTML = options;
    el("routeModel").innerHTML = options;
    el("baseModel").value = DEFAULTS.baseId;
    el("routeModel").value = DEFAULTS.routeId;
  }

  function readRaw() {
    var raw = {
      mode: el("modeChars").checked ? "chars" : "tokens",
      inputTokens: el("inputTokens").value,
      outputTokens: el("outputTokens").value,
      chars: el("charsInput").value,
      lang: el("charLang").value,
      requests: el("requests").value,
      cacheRatio: el("cacheRatio").value,
      batch: !!el("batchToggle").checked,
      fxRate: el("fxRate").value,
      routeRatio: el("routeRatio").value,
      baseId: el("baseModel").value,
      routeId: el("routeModel").value,
      provider: el("provFilter").value || "all",
      sort: el("sortMode").value || "cost",
      uiLang: state.uiLang
    };
    if (!hasModel(raw.baseId)) { raw.baseId = DEFAULTS.baseId; }
    if (!hasModel(raw.routeId)) { raw.routeId = DEFAULTS.routeId; }
    return raw;
  }

  function shareState(raw) {
    var usage = MGCALC.sanitize(raw);
    var routeRatio = MGCALC.clamp(MGCALC.num(raw.routeRatio, 0), 0, 100);
    return {
      mode: usage.mode,
      inputTokens: usage.mode === "chars" ? MGCALC.clamp(Math.round(MGCALC.num(raw.inputTokens, 0)), 0, MGCALC.LIMITS.tokens) : usage.inputTokens,
      outputTokens: usage.outputTokens,
      requests: usage.requests,
      chars: usage.chars,
      lang: usage.lang,
      cacheRatio: usage.cacheRatio,
      batch: usage.batch,
      fxRate: usage.fxRate,
      baseId: raw.baseId,
      routeRatio: routeRatio,
      routeId: raw.routeId,
      uiLang: state.uiLang,
      provider: raw.provider,
      sort: raw.sort
    };
  }

  function baseUrl() {
    try {
      if (typeof location !== "undefined" && location && location.href) {
        return String(location.href).split("#")[0];
      }
    } catch (e) { /* ignore */ }
    return FALLBACK_URL;
  }

  function markInvalid(issues) {
    var flagged = {};
    for (var i = 0; i < issues.length; i++) { flagged[issues[i].field] = true; }
    for (var f = 0; f < FIELDS.length; f++) {
      var node = el(FIELDS[f]);
      if (!node) { continue; }
      if (flagged[FIELDS[f]]) {
        node.setAttribute("aria-invalid", "true");
      } else {
        node.removeAttribute("aria-invalid");
      }
    }
  }

  function renderAlerts(issues) {
    var box = el("alertBox");
    if (!issues.length) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    var html = "<strong>" + esc(T("issue.title")) + "</strong><ul>";
    for (var i = 0; i < issues.length; i++) {
      var it = issues[i];
      var label = T("label." + it.key);
      html += "<li>" + esc(T("issue." + it.code, { label: label })) + "</li>";
    }
    html += "</ul>";
    box.innerHTML = html;
    box.hidden = false;
  }

  function rowHtml(r, fxRate) {
    var m = r.model;
    var badges = "";
    if (r.rank === 1) { badges += ' <span class="badge badge-ok">' + esc(T("badge.best")) + "</span>"; }
    if (r.isBaseline) { badges += ' <span class="badge badge-info">' + esc(T("badge.base")) + "</span>"; }
    var cachedCell = (m.cached < m.input)
      ? esc(fmtRate(m.cached))
      : '<span class="muted" title="' + esc(T("badge.noCache")) + '">—</span>';
    var note = m.noteKey ? '<span class="row-note">' + esc(T(m.noteKey)) + "</span>" : "";
    var action = r.isBaseline
      ? '<span class="muted">—</span>'
      : '<button type="button" class="btn btn-ghost btn-sm js-base" data-base="' + esc(m.id) + '">' + esc(T("btn.setBase")) + "</button>";
    var cls = (r.rank === 1 ? "best-row " : "") + (r.isBaseline ? "base-row" : "");
    cls = cls.trim();
    return '<tr class="' + esc(cls) + '" data-model="' + esc(m.id) + '">' +
      '<td class="num">' + r.rank + "</td>" +
      '<td class="model-cell"><span class="model-name">' + esc(m.name) + "</span>" + badges +
        '<span class="row-provider">' + esc(providerName(m.provider)) + "</span>" + note + "</td>" +
      '<td class="num">' + esc(fmtRate(m.input)) + "</td>" +
      '<td class="num">' + cachedCell + "</td>" +
      '<td class="num">' + esc(fmtRate(m.output)) + "</td>" +
      '<td class="num">' + esc(fmtUsd(r.perRequest)) + "</td>" +
      '<td class="num strong">' + esc(fmtUsd(r.monthly)) + "</td>" +
      '<td class="num">' + esc(fmtKrw(r.monthly * fxRate)) + "</td>" +
      '<td class="num">' + esc(fmtMultiple(r.vsBaseline)) + "</td>" +
      '<td class="action-cell">' + action + "</td>" +
      "</tr>";
  }

  function render() {
    var raw = readRaw();
    var issues = MGCALC.validate(raw);
    markInvalid(issues);
    renderAlerts(issues);

    var usage = MGCALC.sanitize(raw);
    var isChars = usage.mode === "chars";
    el("charsFields").hidden = !isChars;
    el("tokensFields").hidden = isChars;
    el("charsPreview").textContent = T("dyn.charsPreview", { n: fmtNum(usage.inputTokens) });

    var allRows = MGCALC.compare(MGMODELS.models, usage, { baselineId: raw.baseId });
    var sim = MGCALC.simulate(MGMODELS.models, usage, {
      baseId: raw.baseId, routeId: raw.routeId, routeRatio: raw.routeRatio
    });

    var filtered = MGCALC.filterByProvider(allRows, raw.provider);
    var visible = MGCALC.sortRows(filtered, raw.sort);
    var body = "";
    for (var i = 0; i < visible.length; i++) { body += rowHtml(visible[i], usage.fxRate); }
    el("compareBody").innerHTML = body;
    el("compareCount").textContent = T("dyn.compareCount", { shown: visible.length, total: allRows.length });
    el("compareEmpty").hidden = visible.length !== 0;

    var cheapest = allRows[0];
    var batchText = T(usage.batch ? "status.batchOn" : "status.batchOff");
    if (cheapest) {
      el("kpiCheapName").textContent = cheapest.model.name;
      el("kpiCheapSub").textContent = T("dyn.kpiCheapSub", {
        usd: fmtUsd(cheapest.monthly), per: fmtUsd(cheapest.perRequest)
      });
    }
    el("kpiBaseValue").textContent = fmtUsd(sim.currentBase);
    el("kpiBaseSub").textContent = T("dyn.kpiBaseSub", {
      model: sim.base.name, req: fmtNum(usage.requests)
    });
    el("kpiSaveValue").textContent = fmtUsd(sim.totalSaving);
    el("kpiSaveSub").textContent = T("dyn.kpiSaveSub", {
      pct: fmtPct(sim.savingPct), annual: fmtUsd(sim.annualSaving)
    });
    el("kpiUsageValue").textContent = fmtNum(usage.inputTokens) + " / " + fmtNum(usage.outputTokens);
    el("kpiUsageSub").textContent = T("dyn.kpiUsageSub", {
      inTok: fmtNum(usage.inputTokens), outTok: fmtNum(usage.outputTokens),
      cache: fmtCachePct(usage.cacheRatio), batch: batchText
    });
    el("usageSummary").textContent = T("dyn.usageSummary", {
      inTok: fmtNum(usage.inputTokens), outTok: fmtNum(usage.outputTokens),
      req: fmtNum(usage.requests), cache: fmtCachePct(usage.cacheRatio), batch: batchText
    });

    el("simFull").textContent = fmtUsd(sim.fullPrice);
    el("simOptimized").textContent = fmtUsd(sim.optimized);
    el("simSaving").textContent = fmtUsd(sim.totalSaving);
    el("simSavingPct").textContent = fmtPct(sim.savingPct);
    el("simAnnual").textContent = fmtUsd(sim.annualSaving);
    el("simCacheLabel").textContent = T("dyn.simCacheRow", { pct: fmtCachePct(usage.cacheRatio) });
    el("simCacheValue").textContent = fmtUsd(sim.cacheSaving);
    el("simBatchValue").textContent = fmtUsd(sim.batchSaving);
    if (sim.route && sim.routeRatio > 0) {
      el("simRouteLabel").textContent = T("dyn.simRouteRow", {
        pct: fmtCachePct(sim.routeRatio), model: sim.route.name
      });
    } else {
      el("simRouteLabel").textContent = T("sim.routeOff");
    }
    el("simRouteValue").textContent = fmtUsd(sim.routingSaving);
    el("simTotalValue").textContent = fmtUsd(sim.totalSaving);

    el("shareLink").value = MGSHARE.buildUrl(baseUrl(), shareState(raw));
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
    render();
  }

  function setMode(mode) {
    el("modeTokens").checked = mode !== "chars";
    el("modeChars").checked = mode === "chars";
  }

  function applyPreset(name) {
    var p = PRESETS[name];
    if (!p) { return; }
    setMode(p.mode || "tokens");
    if (p.inputTokens !== undefined) { el("inputTokens").value = String(p.inputTokens); }
    if (p.outputTokens !== undefined) { el("outputTokens").value = String(p.outputTokens); }
    if (p.requests !== undefined) { el("requests").value = String(p.requests); }
    if (p.chars !== undefined) { el("charsInput").value = String(p.chars); }
    if (p.lang !== undefined) { el("charLang").value = p.lang; }
    if (p.cacheRatio !== undefined) { el("cacheRatio").value = String(p.cacheRatio); }
    if (p.batch !== undefined) { el("batchToggle").checked = !!p.batch; }
    if (p.routeRatio !== undefined) { el("routeRatio").value = String(p.routeRatio); }
    if (p.baseId && hasModel(p.baseId)) { el("baseModel").value = p.baseId; }
    if (p.routeId && hasModel(p.routeId)) { el("routeModel").value = p.routeId; }
    render();
  }

  function resetAll() {
    setMode(DEFAULTS.mode);
    el("inputTokens").value = String(DEFAULTS.inputTokens);
    el("outputTokens").value = String(DEFAULTS.outputTokens);
    el("requests").value = String(DEFAULTS.requests);
    el("charsInput").value = String(DEFAULTS.chars);
    el("charLang").value = DEFAULTS.lang;
    el("cacheRatio").value = String(DEFAULTS.cacheRatio);
    el("batchToggle").checked = DEFAULTS.batch;
    el("fxRate").value = String(DEFAULTS.fxRate);
    el("routeRatio").value = String(DEFAULTS.routeRatio);
    el("baseModel").value = DEFAULTS.baseId;
    el("routeModel").value = DEFAULTS.routeId;
    el("provFilter").value = DEFAULTS.provider;
    el("sortMode").value = DEFAULTS.sort;
    el("copyNote").textContent = "\u00a0";
    render();
  }

  function downloadCsv() {
    var raw = readRaw();
    var usage = MGCALC.sanitize(raw);
    var rows = MGCALC.compare(MGMODELS.models, usage, { baselineId: raw.baseId });
    var csvText = MGCSV.comparison(rows, usage, state.uiLang);
    var blob = new Blob(["\uFEFF" + csvText], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "ai-cost-calc-comparison-" + dateStamp() + ".csv";
    a.click();
    URL.revokeObjectURL(url);
    return csvText;
  }

  function copyShareLink() {
    var link = el("shareLink").value;
    function ok() { el("copyNote").textContent = T("copy.done"); }
    function fallback() {
      try {
        el("shareLink").focus();
        el("shareLink").select();
        document.execCommand("copy");
      } catch (e) { /* ignore */ }
      el("copyNote").textContent = T("copy.manual");
    }
    try {
      if (typeof navigator !== "undefined" && navigator && navigator.clipboard && navigator.clipboard.writeText) {
        var p = navigator.clipboard.writeText(link);
        if (p && typeof p.then === "function") { p.then(ok, fallback); } else { ok(); }
      } else {
        fallback();
      }
    } catch (e) {
      fallback();
    }
    return link;
  }

  function useCheapestRoute() {
    var raw = readRaw();
    var usage = MGCALC.sanitize(raw);
    var rows = MGCALC.compare(MGMODELS.models, usage, { baselineId: raw.baseId });
    if (rows.length) {
      el("routeModel").value = rows[0].model.id;
      render();
    }
  }

  function applyShareState(decoded) {
    if (!decoded) { return; }
    if (decoded.uiLang) { state.uiLang = decoded.uiLang; }
    if (decoded.mode) { setMode(decoded.mode); }
    if (decoded.inputTokens !== null) { el("inputTokens").value = String(decoded.inputTokens); }
    if (decoded.outputTokens !== null) { el("outputTokens").value = String(decoded.outputTokens); }
    if (decoded.requests !== null) { el("requests").value = String(decoded.requests); }
    if (decoded.chars !== null) { el("charsInput").value = String(decoded.chars); }
    if (decoded.lang) { el("charLang").value = decoded.lang; }
    if (decoded.cacheRatio !== null) { el("cacheRatio").value = String(decoded.cacheRatio); }
    if (decoded.batch !== null) { el("batchToggle").checked = decoded.batch; }
    if (decoded.fxRate !== null && decoded.fxRate > 0) { el("fxRate").value = String(decoded.fxRate); }
    if (decoded.routeRatio !== null) { el("routeRatio").value = String(decoded.routeRatio); }
    if (decoded.baseId && hasModel(decoded.baseId)) { el("baseModel").value = decoded.baseId; }
    if (decoded.routeId && hasModel(decoded.routeId)) { el("routeModel").value = decoded.routeId; }
    if (decoded.provider) {
      var okProv = decoded.provider === "all";
      for (var i = 0; i < MGMODELS.providers.length; i++) {
        if (MGMODELS.providers[i].id === decoded.provider) { okProv = true; }
      }
      if (okProv) { el("provFilter").value = decoded.provider; }
    }
    if (decoded.sort && ["cost", "input", "output", "name"].indexOf(decoded.sort) >= 0) {
      el("sortMode").value = decoded.sort;
    }
  }

  function bindEvents() {
    var onChange = function () { render(); };
    var ids = ["inputTokens", "outputTokens", "requests", "charsInput", "charLang", "cacheRatio", "batchToggle", "fxRate", "routeRatio", "provFilter", "sortMode", "baseModel", "routeModel", "modeTokens", "modeChars"];
    for (var i = 0; i < ids.length; i++) {
      var node = el(ids[i]);
      if (!node) { continue; }
      node.addEventListener("input", onChange);
      node.addEventListener("change", onChange);
    }
    el("presetChat").addEventListener("click", function () { applyPreset("chat"); });
    el("presetCode").addEventListener("click", function () { applyPreset("code"); });
    el("presetSummary").addEventListener("click", function () { applyPreset("summary"); });
    el("presetBulk").addEventListener("click", function () { applyPreset("bulk"); });
    el("resetBtn").addEventListener("click", resetAll);
    el("csvBtn").addEventListener("click", downloadCsv);
    el("copyLinkBtn").addEventListener("click", copyShareLink);
    el("routeCheapestBtn").addEventListener("click", useCheapestRoute);
    el("langKo").addEventListener("click", function () { applyLang("ko"); });
    el("langEn").addEventListener("click", function () { applyLang("en"); });

    el("compareBody").addEventListener("click", function (ev) {
      var node = ev && ev.target;
      var guard = 0;
      while (node && node !== el("compareBody") && guard < 20) {
        if (node.getAttribute) {
          var id = node.getAttribute("data-base");
          if (id && hasModel(id)) {
            el("baseModel").value = id;
            render();
            return;
          }
        }
        node = node.parent;
        guard++;
      }
    });
  }

  function initialLang() {
    return document.documentElement.getAttribute("data-ui-lang") === "en" ? "en" : "ko";
  }

  function init() {
    state.uiLang = initialLang();
    populateModelSelects();
    bindEvents();
    var decoded = null;
    try {
      if (typeof location !== "undefined" && location && location.hash) {
        decoded = MGSHARE.decode(location.hash);
      }
    } catch (e) { decoded = null; }
    applyShareState(decoded);
    applyLang(state.uiLang);
  }

  init();

  /* 테스트에서 직접 부를 수 있게 최소한만 노출 */
  window.MGAPP = {
    render: render,
    applyPreset: applyPreset,
    applyLang: applyLang,
    downloadCsv: downloadCsv,
    copyShareLink: copyShareLink,
    readRaw: readRaw,
    shareState: shareState
  };
})();
