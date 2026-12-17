/* AI API 비용 계산 엔진 — DOM·네트워크와 무관한 순수 함수 모음
   모든 금액 단위는 USD. 단가는 1M 토큰당 가격.

   사용량(usage):
     inputTokens   요청당 입력 토큰 (정수)
     outputTokens  요청당 출력 토큰 (정수)
     requests      월간 요청 수 (정수)
     cacheRatio    캐시에서 읽히는 입력 비율 0~100 (%)
     batch         Batch API 할인 적용 여부 (boolean)
     fxRate        표시용 원/달러 환율
     mode          "tokens" | "chars"
     lang          "ko" | "mixed" | "en"  (글자→토큰 계수)
     chars         평균 프롬프트 글자 수

   비용 공식:
     cached   = inputTokens * cacheRatio / 100
     uncached = inputTokens - cached
     perReq   = (uncached * input단가 + cached * cached단가 + outputTokens * output단가) / 1e6
     perReq  *= 1 - (batch ? 모델 batch 할인율 : 0)
     monthly  = perReq * requests */

var MGCALC = (function () {
  var CHAR_RATIOS = { ko: 1.2, mixed: 0.7, en: 0.25 };
  var LIMITS = {
    tokens: 10000000,
    chars: 10000000,
    requests: 1000000000,
    fx: 100000
  };
  var DEFAULTS = {
    mode: "tokens",
    inputTokens: 2000,
    outputTokens: 500,
    requests: 10000,
    chars: 1200,
    lang: "ko",
    cacheRatio: 0,
    batch: false,
    fxRate: 1400,
    routeRatio: 30
  };

  function isBlank(v) {
    return v === null || v === undefined || String(v).trim() === "";
  }

  function num(v, fallback) {
    if (typeof v === "number") { return isFinite(v) ? v : fallback; }
    if (isBlank(v)) { return fallback; }
    var s = String(v).replace(/,/g, "").trim();
    var n = Number(s);
    return isFinite(n) ? n : fallback;
  }

  function clamp(n, lo, hi) {
    if (n < lo) { return lo; }
    if (n > hi) { return hi; }
    return n;
  }

  function charRatio(lang) {
    return CHAR_RATIOS[lang] === undefined ? CHAR_RATIOS.ko : CHAR_RATIOS[lang];
  }

  /* 입력값을 계산 가능한 형태로 정리. 빈 값·비숫자는 0, 비율은 0~100으로 자른다. */
  function sanitize(raw) {
    raw = raw || {};
    var mode = raw.mode === "chars" ? "chars" : "tokens";
    var lang = CHAR_RATIOS[raw.lang] === undefined ? "ko" : raw.lang;
    var chars = clamp(Math.round(num(raw.chars, 0)), 0, LIMITS.chars);
    var ratio = charRatio(lang);
    var inputTokens = mode === "chars"
      ? Math.round(chars * ratio)
      : Math.round(clamp(num(raw.inputTokens, 0), 0, LIMITS.tokens));
    var outputTokens = Math.round(clamp(num(raw.outputTokens, 0), 0, LIMITS.tokens));
    var requests = Math.round(clamp(num(raw.requests, 0), 0, LIMITS.requests));
    var cacheRatio = clamp(num(raw.cacheRatio, 0), 0, 100);
    var batch = raw.batch === true || raw.batch === "true" || raw.batch === 1 || raw.batch === "1";
    var fxRate = num(raw.fxRate, DEFAULTS.fxRate);
    if (!(fxRate > 0)) { fxRate = DEFAULTS.fxRate; }
    fxRate = clamp(fxRate, 1, LIMITS.fx);

    return {
      mode: mode,
      lang: lang,
      chars: chars,
      charRatio: ratio,
      inputTokens: inputTokens,
      outputTokens: outputTokens,
      requests: requests,
      cacheRatio: cacheRatio,
      batch: batch,
      fxRate: fxRate
    };
  }

  function cloneUsage(usage) {
    return {
      mode: usage.mode, lang: usage.lang, chars: usage.chars, charRatio: usage.charRatio,
      inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, requests: usage.requests,
      cacheRatio: usage.cacheRatio, batch: usage.batch, fxRate: usage.fxRate
    };
  }

  /* 요청 1회 비용 (USD) */
  function costPerRequest(model, usage) {
    var cached = usage.inputTokens * (usage.cacheRatio / 100);
    var uncached = usage.inputTokens - cached;
    var cost = (uncached * model.input + cached * model.cached + usage.outputTokens * model.output) / 1000000;
    if (usage.batch) {
      cost *= (1 - (model.batch || 0));
    }
    return cost;
  }

  function monthlyCost(model, usage) {
    return costPerRequest(model, usage) * usage.requests + 0;
  }

  function findModel(models, id) {
    for (var i = 0; i < models.length; i++) {
      if (models[i].id === id) { return models[i]; }
    }
    return null;
  }

  /* 전체 모델 비교: 월 비용 오름차순, 동점은 이름순. rank 는 공동 순위 허용. */
  function compare(models, usage, opts) {
    opts = opts || {};
    var rows = models.map(function (m) {
      return {
        model: m,
        provider: m.provider,
        perRequest: costPerRequest(m, usage),
        monthly: monthlyCost(m, usage)
      };
    });
    rows.sort(function (a, b) {
      if (Math.abs(a.monthly - b.monthly) > 1e-12) { return a.monthly - b.monthly; }
      return a.model.name < b.model.name ? -1 : (a.model.name > b.model.name ? 1 : 0);
    });
    var rank = 0;
    var prev = null;
    for (var i = 0; i < rows.length; i++) {
      if (prev === null || Math.abs(rows[i].monthly - prev) > 1e-12) {
        rank = i + 1;
        prev = rows[i].monthly;
      }
      rows[i].rank = rank;
    }
    var baseline = null;
    if (opts.baselineId) {
      for (var b = 0; b < rows.length; b++) {
        if (rows[b].model.id === opts.baselineId) { baseline = rows[b]; break; }
      }
    }
    if (!baseline) { baseline = rows[0] || null; }
    for (var j = 0; j < rows.length; j++) {
      rows[j].isBaseline = !!(baseline && rows[j].model.id === baseline.model.id);
      rows[j].vsBaseline = (baseline && baseline.monthly > 0) ? rows[j].monthly / baseline.monthly : null;
    }
    return rows;
  }

  /* 표시용 정렬 (rank 는 월 비용 기준 순위를 유지) */
  function sortRows(rows, key) {
    var copy = rows.slice();
    function byName(a, b) {
      var x = a.model.name.toLowerCase();
      var y = b.model.name.toLowerCase();
      return x < y ? -1 : (x > y ? 1 : 0);
    }
    if (key === "input") {
      copy.sort(function (a, b) { return a.model.input - b.model.input || byName(a, b); });
    } else if (key === "output") {
      copy.sort(function (a, b) { return a.model.output - b.model.output || byName(a, b); });
    } else if (key === "name") {
      copy.sort(byName);
    } else {
      copy.sort(function (a, b) { return a.rank - b.rank || byName(a, b); });
    }
    return copy;
  }

  function filterByProvider(rows, provider) {
    if (!provider || provider === "all") { return rows.slice(); }
    return rows.filter(function (r) { return r.model.provider === provider; });
  }

  /* 절감 시뮬레이션
     - fullPrice     : 기준 모델 · 캐싱 없음 · 배치 없음 (할인 전 전액)
     - currentBase   : 기준 모델 · 현재 캐시/배치
     - cacheSaving   : 캐싱만 켰을 때 절감
     - batchSaving   : 캐싱 위에 배치를 켰을 때 절감
     - routeCost     : 라우팅 대상 모델 · 현재 캐시/배치
     - routingSaving : 라우팅 비율만큼 저가 모델로 보낼 때 절감
     - optimized     : 최적화 후 월 비용 = (1-r)*currentBase + r*routeCost
     - totalSaving   = fullPrice - optimized = cacheSaving + batchSaving + routingSaving */
  function simulate(models, usage, opts) {
    opts = opts || {};
    var base = findModel(models, opts.baseId) || models[0];
    var route = opts.routeId ? findModel(models, opts.routeId) : null;
    var routePct = clamp(num(opts.routeRatio, 0), 0, 100);
    var r = routePct / 100;

    var noCache = cloneUsage(usage);
    noCache.cacheRatio = 0;
    var noBatch = cloneUsage(usage);
    noBatch.batch = false;
    var full = cloneUsage(usage);
    full.cacheRatio = 0;
    full.batch = false;

    var fullPrice = monthlyCost(base, full);
    var cacheApplied = monthlyCost(base, noBatch);
    var currentBase = monthlyCost(base, usage);
    var routeCost = route ? monthlyCost(route, usage) : currentBase;

    var cacheSaving = fullPrice - cacheApplied;
    var batchSaving = cacheApplied - currentBase;
    var routingSaving = route ? r * (currentBase - routeCost) : 0;
    var optimized = route ? (1 - r) * currentBase + r * routeCost : currentBase;
    var totalSaving = fullPrice - optimized;
    var savingPct = fullPrice > 0 ? (totalSaving / fullPrice) * 100 : 0;

    return {
      base: base,
      route: route,
      routeRatio: routePct,
      fullPrice: fullPrice,
      currentBase: currentBase,
      currentBasePerRequest: costPerRequest(base, usage),
      routeCost: routeCost,
      optimized: optimized,
      cacheSaving: cacheSaving,
      batchSaving: batchSaving,
      routingSaving: routingSaving,
      totalSaving: totalSaving,
      savingPct: savingPct,
      annualSaving: totalSaving * 12,
      annualOptimized: optimized * 12
    };
  }

  /* 화면 입력 점검 — 문제가 있으면 필드별 코드를 돌려준다 (계산은 0/보정값으로 계속) */
  function validate(raw) {
    raw = raw || {};
    var issues = [];
    function checkNumeric(field, labelKey, max) {
      var v = raw[field];
      if (isBlank(v)) { return; }
      var n = Number(String(v).replace(/,/g, "").trim());
      if (!isFinite(n)) {
        issues.push({ field: field, key: labelKey, code: "nan" });
        return;
      }
      if (n < 0) {
        issues.push({ field: field, key: labelKey, code: "negative" });
      } else if (max && n > max) {
        issues.push({ field: field, key: labelKey, code: max <= 100 ? "clamped" : "large" });
      }
    }
    if (raw.mode !== "chars") {
      checkNumeric("inputTokens", "inputTokens", LIMITS.tokens);
    } else {
      checkNumeric("chars", "chars", LIMITS.chars);
    }
    checkNumeric("outputTokens", "outputTokens", LIMITS.tokens);
    checkNumeric("requests", "requests", LIMITS.requests);
    checkNumeric("cacheRatio", "cacheRatio", 100);
    checkNumeric("fxRate", "fxRate", LIMITS.fx);
    if (!isBlank(raw.fxRate)) {
      var fx = Number(String(raw.fxRate).replace(/,/g, "").trim());
      if (isFinite(fx) && fx <= 0) {
        issues.push({ field: "fxRate", key: "fxRate", code: "fx" });
      }
    }
    checkNumeric("routeRatio", "routeRatio", 100);
    return issues;
  }

  return {
    CHAR_RATIOS: CHAR_RATIOS,
    LIMITS: LIMITS,
    DEFAULTS: DEFAULTS,
    num: num,
    clamp: clamp,
    charRatio: charRatio,
    sanitize: sanitize,
    cloneUsage: cloneUsage,
    costPerRequest: costPerRequest,
    monthlyCost: monthlyCost,
    findModel: findModel,
    compare: compare,
    sortRows: sortRows,
    filterByProvider: filterByProvider,
    simulate: simulate,
    validate: validate
  };
})();
