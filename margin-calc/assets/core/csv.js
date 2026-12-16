/* MonoGrid Lab — 셀러 마진 계산기: CSV 내보내기 (브라우저 로컬 처리, 서버 전송 없음) */
(function (root) {
  'use strict';

  var HEADERS = {
    ko: [
      '상품명', '채널', '수수료율(%)', '판매가(원)', '할인(원)', '구매자 배송비(원)',
      '결제금액(원)', '순매출(원)', '채널수수료(원)', '상품원가(원)', '판매자 배송비(원)',
      '포장비(원)', '기타비용(원)', '공헌이익(원)', '건당 광고비(원)', '건당 순수익(원)',
      '실마진율(%)', '손익분기 ROAS(%)', '광고비 허용 한도(원)', '월 판매수량', '월 고정비(원)', '월 순이익(원)'
    ]
  };

  function cell(value) {
    var s = (value === null || value === undefined) ? '' : String(value);
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function rowsToCsv(rows) {
    return rows.map(function (row) { return row.map(cell).join(','); }).join('\r\n');
  }

  function r0(v) {
    var n = Number(v);
    if (!isFinite(n)) { return 0; }
    return Math.round(n);
  }

  function r1(v) {
    var n = Number(v);
    if (!isFinite(n)) { return 0; }
    return Math.round(n * 10) / 10;
  }

  function channelName(id) {
    var list = root.MG_CHANNELS || [];
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === id) { return list[i].name; }
    }
    return id || '';
  }

  /**
   * 비교표 항목들 → CSV 문자열 (엑셀에서 한글 깨짐 없도록 BOM 포함)
   * @param {Array} items [{name, result}] 형태
   */
  function comparisonCsv(items) {
    var rows = [HEADERS.ko];
    (items || []).forEach(function (item) {
      var r = item.result;
      var i = r.input;
      rows.push([
        item.name || i.name || '이름 없음',
        channelName(i.channelId),
        r1(r.feeRateEffective),
        r0(i.price),
        r0(i.discount),
        r0(i.buyerShipping),
        r0(r.payment),
        r0(r.revenue),
        r0(r.fee),
        r0(i.cost),
        r0(i.shipCost),
        r0(i.packCost),
        r0(i.etcCost),
        r0(r.contribution),
        r0(i.adSpend),
        r0(r.profit),
        r1(r.marginRate),
        r.breakevenRoas === null ? '' : r0(r.breakevenRoas),
        r0(r.breakevenAd),
        r0(i.monthlyQty),
        r0(i.fixedCost),
        r0(r.monthlyProfit)
      ]);
    });
    return '\ufeff' + rowsToCsv(rows) + '\r\n';
  }

  /** 브라우저에서 문자열을 파일로 저장 (Blob + a[download], 네트워크 요청 없음) */
  function downloadText(filename, text, mime) {
    var type = mime || 'text/csv;charset=utf-8';
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function stamp(d) {
    var date = d || new Date();
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate());
  }

  root.MGCsv = {
    HEADERS: HEADERS,
    rowsToCsv: rowsToCsv,
    comparisonCsv: comparisonCsv,
    downloadText: downloadText,
    stamp: stamp,
    channelName: channelName
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
