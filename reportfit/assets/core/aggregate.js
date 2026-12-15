/*!
 * ReportFit — 집계 · 지표 계산
 * 모든 값은 입력 데이터에서만 계산한다(추정·보정 없음).
 */
(function (root, factory) {
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.RF = root.RF || {};
  root.RF.aggregate = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var METRIC_KEYS = ['impressions', 'clicks', 'cost', 'conversions', 'revenue'];

  function num(v) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    return isFinite(n) ? n : 0;
  }

  function emptyTotals() {
    return { impressions: 0, clicks: 0, cost: 0, conversions: 0, revenue: 0 };
  }

  function sumRows(rows) {
    var t = emptyTotals();
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      t.impressions += num(r.impressions);
      t.clicks += num(r.clicks);
      t.cost += num(r.cost);
      t.conversions += num(r.conversions);
      t.revenue += num(r.revenue);
    }
    return t;
  }

  function safeDiv(a, b) {
    if (!b) return null;
    var v = a / b;
    return isFinite(v) ? v : null;
  }

  /** 파생 지표. 분모가 0이면 null(화면에서 '—') */
  function metrics(t) {
    var m = {};
    m.ctr = safeDiv(t.clicks, t.impressions);
    m.cpc = safeDiv(t.cost, t.clicks);
    m.cpm = safeDiv(t.cost * 1000, t.impressions);
    m.cvr = safeDiv(t.conversions, t.clicks);
    m.cpa = safeDiv(t.cost, t.conversions);
    m.roas = safeDiv(t.revenue, t.cost);
    m.aov = safeDiv(t.revenue, t.conversions);
    return {
      ctr: m.ctr == null ? null : m.ctr * 100,
      cpc: m.cpc,
      cpm: m.cpm,
      cvr: m.cvr == null ? null : m.cvr * 100,
      cpa: m.cpa,
      roas: m.roas == null ? null : m.roas * 100,
      aov: m.aov
    };
  }

  function groupBy(rows, keyFn) {
    var map = {};
    var order = [];
    for (var i = 0; i < rows.length; i++) {
      var k = keyFn(rows[i]);
      if (!map[k]) { map[k] = []; order.push(k); }
      map[k].push(rows[i]);
    }
    return { map: map, order: order };
  }

  function rangeOf(rows) {
    var start = null;
    var end = null;
    for (var i = 0; i < rows.length; i++) {
      var d = rows[i].date;
      if (!d) continue;
      if (!start || d < start) start = d;
      if (!end || d > end) end = d;
    }
    var days = 0;
    if (start && end) {
      days = Math.round((Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86400000) + 1;
    }
    return { start: start, end: end, days: days };
  }

  function shiftDate(iso, deltaDays) {
    var ms = Date.parse(iso + 'T00:00:00Z') + deltaDays * 86400000;
    var d = new Date(ms);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /**
   * 메인 집계
   * @param {Array} rows 표준 행 배열
   * @param {{start?: string, end?: string, channels?: string[], campaigns?: string[]}} options
   */
  function aggregate(rows, options) {
    var opts = options || {};
    var filtered = filterRows(rows, opts);
    var totals = sumRows(filtered);
    var m = metrics(totals);
    var range = rangeOf(filtered);

    var byChannel = summarizeGroup(filtered, function (r) { return r.channel || '기타'; })
      .sort(function (a, b) { return b.totals.cost - a.totals.cost; });
    var byDate = summarizeGroup(filtered, function (r) { return r.date; })
      .sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; });
    var byCampaign = summarizeGroup(filtered, function (r) { return r.channel + ' · ' + r.campaign; })
      .sort(function (a, b) { return b.totals.cost - a.totals.cost; });

    var sources = [];
    var seen = {};
    for (var i = 0; i < filtered.length; i++) {
      var s = filtered[i].source || '';
      if (s && !seen[s]) { seen[s] = true; sources.push(s); }
    }

    var prev = null;
    if (range.start && range.end) {
      var prevWindow = { start: shiftDate(range.start, -range.days), end: shiftDate(range.start, -1) };
      var prevRows = filterRows(rows, { start: prevWindow.start, end: prevWindow.end, channels: opts.channels, campaigns: opts.campaigns });
      if (prevRows.length) {
        var prevTotals = sumRows(prevRows);
        prev = {
          range: prevWindow,
          totals: prevTotals,
          metrics: metrics(prevTotals),
          deltas: deltas(totals, prevTotals),
          byChannel: summarizeGroup(prevRows, function (r) { return r.channel || '기타'; })
            .sort(function (a, b) { return b.totals.cost - a.totals.cost; })
        };
      }
    }

    return {
      totals: totals,
      metrics: m,
      byChannel: byChannel,
      byDate: byDate,
      byCampaign: byCampaign,
      range: range,
      prev: prev,
      sources: sources,
      rowCount: filtered.length
    };
  }

  function summarizeGroup(rows, keyFn) {
    var g = groupBy(rows, keyFn);
    var out = [];
    for (var i = 0; i < g.order.length; i++) {
      var key = g.order[i];
      var t = sumRows(g.map[key]);
      out.push({ key: key, count: g.map[key].length, totals: t, metrics: metrics(t) });
    }
    return out;
  }

  function deltas(cur, prev) {
    var out = {};
    for (var i = 0; i < METRIC_KEYS.length; i++) {
      var k = METRIC_KEYS[i];
      var p = num(prev[k]);
      var c = num(cur[k]);
      out[k] = p === 0 ? null : ((c - p) / p) * 100;
    }
    return out;
  }

  function filterRows(rows, opts) {
    var o = opts || {};
    var channels = o.channels && o.channels.length ? o.channels : null;
    var campaigns = o.campaigns && o.campaigns.length ? o.campaigns : null;
    return (rows || []).filter(function (r) {
      if (o.start && r.date < o.start) return false;
      if (o.end && r.date > o.end) return false;
      if (channels && channels.indexOf(r.channel) < 0) return false;
      if (campaigns && campaigns.indexOf(r.campaign) < 0) return false;
      return true;
    });
  }

  /** 데이터 품질: 같은 날짜·매체·캠페인 조합이 여러 번 나오면 중복 의심으로 센다. */
  function duplicates(rows) {
    var seen = {};
    var dup = 0;
    var examples = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var key = [r.date, r.channel, r.campaign].join('|');
      if (seen[key]) {
        dup++;
        if (examples.length < 3) examples.push(r.date + ' · ' + r.channel + ' · ' + r.campaign);
      } else {
        seen[key] = true;
      }
    }
    return { count: dup, examples: examples };
  }

  // ---- 표시용 포맷 ----
  function fmtInt(v) {
    if (v == null || !isFinite(v)) return '—';
    var n = Math.round(v);
    var neg = n < 0;
    var s = String(Math.abs(n));
    var out = '';
    for (var i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) out += ',';
      out += s[i];
    }
    return (neg ? '-' : '') + out;
  }

  function fmtWon(v) {
    if (v == null || !isFinite(v)) return '—';
    return '₩' + fmtInt(v);
  }

  function fmtPct(v, digits) {
    if (v == null || !isFinite(v)) return '—';
    var d = digits == null ? 2 : digits;
    return v.toFixed(d) + '%';
  }

  function fmtFixed(v, digits) {
    if (v == null || !isFinite(v)) return '—';
    var d = digits == null ? 0 : digits;
    return fmtInt(Math.round(v * Math.pow(10, d)) / Math.pow(10, d)) === '—' ? '—' : fmtIntThousand(v, d);
  }

  function fmtIntThousand(v, d) {
    var fixed = v.toFixed(d);
    var parts = fixed.split('.');
    var intPart = fmtInt(parseFloat(parts[0]));
    return d > 0 ? intPart + '.' + parts[1] : intPart;
  }

  function fmtDelta(v) {
    if (v == null || !isFinite(v)) return { text: '비교 없음', dir: 'flat' };
    var sign = v > 0 ? '+' : '';
    return { text: sign + v.toFixed(1) + '%', dir: v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat' };
  }

  return {
    sumRows: sumRows,
    metrics: metrics,
    aggregate: aggregate,
    filterRows: filterRows,
    rangeOf: rangeOf,
    shiftDate: shiftDate,
    duplicates: duplicates,
    deltas: deltas,
    fmtInt: fmtInt,
    fmtWon: fmtWon,
    fmtPct: fmtPct,
    fmtFixed: fmtFixed,
    fmtDelta: fmtDelta,
    METRIC_KEYS: METRIC_KEYS
  };
});
