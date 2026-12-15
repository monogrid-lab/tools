/*!
 * ReportFit — 규칙 기반 인사이트
 * AI 추정이 아니라, 입력 숫자끼리의 비교만 문장으로 만든다.
 * 문장마다 근거 숫자를 함께 돌려주므로 화면에서 검산할 수 있다.
 */
(function (root, factory) {
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.RF = root.RF || {};
  root.RF.insight = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var aggMod = root.RF && root.RF.aggregate;
  if (!aggMod && typeof require === 'function') aggMod = require('./aggregate.js');

  var fmtWon = aggMod.fmtWon;
  var fmtPct = aggMod.fmtPct;
  var fmtInt = aggMod.fmtInt;

  function pct(part, whole) {
    if (!whole) return 0;
    return (part / whole) * 100;
  }

  function findChannel(list, name) {
    for (var i = 0; i < (list || []).length; i++) if (list[i].key === name) return list[i];
    return null;
  }

  /**
   * @param {Object} agg aggregate() 결과
   * @param {{issues?: Array, duplicates?: {count: number}}} quality
   * @returns {Array<{id, tone, title, detail, evidence}>}
   */
  function build(agg, quality) {
    var out = [];
    var totals = agg.totals;
    var m = agg.metrics;
    var q = quality || {};
    var channels = agg.byChannel || [];
    var prev = agg.prev;

    // 1) 저효울 채널: 비용 비중이 큰데 전체 평균보다 ROAS가 낮은 채널
    if (totals.cost > 0 && m.roas != null) {
      var weighted = channels.filter(function (c) { return pct(c.totals.cost, totals.cost) >= 15 && c.metrics.roas != null; });
      if (weighted.length >= 2) {
        var lowest = weighted.slice().sort(function (a, b) { return a.metrics.roas - b.metrics.roas; })[0];
        var highest = weighted.slice().sort(function (a, b) { return b.metrics.roas - a.metrics.roas; })[0];
        if (lowest.metrics.roas < m.roas * 0.8) {
          out.push({
            id: 'roas_gap', tone: 'warn',
            title: lowest.key + ' 채널의 ROAS가 평균보다 낮습니다',
            detail: lowest.key + ' ROAS는 ' + fmtPct(lowest.metrics.roas, 0) + '로 전체 평균 '
              + fmtPct(m.roas, 0) + '보다 낮습니다. 비중은 비용의 ' + fmtPct(pct(lowest.totals.cost, totals.cost), 0)
              + '(' + fmtWon(lowest.totals.cost) + ')입니다. 같은 기간 ' + highest.key + '는 '
              + fmtPct(highest.metrics.roas, 0) + '입니다.',
            evidence: { channel: lowest.key, roas: lowest.metrics.roas, avgRoas: m.roas, cost: lowest.totals.cost, bestChannel: highest.key, bestRoas: highest.metrics.roas }
          });
        }
      }
    }

    // 2) 전환이 0인데 비용이 나간 채널
    if (totals.cost > 0) {
      var zero = channels.filter(function (c) {
        return c.totals.conversions === 0 && pct(c.totals.cost, totals.cost) >= 5;
      });
      if (zero.length) {
        var z = zero[0];
        out.push({
          id: 'zero_conv', tone: 'warn',
          title: z.key + ' 채널에서 전환 0건 · 비용 ' + fmtWon(z.totals.cost),
          detail: z.key + '는 클릭 ' + fmtInt(z.totals.clicks) + '회, 비용 ' + fmtWon(z.totals.cost)
            + '를 썼지만 전환 기록이 없습니다. 전환 추적 코드·전환 열 매핑이 빠지지 않았는지 먼저 확인하세요.',
          evidence: { channel: z.key, cost: z.totals.cost, clicks: z.totals.clicks, conversions: 0 }
        });
      }
    }

    // 3) 매출 상위 캠페인 집중도
    if (totals.revenue > 0) {
      var byRev = (agg.byCampaign || []).slice().sort(function (a, b) { return b.totals.revenue - a.totals.revenue; });
      var top3 = byRev.slice(0, 3);
      var top3Sum = 0;
      for (var i = 0; i < top3.length; i++) top3Sum += top3[i].totals.revenue;
      var share = pct(top3Sum, totals.revenue);
      if (top3.length >= 2 && share >= 50) {
        out.push({
          id: 'concentration', tone: 'note',
          title: '매출 상위 3개 캠페인이 ' + fmtPct(share, 0) + '를 만듭니다',
          detail: byRev[0].key + ' 등 ' + top3.length + '개 캠페인이 전체 매출 ' + fmtWon(totals.revenue)
            + ' 중 ' + fmtWon(top3Sum) + '를 담당합니다. 상위 캠페인이 멈추면 월 매출이 그만큼 비어 ROAS 변동 폭이 커집니다.',
          evidence: { top3Share: share, top1: byRev[0].key, top1Revenue: byRev[0].totals.revenue }
        });
      }
    }

    // 4) 직전 동일 기간 대비: 비용은 늘고 ROAS는 떨어짐
    if (prev && prev.totals.cost > 0) {
      var costDelta = pct(totals.cost - prev.totals.cost, prev.totals.cost);
      if (costDelta >= 20 && m.roas != null && prev.metrics.roas != null && m.roas < prev.metrics.roas * 0.9) {
        out.push({
          id: 'spend_up_roas_down', tone: 'warn',
          title: '비용 ' + fmtPct(costDelta, 0) + ' 늘었지만 ROAS는 ' + fmtPct(m.roas - prev.metrics.roas, 0) + 'p 하락',
          detail: '직전 기간(' + prev.range.start + '~' + prev.range.end + ') 비용 ' + fmtWon(prev.totals.cost)
            + ' → 이번 기간 ' + fmtWon(totals.cost) + ', ROAS ' + fmtPct(prev.metrics.roas, 0) + ' → '
            + fmtPct(m.roas, 0) + '. 증액한 채널에서 효율이 나오는지 채널 표에서 확인하세요.',
          evidence: { costDelta: costDelta, roasNow: m.roas, roasPrev: prev.metrics.roas }
        });
      }
    }

    // 5) CTR 하락
    if (prev && prev.totals.impressions > 0 && prev.metrics.ctr != null && m.ctr != null && m.ctr < prev.metrics.ctr * 0.9) {
      out.push({
        id: 'ctr_drop', tone: 'note',
        title: 'CTR이 직전 기간보다 낮습니다',
        detail: 'CTR ' + fmtPct(prev.metrics.ctr, 2) + ' → ' + fmtPct(m.ctr, 2) + ' (노출 '
          + fmtInt(prev.totals.impressions) + ' → ' + fmtInt(totals.impressions) + ', 클릭 '
          + fmtInt(prev.totals.clicks) + '). 노출이 늘었는데 클릭이 따라오지 않았는지 확인하세요.',
        evidence: { ctrNow: m.ctr, ctrPrev: prev.metrics.ctr }
      });
    }

    // 6) 채널별 CPC 변화 (직전 기간 대비)
    if (prev && prev.byChannel && prev.byChannel.length) {
      for (var c = 0; c < channels.length; c++) {
        var nowC = channels[c];
        var prevC = findChannel(prev.byChannel, nowC.key);
        if (!prevC || !prevC.metrics.cpc || !nowC.metrics.cpc) continue;
        var cpcDelta = pct(nowC.metrics.cpc - prevC.metrics.cpc, prevC.metrics.cpc);
        if (cpcDelta >= 25) {
          out.push({
            id: 'cpc_jump', tone: 'note',
            title: nowC.key + ' 채널 CPC ' + fmtPct(cpcDelta, 0) + ' 상승',
            detail: 'CPC ' + fmtWon(prevC.metrics.cpc) + ' → ' + fmtWon(nowC.metrics.cpc) + '. 같은 자리에서 단가가 오르면 동일 예산으로 얻는 클릭이 줄어듭니다.',
            evidence: { channel: nowC.key, cpcNow: nowC.metrics.cpc, cpcPrev: prevC.metrics.cpc }
          });
          break;
        }
      }
    }

    // 7) 데이터 품질 경고
    if (q.duplicates && q.duplicates.count > 0) {
      out.push({
        id: 'duplicate_rows', tone: 'note',
        title: '같은 날짜·매체·캠페인 행이 ' + fmtInt(q.duplicates.count) + '건 겹칩니다',
        detail: '합계가 두 번 더해질 수 있습니다. 예: ' + (q.duplicates.examples || []).join(' / '),
        evidence: { duplicates: q.duplicates.count }
      });
    }
    if (q.dropped && q.dropped > 0) {
      out.push({
        id: 'dropped_rows', tone: 'note',
        title: '읽지 못한 행 ' + fmtInt(q.dropped) + '건을 제외했습니다',
        detail: '날짜 형식이 비어 있거나 해석할 수 없는 행입니다. 원본 파일에서 날짜 열을 확인하세요.',
        evidence: { dropped: q.dropped }
      });
    }

    // 8) 매출 열이 없어 ROAS를 못 내는 경우
    if (totals.revenue === 0 && totals.cost > 0) {
      out.push({
        id: 'no_revenue', tone: 'note',
        title: '매출(전환매출)이 0이라 ROAS를 계산하지 않았습니다',
        detail: '매체 CSV에 전환매출 열이 없으면 ROAS 대신 CPA·CPC로 비교하세요. 열 직접 지정에서 매출 열을 고르면 바로 반영됩니다.',
        evidence: { revenue: 0 }
      });
    }

    // 9) 효율이 가장 좋은 캠페인(참고)
    if (totals.revenue > 0) {
      var best = (agg.byCampaign || []).filter(function (x) { return x.metrics.roas != null && pct(x.totals.cost, totals.cost) >= 5; })
        .sort(function (a, b) { return b.metrics.roas - a.metrics.roas; })[0];
      if (best) {
        out.push({
          id: 'best_campaign', tone: 'good',
          title: '효율 상위 캠페인: ' + best.key,
          detail: 'ROAS ' + fmtPct(best.metrics.roas, 0) + ', 비용 ' + fmtWon(best.totals.cost) + ', 매출 '
            + fmtWon(best.totals.revenue) + '. 예산을 늘릴 때 첫 후보로 볼 수 있습니다.',
          evidence: { campaign: best.key, roas: best.metrics.roas }
        });
      }
    }

    return out;
  }

  return { build: build };
});
