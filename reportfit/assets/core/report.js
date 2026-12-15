/*!
 * ReportFit — 리포트 문서 생성 (인쇄용 HTML · 엑셀용 CSV 행)
 * 브라우저에서 만든 결과를 광고주에게 그대로 전달할 수 있는 형태로 조립한다.
 */
(function (root, factory) {
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.RF = root.RF || {};
  root.RF.report = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var aggMod = root.RF && root.RF.aggregate;
  if (!aggMod && typeof require === 'function') aggMod = require('./aggregate.js');

  var fmtWon = aggMod.fmtWon;
  var fmtInt = aggMod.fmtInt;
  var fmtPct = aggMod.fmtPct;
  var fmtFixed = aggMod.fmtFixed;
  var fmtDelta = aggMod.fmtDelta;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function deltaBadge(v, invert) {
    var d = fmtDelta(v);
    var cls = d.dir === 'flat' ? 'flat' : (d.dir === 'up' ? (invert ? 'down' : 'up') : (invert ? 'up' : 'down'));
    var arrow = d.dir === 'up' ? '▲' : d.dir === 'down' ? '▼' : '·';
    return '<span class="delta ' + cls + '">' + arrow + ' ' + esc(d.text) + '</span>';
  }

  /** 일자별 비용·매출 막대 차트 (외부 라이브러리 없이 SVG로) */
  function chartSVG(byDate, width, height) {
    var w = width || 760;
    var h = height || 220;
    var padL = 56;
    var padR = 12;
    var padT = 14;
    var padB = 28;
    var rows = (byDate || []).filter(function (r) { return r.key; });
    if (!rows.length) {
      return '<svg width="100%" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="일자별 차트 없음"></svg>';
    }
    var maxV = 0;
    for (var i = 0; i < rows.length; i++) {
      maxV = Math.max(maxV, rows[i].totals.cost, rows[i].totals.revenue);
    }
    if (maxV <= 0) maxV = 1;
    var plotW = w - padL - padR;
    var plotH = h - padT - padB;
    var slot = plotW / rows.length;
    var barW = Math.max(2, Math.min(14, slot * 0.34));

    var parts = [];
    parts.push('<svg width="100%" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="일자별 비용과 매출">');
    parts.push('<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="#ffffff"/>');
    // 가로 그리드 3줄
    for (var g = 0; g <= 3; g++) {
      var gy = padT + (plotH * g) / 3;
      parts.push('<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (w - padR) + '" y2="' + gy.toFixed(1) + '" stroke="#e6e9ef" stroke-width="1"/>');
      var val = maxV * (1 - g / 3);
      parts.push('<text x="' + (padL - 8) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end" font-size="10" fill="#8a93a3">' + esc(shortNum(val)) + '</text>');
    }
    for (var r = 0; r < rows.length; r++) {
      var x0 = padL + slot * r;
      var costH = (rows[r].totals.cost / maxV) * plotH;
      var revH = (rows[r].totals.revenue / maxV) * plotH;
      var cx = x0 + slot / 2;
      parts.push('<rect x="' + (cx - barW - 1).toFixed(1) + '" y="' + (padT + plotH - costH).toFixed(1) + '" width="' + barW + '" height="' + Math.max(0, costH).toFixed(1) + '" fill="#3b5bdb" rx="1.5"/>');
      if (revH > 0) {
        parts.push('<rect x="' + (cx + 1).toFixed(1) + '" y="' + (padT + plotH - revH).toFixed(1) + '" width="' + barW + '" height="' + Math.max(0, revH).toFixed(1) + '" fill="#12b886" rx="1.5"/>');
      }
    }
    // x 라벨은 최대 8개만
    var step = Math.ceil(rows.length / 8);
    for (var t = 0; t < rows.length; t += step) {
      var tx = padL + slot * t + slot / 2;
      parts.push('<text x="' + tx.toFixed(1) + '" y="' + (h - 8) + '" text-anchor="middle" font-size="10" fill="#8a93a3">' + esc(rows[t].key.slice(5)) + '</text>');
    }
    parts.push('</svg>');
    return parts.join('');
  }

  function shortNum(v) {
    if (v >= 100000000) return (v / 100000000).toFixed(1) + '억';
    if (v >= 10000) return Math.round(v / 10000) + '만';
    if (v >= 1000) return Math.round(v / 1000) + '천';
    return String(Math.round(v));
  }

  function kpiCard(label, value, sub, delta, invert) {
    return '<div class="kpi"><div class="kpi-label">' + esc(label) + '</div>'
      + '<div class="kpi-value">' + value + '</div>'
      + (delta !== undefined ? '<div class="kpi-delta">' + deltaBadge(delta, invert) + (sub ? ' <span class="kpi-sub">' + esc(sub) + '</span>' : '') + '</div>'
        : (sub ? '<div class="kpi-sub">' + esc(sub) + '</div>' : ''))
      + '</div>';
  }

  /**
   * @param {Object} agg aggregate() 결과
   * @param {Array} insights insight.build() 결과
   * @param {{client?: string, brand?: string, note?: string, plan?: string, generatedAt?: string}} options
   */
  function buildReportHTML(agg, insights, options) {
    var o = options || {};
    var t = agg.totals;
    var m = agg.metrics;
    var r = agg.range;
    var prev = agg.prev;
    var generatedAt = o.generatedAt || '';
    var brand = o.brand || 'ReportFit';
    var client = o.client || '광고주 미지정';

    var channelRows = (agg.byChannel || []).map(function (c) {
      return '<tr><td class="left">' + esc(c.key) + '</td>'
        + '<td>' + fmtWon(c.totals.cost) + '</td>'
        + '<td>' + fmtInt(c.totals.impressions) + '</td>'
        + '<td>' + fmtInt(c.totals.clicks) + '</td>'
        + '<td>' + (c.metrics.ctr == null ? '—' : fmtPct(c.metrics.ctr, 2)) + '</td>'
        + '<td>' + (c.metrics.cpc == null ? '—' : fmtWon(c.metrics.cpc)) + '</td>'
        + '<td>' + fmtInt(c.totals.conversions) + '</td>'
        + '<td>' + (c.metrics.cpa == null ? '—' : fmtWon(c.metrics.cpa)) + '</td>'
        + '<td>' + fmtWon(c.totals.revenue) + '</td>'
        + '<td class="strong">' + (c.metrics.roas == null ? '—' : fmtPct(c.metrics.roas, 0)) + '</td>'
        + '<td>' + fmtPct((c.totals.cost / (t.cost || 1)) * 100, 0) + '</td></tr>';
    }).join('');

    var campaignRows = (agg.byCampaign || []).slice(0, 8).map(function (c, idx) {
      return '<tr><td class="num">' + (idx + 1) + '</td><td class="left">' + esc(c.key) + '</td>'
        + '<td>' + fmtWon(c.totals.cost) + '</td>'
        + '<td>' + fmtInt(c.totals.clicks) + '</td>'
        + '<td>' + fmtInt(c.totals.conversions) + '</td>'
        + '<td>' + (c.metrics.cpa == null ? '—' : fmtWon(c.metrics.cpa)) + '</td>'
        + '<td>' + fmtWon(c.totals.revenue) + '</td>'
        + '<td class="strong">' + (c.metrics.roas == null ? '—' : fmtPct(c.metrics.roas, 0)) + '</td></tr>';
    }).join('');

    var insightItems = (insights || []).map(function (ins) {
      return '<li class="tone-' + esc(ins.tone) + '"><strong>' + esc(ins.title) + '</strong><p>' + esc(ins.detail) + '</p></li>';
    }).join('');

    var prevLine = prev
      ? '직전 기간(' + esc(prev.range.start) + '~' + esc(prev.range.end) + ') 대비'
      : '직전 기간 데이터 없음(비교 미표시)';

    var head = [
      '<!DOCTYPE html>',
      '<html lang="ko"><head><meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<title>' + esc(client) + ' 광고 성과 리포트 (' + esc(r.start || '') + '~' + esc(r.end || '') + ')</title>',
      '<style>' + reportCSS() + '</style></head><body>'
    ].join('');

    var body = ''
      + '<div class="toolbar noprint">'
      + '<span>' + esc(client) + ' · ' + esc(r.start || '') + '~' + esc(r.end || '') + '</span>'
      + '<button type="button" onclick="window.print()">인쇄 / PDF로 저장</button>'
      + '</div>'
      + '<div class="doc">'
      + '<header class="doc-head">'
      + '<div class="doc-brand"><span class="dot"></span>' + esc(brand) + '</div>'
      + '<h1>' + esc(client) + ' 광고 성과 리포트</h1>'
      + '<div class="doc-meta">'
      + '<span>기간 <b>' + esc(r.start || '—') + ' ~ ' + esc(r.end || '—') + '</b> (' + fmtInt(r.days) + '일)</span>'
      + '<span>매체 <b>' + esc((agg.byChannel || []).map(function (c) { return c.key; }).join(', ') || '—') + '</b></span>'
      + (generatedAt ? '<span>작성일 <b>' + esc(generatedAt) + '</b></span>' : '')
      + '</div>'
      + '</header>'
      + '<section class="kpis">'
      + kpiCard('광고비', fmtWon(t.cost), '', prev ? prev.deltas.cost : undefined, true)
      + kpiCard('매출', fmtWon(t.revenue), '', prev ? prev.deltas.revenue : undefined, false)
      + kpiCard('ROAS', m.roas == null ? '—' : fmtPct(m.roas, 0), '', prev ? (prev.metrics.roas ? ((m.roas - prev.metrics.roas) / prev.metrics.roas) * 100 : undefined) : undefined, false)
      + kpiCard('전환', fmtInt(t.conversions) + '건', '', prev ? prev.deltas.conversions : undefined, false)
      + kpiCard('CPA', m.cpa == null ? '—' : fmtWon(m.cpa), '', undefined, true)
      + kpiCard('클릭', fmtInt(t.clicks) + '회', 'CTR ' + (m.ctr == null ? '—' : fmtPct(m.ctr, 2)), prev ? prev.deltas.clicks : undefined, false)
      + '</section>'
      + (prev ? '<p class="doc-note">증감은 ' + esc(prevLine) + ' 계산했습니다.</p>'
              : '<p class="doc-note">파일에 직전 동기간 데이터가 없어 증감 비교는 표시하지 않았습니다. 파일 기간을 넓혀 다시 받으면 자동으로 계산됩니다.</p>')
      + '<section class="block">'
      + '<h2>일자별 광고비 · 매출</h2>'
      + '<div class="chart">' + chartSVG(agg.byDate) + '</div>'
      + '<div class="legend"><span><i class="sw cost"></i>광고비</span><span><i class="sw rev"></i>매출</span></div>'
      + '</section>'
      + '<section class="block">'
      + '<h2>매체별 성과</h2>'
      + '<table class="grid"><thead><tr>'
      + '<th class="left">매체</th><th>광고비</th><th>노출</th><th>클릭</th><th>CTR</th><th>CPC</th><th>전환</th><th>CPA</th><th>매출</th><th>ROAS</th><th>비용 비중</th>'
      + '</tr></thead><tbody>' + (channelRows || '<tr><td colspan="11">데이터 없음</td></tr>') + '</tbody></table>'
      + '</section>'
      + '<section class="block">'
      + '<h2>광고비 상위 캠페인</h2>'
      + '<table class="grid"><thead><tr>'
      + '<th>#</th><th class="left">캠페인</th><th>광고비</th><th>클릭</th><th>전환</th><th>CPA</th><th>매출</th><th>ROAS</th>'
      + '</tr></thead><tbody>' + (campaignRows || '<tr><td colspan="8">데이터 없음</td></tr>') + '</tbody></table>'
      + '</section>'
      + (insightItems ? '<section class="block"><h2>이번 기간 체크포인트</h2><ul class="insights">' + insightItems + '</ul></section>' : '')
      + (o.note ? '<section class="block"><h2>메모</h2><p class="note">' + esc(o.note) + '</p></section>' : '')
      + '<footer class="doc-foot">'
      + '<p>이 리포트의 모든 수치는 입력한 매체 리포트 파일에서 합산한 값입니다. 추정·보정한 값이 없습니다.</p>'
      + '<p>체크포인트는 숫자 비교 규칙으로 자동 작성되었으며 원인 분석이나 예측이 아닙니다. 매체 화면과 파일의 기준일·집계 기간이 다르면 합계가 어긋날 수 있으니 전달 전 한 번 대조해 주세요.</p>'
      + '<p class="tiny">' + esc(brand) + ' · 브라우저에서 생성 (데이터 서버 전송 없음)' + (o.plan === 'free' ? ' · Free 플랜' : '') + '</p>'
      + '</footer>'
      + '</div>';

    var tail = '</body></html>';
    return head + body + tail;
  }

  function reportCSS() {
    return [
      ':root{--ink:#111827;--muted:#6b7280;--line:#e5e7eb;--brand:#3b5bdb;--rev:#12b886}',
      '*{box-sizing:border-box}',
      'body{margin:0;padding:28px 20px;background:#f6f7fb;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact}',
      '.doc{max-width:900px;margin:0 auto;background:#fff;padding:36px 40px;border-radius:14px;box-shadow:0 1px 3px rgba(16,24,40,.08)}',
      '.doc-head{border-bottom:2px solid var(--ink);padding-bottom:16px;margin-bottom:22px}',
      '.doc-brand{font-size:12px;font-weight:700;letter-spacing:.04em;color:var(--brand);display:flex;align-items:center;gap:6px}',
      '.doc-brand .dot{width:8px;height:8px;border-radius:50%;background:var(--brand);display:inline-block}',
      'h1{font-size:26px;margin:10px 0 12px;letter-spacing:-.02em}',
      '.doc-meta{display:flex;flex-wrap:wrap;gap:6px 20px;font-size:12px;color:var(--muted)}',
      '.doc-meta b{color:var(--ink);font-weight:600}',
      '.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:10px}',
      '.doc-note{font-size:11.5px;color:var(--muted);margin:0 0 24px}',
      '.kpi{border:1px solid var(--line);border-radius:10px;padding:12px 14px;background:#fbfcfe}',
      '.kpi-label{font-size:11px;color:var(--muted);margin-bottom:6px}',
      '.kpi-value{font-size:19px;font-weight:700;letter-spacing:-.01em}',
      '.kpi-delta{margin-top:6px;font-size:11px;display:flex;gap:6px;flex-wrap:wrap}',
      '.kpi-sub{color:var(--muted)}',
      '.delta.up{color:#0b7285}.delta.down{color:#c92a2a}.delta.flat{color:var(--muted)}',
      '.block{margin-bottom:26px}',
      'h2{font-size:14px;margin:0 0 10px;padding-bottom:6px;border-bottom:1px solid var(--line)}',
      '.chart{border:1px solid var(--line);border-radius:10px;padding:6px}',
      '.legend{display:flex;gap:16px;font-size:11px;color:var(--muted);margin-top:6px}',
      '.sw{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}',
      '.sw.cost{background:var(--brand)}.sw.rev{background:var(--rev)}',
      'table.grid{width:100%;border-collapse:collapse;font-size:12px}',
      'table.grid th{background:#f3f5fa;color:#374151;font-weight:600;padding:8px 6px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}',
      'table.grid td{padding:8px 6px;border-bottom:1px solid #f1f3f7;text-align:right;white-space:nowrap}',
      'table.grid .left{text-align:left}',
      'table.grid .strong{font-weight:700}',
      '.insights{list-style:none;padding:0;margin:0;display:grid;gap:8px}',
      '.insights li{border-left:3px solid var(--line);padding:8px 12px;background:#fbfcfe;border-radius:0 8px 8px 0}',
      '.insights li.tone-warn{border-left-color:#f08c00}',
      '.insights li.tone-good{border-left-color:#0ca678}',
      '.insights li strong{display:block;font-size:12.5px;margin-bottom:3px}',
      '.insights li p{margin:0;font-size:11.5px;color:#4b5563;line-height:1.55}',
      '.note{font-size:12px;color:#4b5563;line-height:1.6}',
      '.doc-foot{margin-top:26px;border-top:1px solid var(--line);padding-top:12px;font-size:11px;color:var(--muted);line-height:1.6}',
      '.doc-foot .tiny{margin-top:6px;font-size:10px}',
      '@page{size:A4;margin:12mm}',
      '.toolbar{max-width:900px;margin:0 auto 14px;display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:12px;color:var(--muted)}',
      '.toolbar button{background:var(--brand);color:#fff;border:0;border-radius:8px;padding:8px 14px;font-size:12.5px;font-weight:650;cursor:pointer;font-family:inherit}',
      '.toolbar button:hover{background:#2f4ac0}',
      '@media print{.noprint{display:none!important}}',
      '@media print{body{background:#fff;padding:0}.doc{box-shadow:none;border-radius:0;padding:0;max-width:none}.block{break-inside:avoid}}',
      '@media (max-width:720px){.kpis{grid-template-columns:repeat(2,1fr)}.doc{padding:20px}}'
    ].join('\n');
  }

  // ---- CSV 내보내기 (행 배열) ----
  function summaryRows(agg, meta) {
    var t = agg.totals;
    var m = agg.metrics;
    var o = meta || {};
    var rows = [
      ['구분', o.client || '광고주 미지정'],
      ['기간', (agg.range.start || '') + ' ~ ' + (agg.range.end || '')],
      [''],
      ['지표', '값'],
      ['광고비', Math.round(t.cost)],
      ['노출', t.impressions],
      ['클릭', t.clicks],
      ['전환', t.conversions],
      ['매출', Math.round(t.revenue)],
      ['CTR(%)', m.ctr == null ? '' : m.ctr.toFixed(2)],
      ['CPC', m.cpc == null ? '' : Math.round(m.cpc)],
      ['CPM', m.cpm == null ? '' : Math.round(m.cpm)],
      ['CVR(%)', m.cvr == null ? '' : m.cvr.toFixed(2)],
      ['CPA', m.cpa == null ? '' : Math.round(m.cpa)],
      ['ROAS(%)', m.roas == null ? '' : m.roas.toFixed(1)],
      [''],
      ['매체', '광고비', '노출', '클릭', 'CTR(%)', 'CPC', '전환', 'CPA', '매출', 'ROAS(%)']
    ];
    (agg.byChannel || []).forEach(function (c) {
      rows.push([c.key, Math.round(c.totals.cost), c.totals.impressions, c.totals.clicks,
        c.metrics.ctr == null ? '' : c.metrics.ctr.toFixed(2),
        c.metrics.cpc == null ? '' : Math.round(c.metrics.cpc),
        c.totals.conversions,
        c.metrics.cpa == null ? '' : Math.round(c.metrics.cpa),
        Math.round(c.totals.revenue),
        c.metrics.roas == null ? '' : c.metrics.roas.toFixed(1)]);
    });
    return rows;
  }

  function dailyRows(agg) {
    var rows = [['날짜', '광고비', '노출', '클릭', '전환', '매출', 'ROAS(%)', '매체 수']];
    (agg.byDate || []).forEach(function (d) {
      rows.push([d.key, Math.round(d.totals.cost), d.totals.impressions, d.totals.clicks, d.totals.conversions,
        Math.round(d.totals.revenue), d.metrics.roas == null ? '' : d.metrics.roas.toFixed(1), d.count]);
    });
    return rows;
  }

  function campaignRows(agg) {
    var rows = [['매체', '캠페인', '광고비', '노출', '클릭', '전환', '매출', 'ROAS(%)']];
    (agg.byCampaign || []).forEach(function (c) {
      var parts = String(c.key).split(' · ');
      var media = parts.length > 1 ? parts[0] : '';
      var name = parts.length > 1 ? parts.slice(1).join(' · ') : c.key;
      rows.push([media, name, Math.round(c.totals.cost), c.totals.impressions, c.totals.clicks, c.totals.conversions,
        Math.round(c.totals.revenue), c.metrics.roas == null ? '' : c.metrics.roas.toFixed(1)]);
    });
    return rows;
  }

  return {
    buildReportHTML: buildReportHTML,
    chartSVG: chartSVG,
    summaryRows: summaryRows,
    dailyRows: dailyRows,
    campaignRows: campaignRows,
    esc: esc
  };
});
