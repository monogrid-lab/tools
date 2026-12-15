/*!
 * ReportFit — 데모용 샘플 리포트 (실제 매체 리포트와 비슷한 열 구성)
 * 서버 없이도 '샘플로 체험'이 동작하도록 파일 내용을 코드에 담았다.
 * 값은 고정 시드로 생성해 항상 같은 결과가 나온다.
 */
(function (root, factory) {
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.RF = root.RF || {};
  root.RF.samples = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function lcg(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function dateList(startIso, days) {
    var out = [];
    var ms = Date.parse(startIso + 'T00:00:00Z');
    for (var i = 0; i < days; i++) {
      var d = new Date(ms + i * 86400000);
      out.push(d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()));
    }
    return out;
  }

  var START = '2026-11-24';
  var DAYS = 14;

  /**
   * 캠페인 정의 → 일자별 행 생성
   * cpc: 클릭당 비용, cvr: 클릭→전환율, aov: 전환당 매출
   */
  function build(seed, dates, campaigns) {
    var rnd = lcg(seed);
    var rows = [];
    for (var d = 0; d < dates.length; d++) {
      var weekend = [0, 6].indexOf(new Date(Date.parse(dates[d] + 'T00:00:00Z')).getUTCDay()) >= 0;
      for (var c = 0; c < campaigns.length; c++) {
        var cp = campaigns[c];
        var noise = 0.85 + rnd() * 0.3;
        var seasonal = weekend ? 0.82 : 1;
        var cost = Math.round(cp.dailyCost * noise * seasonal * (1 + (cp.trend || 0) * d));
        var clicks = Math.max(1, Math.round(cost / cp.cpc));
        var impressions = Math.round(clicks / cp.ctr);
        var conversions = Math.round(clicks * cp.cvr * (0.85 + rnd() * 0.3));
        var revenue = conversions ? Math.round(conversions * cp.aov * (0.9 + rnd() * 0.2)) : 0;
        rows.push({ date: dates[d], campaign: cp.name, impressions: impressions, clicks: clicks, cost: cost, conversions: conversions, revenue: revenue });
      }
    }
    return rows;
  }

  var naverRows = build(11, dateList(START, DAYS), [
    { name: '파워링크_브랜드', dailyCost: 42000, cpc: 210, ctr: 0.085, cvr: 0.075, aov: 48000 },
    { name: '파워링크_일반키워드', dailyCost: 88000, cpc: 340, ctr: 0.041, cvr: 0.031, aov: 46000 },
    { name: 'GFA_리타겟팅', dailyCost: 30000, cpc: 180, ctr: 0.012, cvr: 0.019, aov: 39000 }
  ]);

  var metaRows = build(29, dateList(START, DAYS), [
    { name: '프로스펙팅_신규고객', dailyCost: 96000, cpc: 480, ctr: 0.014, cvr: 0.018, aov: 42000, trend: 0.02 },
    { name: '리타겟팅_장바구니', dailyCost: 38000, cpc: 320, ctr: 0.026, cvr: 0.052, aov: 51000 },
    { name: '카탈로그_세일', dailyCost: 22000, cpc: 260, ctr: 0.019, cvr: 0.014, aov: 37000 }
  ]);

  var googleRows = build(47, dateList(START, DAYS), [
    { name: 'PMax_전체상품', dailyCost: 74000, cpc: 260, ctr: 0.021, cvr: 0.028, aov: 45000 },
    { name: '검색광고_경쟁사', dailyCost: 31000, cpc: 410, ctr: 0.033, cvr: 0.012, aov: 44000 }
  ]);

  function toRows(list) {
    return list.map(function (r) {
      return [r.date, r.campaign, String(r.impressions), String(r.clicks), String(r.cost), String(r.conversions), String(r.revenue)];
    });
  }

  var samples = [
    {
      id: 'naver',
      name: '네이버_검색광고_2026-11-24_12-07.csv',
      channelHint: '네이버',
      header: ['일자', '캠페인명', '노출수', '클릭수', '비용', '전환수', '전환매출'],
      rows: toRows(naverRows)
    },
    {
      id: 'meta',
      name: 'meta_ads_report_2026-11-24_12-07.csv',
      channelHint: '메타',
      header: ['보고서 날짜', '캠페인 이름', '노출', '클릭', '지출', '구매', '구매금액'],
      rows: toRows(metaRows)
    },
    {
      id: 'google',
      name: 'google_ads_2026-11-24_12-07.csv',
      channelHint: '구글',
      header: ['Date', 'Campaign', 'Impressions', 'Clicks', 'Cost', 'Conversions', 'Conv. value'],
      rows: toRows(googleRows)
    }
  ];

  function asText(sample) {
    var lines = [sample.header.join(',')];
    for (var i = 0; i < sample.rows.length; i++) {
      lines.push(sample.rows[i].join(','));
    }
    return lines.join('\r\n');
  }

  return { samples: samples, asText: asText, START: START, DAYS: DAYS };
});
