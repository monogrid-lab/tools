/*!
 * ReportFit — 값 정규화 (날짜 · 숫자 · 행)
 * 매체 리포트의 제각각 표기를 하나의 형식으로 바꾼다.
 */
(function (root, factory) {
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.RF = root.RF || {};
  root.RF.normalize = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var schema = root.RF && root.RF.schema;
  if (!schema && typeof require === 'function') schema = require('./schema.js');

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  /**
   * 여러 표기를 YYYY-MM-DD로 통일한다.
   * 지원: 2026-12-01, 2026.12.01, 2026/12/01, 2026년 12월 1일, 20261201,
   *       위 형식 + 시각(00:00:00), 2026-12, 2026.12
   * @returns {{iso: string, monthOnly: boolean}|null}
   */
  function parseDate(value) {
    if (value == null) return null;
    if (value instanceof Date && !isNaN(value.getTime())) {
      return { iso: value.getUTCFullYear() + '-' + pad2(value.getUTCMonth() + 1) + '-' + pad2(value.getUTCDate()), monthOnly: false };
    }
    var s = String(value).trim();
    if (!s) return null;
    s = s.replace(/\s*[Tt]\s*\d{1,2}:\d{2}(:\d{2})?.*$/, '');
    s = s.replace(/\s+\d{1,2}:\d{2}(:\d{2})?.*$/, '');
    s = s.replace(/\(.*?\)/g, '').trim();

    var m = s.match(/^(\d{4})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})\s*일?$/);
    if (m) return build(+m[1], +m[2], +m[3], false);

    m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) return build(+m[1], +m[2], +m[3], false);

    m = s.match(/^(\d{4})\s*[.\-\/년]\s*(\d{1,2})\s*월?$/);
    if (m) return build(+m[1], +m[2], 1, true);

    m = s.match(/^(\d{4})\s*년?$/);
    if (m) return build(+m[1], 1, 1, true);

    return null;

    function build(y, mo, d, monthOnly) {
      if (!(y >= 1990 && y <= 2100)) return null;
      if (!(mo >= 1 && mo <= 12)) return null;
      if (!(d >= 1 && d <= daysInMonth(y, mo))) return null;
      return { iso: y + '-' + pad2(mo) + '-' + pad2(d), monthOnly: !!monthOnly };
    }
  }

  /**
   * 통화/천 단위 표기를 숫자로.
   * '1,234', '₩12,000', '3,500원', '(1,200)', '1.5만', '2억', '' 허용
   * 해석할 수 없으면 null.
   */
  function parseNumber(value) {
    if (value == null) return null;
    if (typeof value === 'number') return isFinite(value) ? value : null;
    var s = String(value).trim();
    if (!s) return null;
    if (s === '-' || s === '—' || s === 'N/A' || s === 'n/a') return 0;

    var negative = false;
    if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }

    var multiplier = 1;
    if (/억\s*$/.test(s)) { multiplier = 100000000; s = s.replace(/억\s*$/, ''); }
    else if (/만\s*$/.test(s)) { multiplier = 10000; s = s.replace(/만\s*$/, ''); }
    else if (/천\s*$/.test(s)) { multiplier = 1000; s = s.replace(/천\s*$/, ''); }

    s = s.replace(/[₩$€£]/g, '')
      .replace(/원|KRW|krw|USD|usd/g, '')
      .replace(/[\s,]/g, '');

    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    var n = parseFloat(s) * multiplier;
    if (!isFinite(n)) return null;
    return negative ? -Math.abs(n) : n;
  }

  function emptyRow(date, channel, campaign) {
    return {
      date: date, channel: channel, campaign: campaign,
      impressions: 0, clicks: 0, cost: 0, conversions: 0, revenue: 0,
      source: ''
    };
  }

  /**
   * 원본 표 → 표준 행 배열
   * @param {{name: string, header: string[], rows: string[][], channelHint?: string}} dataset
   * @param {Object} mapping 필드별 열 인덱스
   */
  function normalizeRows(dataset, mapping) {
    var map = mapping || {};
    var issues = [];
    var out = [];
    var dropped = 0;
    var monthOnlyCount = 0;

    if (map.date == null) {
      issues.push({ type: 'missing_date_column', level: 'error', message: '날짜 열을 찾지 못했습니다. 열 직접 지정에서 날짜 열을 골라 주세요.' });
      return { rows: out, issues: issues, dropped: 0 };
    }
    if (map.cost == null) {
      issues.push({ type: 'missing_cost_column', level: 'error', message: '비용(광고비) 열을 찾지 못했습니다. 열 직접 지정에서 비용 열을 골라 주세요.' });
      return { rows: out, issues: issues, dropped: 0 };
    }

    var hint = dataset.channelHint || '';
    var rows = dataset.rows || [];
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var rawDate = row[map.date];
      var parsedDate = parseDate(rawDate);
      if (!parsedDate) {
        dropped++;
        if (issues.length < 12) {
          issues.push({
            type: 'bad_date', level: 'warn',
            message: dataset.name + ' ' + (i + 2) + '행: 날짜 "' + String(rawDate).slice(0, 24) + '"를 읽지 못해 제외했습니다.'
          });
        }
        continue;
      }
      if (parsedDate.monthOnly) monthOnlyCount++;

      var channelRaw = map.channel != null ? row[map.channel] : '';
      var channel = channelRaw && schema ? schema.canonicalChannel(channelRaw) : '';
      if (!channel) channel = hint || '기타';

      var campaignRaw = map.campaign != null ? row[map.campaign] : '';
      var campaign = String(campaignRaw == null ? '' : campaignRaw).trim() || '(캠페인 미지정)';

      var item = emptyRow(parsedDate.iso, channel, campaign);
      item.source = dataset.name || '';

      var numeric = ['impressions', 'clicks', 'cost', 'conversions', 'revenue'];
      for (var n = 0; n < numeric.length; n++) {
        var key = numeric[n];
        if (map[key] == null) { item[key] = 0; continue; }
        var raw = row[map[key]];
        var num = parseNumber(raw);
        if (num == null) {
          item[key] = 0;
          if (String(raw == null ? '' : raw).trim() !== '' && issues.length < 12) {
            issues.push({
              type: 'bad_number', level: 'warn',
              message: dataset.name + ' ' + (i + 2) + '행: ' + (schema ? schema.fieldLabel(key) : key) + ' 값 "' + String(raw).slice(0, 20) + '"를 숫자로 읽지 못해 0으로 처리했습니다.'
            });
          }
        } else {
          item[key] = num;
        }
      }
      out.push(item);
    }

    if (monthOnlyCount > 0 && issues.length < 12) {
      issues.push({
        type: 'month_only', level: 'info',
        message: dataset.name + ': 월 단위로 보이는 날짜 ' + monthOnlyCount + '건을 그 달 1일로 처리했습니다.'
      });
    }

    return { rows: out, issues: issues, dropped: dropped };
  }

  return {
    parseDate: parseDate,
    parseNumber: parseNumber,
    normalizeRows: normalizeRows,
    pad2: pad2
  };
});
