/* 공유 링크 — 설정을 주소의 # 뒤에 담는다. # 프래그먼트는 서버로 전송되지 않는다.
   예: #m=t&in=2000&out=500&req=10000&ch=1200&lg=ko&c=0&b=0&fx=1400&base=gpt-6.2-sol&rr=30&route=gpt-6-luna&lang=ko&prov=all&sort=cost */
var MGSHARE = (function () {
  var KNOWN = {
    m: 1, "in": 1, out: 1, req: 1, ch: 1, lg: 1, c: 1, b: 1, fx: 1,
    base: 1, rr: 1, route: 1, lang: 1, prov: 1, sort: 1
  };

  function numOrNull(v) {
    if (v === undefined || v === null || String(v).trim() === "") { return null; }
    var n = Number(String(v).replace(/,/g, "").trim());
    return isFinite(n) ? n : null;
  }

  function encode(state) {
    state = state || {};
    var parts = [];
    function add(k, v) {
      if (v === undefined || v === null) { return; }
      parts.push(k + "=" + encodeURIComponent(String(v)));
    }
    add("m", state.mode === "chars" ? "c" : "t");
    add("in", state.inputTokens);
    add("out", state.outputTokens);
    add("req", state.requests);
    add("ch", state.chars);
    add("lg", state.lang);
    add("c", state.cacheRatio);
    add("b", state.batch ? "1" : "0");
    add("fx", state.fxRate);
    add("base", state.baseId);
    add("rr", state.routeRatio);
    add("route", state.routeId);
    add("lang", state.uiLang === "en" ? "en" : "ko");
    add("prov", state.provider || "all");
    add("sort", state.sort || "cost");
    return parts.join("&");
  }

  function decode(hash) {
    if (hash === undefined || hash === null) { return null; }
    var q = String(hash).replace(/^#/, "").replace(/^\?/, "").trim();
    if (q === "") { return null; }
    var pairs = q.split("&");
    var out = {};
    var found = false;
    for (var i = 0; i < pairs.length; i++) {
      var pair = pairs[i];
      if (!pair) { continue; }
      var idx = pair.indexOf("=");
      var k = idx < 0 ? pair : pair.slice(0, idx);
      var v = idx < 0 ? "" : pair.slice(idx + 1);
      if (!KNOWN[k]) { continue; }
      try { v = decodeURIComponent(v); } catch (e) { continue; }
      out[k] = v;
      found = true;
    }
    if (!found) { return null; }
    if (out.m === undefined && out.in === undefined && out.req === undefined && out.base === undefined) {
      return null;
    }
    var uiLang = out.lang === "en" ? "en" : (out.lang === "ko" ? "ko" : null);
    var charLang = (out.lg === "en" || out.lg === "mixed" || out.lg === "ko") ? out.lg : null;
    var batchVal = null;
    if (out.b === "1" || out.b === "true") { batchVal = true; }
    if (out.b === "0" || out.b === "false") { batchVal = false; }
    return {
      mode: out.m === "c" ? "chars" : (out.m === "t" ? "tokens" : null),
      inputTokens: numOrNull(out["in"]),
      outputTokens: numOrNull(out.out),
      requests: numOrNull(out.req),
      chars: numOrNull(out.ch),
      lang: charLang,
      cacheRatio: numOrNull(out.c),
      batch: batchVal,
      fxRate: numOrNull(out.fx),
      baseId: out.base || null,
      routeRatio: numOrNull(out.rr),
      routeId: out.route || null,
      uiLang: uiLang,
      provider: out.prov || null,
      sort: out.sort || null
    };
  }

  function buildUrl(baseUrl, state) {
    var base = String(baseUrl || "").split("#")[0];
    return base + "#" + encode(state);
  }

  return {
    encode: encode,
    decode: decode,
    buildUrl: buildUrl
  };
})();
