/* MonoGrid Lab — 셀러 마진·손익분기 ROAS 계산기: 화면 조립
   계산은 assets/core/calc.js 가 하고, 이 파일은 DOM 읽기·쓰기만 합니다. */
(function () {
  'use strict';

  var Calc = window.MGCalc;
  var Channels = window.MG_CHANNELS || [];
  var Samples = window.MG_SAMPLES || [];
  var Csv = window.MGCsv;

  if (!Calc) { return; }

  function $(id) { return document.getElementById(id); }
  function money(v) { return Calc.money(v); }
  function pct(v, d) { return Calc.percent(v, d); }

  var FIELDS = {
    name: 'name',
    price: 'price',
    discount: 'discount',
    buyerShipping: 'buyerShipping',
    cost: 'cost',
    shipCost: 'shipCost',
    packCost: 'packCost',
    etcCost: 'etcCost',
    adSpend: 'adSpend',
    feeRate: 'feeRate',
    feeVatSeparate: 'feeVatSeparate',
    simplifiedRate: 'simplifiedRate',
    vatCredit: 'vatCredit',
    monthlyQty: 'monthlyQty',
    fixedCost: 'fixedCost'
  };

  var compareItems = [];
  var lastResult = null;

  /* ── 폼 읽기 ── */
  function readForm() {
    var vatMode = $('vatMode').value;
    return {
      name: $('name').value,
      channelId: $('channel').value,
      price: $('price').value,
      discount: $('discount').value,
      buyerShipping: $('buyerShipping').value,
      cost: $('cost').value,
      shipCost: $('shipCost').value,
      packCost: $('packCost').value,
      etcCost: $('etcCost').value,
      adSpend: $('adSpend').value,
      feeRate: $('feeRate').value,
      feeVatSeparate: $('feeVatSeparate').checked,
      vatMode: vatMode,
      simplifiedRate: $('simplifiedRate').value,
      vatCredit: $('vatCredit').checked,
      monthlyQty: $('monthlyQty').value,
      fixedCost: $('fixedCost').value
    };
  }

  function setForm(input) {
    Object.keys(FIELDS).forEach(function (key) {
      var el = $(FIELDS[key]);
      if (!el) { return; }
      var value = input[key];
      if (el.type === 'checkbox') {
        el.checked = !!value;
      } else {
        el.value = (value === undefined || value === null) ? '' : value;
      }
    });
    if (input.channelId) { $('channel').value = input.channelId; }
    if (input.vatMode) { $('vatMode').value = input.vatMode; }
  }

  function channelById(id) {
    for (var i = 0; i < Channels.length; i += 1) {
      if (Channels[i].id === id) { return Channels[i]; }
    }
    return null;
  }

  /* ── 채널·부가세 UI ── */
  function buildChannelOptions() {
    var select = $('channel');
    if (!select || !Channels.length) { return; }
    select.innerHTML = '';
    Channels.forEach(function (ch) {
      var opt = document.createElement('option');
      opt.value = ch.id;
      opt.textContent = ch.name;
      select.appendChild(opt);
    });
  }

  function applyChannelPreset(id) {
    var ch = channelById(id);
    if (!ch) { return; }
    $('feeRate').value = ch.rate;
    $('feeVatSeparate').checked = ch.vatSeparate;
    renderChannelNotes(ch);
  }

  function renderChannelNotes(ch) {
    var note = ch || channelById($('channel').value);
    $('channelNote').textContent = note ? note.note : '';
  }

  function syncVatUi() {
    var mode = $('vatMode').value;
    $('simplifiedWrap').hidden = mode !== 'simplified';
    var creditBox = $('vatCredit');
    creditBox.disabled = mode !== 'general';
    var row = $('vatCreditWrap');
    row.style.opacity = mode === 'general' ? '1' : '0.55';
  }

  /* ── 렌더 ── */
  function render() {
    var raw = readForm();
    var result = Calc.compute(raw);
    lastResult = result;

    var feeLine = $('feeEffectiveLine');
    if (raw.feeVatSeparate) {
      feeLine.textContent = '실제 차감 요율 ' + pct(result.feeRateEffective, 2) + ' (표기 ' + pct(raw.feeRate, 2) + ' × 1.1)';
    } else {
      feeLine.textContent = '실제 차감 요율 ' + pct(result.feeRateEffective, 2);
    }
    renderChannelNotes();

    /* KPI */
    var profitCard = $('kpiProfit').closest('.kpi');
    profitCard.setAttribute('data-tone', result.profit > 0 ? 'profit' : (result.profit < 0 ? 'loss' : 'neutral'));
    $('kpiProfit').textContent = money(result.profit);
    $('kpiProfitHint').textContent = result.profit >= 0
      ? '광고비까지 뺀 한 건 이익'
      : '한 건마다 ' + money(Math.abs(result.profit)) + ' 손해';
    $('kpiMargin').textContent = pct(result.marginRate, 1);
    $('kpiMargin').classList.toggle('neg', result.marginRate < 0);
    $('kpiMargin').classList.toggle('pos', result.marginRate > 0);

    var breakevenEl = $('kpiBreakeven');
    breakevenEl.textContent = result.breakevenRoas === null ? '—' : pct(result.breakevenRoas, 0);
    breakevenEl.classList.toggle('neg', result.breakevenRoas === null);
    $('kpiBreakevenHint').textContent = result.breakevenRoas === null
      ? '공헌이익이 0원 이하 — 달성 불가'
      : '이보다 높아야 광고 흑자';

    $('kpiCpa').textContent = money(Math.max(0, result.breakevenAd));
    $('kpiCpaHint').textContent = raw.feeVatSeparate || result.input.vatMode !== 'general' || !result.input.vatCredit
      ? '건당 CPA Max'
      : '건당 CPA Max (부가세 포함)';

    var monthlyEl = $('kpiMonthly');
    monthlyEl.textContent = money(result.monthlyProfit);
    monthlyEl.classList.toggle('neg', result.monthlyProfit < 0);
    monthlyEl.classList.toggle('pos', result.monthlyProfit > 0);
    $('kpiMonthlyHint').textContent = result.input.monthlyQty > 0
      ? Calc.formatNumber(result.input.monthlyQty) + '건 · 고정비 ' + money(result.input.fixedCost)
      : '월 판매 수량을 넣으면 계산됩니다';

    /* 상태 문구 */
    renderStatus(result);

    /* 상세 */
    $('statPayment').textContent = money(result.payment);
    $('statSettlement').textContent = money(result.settlement);
    var vatLabel = $('statVatLabel');
    var vatValue = $('statVat');
    if (result.input.vatMode === 'general') {
      vatLabel.textContent = '부가세 납부 예상';
      vatValue.textContent = money(result.vatPayable);
    } else if (result.input.vatMode === 'simplified') {
      vatLabel.textContent = '간이과세 부가세';
      vatValue.textContent = money(result.vatPayable);
    } else {
      vatLabel.textContent = '부가세';
      vatValue.textContent = '면세';
    }
    renderBreakdown(result);

    /* 시뮬레이션 */
    renderSimulation(result);

    /* 비교표 */
    renderCompare();
  }

  function renderStatus(result) {
    var banner = $('statusBanner');
    var text = $('statusText');
    var i = result.input;
    var tone = 'info';
    var msg;

    if (i.price <= 0) {
      tone = 'info';
      msg = '판매가와 원가를 넣으면 건당 순수익과 손익분기 ROAS가 바로 계산됩니다.';
    } else if (result.contribution <= 0) {
      tone = 'loss';
      msg = '이 조건에서는 광고를 켜는 순간 손해입니다. 공헌이익이 ' + money(result.contribution) + '이라 광고비를 0원으로 둬도 '
        + money(result.profit) + '입니다. 판매가·원가·수수료를 먼저 손보세요.';
    } else if (result.profit < 0) {
      tone = 'warn';
      msg = '지금 광고비 ' + money(i.adSpend) + '로는 한 건에 ' + money(Math.abs(result.profit))
        + ' 손해입니다. 건당 광고비를 ' + money(Math.floor(result.breakevenAd)) + ' 이하로 낮추면 흑자로 돌아섭니다.';
    } else if (result.profit === 0) {
      tone = 'warn';
      msg = '딱 본전입니다. 광고비를 조금만 더 쓰면 손해이니 CPA 한도 ' + money(result.breakevenAd) + '을 넘기지 마세요.';
    } else {
      tone = 'ok';
      msg = '한 건에 ' + money(result.profit) + '이 남습니다 (실마진율 ' + pct(result.marginRate, 1) + '). 광고비는 '
        + money(result.breakevenAd) + '까지 쓸 수 있고, 그때 ROAS가 ' + pct(result.breakevenRoas, 0) + '입니다.';
      if (i.monthlyQty > 0) {
        msg += ' 월 ' + Calc.formatNumber(i.monthlyQty) + '건이면 월 순이익 ' + money(result.monthlyProfit) + '.';
      }
    }
    banner.setAttribute('data-tone', tone);
    text.textContent = msg;
  }

  function renderBreakdown(result) {
    var body = $('breakdownBody');
    var rows = Calc.breakdown(result);
    body.innerHTML = '';
    rows.forEach(function (row) {
      var tr = document.createElement('tr');
      tr.setAttribute('data-kind', row.kind);
      var th = document.createElement('td');
      th.className = 'label-main';
      th.textContent = row.label;
      var td = document.createElement('td');
      td.textContent = money(row.value);
      td.className = row.value < 0 ? 'neg' : 'pos';
      tr.appendChild(th);
      tr.appendChild(td);
      body.appendChild(tr);
    });
  }

  function renderSimulation(result) {
    var rows = Calc.simulate(result.input);
    var body = $('simBody');
    body.innerHTML = '';

    var maxAbs = 1;
    rows.forEach(function (r) { maxAbs = Math.max(maxAbs, Math.abs(r.profit)); });

    var firstOk = -1;
    rows.forEach(function (r, idx) { if (firstOk === -1 && r.profit > 0) { firstOk = idx; } });

    rows.forEach(function (r, idx) {
      var tr = document.createElement('tr');
      if (r.profit < 0) { tr.className = 'is-negative'; }
      if (idx === firstOk) { tr.className += ' is-best'; }
      var cells = [
        { text: pct(r.roas, 0), cls: '' },
        { text: money(r.adGross), cls: 'num' },
        { text: money(r.profit), cls: 'num' },
        { text: pct(r.marginRate, 1), cls: 'num' },
        { text: money(r.monthlyProfit), cls: 'num' }
      ];
      cells.forEach(function (c) {
        var td = document.createElement('td');
        td.textContent = c.text;
        if (c.cls) { td.className = c.cls; }
        tr.appendChild(td);
      });
      var judge = document.createElement('td');
      var badge = document.createElement('span');
      if (r.profit > 0) {
        badge.className = 'badge badge-ok';
        badge.textContent = '흑자';
      } else if (r.profit < 0) {
        badge.className = 'badge badge-bad';
        badge.textContent = '적자';
      } else {
        badge.className = 'badge badge-even';
        badge.textContent = '본전';
      }
      judge.appendChild(badge);
      tr.appendChild(judge);
      body.appendChild(tr);
    });

    renderChart(rows, maxAbs);

    var chart = $('simChart');
    chart.setAttribute('aria-label', '목표 ROAS별 건당 순수익 막대 차트. '
      + rows.map(function (r) { return 'ROAS ' + Math.round(r.roas) + '% ' + money(r.profit); }).join(', '));
  }

  function renderChart(rows, maxAbs) {
    var chart = $('simChart');
    var axis = $('simXAxis');
    chart.innerHTML = '';
    if (axis) { axis.innerHTML = ''; }

    rows.forEach(function (r) {
      var col = document.createElement('div');
      col.className = 'chart-col';

      var pos = document.createElement('div');
      pos.className = 'chart-pos';
      var posBar = document.createElement('div');
      posBar.className = 'chart-bar';
      posBar.style.height = r.profit > 0 ? (r.profit / maxAbs * 100) + '%' : '0%';
      posBar.style.minHeight = r.profit > 0 ? '2px' : '0';
      pos.appendChild(posBar);

      var neg = document.createElement('div');
      neg.className = 'chart-neg';
      var negBar = document.createElement('div');
      negBar.className = 'chart-bar';
      negBar.style.height = r.profit < 0 ? (Math.abs(r.profit) / maxAbs * 100) + '%' : '0%';
      negBar.style.minHeight = r.profit < 0 ? '2px' : '0';
      neg.appendChild(negBar);

      col.appendChild(pos);
      col.appendChild(neg);
      chart.appendChild(col);

      if (axis) {
        var label = document.createElement('span');
        label.textContent = Math.round(r.roas) + '%';
        axis.appendChild(label);
      }
    });
  }

  /* ── 비교표 ── */
  function currentItem() {
    var result = Calc.compute(readForm());
    var input = result.input;
    var name = (input.name || '').trim();
    if (!name) {
      var ch = channelById(input.channelId);
      name = (ch && ch.name ? ch.name.split(' · ')[0] : '상품') + ' ' + Calc.formatNumber(input.price) + '원';
    }
    return { name: name, channelId: input.channelId, result: result };
  }

  function addCurrent() {
    var item = currentItem();
    if (item.result.input.price <= 0) {
      $('statusText').textContent = '판매가를 먼저 넣어 주세요. 0원 상품은 비교표에 담지 않습니다.';
      $('statusBanner').setAttribute('data-tone', 'warn');
      return;
    }
    compareItems.push(item);
    renderCompare();
  }

  function addSamples() {
    Samples.forEach(function (sample) {
      var result = Calc.compute(sample.input);
      compareItems.push({
        name: sample.input.name || sample.title,
        channelId: sample.input.channelId,
        result: result
      });
    });
    renderCompare();
  }

  function renderCompare() {
    var body = $('compareBody');
    var empty = $('compareEmpty');
    var count = $('compareCount');
    var csvBtn = $('csvBtn');
    body.innerHTML = '';
    count.textContent = compareItems.length + '개';
    var wrap = $('compareTableWrap');
    var hint = $('compareScrollHint');
    if (wrap) { wrap.hidden = compareItems.length === 0; }
    if (hint) { hint.hidden = compareItems.length === 0; }
    if (csvBtn) { csvBtn.disabled = compareItems.length === 0; }
    empty.hidden = compareItems.length > 0;

    var bestIndex = -1;
    var bestMargin = -Infinity;
    compareItems.forEach(function (item, idx) {
      if (item.result.marginRate > bestMargin) {
        bestMargin = item.result.marginRate;
        bestIndex = idx;
      }
    });

    compareItems.forEach(function (item, idx) {
      var r = item.result;
      var tr = document.createElement('tr');
      if (compareItems.length > 1 && idx === bestIndex && r.profit > 0) { tr.className = 'is-best'; }

      var nameTd = document.createElement('td');
      nameTd.className = 'item-name';
      nameTd.textContent = item.name;
      tr.appendChild(nameTd);

      var values = [
        Csv.channelName(item.channelId),
        money(r.input.price),
        money(r.profit),
        pct(r.marginRate, 1),
        r.breakevenRoas === null ? '—' : pct(r.breakevenRoas, 0),
        money(Math.max(0, r.breakevenAd)),
        money(r.monthlyProfit)
      ];
      values.forEach(function (v, i) {
        var td = document.createElement('td');
        td.textContent = v;
        if (i === 0) { td.className = 'item-channel-cell'; }
        else { td.className = 'num'; }
        if (i === 2) { td.style.color = r.profit < 0 ? 'var(--red)' : 'var(--teal)'; }
        tr.appendChild(td);
      });

      var delTd = document.createElement('td');
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'row-del';
      del.textContent = '×';
      del.setAttribute('aria-label', item.name + ' 비교표에서 빼기');
      del.setAttribute('data-index', String(idx));
      delTd.appendChild(del);
      tr.appendChild(delTd);

      body.appendChild(tr);
    });
  }

  function exportCsv() {
    if (!compareItems.length) { return; }
    var text = Csv.comparisonCsv(compareItems);
    Csv.downloadText('monogrid-margin-compare-' + Csv.stamp() + '.csv', text);
    $('statusText').textContent = '비교표 ' + compareItems.length + '개를 CSV로 내려받았습니다.';
    $('statusBanner').setAttribute('data-tone', 'ok');
  }

  /* ── 이벤트 ── */
  function bind() {
    var form = $('calc');
    form.addEventListener('input', function (ev) {
      if (ev.target && ev.target.id === 'channel') { return; }
      render();
    });
    form.addEventListener('change', function (ev) {
      if (!ev.target) { return; }
      if (ev.target.id === 'channel') {
        applyChannelPreset(ev.target.value);
        render();
      } else if (ev.target.id === 'vatMode') {
        syncVatUi();
        render();
      } else {
        render();
      }
    });

    document.querySelectorAll('[data-sample]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-sample');
        var sample = null;
        Samples.forEach(function (s) { if (s.id === id) { sample = s; } });
        if (!sample) { return; }
        setForm(sample.input);
        syncVatUi();
        render();
        $('statusBanner').setAttribute('data-tone', 'ok');
        $('statusText').textContent = '「' + sample.title + '」 예시를 불러왔습니다. ' + sample.note;
      });
    });

    $('resetBtn').addEventListener('click', function () {
      var blank = {
        name: '', channelId: 'custom', price: 0, discount: 0, buyerShipping: 0,
        cost: 0, shipCost: 0, packCost: 0, etcCost: 0, adSpend: 0, feeRate: 0,
        feeVatSeparate: false, vatMode: 'general', simplifiedRate: 1.5, vatCredit: true,
        monthlyQty: 0, fixedCost: 0
      };
      setForm(blank);
      applyChannelPreset('custom');
      syncVatUi();
      render();
      $('statusText').textContent = '입력값을 지웠습니다. 판매가부터 다시 넣어 보세요.';
      $('statusBanner').setAttribute('data-tone', 'info');
    });

    $('addCompare').addEventListener('click', addCurrent);
    $('addSamples').addEventListener('click', addSamples);
    $('csvBtn').addEventListener('click', exportCsv);
    $('clearCompare').addEventListener('click', function () {
      compareItems = [];
      renderCompare();
      $('statusText').textContent = '비교표를 비웠습니다.';
      $('statusBanner').setAttribute('data-tone', 'info');
    });
    $('compareBody').addEventListener('click', function (ev) {
      var btn = ev.target.closest('.row-del');
      if (!btn) { return; }
      var idx = parseInt(btn.getAttribute('data-index'), 10);
      if (isNaN(idx)) { return; }
      compareItems.splice(idx, 1);
      renderCompare();
    });
  }

  function init() {
    buildChannelOptions();
    var living = null;
    Samples.forEach(function (s) { if (s.id === 'living') { living = s; } });
    if (living) { setForm(living.input); } else { applyChannelPreset($('channel').value); }
    syncVatUi();
    bind();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
