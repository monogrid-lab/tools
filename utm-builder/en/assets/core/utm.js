/*!
 * MonoGrid Lab — UTM 링크 생성·검사 엔진 (DOM 비의존, 순수 함수)
 * ------------------------------------------------------------------
 * 서버로 보내는 값은 하나도 없습니다. 입력 → 검사 → 정규화 → 링크 조립만 합니다.
 */
var MGUTM = (function () {
  'use strict';

  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var LABELS = {
    utm_source: 'Source',
    utm_medium: 'Medium',
    utm_campaign: 'Campaign',
    utm_content: 'Content',
    utm_term: 'Term'
  };

  var MEDIUM_HINTS = [
    { value: 'cpc', label: 'cpc', note: 'Paid search and display clicks' },
    { value: 'display', label: 'display', note: 'Banner and display impressions' },
    { value: 'paid_social', label: 'paid_social', note: 'Paid social, e.g. Meta and LinkedIn' },
    { value: 'social', label: 'social', note: 'Organic social posts' },
    { value: 'email', label: 'email', note: 'Newsletter and email' },
    { value: 'video', label: 'video', note: 'YouTube and video' },
    { value: 'qr', label: 'qr', note: 'Offline print QR' },
    { value: 'referral', label: 'referral', note: 'Partners and link swaps' },
    { value: 'organic', label: 'organic', note: 'Organic traffic' }
  ];

  var OBJECTIVES = [
    { value: 'brand', label: 'Brand' },
    { value: 'conv', label: 'Conversion' },
    { value: 'retarget', label: 'Retargeting' },
    { value: 'launch', label: 'Launch' },
    { value: 'always', label: 'Always-on' }
  ];

  var PATTERNS = [
    { value: 'month', label: 'Monthly', template: '{yyyymm}_{source}_{medium}_{objective}' },
    { value: 'quarter', label: 'Quarterly', template: '{yyyy}q{q}_{source}_{medium}_{objective}' },
    { value: 'day', label: 'Daily', template: '{yyyymmdd}_{source}_{medium}_{objective}_{detail}' },
    { value: 'simple', label: 'Channel + goal only', template: '{source}_{objective}' }
  ];

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ── 값 정규화 ─────────────────────────────────────────── */
  function normalizeValue(value, opts) {
    opts = opts || {};
    var s = String(value === null || typeof value === 'undefined' ? '' : value);
    s = s.replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
    if (!s) { return ''; }
    if (opts.lowercase !== false) { s = s.toLowerCase(); }
    if (opts.slug !== false) {
      s = s.replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
    }
    return s;
  }

  function percentBytes(cp) {
    var bytes;
    if (cp < 0x80) { bytes = [cp]; }
    else if (cp < 0x800) { bytes = [0xc0 | (cp >> 6), 0x80 | (cp & 63)]; }
    else if (cp < 0x10000) { bytes = [0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)]; }
    else { bytes = [0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)]; }
    var out = '';
    for (var i = 0; i < bytes.length; i++) {
      out += '%' + (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16).toUpperCase();
    }
    return out;
  }

  /* RFC 3986 기준: 비예약 문자만 그대로, 나머지는 대문자 퍼센트 인코딩 */
  function encodeComponent(text, opts) {
    opts = opts || {};
    var out = '', i, ch, code, low, cp;
    for (i = 0; i < text.length; i++) {
      ch = text.charAt(i);
      code = text.charCodeAt(i);
      if (code < 128) {
        out += /[A-Za-z0-9\-_.~]/.test(ch) ? ch : percentBytes(code);
        continue;
      }
      if (opts.encodeNonAscii === false) { out += ch; continue; }
      if (code >= 0xd800 && code < 0xdc00) {
        low = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
        if (low >= 0xdc00 && low < 0xe000) {
          cp = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
          out += percentBytes(cp);
          i++;
          continue;
        }
        out += percentBytes(0xfffd); /* 짝 없는 서로게이트 */
        continue;
      }
      if (code >= 0xdc00 && code < 0xe000) { out += percentBytes(0xfffd); continue; }
      out += percentBytes(code);
    }
    return out;
  }

  function safeDecode(text) {
    try { return decodeURIComponent(String(text).replace(/\+/g, '%20')); } catch (e) { return String(text); }
  }

  /* ── URL 해석 ─────────────────────────────────────────── */
  function parseUrl(raw) {
    var input = String(raw === null || typeof raw === 'undefined' ? '' : raw);
    var s = input.trim();
    var out = {
      ok: false, input: input, errors: [], warnings: [], autoScheme: false,
      scheme: '', host: '', port: '', path: '/', query: [], hash: '', display: ''
    };
    if (!s) {
      out.errors.push({ code: 'empty', message: 'Enter the page URL you want to promote.' });
      return out;
    }
    if (/^(javascript|data|vbscript|file):/i.test(s)) {
      out.errors.push({ code: 'scheme', message: 'UTM can only be added to an http:// or https:// URL.' });
      return out;
    }
    if (/\s/.test(s)) {
      out.warnings.push({ code: 'space_in_url', message: 'The URL contains spaces. Spaces are removed automatically.' });
      s = s.replace(/\s+/g, '');
    }
    if (!/^[a-zA-Z][a-zA-Z0-9+.\-]*:\/\//.test(s)) {
      if (/^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(s)) {
        out.errors.push({ code: 'scheme', message: 'Enter a URL starting with http:// or https://.' });
        return out;
      }
      s = 'https://' + s.replace(/^\/+/, '');
      out.autoScheme = true;
      out.warnings.push({ code: 'scheme_added', message: 'No scheme was given, so https:// was added.' });
    }
    var m = /^([a-zA-Z][a-zA-Z0-9+.\-]*):\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/.exec(s);
    if (!m) {
      out.errors.push({ code: 'format', message: 'Could not parse the URL. Example: https://shop.example.com/page' });
      return out;
    }
    var scheme = m[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      out.errors.push({ code: 'scheme', message: 'UTM can only be added to an http:// or https:// URL.' });
      return out;
    }
    out.scheme = scheme;

    var authority = m[2] || '';
    if (authority.indexOf('@') >= 0) { authority = authority.slice(authority.lastIndexOf('@') + 1); }
    var port = '';
    var portMatch = /^(\[[^\]]+\]|[^:]+):(\d+)$/.exec(authority);
    if (portMatch) {
      authority = portMatch[1];
      port = portMatch[2];
    }
    var host = authority.toLowerCase();
    if (!host) {
      out.errors.push({ code: 'host_missing', message: 'The domain is missing. Example: https://shop.example.com' });
      return out;
    }
    if (!/^(\[[0-9a-f:.]+\]|[a-z0-9\u00a1-\uffff.\-]+)$/.test(host)) {
      out.errors.push({ code: 'host_invalid', message: 'The domain contains characters that are not allowed: ' + authority });
      return out;
    }
    out.host = host;
    out.port = port;
    if (host.indexOf('.') < 0 && host.charAt(0) !== '[' && host !== 'localhost') {
      out.warnings.push({ code: 'host_no_dot', message: 'The domain has no dot (.). Leave it if this is an internal address.' });
    }

    var path = m[3] || '';
    out.path = path || '/';

    var query = [];
    var qs = m[4] ? m[4].slice(1) : '';
    if (qs) {
      var pairs = qs.split('&');
      for (var i = 0; i < pairs.length; i++) {
        if (!pairs[i]) { continue; }
        var eq = pairs[i].indexOf('=');
        var rawKey = eq < 0 ? pairs[i] : pairs[i].slice(0, eq);
        var rawValue = eq < 0 ? '' : pairs[i].slice(eq + 1);
        query.push({
          key: safeDecode(rawKey),
          value: safeDecode(rawValue),
          rawKey: rawKey,
          rawValue: rawValue
        });
      }
    }
    out.query = query;
    out.hash = m[5] || '';
    out.ok = true;
    out.display = out.scheme + '://' + out.host + (out.port ? ':' + out.port : '') + out.path;
    return out;
  }

  /* ── UTM 조립 ─────────────────────────────────────────── */
  function build(input, options) {
    input = input || {};
    var opts = options || {};
    var parsed = parseUrl(input.url);
    var result = {
      ok: false,
      link: '',
      params: [],
      errors: parsed.errors.slice(),
      warnings: parsed.warnings.slice(),
      length: 0,
      hasExistingUtm: false,
      replaced: 0,
      noParams: false,
      autoScheme: parsed.autoScheme,
      base: parsed.ok ? parsed.display : ''
    };
    if (!parsed.ok) { return result; }

    var values = {
      utm_source: normalizeValue(input.source, opts),
      utm_medium: normalizeValue(input.medium, opts),
      utm_campaign: normalizeValue(input.campaign, opts),
      utm_content: normalizeValue(input.content, opts),
      utm_term: normalizeValue(input.term, opts)
    };

    var kept = [], i, pair;
    var existingUtm = 0;
    for (i = 0; i < parsed.query.length; i++) {
      pair = parsed.query[i];
      if (UTM_KEYS.indexOf(pair.key.toLowerCase()) >= 0) {
        existingUtm++;
        if (opts.replaceExisting === false) { kept.push(pair); }
      } else {
        kept.push(pair);
      }
    }
    result.hasExistingUtm = existingUtm > 0;
    result.replaced = opts.replaceExisting === false ? 0 : existingUtm;

    var added = [];
    for (i = 0; i < UTM_KEYS.length; i++) {
      var key = UTM_KEYS[i];
      if (values[key]) {
        added.push({ key: key, value: values[key] });
      }
    }

    /* 원래 링크에 있던 다른 파라미터는 값·순서를 그대로 둡니다 (UTM 값만 정규화) */
    var encodedQuery = [];
    for (i = 0; i < kept.length; i++) {
      pair = kept[i];
      encodedQuery.push(encodeComponent(pair.key, opts) + '=' + encodeComponent(pair.value, opts));
    }

    if (opts.replaceExisting === false && existingUtm > 0) {
      result.warnings.push({
        code: 'utm_appended',
        message: 'Kept ' + existingUtm + ' existing UTM value(s) and appended the new ones. When a parameter appears twice, GA4 uses the first value.'
      });
    }
    if (!added.length) {
      result.noParams = true;
      result.warnings.push({ code: 'no_params', message: 'No UTM values were given, so only the URL was cleaned. Start with source and medium.' });
    }

    var queryString = encodedQuery.concat(added.map(function (item) {
      return encodeComponent(item.key, opts) + '=' + encodeComponent(item.value, opts);
    })).join('&');

    var link = parsed.scheme + '://' + parsed.host + (parsed.port ? ':' + parsed.port : '') + parsed.path;
    if (queryString) { link += '?' + queryString; }
    link += parsed.hash;

    result.ok = true;
    result.link = link;
    result.length = link.length;
    result.params = added.map(function (item) {
      return { key: item.key, label: LABELS[item.key] || item.key, value: item.value };
    });
    result.keptParams = kept.map(function (p) { return { key: p.key, value: p.value }; });
    result.path = parsed.path;
    result.host = parsed.host;

    if (values.utm_source && values.utm_medium && !values.utm_campaign) {
      result.warnings.push({ code: 'campaign_missing', message: 'The campaign name is empty. Add one to split results by campaign.' });
    }
    if (values.utm_content && !values.utm_campaign) {
      result.warnings.push({ code: 'content_without_campaign', message: 'Content alone rarely separates campaigns. Fill in the campaign too.' });
    }
    if (link.length > 2000) {
      result.warnings.push({ code: 'too_long', message: 'The link is over 2,000 characters. Some browsers and platforms may truncate it.' });
    }
    if (parsed.hash) {
      result.warnings.push({ code: 'hash', message: 'The URL has a #anchor. UTM parameters were placed before the #.' });
    }
    return result;
  }

  /* ── 캠페인 이름 규칙 ─────────────────────────────────── */
  function campaignName(input) {
    input = input || {};
    var template = '{yyyymm}_{source}_{medium}_{objective}';
    for (var i = 0; i < PATTERNS.length; i++) {
      if (PATTERNS[i].value === input.pattern) { template = PATTERNS[i].template; }
    }
    var date = input.date ? new Date(input.date + (String(input.date).length <= 10 ? 'T00:00:00' : '')) : new Date();
    if (isNaN(date.getTime())) { date = new Date(); }
    var yyyy = String(date.getFullYear());
    var mm = pad2(date.getMonth() + 1);
    var dd = pad2(date.getDate());
    var quarter = String(Math.floor(date.getMonth() / 3) + 1);
    var tokens = {
      '{yyyymm}': yyyy + mm,
      '{yyyymmdd}': yyyy + mm + dd,
      '{yyyy}': yyyy,
      '{mm}': mm,
      '{dd}': dd,
      '{q}': quarter,
      '{source}': input.source || 'channel',
      '{medium}': input.medium || '',
      '{objective}': input.objective || 'conv',
      '{detail}': input.detail || 'a'
    };
    var name = template;
    for (var key in tokens) {
      if (Object.prototype.hasOwnProperty.call(tokens, key)) {
        name = name.split(key).join(tokens[key]);
      }
    }
    name = name.replace(/\{[^}]*\}/g, '');
    name = name.replace(/_{2,}/g, '_').replace(/^_+|_+$/g, '').replace(/-{2,}/g, '-').replace(/^[_-]+|[_-]+$/g, '');
    return normalizeValue(name, { lowercase: true, slug: true });
  }

  function checkNaming(value) {
    var s = String(value === null || typeof value === 'undefined' ? '' : value);
    var issues = [];
    if (!s.trim()) {
      issues.push({ level: 'info', code: 'empty', message: 'The campaign name is empty.' });
      return issues;
    }
    if (/[A-Z]/.test(s)) {
      issues.push({ level: 'warn', code: 'upper', message: 'Contains uppercase. Lowercasing keeps GA4 from splitting one campaign into two rows.' });
    }
    if (/\s/.test(s)) {
      issues.push({ level: 'warn', code: 'space', message: 'Contains spaces. Replacing them with hyphens (-) shortens the link and avoids %20.' });
    }
    if (/[^\x00-\x7F]/.test(s)) {
      issues.push({ level: 'info', code: 'non_ascii', message: 'Non-ASCII characters turn into percent-encoding like %EA%B2%80. For readable reports, use letters, digits and hyphens.' });
    }
    if (s.length > 60) {
      issues.push({ level: 'warn', code: 'long', message: 'Over 60 characters. It may be truncated in GA4 reports.' });
    }
    if (/[?#&=]/.test(s)) {
      issues.push({ level: 'warn', code: 'reserved', message: 'Characters like ? # & = break the link structure. Remove them.' });
    }
    if (!/^\d{4}(q[1-4]|\d{2}|\d{4})?[-_]?/i.test(s) && !/^\d{6}/.test(s)) {
      issues.push({ level: 'info', code: 'no_date', message: 'A date prefix (e.g. 202612_) makes campaigns easy to sort by time.' });
    }
    return issues;
  }

  function utmFromQuery(raw) {
    var parsed = parseUrl(raw);
    var found = {};
    if (!parsed.ok) { return found; }
    for (var i = 0; i < parsed.query.length; i++) {
      var key = parsed.query[i].key.toLowerCase();
      if (UTM_KEYS.indexOf(key) >= 0 && !found[key]) { found[key] = parsed.query[i].value; }
    }
    return found;
  }

  return {
    UTM_KEYS: UTM_KEYS,
    LABELS: LABELS,
    MEDIUM_HINTS: MEDIUM_HINTS,
    OBJECTIVES: OBJECTIVES,
    PATTERNS: PATTERNS,
    parseUrl: parseUrl,
    build: build,
    normalizeValue: normalizeValue,
    encodeComponent: encodeComponent,
    campaignName: campaignName,
    checkNaming: checkNaming,
    utmFromQuery: utmFromQuery
  };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = MGUTM; }
