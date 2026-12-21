/* Prompt Guard — 민감정보 탐지·마스킹·복원 엔진
   DOM·네트워크에 의존하지 않는 순수 함수만 둡니다. 브라우저와 테스트(quickjs)에서 그대로 실행됩니다. */
var MGGuard = (function () {
  "use strict";

  var CATEGORIES = ["email", "phone", "rrn", "finance", "secret", "ip", "keyword"];
  var TOKEN_ORDER = ["EMAIL", "PHONE", "RRN", "CARD", "ACCOUNT", "BIZ_NO", "API_KEY", "JWT", "SECRET", "IP", "KEYWORD"];
  var TOKEN_CATEGORY = {
    EMAIL: "email",
    PHONE: "phone",
    RRN: "rrn",
    CARD: "finance",
    ACCOUNT: "finance",
    BIZ_NO: "finance",
    API_KEY: "secret",
    JWT: "secret",
    SECRET: "secret",
    IP: "ip",
    KEYWORD: "keyword"
  };
  var LIMITS = { maxText: 200000, maxKeywords: 100, maxKeywordLen: 80 };

  /* ── 패턴 ─────────────────────────────────────────────────────── */
  var RE_JWT = /\beyJ[A-Za-z0-9_-]{6,4096}\.[A-Za-z0-9_-]{6,4096}\.[A-Za-z0-9_-]{6,4096}/g;
  var RE_BEARER = /\bBearer\s+([A-Za-z0-9._~+\/=-]{20,1024})/gi;
  var RE_API_KEY = [
    /\bsk-[A-Za-z0-9_-]{16,512}/g,
    /\bAIza[0-9A-Za-z_-]{30,512}/g,
    /\bgh[pousr]_[A-Za-z0-9]{20,512}/g,
    /\bgithub_pat_[A-Za-z0-9_]{20,512}/g,
    /\b(?:AKIA|ASIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA)[A-Z0-9]{16}\b/g,
    /\bxox[abprs]-[A-Za-z0-9-]{10,512}/g,
    /\b(?:sk|pk|rk)_(?:live|test)_[0-9A-Za-z]{16,512}/g,
    /\bhf_[A-Za-z0-9]{20,512}/g,
    /\bglpat-[A-Za-z0-9_-]{16,512}/g,
    /\bnpm_[A-Za-z0-9]{20,512}/g,
    /\bya29\.[A-Za-z0-9_-]{20,512}/g,
    /\bSG\.[A-Za-z0-9_-]{16,512}\.[A-Za-z0-9_-]{16,512}/g,
    /\bdop_v1_[a-f0-9]{32,512}/g
  ];
  var RE_SECRET_KEY = "(?:api[_-]?key|apikey|secret(?:[_-]?key)?|jwt[_-]?secret|access[_-]?token|refresh[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key|token|password|passwd|pwd)";
  var RE_SECRET_ASSIGN = new RegExp(RE_SECRET_KEY + "\\s*[:=]\\s*[\"']?([A-Za-z0-9_\\-.\\/+=!@%^&*]{8,512})[\"']?", "gi");
  var RE_SECRET_QUOTED = new RegExp(RE_SECRET_KEY + "\\s*[:=]\\s*([\"'])([^\"'\\r\\n]{8,512})\\1", "gi");
  var RE_URL_CRED = /\b[a-zA-Z][a-zA-Z0-9+.-]{0,31}:\/\/[^:\s\/@]{1,64}:([^@\s\/]{4,256})@/g;
  var RE_RRN = /\b\d{6}-[1-8]\d{6}\b/g;
  var RE_CARD = /\b\d{4}([ -]?)\d{4}\1\d{4}\1\d{4}\b/g;
  var RE_AMEX = /\b3[47]\d{2}[ -]?\d{6}[ -]?\d{5}\b/g;
  var RE_PHONE_DOM = /\b0(?:10|1[16789]|2|3[1-3]|4[1-4]|5[1-4]|6[1-4]|70|50[3-8])([- .]?)\d{3,4}\1\d{4}\b/g;
  var RE_PHONE_INTL = /\+82[- .]?0?(?:10|1[16789]|2|3[1-3]|4[1-4]|5[1-4]|6[1-4]|70|50[3-8])([- .]?)\d{3,4}\1\d{4}\b/g;
  var RE_ACCOUNT = /\b\d{2,6}(?:-\d{2,6}){1,3}\b/g;
  var RE_BIZ_NO = /\b\d{3}-\d{2}-\d{5}\b/g;
  var RE_BIZ_NO_PLAIN = /\b\d{10}\b/g;
  var RE_ACCOUNT_CTX = /(?:계좌(?:번호)?|입금\s*계좌|account(?:\s*(?:number|no\.?))?|acct\.?)\s*(?:은|는|이|가|[:：#])?\s*([0-9][0-9 -]{7,18}[0-9])/gi;
  var RE_EMAIL = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,8}\.[A-Za-z]{2,24}\b/g;
  var RE_IPV4 = /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g;

  /* 파일 확장자처럼 보이는 오탐을 거르기 위한 목록 (icon@2x.png 등) */
  var FILE_TLDS = {
    png: 1, jpg: 1, jpeg: 1, gif: 1, svg: 1, webp: 1, bmp: 1, ico: 1, css: 1, js: 1, mjs: 1,
    ts: 1, jsx: 1, tsx: 1, json: 1, html: 1, htm: 1, txt: 1, csv: 1, pdf: 1, zip: 1, gz: 1, tar: 1,
    md: 1, py: 1, rb: 1, go: 1, rs: 1, java: 1, class: 1, yml: 1, yaml: 1, xml: 1, log: 1, lock: 1,
    map: 1, sh: 1, bat: 1, exe: 1, dll: 1, so: 1, mp3: 1, mp4: 1, mov: 1, wav: 1
  };

  /* ── 보조 함수 ────────────────────────────────────────────────── */
  function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function normalizeEnabled(enabled) {
    var out = {};
    for (var i = 0; i < CATEGORIES.length; i++) {
      var key = CATEGORIES[i];
      out[key] = !(enabled && enabled[key] === false);
    }
    return out;
  }

  function normalizeKeywords(raw) {
    var list = [];
    if (raw === null || raw === undefined) { return list; }
    if (typeof raw === "string") {
      list = raw.split(/[,\n;\u3001]+/);
    } else if (Object.prototype.toString.call(raw) === "[object Array]") {
      list = raw;
    }
    var out = [], seen = {};
    for (var i = 0; i < list.length; i++) {
      var k = String(list[i] === null || list[i] === undefined ? "" : list[i]).trim();
      if (!k) { continue; }
      if (k.length > LIMITS.maxKeywordLen) { k = k.slice(0, LIMITS.maxKeywordLen); }
      var key = k.toLowerCase();
      if (seen[key]) { continue; }
      seen[key] = true;
      out.push(k);
      if (out.length >= LIMITS.maxKeywords) { break; }
    }
    return out;
  }

  function numericBoundary(text, start, end) {
    if (start > 0) {
      var prev = text.charAt(start - 1);
      if (prev >= "0" && prev <= "9") { return false; }
    }
    if (end < text.length) {
      var next = text.charAt(end);
      if (next >= "0" && next <= "9") { return false; }
    }
    return true;
  }

  function luhnValid(digits) {
    if (!digits || digits.length === 0) { return false; }
    var sum = 0, alt = false;
    for (var i = digits.length - 1; i >= 0; i--) {
      var n = digits.charCodeAt(i) - 48;
      if (n < 0 || n > 9) { return false; }
      if (alt) { n *= 2; if (n > 9) { n -= 9; } }
      sum += n;
      alt = !alt;
    }
    return sum % 10 === 0;
  }

  function validYymmdd(six) {
    var mm = parseInt(six.slice(2, 4), 10);
    var dd = parseInt(six.slice(4, 6), 10);
    if (isNaN(mm) || isNaN(dd) || mm < 1 || mm > 12 || dd < 1) { return false; }
    var days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return dd <= days[mm - 1];
  }

  function looksLikeDateGroups(groups) {
    if (groups.length < 2) { return false; }
    if (!/^(19|20)\d\d$/.test(groups[0])) { return false; }
    var m = parseInt(groups[1], 10);
    if (m < 1 || m > 12) { return false; }
    if (groups.length >= 3) {
      var d = parseInt(groups[2], 10);
      return d >= 1 && d <= 31;
    }
    return true;
  }

  function looksLikePhoneGroups(groups) {
    if (groups.length < 2 || groups.length > 3) { return false; }
    var area = groups[0];
    if (!/^(?:01[016789]|0(?:2|3[1-3]|4[1-4]|5[1-4]|6[1-4]|70|50[3-8]))$/.test(area)) { return false; }
    var mid = groups[1], last = groups[groups.length - 1];
    if (groups.length === 2) { return last.length === 4; }
    return (mid.length === 3 || mid.length === 4) && last.length === 4;
  }

  /* 사업자등록번호(국세청 체크 디지트): 앞 9자리에 [1,3,7,1,3,7,1,3,5]를 곱해 더하고,
     9번째 자리×5의 십의 자리를 한 번 더한 뒤 (10 - 합 mod 10) mod 10 == 마지막 자리인지 본다. */
  function validBizNo(digits) {
    if (!digits || digits.length !== 10) { return false; }
    var first = digits.charCodeAt(0) - 48;
    if (first < 1 || first > 9) { return false; }
    var weights = [1, 3, 7, 1, 3, 7, 1, 3, 5];
    var sum = 0;
    for (var i = 0; i < 9; i++) {
      var n = digits.charCodeAt(i) - 48;
      if (n < 0 || n > 9) { return false; }
      sum += n * weights[i];
    }
    var ninth = digits.charCodeAt(8) - 48;
    sum += Math.floor((ninth * 5) / 10);
    var check = (10 - (sum % 10)) % 10;
    return check === digits.charCodeAt(9) - 48;
  }

  function insideUrlCredentials(text, start) {
    var windowStart = Math.max(0, start - 200);
    var before = text.slice(windowStart, start);
    var scheme = before.lastIndexOf("://");
    if (scheme < 0) { return false; }
    var afterScheme = before.slice(scheme + 3);
    if (/[\s\/]/.test(afterScheme)) { return false; }
    return afterScheme.indexOf(":") >= 0;
  }

  /* ── 분석(탐지·마스킹) ───────────────────────────────────────── */
  function analyze(text, opts) {
    text = text === null || text === undefined ? "" : String(text);
    opts = opts || {};
    var truncated = false;
    if (text.length > LIMITS.maxText) { text = text.slice(0, LIMITS.maxText); truncated = true; }
    var enabled = normalizeEnabled(opts.enabled);
    var keywords = normalizeKeywords(opts.keywords);

    var candidates = [];
    var seq = 0;

    function push(start, end, token, priority, value) {
      if (start < 0 || end <= start || end > text.length) { return; }
      var val = value === undefined ? text.slice(start, end) : value;
      /* 이미 마스킹된 자리표시자([EMAIL_1] 등)는 다시 가리지 않는다 */
      if (/^\[[A-Z][A-Z0-9_]*_\d+\]$/.test(val)) { return; }
      seq += 1;
      candidates.push({
        seq: seq,
        start: start,
        end: end,
        token: token,
        category: TOKEN_CATEGORY[token],
        priority: priority,
        value: val
      });
    }

    function scanRe(re, token, priority, cfg) {
      cfg = cfg || {};
      re.lastIndex = 0;
      var m;
      while ((m = re.exec(text)) !== null) {
        if (m[0] === "") { re.lastIndex += 1; continue; }
        var group = cfg.group || 0;
        var value = m[group];
        if (value === null || value === undefined || value === "") { continue; }
        var start, end;
        if (group === 0) {
          start = m.index;
          end = m.index + m[0].length;
        } else {
          var offset = m[0].indexOf(value);
          if (offset < 0) { offset = 0; }
          start = m.index + offset;
          end = start + value.length;
        }
        if (cfg.trimEnd) {
          var trimmed = value.replace(/[.,;:]+$/, "");
          if (!trimmed) { continue; }
          end = start + trimmed.length;
          value = trimmed;
        }
        if (cfg.check && !cfg.check(m, start, end, value)) { continue; }
        push(start, end, token, priority, value);
      }
    }

    var i, k;

    /* 1) API 키·토큰·비밀값 (카테고리 secret) */
    if (enabled.secret) {
      scanRe(RE_JWT, "JWT", 10);
      for (i = 0; i < RE_API_KEY.length; i++) {
        scanRe(RE_API_KEY[i], "API_KEY", 20);
      }
      scanRe(RE_BEARER, "API_KEY", 25, { group: 1 });
      scanRe(RE_URL_CRED, "SECRET", 45, { group: 1 });
      scanRe(RE_SECRET_ASSIGN, "SECRET", 46, {
        group: 1,
        trimEnd: true,
        check: function (m, s, e, v) {
          var raw = m[0];
          var sep = raw.search(/[:=]/);
          var keyPart = sep > 0 ? raw.slice(0, sep).trim() : "";
          var offset = raw.indexOf(":");
          var eq = raw.indexOf("=");
          if (eq >= 0 && (offset < 0 || eq < offset)) { offset = eq; }
          var afterSep = offset >= 0 ? raw.charAt(offset + 1) : "";
          var quoted = afterSep === "\"" || afterSep === "'";
          var envStyle = /^[A-Z][A-Z0-9_]*$/.test(keyPart);
          var looksRandom = /[0-9._\-+\/=!@%^&*]/.test(v) && /[A-Za-z]/.test(v);
          return quoted || envStyle || looksRandom;
        }
      });
      scanRe(RE_SECRET_QUOTED, "SECRET", 46, { group: 2 });
    }

    /* 2) 주민등록번호 */
    if (enabled.rrn) {
      scanRe(RE_RRN, "RRN", 30, {
        check: function (m, s, e, v) { return validYymmdd(v.slice(0, 6)); }
      });
    }

    /* 3) 카드번호 (Luhn 검증) */
    if (enabled.finance) {
      scanRe(RE_CARD, "CARD", 40, {
        check: function (m, s, e, v) {
          var d = v.replace(/[ -]/g, "");
          return d.length === 16 && luhnValid(d);
        }
      });
      scanRe(RE_AMEX, "CARD", 40, {
        check: function (m, s, e, v) {
          var d = v.replace(/[ -]/g, "");
          return d.length === 15 && luhnValid(d);
        }
      });
    }

    /* 4) 전화번호 (한국 휴대폰·지역번호·+82) */
    if (enabled.phone) {
      scanRe(RE_PHONE_DOM, "PHONE", 50, {
        check: function (m, s, e, v) { return numericBoundary(text, s, e); }
      });
      scanRe(RE_PHONE_INTL, "PHONE", 50, {
        check: function (m, s, e, v) {
          if (s > 0 && /[0-9A-Za-z+]/.test(text.charAt(s - 1))) { return false; }
          return numericBoundary(text, s, e);
        }
      });
    }

    /* 5) 계좌번호 */
    if (enabled.finance) {
      /* 사업자등록번호 — 하이픈 형식이 계좌번호보다 먼저 잡히도록 우선순위 55 */
      scanRe(RE_BIZ_NO, "BIZ_NO", 55, {
        check: function (m, s, e, v) {
          if (!numericBoundary(text, s, e)) { return false; }
          return validBizNo(v.replace(/-/g, ""));
        }
      });
      scanRe(RE_BIZ_NO_PLAIN, "BIZ_NO", 55, {
        check: function (m, s, e, v) {
          if (!numericBoundary(text, s, e)) { return false; }
          return validBizNo(v);
        }
      });
      scanRe(RE_ACCOUNT, "ACCOUNT", 60, {
        check: function (m, s, e, v) {
          var groups = v.split("-");
          if (groups.length < 2 || groups.length > 4) { return false; }
          var total = 0;
          for (var g = 0; g < groups.length; g++) {
            if (groups[g].length < 2 || groups[g].length > 6) { return false; }
            total += groups[g].length;
          }
          if (total < 10 || total > 14) { return false; }
          if (looksLikeDateGroups(groups)) { return false; }
          if (looksLikePhoneGroups(groups)) { return false; }
          return true;
        }
      });
      scanRe(RE_ACCOUNT_CTX, "ACCOUNT", 59, {
        group: 1,
        check: function (m, s, e, v) {
          var digits = v.replace(/[^0-9]/g, "");
          if (digits.length < 8 || digits.length > 16) { return false; }
          return true;
        }
      });
    }

    /* 6) 이메일 */
    if (enabled.email) {
      scanRe(RE_EMAIL, "EMAIL", 70, {
        check: function (m, s, e, v) {
          var tld = v.slice(v.lastIndexOf(".") + 1).toLowerCase();
          if (FILE_TLDS[tld]) { return false; }
          if (insideUrlCredentials(text, s)) { return false; }
          var local = v.slice(0, v.indexOf("@"));
          if (!local || local.length > 64) { return false; }
          return true;
        }
      });
    }

    /* 7) IPv4 */
    if (enabled.ip) {
      scanRe(RE_IPV4, "IP", 80, {
        check: function (m, s, e, v) {
          if (s > 0) {
            var prev = text.charAt(s - 1);
            if (prev === "." || (prev >= "0" && prev <= "9")) { return false; }
          }
          if (e < text.length) {
            var next = text.charAt(e);
            if (next === "." || (next >= "0" && next <= "9")) { return false; }
          }
          return true;
        }
      });
    }

    /* 8) 커스텀 키워드 */
    if (enabled.keyword && keywords.length) {
      for (k = 0; k < keywords.length; k++) {
        var kw = keywords[k];
        var re = new RegExp(escapeRegex(kw), "gi");
        var km;
        while ((km = re.exec(text)) !== null) {
          if (km[0] === "") { re.lastIndex += 1; continue; }
          push(km.index, km.index + km[0].length, "KEYWORD", 90, km[0]);
        }
      }
    }

    /* 9) 겹치는 후보 정리: 시작이 빠른 것 → 긴 것 → 우선순위 → 먼저 등록된 것 */
    candidates.sort(function (a, b) {
      if (a.start !== b.start) { return a.start - b.start; }
      var la = a.end - a.start, lb = b.end - b.start;
      if (la !== lb) { return lb - la; }
      if (a.priority !== b.priority) { return a.priority - b.priority; }
      return a.seq - b.seq;
    });
    var accepted = [], lastEnd = -1;
    for (i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (c.start >= lastEnd) { accepted.push(c); lastEnd = c.end; }
    }

    /* 10) 자리표시자 번호 매기기 — 같은 값은 같은 번호, 처음 나온 순서대로 */
    var buckets = {};
    var items = [];
    var matches = [];
    var byToken = {}, byCategory = {};
    for (i = 0; i < TOKEN_ORDER.length; i++) { byToken[TOKEN_ORDER[i]] = 0; }
    for (i = 0; i < CATEGORIES.length; i++) { byCategory[CATEGORIES[i]] = 0; }

    var out = "";
    var pos = 0;
    for (i = 0; i < accepted.length; i++) {
      var cc = accepted[i];
      out += text.slice(pos, cc.start);
      var bucket = buckets[cc.token];
      if (!bucket) { bucket = buckets[cc.token] = { next: 1, byValue: {} }; }
      var mapKey = cc.token === "KEYWORD" ? cc.value.toLowerCase() : cc.value;
      var item = bucket.byValue[mapKey];
      if (!item) {
        var placeholder = "[" + cc.token + "_" + bucket.next + "]";
        bucket.next += 1;
        item = {
          placeholder: placeholder,
          token: cc.token,
          category: cc.category,
          value: cc.value,
          count: 0
        };
        bucket.byValue[mapKey] = item;
        items.push(item);
      }
      item.count += 1;
      byToken[cc.token] += 1;
      byCategory[cc.category] += 1;
      matches.push({
        start: cc.start,
        end: cc.end,
        token: cc.token,
        category: cc.category,
        placeholder: item.placeholder,
        value: cc.value
      });
      out += item.placeholder;
      pos = cc.end;
    }
    out += text.slice(pos);

    return {
      masked: out,
      matches: matches,
      items: items,
      counts: {
        total: matches.length,
        unique: items.length,
        byToken: byToken,
        byCategory: byCategory
      },
      truncated: truncated
    };
  }

  /* ── 복원(Unmask) ───────────────────────────────────────────── */
  function parsePlaceholderKey(placeholder) {
    var m = /^\s*\[?\s*([A-Z][A-Z0-9_]*_\d+)\s*\]?\s*$/.exec(String(placeholder === null || placeholder === undefined ? "" : placeholder));
    return m ? m[1].toUpperCase() : "";
  }

  function restore(text, map) {
    text = text === null || text === undefined ? "" : String(text);
    var lookup = {}, keys = [], entries = 0, skipped = 0;
    var list = map && typeof map.length === "number" ? map : [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!e) { skipped += 1; continue; }
      var key = parsePlaceholderKey(e.placeholder);
      if (!key || typeof e.value !== "string") { skipped += 1; continue; }
      if (!Object.prototype.hasOwnProperty.call(lookup, key)) { keys.push(key); }
      lookup[key] = e.value;
      entries += 1;
    }

    var unknownMap = {}, unknown = [];
    var scan = /\[\s*([A-Z][A-Z0-9_]*_\d+)\s*\]/gi;
    var mm;
    while ((mm = scan.exec(text)) !== null) {
      var k = mm[1].toUpperCase();
      if (!Object.prototype.hasOwnProperty.call(lookup, k)) {
        if (!unknownMap[k]) { unknownMap[k] = { key: k, count: 0 }; unknown.push(unknownMap[k]); }
        unknownMap[k].count += 1;
      }
    }

    if (!keys.length) {
      return {
        restored: text,
        replaced: 0,
        entries: 0,
        keys: [],
        unknown: unknown,
        skipped: skipped
      };
    }

    keys.sort(function (a, b) { return b.length - a.length; });
    var parts = [];
    for (var j = 0; j < keys.length; j++) { parts.push(escapeRegex(keys[j])); }
    var re = new RegExp("\\[\\s*(" + parts.join("|") + ")\\s*\\]", "gi");
    var replaced = 0;
    var restored = text.replace(re, function (whole, found) {
      var up = String(found).toUpperCase();
      if (Object.prototype.hasOwnProperty.call(lookup, up)) {
        replaced += 1;
        return lookup[up];
      }
      return whole;
    });

    return {
      restored: restored,
      replaced: replaced,
      entries: entries,
      keys: keys,
      unknown: unknown,
      skipped: skipped
    };
  }

  return {
    CATEGORIES: CATEGORIES,
    TOKEN_ORDER: TOKEN_ORDER,
    TOKEN_CATEGORY: TOKEN_CATEGORY,
    LIMITS: LIMITS,
    normalizeEnabled: normalizeEnabled,
    normalizeKeywords: normalizeKeywords,
    luhnValid: luhnValid,
    validBizNo: validBizNo,
    analyze: analyze,
    restore: restore
  };
})();
