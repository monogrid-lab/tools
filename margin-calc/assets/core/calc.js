/* MonoGrid Lab — 셀러 마진·손익분기 ROAS 계산 엔진
   DOM 을 모르는 순수 계산 모듈입니다. 브라우저(window)와 테스트(quickjs/Node) 양쪽에서 씁니다.

   ── 계산 기준 (모든 금액은 원, 판매가·원가·비용은 부가세 포함 금액으로 입력) ──
   1) 결제금액     = (판매가 − 할인) + 구매자 부담 배송비
   2) 채널 수수료  = 결제금액 × 실효 수수료율 (표기 요율이 부가세 별도면 ×1.1)
   3) 순매출       = 일반과세: 결제금액 ÷ 1.1 · 간이과세: 결제금액 − (결제금액 × 부가율×10%) · 면세: 결제금액
   4) 비용(순액)   = 일반과세 + 매입세액 공제: 원가·배송·포장·기타·광고비·수수료 ÷ 1.1, 그 외에는 입력값 그대로
   5) 공헌이익     = 순매출 − 수수료(순액) − 원가 − 판매자 배송비 − 포장비 − 기타비용   ← 광고비 허용 한도
   6) 건당 순수익  = 공헌이익 − 광고비(순액)
   7) 실마진율     = 건당 순수익 ÷ 순매출 × 100
   8) 손익분기 ROAS = 순매출 ÷ 공헌이익 × 100   (공헌이익이 0 이하면 달성 불가 = null)
*/
(function (root) {
  'use strict';

  var VAT_RATE = 0.1;
  var DEFAULT_ROAS = [100, 150, 200, 250, 300, 400, 500, 700, 1000];

  function toNum(value) {
    if (typeof value === 'number') { return isFinite(value) ? value : 0; }
    if (value === null || value === undefined) { return 0; }
    var cleaned = String(value).replace(/[^0-9.\-]/g, '');
    if (cleaned === '' || cleaned === '-' || cleaned === '.') { return 0; }
    var n = parseFloat(cleaned);
    return isFinite(n) ? n : 0;
  }

  function nonNeg(value) {
    var n = toNum(value);
    return n < 0 ? 0 : n;
  }

  function normalize(input) {
    var src = input || {};
    return {
      name: src.name ? String(src.name) : '',
      channelId: src.channelId ? String(src.channelId) : 'custom',
      price: nonNeg(src.price),
      discount: nonNeg(src.discount),
      buyerShipping: nonNeg(src.buyerShipping),
      cost: nonNeg(src.cost),
      shipCost: nonNeg(src.shipCost),
      packCost: nonNeg(src.packCost),
      etcCost: nonNeg(src.etcCost),
      adSpend: nonNeg(src.adSpend),
      feeRate: nonNeg(src.feeRate),
      feeVatSeparate: !!src.feeVatSeparate,
      vatMode: (src.vatMode === 'simplified' || src.vatMode === 'exempt') ? src.vatMode : 'general',
      simplifiedRate: src.simplifiedRate === undefined ? 1.5 : nonNeg(src.simplifiedRate),
      vatCredit: src.vatCredit !== false,
      monthlyQty: nonNeg(src.monthlyQty),
      fixedCost: nonNeg(src.fixedCost)
    };
  }

  /**
   * 한 건 기준 손익을 계산합니다.
   * @param {object} input 상품·비용·채널 입력값
   * @returns {object} 계산 결과 (모든 금액은 반올림 전 원 단위 실수)
   */
  function compute(input) {
    var i = normalize(input);
    var warnings = [];

    var base = i.price - i.discount;
    if (base < 0) {
      warnings.push('할인이 판매가보다 큽니다. 결제금액을 배송비만 남기고 계산했습니다.');
      base = 0;
    }
    var payment = base + i.buyerShipping;

    var feeRateEffective = i.feeRate * (i.feeVatSeparate ? 1 + VAT_RATE : 1);
    var feeGross = payment * feeRateEffective / 100;

    var credit = (i.vatMode === 'general') && i.vatCredit;
    var netOfCost = credit ? function (v) { return v / (1 + VAT_RATE); } : function (v) { return v; };

    var feeNet = credit ? feeGross / (1 + VAT_RATE) : feeGross;
    var costNet = netOfCost(i.cost);
    var shipNet = netOfCost(i.shipCost);
    var packNet = netOfCost(i.packCost);
    var etcNet = netOfCost(i.etcCost);
    var adNet = netOfCost(i.adSpend);

    var vatOnSales = 0;
    var vatPayable = 0;
    var revenue;
    if (i.vatMode === 'general') {
      vatOnSales = payment - payment / (1 + VAT_RATE);
      revenue = payment / (1 + VAT_RATE);
      vatPayable = vatOnSales - (credit ? (feeGross + i.cost + i.shipCost + i.packCost + i.etcCost + i.adSpend) / (1 + VAT_RATE) : 0);
    } else if (i.vatMode === 'simplified') {
      vatPayable = payment * (i.simplifiedRate / 100);
      revenue = payment - vatPayable;
    } else {
      revenue = payment;
    }

    var costTotal = costNet + shipNet + packNet + etcNet;
    var contribution = revenue - feeNet - costTotal;
    var profit = contribution - adNet;
    var marginRate = revenue > 0 ? (profit / revenue) * 100 : 0;

    var breakevenAdNet = contribution;
    var breakevenAd = credit ? contribution * (1 + VAT_RATE) : contribution;
    var breakevenRoas = (contribution > 0 && revenue > 0) ? (revenue / contribution) * 100 : null;

    var qty = i.monthlyQty;
    var monthlyRevenue = revenue * qty;
    var monthlyContribution = contribution * qty;
    var monthlyProfit = profit * qty - i.fixedCost;

    if (i.price <= 0) {
      warnings.push('판매가를 입력하면 계산이 시작됩니다.');
    } else if (contribution <= 0) {
      warnings.push('공헌이익이 0원 이하입니다. 광고비를 쓰면 한 건마다 손해이니 원가·수수료·판매가를 먼저 손봐야 합니다.');
    } else if (profit < 0) {
      warnings.push('지금 광고비로는 한 건마다 손해입니다. 광고비를 허용 한도 아래로 낮추면 흑자로 돌아섭니다.');
    }
    if (i.vatMode === 'simplified') {
      warnings.push('간이과세는 업종 부가율에 따라 실제 납부액이 달라집니다. 기본값은 소매업 1.5%입니다.');
    }

    return {
      input: i,
      payment: payment,
      discountApplied: i.price - base,
      feeRateEffective: feeRateEffective,
      fee: feeGross,
      feeNet: feeNet,
      revenue: revenue,
      vatOnSales: vatOnSales,
      vatPayable: vatPayable,
      costNet: costNet,
      shipNet: shipNet,
      packNet: packNet,
      etcNet: etcNet,
      adNet: adNet,
      costTotal: costTotal,
      contribution: contribution,
      profit: profit,
      marginRate: marginRate,
      settlement: payment - feeGross,
      breakevenAd: breakevenAd,
      breakevenRoas: breakevenRoas,
      monthlyRevenue: monthlyRevenue,
      monthlyContribution: monthlyContribution,
      monthlyProfit: monthlyProfit,
      warnings: warnings,
      profitable: profit > 0
    };
  }

  /**
   * 목표 ROAS 별 광고비·순수익·월 순이익 시뮬레이션.
   * ROAS(%) = 순매출 ÷ 광고비 × 100 이므로, 광고비(순액) = 순매출 ÷ (ROAS/100).
   */
  function simulate(input, targets) {
    var result = compute(input);
    var list = (targets && targets.length) ? targets : DEFAULT_ROAS;
    var revenue = result.revenue;
    var qty = result.input.monthlyQty;
    var fixedCost = result.input.fixedCost;
    var credit = result.input.vatMode === 'general' && result.input.vatCredit;

    return list.map(function (roas) {
      var target = toNum(roas);
      var adNet = target > 0 ? revenue / (target / 100) : 0;
      var adGross = credit ? adNet * (1 + VAT_RATE) : adNet;
      var profit = result.contribution - adNet;
      var margin = revenue > 0 ? (profit / revenue) * 100 : 0;
      return {
        roas: target,
        adNet: adNet,
        adGross: adGross,
        profit: profit,
        marginRate: margin,
        monthlyProfit: profit * qty - fixedCost,
        ok: profit > 0
      };
    });
  }

  /* ── 표시용 포맷 ── */
  function formatNumber(value, digits) {
    var v = toNum(value);
    var d = digits || 0;
    var fixed = Math.abs(v).toFixed(d);
    var parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (v < 0 && Math.abs(v).toFixed(d) !== '0' && Math.abs(v).toFixed(d) !== '0.0' ? '-' : '') + parts.join('.');
  }

  function money(value) {
    return formatNumber(value, 0) + '원';
  }

  function percent(value, digits) {
    if (value === null || value === undefined || !isFinite(value)) { return '—'; }
    return formatNumber(value, digits === undefined ? 1 : digits) + '%';
  }

  /**
   * 수수료를 뺀 정산 예정액에서 출발해 1건 손익을 표 형태로 만듭니다.
   * (화면의 상세 표와 CSV 가 같은 순서를 씁니다)
   */
  function breakdown(result) {
    return [
      { key: 'revenue', label: '순매출 (부가세 제외)', value: result.revenue, kind: 'plus' },
      { key: 'fee', label: '채널 수수료', value: -result.feeNet, kind: 'minus' },
      { key: 'cost', label: '상품 원가', value: -result.costNet, kind: 'minus' },
      { key: 'ship', label: '판매자 배송비', value: -result.shipNet, kind: 'minus' },
      { key: 'pack', label: '포장비', value: -result.packNet, kind: 'minus' },
      { key: 'etc', label: '기타 비용', value: -result.etcNet, kind: 'minus' },
      { key: 'contribution', label: '공헌이익 (광고비 허용 한도)', value: result.contribution, kind: 'subtotal' },
      { key: 'ad', label: '광고비', value: -result.adNet, kind: 'minus' },
      { key: 'profit', label: '건당 순수익', value: result.profit, kind: 'total' }
    ];
  }

  root.MGCalc = {
    VAT_RATE: VAT_RATE,
    DEFAULT_ROAS: DEFAULT_ROAS,
    toNum: toNum,
    normalize: normalize,
    compute: compute,
    simulate: simulate,
    breakdown: breakdown,
    formatNumber: formatNumber,
    money: money,
    percent: percent
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
