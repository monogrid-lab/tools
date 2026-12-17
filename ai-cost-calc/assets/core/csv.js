/* 비교 결과 CSV 만들기 — RFC 4180 이스케이프, 헤더는 현재 언어(i18n) */
var MGCSV = (function () {
  var HEADER_KEYS = [
    "csv.rank", "csv.provider", "csv.model", "csv.id",
    "csv.input", "csv.cached", "csv.output", "csv.batch",
    "csv.inTokens", "csv.outTokens", "csv.cacheRatio", "csv.requests",
    "csv.perRequest", "csv.monthly", "csv.monthlyKrw", "csv.vsBase", "csv.isBase"
  ];

  function esc(v) {
    if (v === null || v === undefined) { return ""; }
    var s = String(v);
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function trimNum(v) {
    if (typeof v !== "number" || !isFinite(v)) { return ""; }
    return String(Math.round(v * 1000000) / 1000000);
  }

  function providerName(id) {
    var list = (typeof MGMODELS !== "undefined" && MGMODELS.providers) ? MGMODELS.providers : [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) { return list[i].name; }
    }
    return id || "";
  }

  /* rows: MGCALC.compare 결과 (월 비용 순). 전체 모델을 넘긴다. */
  function comparison(rows, usage, lang) {
    var out = [];
    var header = [];
    for (var h = 0; h < HEADER_KEYS.length; h++) {
      header.push(MGI18N.t(lang, HEADER_KEYS[h]));
    }
    out.push(header);
    var yes = MGI18N.t(lang, "csv.yes");
    var no = MGI18N.t(lang, "csv.no");
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var m = r.model;
      out.push([
        r.rank,
        providerName(m.provider),
        m.name,
        m.id,
        trimNum(m.input),
        trimNum(m.cached),
        trimNum(m.output),
        Math.round((m.batch || 0) * 100),
        usage.inputTokens,
        usage.outputTokens,
        trimNum(usage.cacheRatio),
        usage.requests,
        r.perRequest.toFixed(6),
        r.monthly.toFixed(4),
        Math.round(r.monthly * usage.fxRate),
        r.vsBaseline === null ? "" : r.vsBaseline.toFixed(3),
        r.isBaseline ? yes : no
      ]);
    }
    var lines = [];
    for (var j = 0; j < out.length; j++) {
      var cells = [];
      for (var k = 0; k < out[j].length; k++) {
        cells.push(esc(out[j][k]));
      }
      lines.push(cells.join(","));
    }
    return lines.join("\r\n");
  }

  return {
    HEADER_KEYS: HEADER_KEYS,
    esc: esc,
    comparison: comparison
  };
})();
