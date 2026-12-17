/*!
 * MonoGrid Lab — UTM 링크 생성·검사 엔진 (DOM 비의존, 순수 함수)
 * ------------------------------------------------------------------
 * 서버로 보내는 값은 하나도 없습니다. 입력 → 검사 → 정규화 → 링크 조립만 합니다.
 */
var MGUTM = (function () {
  'use strict';

  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var LABELS = {
    utm_source: '소스',
    utm_medium: '매체',
    utm_campaign: '캠페인',
    utm_content: '콘텐츠',
    utm_term: '키워드'
  };

  var MEDIUM_HINTS = [
    { value: 'cpc', label: 'cpc', note: '검색·디스플레이 유료 클릭' },
    { value: 'display', label: 'display', note: '배너·지면 노출' },
    { value: 'paid_social', label: 'paid_social', note: '메타·링크드인 등 유료 소셜' },
    { value: 'social', label: 'social', note: '자연 소셜 게시' },
    { value: 'email', label: 'email', note: '뉴스레터·메일' },
    { value: 'video', label: 'video', note: '유튜브·영상' },
    { value: 'qr', label: 'qr', note: '오프라인 인쇄물 QR' },
    { value: 'referral', label: 'referral', note: '제휴·링크 교환' },
    { value: 'organic', label: 'organic', note: '자연 유입' }
  ];

  var OBJECTIVES = [
    { value: 'brand', label: '브랜드' },
    { value: 'conv', label: '전환' },
    { value: 'retarget', label: '리타게팅' },
    { value: 'launch', label: '신제품' },
    { value: 'always', label: '상시' }
  ];

  var PATTERNS = [
    { value: 'month', label: '월 단위', template: '{yyyymm}_{source}_{medium}_{objective}' },
    { value: 'quarter', label: '분기 단위', template: '{yyyy}q{q}_{source}_{medium}_{objective}' },
    { value: 'day', label: '일 단위', template: '{yyyymmdd}_{source}_{medium}_{objective}_{detail}' },
    { value: 'simple', label: '채널+목표만', template: '{source}_{objective}' }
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
      out.errors.push({ code: 'empty', message: '홍보할 페이지 주소를 입력하세요.' });
      return out;
    }
    if (/^(javascript|data|vbscript|file):/i.test(s)) {
      out.errors.push({ code: 'scheme', message: 'http:// 또는 https:// 주소만 UTM을 붙일 수 있습니다.' });
      return out;
    }
    if (/\s/.test(s)) {
      out.warnings.push({ code: 'space_in_url', message: '주소에 공백이 있습니다. 공백은 자동으로 제거됩니다.' });
      s = s.replace(/\s+/g, '');
    }
    if (!/^[a-zA-Z][a-zA-Z0-9+.\-]*:\/\//.test(s)) {
      if (/^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(s)) {
        out.errors.push({ code: 'scheme', message: 'http:// 또는 https://로 시작하는 주소를 넣어 주세요.' });
        return out;
      }
      s = 'https://' + s.replace(/^\/+/, '');
      out.autoScheme = true;
      out.warnings.push({ code: 'scheme_added', message: 'http:// 가 없어 https:// 를 붙였습니다.' });
    }
    var m = /^([a-zA-Z][a-zA-Z0-9+.\-]*):\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/.exec(s);
    if (!m) {
      out.errors.push({ code: 'format', message: '주소 형식을 알아볼 수 없습니다. 예: https://shop.example.com/page' });
      return out;
    }
    var scheme = m[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      out.errors.push({ code: 'scheme', message: 'http:// 또는 https:// 주소만 UTM을 붙일 수 있습니다.' });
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
      out.errors.push({ code: 'host_missing', message: '도메인이 없습니다. 예: https://shop.example.com' });
      return out;
    }
    if (!/^(\[[0-9a-f:.]+\]|[a-z0-9\u00a1-\uffff.\-]+)$/.test(host)) {
      out.errors.push({ code: 'host_invalid', message: '도메인에 쓸 수 없는 문자가 있습니다: ' + authority });
      return out;
    }
    out.host = host;
    out.port = port;
    if (host.indexOf('.') < 0 && host.charAt(0) !== '[' && host !== 'localhost') {
      out.warnings.push({ code: 'host_no_dot', message: '도메인에 점(.)이 없습니다. 사내 주소라면 그대로 두세요.' });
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
        message: '기존 UTM ' + existingUtm + '개를 두고 새 값을 덧붙였습니다. 같은 파라미터가 두 번 들어가면 GA4가 먼저 온 값을 씁니다.'
      });
    }
    if (!added.length) {
      result.noParams = true;
      result.warnings.push({ code: 'no_params', message: 'UTM 값이 비어 있어 주소만 정리했습니다. 소스·매체부터 채워 보세요.' });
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
      result.warnings.push({ code: 'campaign_missing', message: '캠페인 이름이 비어 있습니다. 캠페인별 성과를 나누려면 이름을 붙이세요.' });
    }
    if (values.utm_content && !values.utm_campaign) {
      result.warnings.push({ code: 'content_without_campaign', message: '콘텐츠 값만으로는 캠페인을 구분하기 어렵습니다. 캠페인도 채우세요.' });
    }
    if (link.length > 2000) {
      result.warnings.push({ code: 'too_long', message: '링크가 2,000자를 넘습니다. 일부 브라우저·플랫폼에서 잘릴 수 있습니다.' });
    }
    if (parsed.hash) {
      result.warnings.push({ code: 'hash', message: '주소에 #(앵커)가 있습니다. UTM 파라미터는 # 앞에 붙였습니다.' });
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
      issues.push({ level: 'info', code: 'empty', message: '캠페인 이름이 비어 있습니다.' });
      return issues;
    }
    if (/[A-Z]/.test(s)) {
      issues.push({ level: 'warn', code: 'upper', message: '대문자가 있습니다. 소문자로 통일하면 GA4에서 같은 캠페인이 두 줄로 갈라지지 않습니다.' });
    }
    if (/\s/.test(s)) {
      issues.push({ level: 'warn', code: 'space', message: '공백이 있습니다. 하이픈(-)으로 바꾸면 링크가 짧아지고 %20이 섞이지 않습니다.' });
    }
    if (/[^\x00-\x7F]/.test(s)) {
      issues.push({ level: 'info', code: 'non_ascii', message: '한글·특수문자는 링크에서 %EA%B2%80 같은 형태로 바뀝니다. 보고서 가독성을 위해 영문·숫자·하이픈을 권장합니다.' });
    }
    if (s.length > 60) {
      issues.push({ level: 'warn', code: 'long', message: '60자를 넘습니다. GA4 보고서에서 잘려 보일 수 있습니다.' });
    }
    if (/[?#&=]/.test(s)) {
      issues.push({ level: 'warn', code: 'reserved', message: '? # & = 같은 문자는 링크 구조를 깨뜨립니다. 빼 주세요.' });
    }
    if (!/^\d{4}(q[1-4]|\d{2}|\d{4})?[-_]?/i.test(s) && !/^\d{6}/.test(s)) {
      issues.push({ level: 'info', code: 'no_date', message: '날짜 접두어(예: 202612_)를 붙이면 캠페인을 시간순으로 정렬하기 쉽습니다.' });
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
