/* =============================================================================
 * 리포트 스튜디오 — 분석 엔진 (engine.js)
 * 브라우저와 Node 양쪽에서 동작하는 순수 로직. DOM을 건드리지 않는다.
 * 모든 계산은 구매자 PC 안에서만 이루어진다(서버 전송 없음).
 * ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RK = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------------------------------------------------------- utils */
  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/^\uFEFF/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function toNumber(v) {
    if (v == null) return NaN;
    if (typeof v === 'number') return v;
    var s = norm(v).replace(/[₩원,%\s]/g, '').replace(/,/g, '');
    if (s === '' || s === '-') return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }
  function num(v, d) { var n = toNumber(v); return isFinite(n) ? n : (d == null ? 0 : d); }
  function round(n, p) { var f = Math.pow(10, p == null ? 0 : p); return Math.round(n * f) / f; }
  function pct(a, b) { if (!b) return 0; return round((a / b) * 100, 1); }
  function sum(arr, f) { var t = 0; for (var i = 0; i < arr.length; i++) t += f ? f(arr[i], i) : arr[i]; return t; }
  function median(arr) {
    var a = arr.filter(function (x) { return isFinite(x); }).sort(function (x, y) { return x - y; });
    if (!a.length) return 0;
    var m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  function wons(n) { return Math.round(n).toLocaleString('ko-KR'); }

  /* ------------------------------------------------------------ CSV parse */
  function parseCSV(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    var delim = ',';
    var firstLine = text.split(/\r?\n/)[0] || '';
    if ((firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length) delim = '\t';
    else if ((firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length) delim = ';';

    var rows = [], cur = [], field = '', inQ = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (inQ) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else { inQ = false; }
        } else field += c;
      } else {
        if (c === '"') inQ = true;
        else if (c === delim) { cur.push(field); field = ''; }
        else if (c === '\n') { cur.push(field); rows.push(cur); cur = []; field = ''; }
        else if (c === '\r') { /* skip */ }
        else field += c;
      }
    }
    if (field !== '' || cur.length) { cur.push(field); rows.push(cur); }
    rows = rows.filter(function (r) { return r.some(function (x) { return norm(x) !== ''; }); });
    if (!rows.length) return { headers: [], rows: [] };
    var headers = rows[0].map(norm);
    var body = rows.slice(1).map(function (r) {
      var o = {};
      for (var j = 0; j < headers.length; j++) o[headers[j]] = norm(r[j]);
      return o;
    });
    return { headers: headers, rows: body, delimiter: delim };
  }

  /* --------------------------------------------------- column auto-detect */
  var SYN = {
    product: ['상품명', '상품', '제품명', '제품', '품명', 'item', 'product', 'product_name', 'goods', '옵션명', '상품이름'],
    rating: ['별점', '평점', '점수', 'rating', 'score', 'star', '별'],
    date: ['작성일', '주문일', '날짜', '일자', 'date', '일시', '주문일자', '결제일', '기준일', 'created', 'created_at'],
    content: ['리뷰내용', '리뷰', '내용', '후기', '본문', 'content', 'review', 'text', '리뷰내용(원문)', '문의내용'],
    channel: ['채널', '판매처', '플랫폼', '마켓', 'channel', 'platform', '스토어', '판매채널'],
    price: ['판매가', '가격', '단가', 'price', '금액', '판매단가', '상품가'],
    qty: ['수량', '개수', 'qty', 'quantity', '판매수량'],
    fee: ['수수료', '판매수수료', '수수료금액', 'fee', 'commission', '플랫폼수수료'],
    ship: ['배송비', '배송료', '택배비', 'shipping', 'delivery'],
    cost: ['원가', '매입가', '원가금액', 'cost', '구매원가', '제조원가'],
    ad: ['광고비', '광고', 'ad', 'adcost', '마케팅비', '판촉비'],
    settle: ['정산액', '정산금액', '입금액', 'settle', 'settlement', '정산'],
    stock: ['재고', '재고상태', 'stock', '품절여부', '판매상태'],
    seller: ['판매처', '셀러', 'seller', '판매자']
  };
  function pick(headers, list) {
    var hs = headers.map(function (h) { return h.toLowerCase().replace(/\s/g, ''); });
    for (var i = 0; i < list.length; i++) {
      var key = list[i].toLowerCase().replace(/\s/g, '');
      for (var j = 0; j < hs.length; j++) if (hs[j] === key) return headers[j];
    }
    for (var k = 0; k < list.length; k++) {
      var kk = list[k].toLowerCase().replace(/\s/g, '');
      for (var m = 0; m < hs.length; m++) if (hs[m].indexOf(kk) >= 0) return headers[m];
    }
    return null;
  }
  function mapColumns(headers) {
    var m = {};
    Object.keys(SYN).forEach(function (k) { m[k] = pick(headers, SYN[k]); });
    return m;
  }
  function detectType(headers) {
    var m = mapColumns(headers);
    if (m.rating && m.content) return 'reviews';
    if (m.price && (m.qty || m.fee || m.cost || m.settle)) return 'orders';
    if (m.price && (m.stock || m.seller) && !m.qty) return 'prices';
    if (m.rating) return 'reviews';
    if (m.fee || m.cost) return 'orders';
    return null;
  }

  /* -------------------------------------------------------------- 날짜 */
  function parseDate(s) {
    var t = norm(s);
    if (!t) return null;
    var m = t.match(/(\d{4})[.\-\/년\s]*(\d{1,2})[.\-\/월\s]*(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = t.match(/(\d{1,2})[.\-\/](\d{1,2})/);
    if (m) return new Date(new Date().getFullYear(), +m[1] - 1, +m[2]);
    return null;
  }
  function monthKey(d) {
    if (!d) return '';
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
  }

  /* ------------------------------------------------------- 리뷰 주제 사전 */
  var THEMES = [
    { key: 'ship', label: '배송·출고', words: ['배송', '택배', '도착', '늦', '지연', '출고', '발송', '운송', '묶음', '분실', '오배송', '배송비'] },
    { key: 'pack', label: '포장·파손', words: ['포장', '파손', '찌그러', '깨', '눌', '상자', '완충', '뽁뽁', '찢', '오염'] },
    { key: 'quality', label: '품질·내구성', words: ['불량', '하자', '고장', '내구', '튼튼', '약하', '마감', '재질', '원단', '냄새', '얼룩', '보풀', '변색', '작동'] },
    { key: 'size', label: '사이즈·색상', words: ['사이즈', '크기', '작아', '작습', '커서', '큽', '색', '색상', '실물', '이미지', '핏', '치수', '다르'] },
    { key: 'price', label: '가격·가성비', words: ['비싸', '가격', '가성비', '할인', '저렴', '돈', '값'] },
    { key: 'cs', label: 'CS·교환/환불', words: ['교환', '환불', '반품', '문의', '답장', '연락', '응대', '처리', '답변'] },
    { key: 'usage', label: '사용법·설명', words: ['설명', '사용법', '설명서', '매뉴얼', '어렵', '안내', '조립', '호환'] },
    { key: 'reco', label: '재구매·추천', words: ['재구매', '또 사', '추천', '만족', '좋아', '최고', '감사', '잘 쓰', '선물'] }
  ];
  var NEG_WORDS = ['불량', '실망', '최악', '별로', '후회', '환불', '반품', '파손', '깨', '찌그러', '늦', '지연', '안 와', '안왔', '냄새', '하자', '고장', '작동 안', '다르', '사기', '불친절', '무응답', '연락 안', '비싸', '아쉽', '짜증', '다신', '재구매 안'];
  var POS_WORDS = ['좋아', '만족', '최고', '추천', '감사', '훌륭', '편하', '빠르', '친절', '예뻐', '튼튼', '가성비', '재구매', '잘 쓰'];

  function hasAny(text, words) {
    for (var i = 0; i < words.length; i++) if (text.indexOf(words[i]) >= 0) return true;
    return false;
  }
  function sentimentOf(text, rating) {
    var neg = hasAny(text, NEG_WORDS), pos = hasAny(text, POS_WORDS);
    var r = isFinite(rating) ? rating : NaN;
    if (isFinite(r)) {
      if (r <= 2) return 'neg';
      if (neg && r <= 3) return 'neg';
      if (r >= 4) return pos && !neg ? 'pos' : 'pos';
      if (r === 3) return neg ? 'neg' : (pos ? 'pos' : 'neu');
    }
    if (neg && !pos) return 'neg';
    if (pos && !neg) return 'pos';
    return 'neu';
  }

  /* ============================================================ 리뷰 분석 */
  function analyzeReviews(rows, opts) {
    opts = opts || {};
    var m = opts.columns || mapColumns(Object.keys(rows[0] || {}));
    var items = rows.map(function (r) {
      var text = norm(m.content ? r[m.content] : Object.values(r).join(' '));
      var rating = num(m.rating ? r[m.rating] : NaN, NaN);
      return {
        product: norm(m.product ? r[m.product] : '(미지정)') || '(미지정)',
        rating: rating,
        date: parseDate(m.date ? r[m.date] : ''),
        text: text,
        sent: sentimentOf(text, rating)
      };
    }).filter(function (x) { return x.text.length > 1; });

    var n = items.length;
    var hist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    var sent = { pos: 0, neu: 0, neg: 0 };
    items.forEach(function (it) {
      if (isFinite(it.rating) && hist[it.rating] != null) hist[it.rating]++;
      sent[it.sent]++;
    });
    var rated = items.filter(function (x) { return isFinite(x.rating); });
    var avg = rated.length ? round(sum(rated, function (x) { return x.rating; }) / rated.length, 2) : 0;

    // 주제 분류 (리뷰 1건이 여러 주제에 걸칠 수 있음)
    var themeStats = {};
    THEMES.forEach(function (t) { themeStats[t.key] = { key: t.key, label: t.label, count: 0, neg: 0, pos: 0, quotes: [], products: {} }; });
    var unclassified = 0;
    items.forEach(function (it) {
      var hit = false;
      THEMES.forEach(function (t) {
        if (hasAny(it.text, t.words)) {
          hit = true;
          var s = themeStats[t.key];
          s.count++;
          if (it.sent === 'neg') {
            s.neg++;
            if (s.quotes.length < 3 && it.text.length > 8) s.quotes.push({ text: it.text.slice(0, 120), rating: it.rating, product: it.product });
          } else if (it.sent === 'pos') s.pos++;
          s.products[it.product] = (s.products[it.product] || 0) + 1;
        }
      });
      if (!hit) unclassified++;
    });

    var maxCount = Math.max.apply(null, THEMES.map(function (t) { return themeStats[t.key].count; }).concat([1]));
    var themes = Object.keys(themeStats).map(function (k) {
      var s = themeStats[k];
      var negRatio = s.count ? s.neg / s.count : 0;
      return {
        key: s.key, label: s.label, count: s.count, neg: s.neg, pos: s.pos,
        negRatio: round(negRatio * 100, 1),
        share: pct(s.count, n),
        priority: round((negRatio * 0.65 + (s.count / maxCount) * 0.35) * 100, 1),
        quotes: s.quotes
      };
    }).filter(function (t) { return t.count > 0; })
      .sort(function (a, b) { return b.priority - a.priority; });

    // 상품별
    var byProduct = {};
    items.forEach(function (it) {
      var p = byProduct[it.product] || (byProduct[it.product] = { name: it.product, n: 0, sumR: 0, rated: 0, neg: 0, issue: {} });
      p.n++;
      if (isFinite(it.rating)) { p.sumR += it.rating; p.rated++; }
      if (it.sent === 'neg') {
        p.neg++;
        THEMES.forEach(function (t) { if (hasAny(it.text, t.words)) p.issue[t.label] = (p.issue[t.label] || 0) + 1; });
      }
    });
    var products = Object.keys(byProduct).map(function (k) {
      var p = byProduct[k];
      var top = Object.keys(p.issue).sort(function (a, b) { return p.issue[b] - p.issue[a]; })[0] || '-';
      return {
        name: p.name, n: p.n,
        avg: p.rated ? round(p.sumR / p.rated, 2) : 0,
        negRate: round((p.neg / p.n) * 100, 1),
        topIssue: top,
        negCount: p.neg
      };
    }).sort(function (a, b) { return b.negRate - a.negRate || b.n - a.n; });

    // 월별 추이
    var byMonth = {};
    items.forEach(function (it) {
      var k = monthKey(it.date);
      if (!k) return;
      var b = byMonth[k] || (byMonth[k] = { month: k, n: 0, neg: 0, sumR: 0, rated: 0 });
      b.n++; if (it.sent === 'neg') b.neg++;
      if (isFinite(it.rating)) { b.sumR += it.rating; b.rated++; }
    });
    var monthly = Object.keys(byMonth).sort().map(function (k) {
      var b = byMonth[k];
      return { month: k, n: b.n, neg: b.neg, negRate: round((b.neg / b.n) * 100, 1), avg: b.rated ? round(b.sumR / b.rated, 2) : 0 };
    });

    // 키워드 빈도(2글자 이상 한글/영숫자 토큰 중 주제어·감정어 제외)
    var stop = {};
    ['있어요', '있습니다', '합니다', '했어요', '같아요', '싶어요', '정말', '너무', '조금', '그냥', '이번', '저는', '제가', '구매', '제품', '상품', '리뷰', '생각', '입니다', '했는데', '하는', '해서', '그리고', '근데', '다른', '이거', '저거'].forEach(function (w) { stop[w] = 1; });
    var freq = {};
    items.forEach(function (it) {
      (it.text.match(/[가-힣]{2,}|[A-Za-z]{3,}/g) || []).forEach(function (w) {
        if (stop[w]) return;
        if (w.length > 8) return;
        freq[w] = (freq[w] || 0) + 1;
      });
    });
    var keywords = Object.keys(freq).map(function (w) { return { word: w, n: freq[w] }; })
      .filter(function (x) { return x.n >= Math.max(2, Math.round(n * 0.03)); })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 24);

    var topNegQuotes = items.filter(function (x) { return x.sent === 'neg' && x.text.length > 12; })
      .slice(-40).reverse().slice(0, 5)
      .map(function (x) { return { text: x.text.slice(0, 140), rating: x.rating, product: x.product }; });

    var actions = themes.slice(0, 4).map(function (t) {
      return { theme: t.label, why: t.neg + '건 부정 / ' + t.count + '건 언급(' + t.negRatio + '%)', todo: RECO[t.key] || '' };
    });

    return {
      type: 'reviews', n: n,
      avgRating: avg,
      hist: hist,
      sent: sent,
      negRate: round((sent.neg / n) * 100, 1),
      posRate: round((sent.pos / n) * 100, 1),
      themes: themes,
      products: products,
      monthly: monthly,
      keywords: keywords,
      quotes: topNegQuotes,
      actions: actions,
      unclassified: unclassified,
      productCount: products.length
    };
  }

  var RECO = {
    ship: '상세페이지 상단에 출고 기준을 명시하세요(예: "평일 14시 이전 결제 시 당일 출고"). 지연이 예상되는 날은 주문 직후 자동 안내 문구 2종을 준비해 두면 부정 리뷰의 절반은 사라집니다.',
    pack: '파손 언급이 많은 SKU는 완충재 규격을 한 단계 올리고 전용 박스로 바꾸세요. 파손 접수는 "사진 1장 + 주문번호"만 받는 3줄 양식으로 통일하면 교환 처리 시간이 줄어듭니다.',
    quality: '불만 상위 SKU 2개를 검수 강화 목록에 올리고, 상세페이지에 재질·스펙 표를 추가하세요. "사진과 다르다"가 품질 불만으로 잡히는 경우가 많아 실사 컷을 1장 더 넣는 것이 효과적입니다.',
    size: '치수 표와 실측 사진을 넣고, 모델의 키·체형·착용 사이즈를 함께 적으세요. "정사이즈" 같은 모호한 문구는 사이즈표 링크로 교체하는 편이 반품을 줄입니다.',
    price: '가격 불만은 절대 금액보다 "무엇이 포함됐는지"가 문제일 때가 많습니다. 용량·수량 단위 가격(1개당·100g당)을 표기하고, 소용량 체험 옵션을 추가해 진입 가격을 낮춰 보세요.',
    cs: '교환·환불 절차를 FAQ 3줄로 고정하고, 평균 회신 시간 목표(영업일 4시간 등)를 정해 상세페이지에 공개하세요. 응답이 빠르다는 사실만으로 별점이 회복된 사례가 많습니다.',
    usage: '조립·사용 30초 영상과 설명서 QR을 동봉하세요. 첫 사용에서 많이 하는 실수 3가지를 카드 이미지로 만들어 상세페이지 하단에 넣으면 "설명 부족" 언급이 줄어듭니다.',
    reco: '만족 리뷰가 나온 상품은 사용 후 14일에 리뷰 요청을 보내고, 소모품·리필을 연결해 재구매 동선을 만드세요. 상위 만족 표현을 상세페이지 후기 영역 상단에 배치하면 전환에도 도움이 됩니다.'
  };

  /* ============================================================ 정산 분석 */
  function analyzeOrders(rows, opts) {
    opts = opts || {};
    var m = opts.columns || mapColumns(Object.keys(rows[0] || {}));
    var items = rows.map(function (r) {
      var price = num(m.price ? r[m.price] : NaN, NaN);
      var qty = num(m.qty ? r[m.qty] : 1, 1) || 1;
      var fee = num(m.fee ? r[m.fee] : 0, 0);
      var ship = num(m.ship ? r[m.ship] : 0, 0);
      var cost = num(m.cost ? r[m.cost] : 0, 0);
      var ad = num(m.ad ? r[m.ad] : 0, 0);
      var settle = num(m.settle ? r[m.settle] : NaN, NaN);
      var revenue = isFinite(price) ? price * qty : (isFinite(settle) ? settle : 0);
      var margin = revenue - cost * qty - fee - ship - ad;
      return {
        date: parseDate(m.date ? r[m.date] : ''),
        channel: norm(m.channel ? r[m.channel] : '직접') || '직접',
        product: norm(m.product ? r[m.product] : '(미지정)') || '(미지정)',
        revenue: revenue, qty: qty, fee: fee, ship: ship, cost: cost * qty, ad: ad, settle: settle,
        margin: margin,
        feeRate: revenue ? round((fee / revenue) * 100, 2) : 0,
        marginRate: revenue ? round((margin / revenue) * 100, 1) : 0
      };
    }).filter(function (x) { return x.revenue > 0 || x.settle > 0; });

    var rev = sum(items, function (x) { return x.revenue; });
    var fee = sum(items, function (x) { return x.fee; });
    var cost = sum(items, function (x) { return x.cost; });
    var ship = sum(items, function (x) { return x.ship; });
    var ad = sum(items, function (x) { return x.ad; });
    var margin = rev - cost - fee - ship - ad;

    var chMap = {};
    items.forEach(function (x) {
      var c = chMap[x.channel] || (chMap[x.channel] = { channel: x.channel, n: 0, revenue: 0, fee: 0, cost: 0, ship: 0, ad: 0, margin: 0 });
      c.n++; c.revenue += x.revenue; c.fee += x.fee; c.cost += x.cost; c.ship += x.ship; c.ad += x.ad; c.margin += x.margin;
    });
    var channels = Object.keys(chMap).map(function (k) {
      var c = chMap[k];
      return {
        channel: c.channel, n: c.n, revenue: c.revenue, fee: c.fee, ad: c.ad, margin: c.margin,
        feeRate: pct(c.fee, c.revenue), marginRate: pct(c.margin, c.revenue),
        adRate: pct(c.ad, c.revenue),
        aov: c.n ? Math.round(c.revenue / c.n) : 0
      };
    }).sort(function (a, b) { return b.revenue - a.revenue; });

    var pMap = {};
    items.forEach(function (x) {
      var p = pMap[x.product] || (pMap[x.product] = { name: x.product, n: 0, revenue: 0, margin: 0, qty: 0 });
      p.n++; p.revenue += x.revenue; p.margin += x.margin; p.qty += x.qty;
    });
    var products = Object.keys(pMap).map(function (k) {
      var p = pMap[k];
      return { name: p.name, n: p.n, qty: p.qty, revenue: p.revenue, margin: p.margin, marginRate: pct(p.margin, p.revenue) };
    }).sort(function (a, b) { return b.margin - a.margin; });

    // 월별
    var moMap = {};
    items.forEach(function (x) {
      var k = monthKey(x.date); if (!k) return;
      var b = moMap[k] || (moMap[k] = { month: k, revenue: 0, margin: 0, n: 0, ad: 0 });
      b.revenue += x.revenue; b.margin += x.margin; b.n++; b.ad += x.ad;
    });
    var monthly = Object.keys(moMap).sort().map(function (k) {
      var b = moMap[k];
      return { month: k, revenue: b.revenue, margin: b.margin, n: b.n, marginRate: pct(b.margin, b.revenue), adRate: pct(b.ad, b.revenue) };
    });

    // 손실 주문
    var losses = items.filter(function (x) { return x.margin < 0; })
      .sort(function (a, b) { return a.margin - b.margin; });
    var lossSum = sum(losses, function (x) { return x.margin; });

    // 수수료 이상치: 채널 평균 요율 +1.5%p 초과
    var chAvg = {};
    channels.forEach(function (c) { chAvg[c.channel] = c.feeRate; });
    var feeAnomalies = items.filter(function (x) {
      return x.revenue > 0 && x.feeRate > 0 && chAvg[x.channel] != null && x.feeRate >= chAvg[x.channel] + 1.5;
    }).map(function (x) {
      return {
        date: x.date ? x.date.toISOString().slice(0, 10) : '', channel: x.channel, product: x.product,
        revenue: x.revenue, fee: x.fee, feeRate: x.feeRate, avgRate: chAvg[x.channel],
        over: Math.round(x.fee - x.revenue * chAvg[x.channel] / 100)
      };
    }).sort(function (a, b) { return b.over - a.over; }).slice(0, 12);
    var anomalyOver = sum(feeAnomalies, function (x) { return x.over; });

    var worst = products.slice().filter(function (p) { return p.revenue > 0; })
      .sort(function (a, b) { return a.marginRate - b.marginRate; }).slice(0, 5);

    var actions = [];
    if (losses.length) actions.push({
      theme: '손실 주문 ' + losses.length + '건',
      why: '합계 ' + wons(lossSum) + '원 손실(배송비·광고비가 마진을 넘어선 주문)',
      todo: '배송비 무료 기준을 ' + wons(Math.max(15000, Math.round(median(items.map(function (x) { return x.revenue; }))))) + '원 이상으로 올리거나, 손실 상품은 최소 주문 수량·묶음 옵션으로 단가를 올리세요.'
    });
    if (anomalyOver > 0) actions.push({
      theme: '수수료 과다 ' + feeAnomalies.length + '건',
      why: '채널 평균보다 ' + wons(anomalyOver) + '원 더 빠져나감(카테고리 재분류·요율 변경 의심)',
      todo: '해당 주문의 채널 정산 내역에서 카테고리·요율을 확인하고, 반복되면 채널 담당 정산 자료로 이의를 제기하세요.'
    });
    var bestCh = channels.slice().sort(function (a, b) { return b.marginRate - a.marginRate; })[0];
    var worstCh = channels.slice().sort(function (a, b) { return a.marginRate - b.marginRate; })[0];
    if (bestCh && worstCh && bestCh.channel !== worstCh.channel) actions.push({
      theme: '채널 구조 조정',
      why: bestCh.channel + ' 마진율 ' + bestCh.marginRate + '% vs ' + worstCh.channel + ' ' + worstCh.marginRate + '%',
      todo: '광고비를 마진율이 높은 ' + bestCh.channel + ' 쪽으로 옮기고, ' + worstCh.channel + '은 판매가 인상 또는 상품 구성을 점검하세요.'
    });
    if (ad > 0) actions.push({
      theme: '광고비 점검',
      why: '광고비 ' + wons(ad) + '원(매출의 ' + pct(ad, rev) + '%)',
      todo: '광고비 비중이 10%를 넘으면 손익분기 ROAS를 다시 계산하세요. 현재 구조의 손익분기 ROAS는 약 ' + round(rev / Math.max(ad, 1), 1) + '입니다.'
    });

    return {
      type: 'orders', n: items.length,
      revenue: rev, cost: cost, fee: fee, ship: ship, ad: ad, margin: margin,
      marginRate: pct(margin, rev), feeRate: pct(fee, rev), adRate: pct(ad, rev),
      aov: items.length ? Math.round(rev / items.length) : 0,
      channels: channels, products: products, monthly: monthly,
      losses: losses.slice(0, 10), lossCount: losses.length, lossSum: lossSum,
      feeAnomalies: feeAnomalies, anomalyOver: anomalyOver,
      worst: worst, actions: actions
    };
  }

  /* ============================================================ 가격 분석 */
  function analyzePrices(rows, opts) {
    opts = opts || {};
    var m = opts.columns || mapColumns(Object.keys(rows[0] || {}));
    var items = rows.map(function (r) {
      var seller = norm((m.seller && r[m.seller]) || (m.channel && r[m.channel]) || '');
      var mine = /내|자사|본사|mine|my |자체/.test(seller);
      return {
        date: parseDate(m.date ? r[m.date] : ''),
        product: norm(m.product ? r[m.product] : '(미지정)') || '(미지정)',
        seller: seller || '판매처',
        mine: mine,
        price: num(m.price ? r[m.price] : NaN, NaN),
        stock: norm(m.stock ? r[m.stock] : '')
      };
    }).filter(function (x) { return isFinite(x.price) && x.price > 0; });

    var byProduct = {};
    items.forEach(function (x) {
      var p = byProduct[x.product] || (byProduct[x.product] = { name: x.product, mine: null, comps: [], all: [] });
      p.all.push(x);
      if (x.mine) p.mine = x.price; else p.comps.push(x);
    });
    var products = Object.keys(byProduct).map(function (k) {
      var p = byProduct[k];
      var compPrices = p.comps.map(function (c) { return c.price; });
      var min = compPrices.length ? Math.min.apply(null, compPrices) : null;
      var avg = compPrices.length ? Math.round(sum(compPrices) / compPrices.length) : null;
      var gap = (p.mine != null && min != null) ? pct(p.mine - min, min) : null;
      var outOfStock = p.comps.filter(function (c) { return /품절|없음|sold/i.test(c.stock); }).length;
      return {
        name: p.name,
        mine: p.mine,
        min: min, avg: avg,
        gapToMin: gap,
        compCount: p.comps.length,
        outOfStock: outOfStock,
        minSeller: (p.comps.slice().sort(function (a, b) { return a.price - b.price; })[0] || {}).seller || '',
        position: gap == null ? 'unknown' : (gap <= -3 ? 'cheap' : (gap >= 3 ? 'expensive' : 'even'))
      };
    }).sort(function (a, b) { return (b.gapToMin == null ? -999 : b.gapToMin) - (a.gapToMin == null ? -999 : a.gapToMin); });

    var allPrices = items.map(function (x) { return x.price; }).sort(function (a, b) { return a - b; });
    var buckets = [0, 5000, 10000, 20000, 30000, 50000, 100000, Infinity];
    var dist = [];
    for (var i = 0; i < buckets.length - 1; i++) {
      var lo = buckets[i], hi = buckets[i + 1];
      var c = allPrices.filter(function (x) { return x >= lo && x < hi; }).length;
      if (c) dist.push({ label: hi === Infinity ? lo / 10000 + '만+' : (lo / 10000) + '~' + (hi / 10000) + '만', n: c });
    }

    // 변동: 상품별 첫 값 → 마지막 값
    var changes = [];
    Object.keys(byProduct).forEach(function (k) {
      var list = byProduct[k].all.filter(function (x) { return x.date; }).sort(function (a, b) { return a.date - b.date; });
      if (list.length < 2) return;
      var firsts = {}, lasts = {};
      list.forEach(function (x) { if (!firsts[x.seller]) firsts[x.seller] = x; lasts[x.seller] = x; });
      Object.keys(lasts).forEach(function (s) {
        var a = firsts[s].price, b = lasts[s].price;
        if (a !== b) changes.push({ product: k, seller: s, from: a, to: b, diff: b - a, rate: pct(b - a, a) });
      });
    });
    changes.sort(function (a, b) { return Math.abs(b.rate) - Math.abs(a.rate); });

    var over = products.filter(function (p) { return p.position === 'expensive'; });
    var cheap = products.filter(function (p) { return p.position === 'cheap'; });
    var actions = [];
    if (over.length) actions.push({
      theme: '가격 경쟁력 낮음 ' + over.length + '개',
      why: over.slice(0, 3).map(function (p) { return p.name + ' +' + p.gapToMin + '%'; }).join(', '),
      todo: '최저가와 3% 이상 차이가 나면 상세페이지에서 차이를 설명할 근거(구성·보증·배송)를 먼저 보강하세요. 설명이 없으면 조회 후 이탈이 늘어납니다.'
    });
    if (cheap.length) actions.push({
      theme: '인상 여력 ' + cheap.length + '개',
      why: cheap.slice(0, 3).map(function (p) { return p.name + ' ' + p.gapToMin + '%'; }).join(', '),
      todo: '경쟁 최저가보다 3% 이상 낮으면 1~3% 인상을 시험하세요. 인상 후 2주간 전환율과 마진을 함께 보면 판단이 빠릅니다.'
    });
    var oos = products.reduce(function (a, p) { return a + p.outOfStock; }, 0);
    if (oos) actions.push({
      theme: '품절 활용',
      why: '경쟁사 품절 ' + oos + '건',
      todo: '경쟁사가 품절인 상품은 검색 노출과 광고를 일시적으로 늘리면 전환을 가져올 수 있습니다. 품절 해제 시점을 다시 확인하세요.'
    });
    if (changes.length) actions.push({
      theme: '최근 가격 변동 ' + changes.length + '건',
      why: changes.slice(0, 3).map(function (c) { return c.product + ' ' + (c.rate > 0 ? '+' : '') + c.rate + '%'; }).join(', '),
      todo: '경쟁사 인하가 확인되면 즉시 대응하지 말고, 내 마진율을 확인한 뒤 대응 폭을 정하세요. 마진 15% 미만 상품은 인하 대응을 권하지 않습니다.'
    });

    return {
      type: 'prices', n: items.length,
      productCount: products.length,
      products: products,
      cheapCount: cheap.length, expensiveCount: over.length,
      dist: dist, changes: changes.slice(0, 12), changeCount: changes.length,
      avgGap: products.filter(function (p) { return p.gapToMin != null; }).length
        ? round(sum(products.filter(function (p) { return p.gapToMin != null; }), function (p) { return p.gapToMin; }) /
          products.filter(function (p) { return p.gapToMin != null; }).length, 1) : null,
      actions: actions
    };
  }

  function analyze(text, forcedType) {
    if (text == null || (typeof text === 'string' && !text.trim()))
      return { type: null, error: '들어온 데이터가 없습니다. CSV 파일이나 표를 넣어 주세요.' };
    var parsed = typeof text === 'string' ? parseCSV(text) : text;
    var type = forcedType || detectType(parsed.headers);
    var cols = mapColumns(parsed.headers);
    var result;
    if (type === 'reviews') result = analyzeReviews(parsed.rows, { columns: cols });
    else if (type === 'orders') result = analyzeOrders(parsed.rows, { columns: cols });
    else if (type === 'prices') result = analyzePrices(parsed.rows, { columns: cols });
    else return { type: null, headers: parsed.headers, rows: parsed.rows.length, error: '어떤 리포트인지 판별하지 못했습니다. 필수 열을 확인해 주세요.' };
    result.columns = cols;
    result.rowCount = parsed.rows.length;
    return result;
  }

  return {
    parseCSV: parseCSV, detectType: detectType, mapColumns: mapColumns,
    analyze: analyze, analyzeReviews: analyzeReviews, analyzeOrders: analyzeOrders, analyzePrices: analyzePrices,
    sentimentOf: sentimentOf, parseDate: parseDate,
    util: { toNumber: toNumber, wons: wons, pct: pct, round: round, sum: sum, median: median, num: num }
  };
});
