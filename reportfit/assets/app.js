/*!
 * ReportFit — 화면 로직
 * 코어 모듈(RF.csv, RF.schema, ...)만 사용하고, 데이터는 메모리에서만 다룬다.
 */
(function () {
  'use strict';

  // 배포 사고(파일 누락·순서 오류)로 조용히 빈 화면이 되는 것을 막는다.
  if (typeof RF === 'undefined' || !RF.csv || !RF.schema || !RF.aggregate || !RF.report || !RF.insight || !RF.license) {
    var showBroken = function () {
      var box = document.createElement('div');
      box.setAttribute('role', 'alert');
      box.style.cssText = 'max-width:720px;margin:80px auto;padding:24px;border:1px solid #f5c2c0;background:#fff5f5;border-radius:14px;font-family:system-ui,sans-serif;color:#7a271a;line-height:1.6';
      box.textContent = '화면을 불러오지 못했습니다. assets/core/ 폴더의 스크립트가 모두 올라갔는지 확인한 뒤 새로고침해 주세요.';
      document.body.appendChild(box);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showBroken);
    else showBroken();
    return;
  }

  var csv = RF.csv, schema = RF.schema, nz = RF.normalize, ag = RF.aggregate, ins = RF.insight, rep = RF.report, samples = RF.samples, lic = RF.license;

  var FREE_FILE_LIMIT = 5;
  var STORE = {
    plan: 'rf.plan',
    license: 'rf.license',
    client: 'rf.client',
    brand: 'rf.brand',
    presets: 'rf.presets'
  };

  var state = {
    datasets: [],
    openMaps: {},
    filters: { start: null, end: null, channels: null, auto: true },
    plan: 'free',
    license: null,
    current: null
  };
  var seq = 0;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  var toastTimer = null;
  function toast(message, isError) {
    var box = $('toast');
    box.textContent = message;
    box.className = 'toast show' + (isError ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.className = 'toast'; }, 3200);
  }

  function safeGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* 저장 차단 환경 무시 */ }
  }
  function safeRemove(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* 무시 */ }
  }

  /* ---------- 플랜 ---------- */
  function loadPlan() {
    state.plan = safeGet(STORE.plan) === 'pro' ? 'pro' : 'free';
    var saved = safeGet(STORE.license);
    if (saved) {
      try { state.license = JSON.parse(saved); } catch (e) { state.license = null; }
    }
    applyPlanUI();
  }

  function setPlan(plan, license) {
    state.plan = plan === 'pro' ? 'pro' : 'free';
    state.license = license || null;
    safeSet(STORE.plan, state.plan);
    if (license) safeSet(STORE.license, JSON.stringify(license));
    else safeRemove(STORE.license);
    applyPlanUI();
    if (state.datasets.length) renderFiles();
    if (state.current) compute();
  }

  function applyPlanUI() {
    var chip = $('planChip');
    var badge = $('planBadge');
    var isPro = state.plan === 'pro';
    var label = isPro ? (state.license && state.license.plan === 'agency' ? 'Agency' : 'Pro') : 'Free';
    chip.textContent = label;
    chip.className = 'plan-chip' + (isPro ? ' pro' : '');
    chip.title = isPro ? '유료 플랜 사용 중 (클릭하면 Free로 전환)' : '현재 Free 플랜';
    if (badge) {
      badge.textContent = label + ' 플랜';
      badge.className = 'pill' + (isPro ? '' : ' warn');
    }
    var note = $('exportNote');
    if (note) {
      note.textContent = isPro
        ? 'Pro 플랜: CSV 3종 내보내기와 플랜 표시 없는 리포트를 사용할 수 있습니다.'
        : 'Free 플랜은 리포트에 플랜 표시가 들어가고 CSV 내보내기가 잠깁니다.';
    }
  }

  function verifyLicense() {
    var input = $('licenseInput');
    var msg = $('licenseMsg');
    var result = lic.verify(input.value, new Date().toISOString().slice(0, 10));
    msg.textContent = result.reason;
    msg.style.color = result.ok ? '#05603a' : '#93370d';
    if (result.ok) {
      setPlan('pro', { plan: result.plan, expires: result.expires, key: input.value.trim().toUpperCase() });
      toast('Pro 기능이 열렸습니다. 만료일 ' + result.expires);
    }
  }

  /* ---------- 파일 읽기 ---------- */
  function decodeBuffer(buffer) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch (e) {
      try {
        return new TextDecoder('euc-kr').decode(buffer);
      } catch (e2) {
        return new TextDecoder('utf-8').decode(buffer);
      }
    }
  }

  function readFile(file) {
    return new Promise(function (resolve) {
      var reader = new FileReader();
      reader.onload = function () { resolve(decodeBuffer(reader.result)); };
      reader.onerror = function () { resolve(''); };
      reader.readAsArrayBuffer(file);
    });
  }

  function presetKey(header) {
    return header.map(schema.normalizeHeader).join('|');
  }

  function loadPresets() {
    var raw = safeGet(STORE.presets);
    if (!raw) return {};
    try { return JSON.parse(raw) || {}; } catch (e) { return {}; }
  }

  function savePreset(header, fields) {
    var all = loadPresets();
    all[presetKey(header)] = fields;
    try { safeSet(STORE.presets, JSON.stringify(all)); } catch (e) { /* 무시 */ }
  }

  function addDataset(name, text) {
    var parsed = csv.parse(text);
    if (!parsed.header.length || !parsed.rows.length) {
      toast(name + ': 읽을 수 있는 표가 없습니다.', true);
      return false;
    }
    var detected = schema.detectMapping(parsed.header);
    var presets = loadPresets();
    var key = presetKey(parsed.header);
    var mapping = detected.fields;
    if (presets[key]) {
      mapping = presets[key];
    }
    if (!state.datasets.length) {
      state.filters = { start: null, end: null, channels: null, auto: true };
    }
    var ds = {
      id: 'ds' + (++seq),
      name: name,
      parsed: parsed,
      mapping: mapping,
      matchType: detected.matchType,
      channelHint: schema.guessChannelFromName(name),
      showMap: false
    };
    state.datasets.push(ds);
    return true;
  }

  function handleFiles(files) {
    if (!files || !files.length) return;
    var freeRoom = FREE_FILE_LIMIT - state.datasets.length;
    var list = Array.prototype.slice.call(files);
    if (state.plan !== 'pro' && list.length > freeRoom) {
      list = list.slice(0, Math.max(0, freeRoom));
      if (!list.length) {
        toast('Free 플랜은 파일 ' + FREE_FILE_LIMIT + '개까지입니다. Pro에서 제한이 없습니다.', true);
        return;
      }
      toast('Free 플랜은 파일 ' + FREE_FILE_LIMIT + '개까지라 ' + list.length + '개만 읽었습니다.', true);
    }
    Promise.all(list.map(function (f) { return readFile(f).then(function (t) { return { name: f.name, text: t }; }); }))
      .then(function (items) {
        var added = 0;
        items.forEach(function (item) { if (addDataset(item.name, item.text)) added++; });
        if (added) {
          renderFiles();
          syncRangeDefault();
          compute();
          toast(added + '개 파일을 읽었습니다.');
        }
      });
  }

  function loadSamples() {
    var loaded = 0;
    samples.samples.forEach(function (s) {
      var exists = state.datasets.some(function (d) { return d.name === s.name; });
      if (exists) return;
      if (state.plan !== 'pro' && state.datasets.length >= FREE_FILE_LIMIT) return;
      if (addDataset(s.name, samples.asText(s))) loaded++;
    });
    if (!loaded) {
      toast('샘플이 이미 들어 있거나 Free 파일 한도에 걸렸습니다.', true);
      return;
    }
    renderFiles();
    syncRangeDefault();
    compute();
    document.getElementById('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast('샘플 3개 매체를 불러왔습니다.');
  }

  /* ---------- 파일 목록 UI ---------- */
  function renderFiles() {
    var list = $('fileList');
    list.innerHTML = '';
    $('datasetCount').textContent = state.datasets.length + '개 파일';
    $('limitNote').textContent = state.plan === 'pro'
      ? 'Pro 플랜 · 파일 개수 제한 없음'
      : 'Free 플랜은 파일 ' + FREE_FILE_LIMIT + '개까지 · Pro는 개수 제한 없음';

    state.datasets.forEach(function (ds) {
      var item = el('div', 'file-item');

      var main = el('div', 'file-main');
      main.appendChild(el('span', 'file-name', ds.name));
      var meta = el('div', 'file-meta');
      meta.appendChild(el('span', null, ds.parsed.rows.length + '행 · ' + ds.parsed.header.length + '열'));
      meta.appendChild(el('span', 'tag', ds.channelHint || '매체 자동'));
      var hasDate = ds.mapping.date != null;
      var hasCost = ds.mapping.cost != null;
      if (hasDate && hasCost) {
        meta.appendChild(el('span', 'tag ok', '날짜·비용 인식'));
      } else {
        meta.appendChild(el('span', 'tag warn', (hasDate ? '' : '날짜 ') + (hasCost ? '' : '비용 ') + '열 지정 필요'));
      }
      if (ds.parsed.ragged) meta.appendChild(el('span', 'tag warn', '열 수 불일치 ' + ds.parsed.ragged + '행'));
      main.appendChild(meta);

      var actions = el('div', 'file-actions');
      var mapBtn = el('button', 'iconbtn', ds.showMap ? '열 지정 닫기' : '열 직접 지정');
      mapBtn.type = 'button';
      mapBtn.addEventListener('click', function () {
        ds.showMap = !ds.showMap;
        renderFiles();
      });
      actions.appendChild(mapBtn);
      var del = el('button', 'iconbtn', '삭제');
      del.type = 'button';
      del.addEventListener('click', function () {
        state.datasets = state.datasets.filter(function (d) { return d.id !== ds.id; });
        renderFiles();
        syncRangeDefault();
        compute();
      });
      actions.appendChild(del);
      main.appendChild(actions);
      item.appendChild(main);

      if (ds.showMap) item.appendChild(buildMapGrid(ds));

      var issues = [];
      if (!hasDate) issues.push('날짜 열이 지정되지 않았습니다.');
      if (!hasCost) issues.push('비용 열이 지정되지 않았습니다.');
      if (!ds.mapping.revenue) issues.push('매출 열이 없어 ROAS는 계산되지 않습니다.');
      if (issues.length) {
        var box = el('div', 'file-issue');
        var ul = el('ul');
        issues.forEach(function (t) { ul.appendChild(el('li', null, '· ' + t)); });
        box.appendChild(ul);
        item.appendChild(box);
      }

      list.appendChild(item);
    });
  }

  function buildMapGrid(ds) {
    var grid = el('div', 'map-grid');
    schema.FIELDS.forEach(function (field) {
      var wrap = el('div', 'map-field');
      var id = ds.id + '-' + field.key;
      var label = el('label', null, field.label + (field.required ? ' *' : ''));
      label.setAttribute('for', id);
      var select = document.createElement('select');
      select.id = id;
      var none = document.createElement('option');
      none.value = '';
      none.textContent = '— 없음 —';
      select.appendChild(none);
      ds.parsed.header.forEach(function (h, idx) {
        var opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = h || ('열 ' + (idx + 1));
        if (ds.mapping[field.key] === idx) opt.selected = true;
        select.appendChild(opt);
      });
      select.addEventListener('change', function () {
        var v = select.value === '' ? null : parseInt(select.value, 10);
        ds.mapping[field.key] = v;
        savePreset(ds.parsed.header, ds.mapping);
        renderFiles();
        compute();
      });
      wrap.appendChild(label);
      wrap.appendChild(select);
      grid.appendChild(wrap);
    });
    return grid;
  }

  /* ---------- 필터 ---------- */
  function syncRangeDefault() {
    var rows = combinedRows().rows;
    if (!rows.length) return;
    var range = ag.rangeOf(rows);
    if (!state.filters.start || state.filters.auto) {
      // 사용자가 기간을 직접 고르기 전에는 데이터 전체를 따라간다.
      state.filters.start = range.start;
      state.filters.end = range.end;
    } else {
      if (state.filters.start < range.start) state.filters.start = range.start;
      if (state.filters.end > range.end) state.filters.end = range.end;
    }
    $('rangeStart').value = state.filters.start || '';
    $('rangeEnd').value = state.filters.end || '';
  }

  function renderChips(channels) {
    var box = $('channelChips');
    box.innerHTML = '';
    if (!channels.length) {
      box.appendChild(el('span', 'ws-hint', '파일을 올리면 매체 목록이 나옵니다.'));
      return;
    }
    channels.forEach(function (name) {
      var on = !state.filters.channels || state.filters.channels.indexOf(name) >= 0;
      var chip = el('button', 'chip' + (on ? ' on' : ''), name);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
      chip.addEventListener('click', function () {
        var all = channels.slice();
        var current = state.filters.channels ? state.filters.channels.slice() : all;
        var idx = current.indexOf(name);
        if (idx >= 0) current.splice(idx, 1);
        else current.push(name);
        state.filters.channels = current.length === all.length ? null : (current.length ? current : []);
        compute();
      });
      box.appendChild(chip);
    });
  }

  /* ---------- 계산 ---------- */
  function combinedRows() {
    var rows = [];
    var issues = [];
    var dropped = 0;
    state.datasets.forEach(function (ds) {
      var result = nz.normalizeRows({
        name: ds.name,
        header: ds.parsed.header,
        rows: ds.parsed.rows,
        channelHint: ds.channelHint
      }, ds.mapping);
      rows = rows.concat(result.rows);
      issues = issues.concat(result.issues);
      dropped += result.dropped;
    });
    return { rows: rows, issues: issues, dropped: dropped };
  }

  function compute() {
    var empty = $('emptyState');
    var results = $('resultArea');
    var base = combinedRows();

    if (!base.rows.length) {
      empty.hidden = false;
      results.hidden = true;
      state.current = null;
      $('channelChips').innerHTML = '';
      $('rangeLabel').textContent = '파일을 올리면 기간이 자동으로 잡힙니다.';
      $('dataNote').innerHTML = '';
      if (state.datasets.length) {
        $('dataNote').innerHTML = '<span class="warn">읽은 파일에서 계산할 수 있는 행이 없습니다. 열 직접 지정에서 날짜·비용 열을 확인하세요.</span>';
      }
      return;
    }

    var channels = [];
    base.rows.forEach(function (r) {
      if (channels.indexOf(r.channel) < 0) channels.push(r.channel);
    });
    renderChips(channels);

    if (state.filters.channels && state.filters.channels.length === 0) {
      // 모두 해제한 상태는 '전체'로 되돌린다.
      state.filters.channels = null;
      renderChips(channels);
    }

    var agg = ag.aggregate(base.rows, {
      start: state.filters.start,
      end: state.filters.end,
      channels: state.filters.channels
    });

    if (!agg.rowCount) {
      empty.hidden = false;
      results.hidden = true;
      $('dataNote').innerHTML = '<span class="warn">선택한 기간·매체에 해당하는 행이 없습니다. 기간을 넓혀 보세요.</span>';
      return;
    }

    var quality = { issues: base.issues, dropped: base.dropped, duplicates: ag.duplicates(base.rows) };
    var insights = ins.build(agg, quality);
    state.current = { agg: agg, insights: insights, rows: base.rows, quality: quality };

    empty.hidden = true;
    results.hidden = false;
    renderResults(agg, insights, quality);
  }

  function renderResults(agg, insights, quality) {
    // KPI
    var t = agg.totals;
    var m = agg.metrics;
    var prev = agg.prev;
    var kpis = [
      { label: '광고비', value: ag.fmtWon(t.cost), delta: prev ? prev.deltas.cost : null, invert: true },
      { label: '매출', value: ag.fmtWon(t.revenue), delta: prev ? prev.deltas.revenue : null },
      { label: 'ROAS', value: m.roas == null ? '—' : ag.fmtPct(m.roas, 0), delta: roasDelta(agg) },
      { label: '전환', value: ag.fmtInt(t.conversions) + '건', delta: prev ? prev.deltas.conversions : null },
      { label: 'CPA', value: m.cpa == null ? '—' : ag.fmtWon(m.cpa), delta: cpaDelta(agg), invert: true },
      { label: '클릭', value: ag.fmtInt(t.clicks) + '회', delta: prev ? prev.deltas.clicks : null },
      { label: 'CTR', value: m.ctr == null ? '—' : ag.fmtPct(m.ctr, 2), delta: null },
      { label: '노출', value: ag.fmtInt(t.impressions), delta: prev ? prev.deltas.impressions : null }
    ];

    var grid = $('kpiGrid');
    grid.innerHTML = '';
    kpis.forEach(function (k) {
      var card = el('div', 'kpi');
      card.appendChild(el('div', 'kpi-label', k.label));
      card.appendChild(el('div', 'kpi-value', k.value));
      if (k.delta !== null && k.delta !== undefined) {
        var d = ag.fmtDelta(k.delta);
        var cls = d.dir === 'flat' ? 'flat' : (d.dir === 'up' ? (k.invert ? 'down' : 'up') : (k.invert ? 'up' : 'down'));
        var arrow = d.dir === 'up' ? '▲' : d.dir === 'down' ? '▼' : '·';
        var deltaEl = el('span', 'delta ' + cls, arrow + ' ' + d.text);
        var box = el('div', 'kpi-delta');
        box.appendChild(deltaEl);
        box.appendChild(el('span', 'kpi-sub', '직전 기간 대비'));
        card.appendChild(box);
      } else {
        var sub = el('div', 'kpi-delta');
        sub.appendChild(el('span', 'kpi-sub', prev ? '직전 기간 값 없음' : '비교 기간 없음'));
        card.appendChild(sub);
      }
      grid.appendChild(card);
    });

    // 기간 라벨
    $('rangeLabel').textContent = (agg.range.start || '') + ' ~ ' + (agg.range.end || '') + ' · ' + agg.range.days + '일 · ' + agg.rowCount + '행';
    $('prevLabel').textContent = prev
      ? '직전 ' + prev.range.start + ' ~ ' + prev.range.end + ' 대비'
      : '직전 기간 데이터 없음';

    // 매체 표
    var tbody = $('channelTable').querySelector('tbody');
    tbody.innerHTML = '';
    agg.byChannel.forEach(function (c) {
      var tr = document.createElement('tr');
      [
        { text: c.key, cls: 'left' },
        { text: ag.fmtWon(c.totals.cost) },
        { text: ag.fmtInt(c.totals.impressions) },
        { text: ag.fmtInt(c.totals.clicks) },
        { text: c.metrics.ctr == null ? '—' : ag.fmtPct(c.metrics.ctr, 2) },
        { text: c.metrics.cpc == null ? '—' : ag.fmtWon(c.metrics.cpc) },
        { text: ag.fmtInt(c.totals.conversions) },
        { text: c.metrics.cpa == null ? '—' : ag.fmtWon(c.metrics.cpa) },
        { text: ag.fmtWon(c.totals.revenue) },
        { text: c.metrics.roas == null ? '—' : ag.fmtPct(c.metrics.roas, 0), cls: 'strong' },
        { text: ag.fmtPct((c.totals.cost / (t.cost || 1)) * 100, 0) }
      ].forEach(function (cell) {
        var td = document.createElement('td');
        if (cell.cls) td.className = cell.cls;
        td.textContent = cell.text;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    // 차트
    $('chartWrap').innerHTML = rep.chartSVG(agg.byDate, 900, 240);

    // 캠페인
    $('campaignCount').textContent = agg.byCampaign.length + '개 중 상위 10';
    var ctbody = $('campaignTable').querySelector('tbody');
    ctbody.innerHTML = '';
    agg.byCampaign.slice(0, 10).forEach(function (c, idx) {
      var tr = document.createElement('tr');
      [
        { text: String(idx + 1) },
        { text: c.key, cls: 'left' },
        { text: ag.fmtWon(c.totals.cost) },
        { text: ag.fmtInt(c.totals.clicks) },
        { text: ag.fmtInt(c.totals.conversions) },
        { text: c.metrics.cpa == null ? '—' : ag.fmtWon(c.metrics.cpa) },
        { text: ag.fmtWon(c.totals.revenue) },
        { text: c.metrics.roas == null ? '—' : ag.fmtPct(c.metrics.roas, 0), cls: 'strong' }
      ].forEach(function (cell) {
        var td = document.createElement('td');
        if (cell.cls) td.className = cell.cls;
        td.textContent = cell.text;
        tr.appendChild(td);
      });
      ctbody.appendChild(tr);
    });

    // 인사이트
    var list = $('insightList');
    list.innerHTML = '';
    if (!insights.length) {
      var li = el('li', 'tone-note');
      li.appendChild(el('div', 'insight-title', '눈에 띄는 이상 신호가 없습니다'));
      li.appendChild(el('div', 'insight-body', '규칙에 걸린 항목이 없습니다. 기간을 넓히거나 매체를 나눠 보세요.'));
      list.appendChild(li);
    } else {
      insights.forEach(function (item) {
        var li = el('li', 'tone-' + item.tone);
        var title = el('div', 'insight-title');
        var badge = el('span', 'tag' + (item.tone === 'warn' ? ' warn' : item.tone === 'good' ? ' ok' : ''), item.tone === 'warn' ? '확인' : item.tone === 'good' ? '참고' : '메모');
        title.appendChild(badge);
        title.appendChild(el('span', null, item.title));
        li.appendChild(title);
        li.appendChild(el('div', 'insight-body', item.detail));
        list.appendChild(li);
      });
    }

    // 데이터 품질
    var note = $('dataNote');
    note.innerHTML = '';
    var summary = el('div', null, '총 ' + agg.rowCount + '행 · 파일 ' + state.datasets.length + '개 · ' + (state.datasets.length ? state.datasets.map(function (d) { return d.name; }).join(', ') : ''));
    summary.style.wordBreak = 'break-all';
    note.appendChild(summary);
    if (quality.dropped) {
      note.appendChild(el('div', 'warn', '읽지 못해 제외한 행 ' + quality.dropped + '건이 있습니다.'));
    }
    if (quality.duplicates.count) {
      note.appendChild(el('div', 'warn', '같은 날짜·매체·캠페인 행이 ' + quality.duplicates.count + '건 겹칩니다(합계가 두 번 더해질 수 있음).'));
    }
    (quality.issues || []).slice(0, 5).forEach(function (issue) {
      note.appendChild(el('div', issue.level === 'error' ? 'warn' : null, '· ' + issue.message));
    });
  }

  function roasDelta(agg) {
    if (!agg.prev || agg.prev.metrics.roas == null || agg.metrics.roas == null || agg.prev.metrics.roas === 0) return null;
    return ((agg.metrics.roas - agg.prev.metrics.roas) / agg.prev.metrics.roas) * 100;
  }
  function cpaDelta(agg) {
    if (!agg.prev || agg.prev.metrics.cpa == null || agg.metrics.cpa == null || agg.prev.metrics.cpa === 0) return null;
    return ((agg.metrics.cpa - agg.prev.metrics.cpa) / agg.prev.metrics.cpa) * 100;
  }

  /* ---------- 내보내기 ---------- */
  function reportOptions() {
    return {
      client: ($('clientName').value || '').trim() || '광고주 미지정',
      brand: ($('brandName').value || '').trim() || 'ReportFit',
      note: ($('reportNote').value || '').trim(),
      plan: state.plan,
      generatedAt: new Date().toISOString().slice(0, 10)
    };
  }

  function openReport() {
    if (!state.current) { toast('먼저 파일을 올려 주세요.', true); return; }
    var html = rep.buildReportHTML(state.current.agg, state.current.insights, reportOptions());
    var win = window.open('', '_blank');
    if (!win) { toast('팝업이 차단되었습니다. 브라우저 주소창 옆에서 팝업을 허용해 주세요.', true); return; }
    win.document.open();
    win.document.write(html);
    win.document.close();
    toast('리포트를 새 창에서 열었습니다. 인쇄로 PDF 저장이 됩니다.');
  }

  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function guardPro(feature) {
    if (state.plan === 'pro') return true;
    toast(feature + '은 Pro 기능입니다. 요금제에서 라이선스 키로 열 수 있습니다.', true);
    var pricing = document.getElementById('pricing');
    if (pricing) pricing.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return false;
  }

  function exportCSV(kind) {
    if (!state.current) { toast('먼저 파일을 올려 주세요.', true); return; }
    if (!guardPro('CSV 내보내기')) return;
    var agg = state.current.agg;
    var opts = reportOptions();
    var prefix = (opts.client === '광고주 미지정' ? 'report' : opts.client) + '_' + (agg.range.start || '') + '_' + (agg.range.end || '');
    var rows, filename, label;
    if (kind === 'summary') { rows = rep.summaryRows(agg, opts); filename = prefix + '_요약.csv'; label = '요약'; }
    else if (kind === 'daily') { rows = rep.dailyRows(agg); filename = prefix + '_일자별.csv'; label = '일자별'; }
    else { rows = rep.campaignRows(agg); filename = prefix + '_캠페인.csv'; label = '캠페인'; }
    download(filename, csv.toCSV(rows, { bom: true }));
    toast(label + ' CSV를 내려받았습니다.');
  }

  function summaryText() {
    var agg = state.current.agg;
    var m = agg.metrics;
    var t = agg.totals;
    var lines = [];
    lines.push('[' + reportOptions().client + '] 광고 성과 요약');
    lines.push('기간: ' + (agg.range.start || '') + ' ~ ' + (agg.range.end || '') + ' (' + agg.range.days + '일)');
    lines.push('광고비 ' + ag.fmtWon(t.cost) + ' / 매출 ' + ag.fmtWon(t.revenue) + ' / ROAS '
      + (m.roas == null ? '—' : ag.fmtPct(m.roas, 0)) + ' / CPA ' + (m.cpa == null ? '—' : ag.fmtWon(m.cpa)));
    lines.push('');
    lines.push('매체별:');
    agg.byChannel.forEach(function (c) {
      lines.push('- ' + c.key + ': 비용 ' + ag.fmtWon(c.totals.cost) + ', ROAS '
        + (c.metrics.roas == null ? '—' : ag.fmtPct(c.metrics.roas, 0)) + ', CPA '
        + (c.metrics.cpa == null ? '—' : ag.fmtWon(c.metrics.cpa)));
    });
    if (state.current.insights.length) {
      lines.push('');
      lines.push('체크포인트:');
      state.current.insights.slice(0, 3).forEach(function (i) { lines.push('- ' + i.title); });
    }
    return lines.join('\n');
  }

  function copySummary() {
    if (!state.current) { toast('먼저 파일을 올려 주세요.', true); return; }
    var text = summaryText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('요약을 복사했습니다.'); }, function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); toast('요약을 복사했습니다.'); }
    catch (e) { toast('복사가 차단되었습니다. 리포트를 직접 선택해 주세요.', true); }
    document.body.removeChild(area);
  }

  /* ---------- 이벤트 ---------- */
  function bind() {
    var drop = $('dropzone');
    var input = $('fileInput');

    $('btnPickFiles').addEventListener('click', function (e) { e.stopPropagation(); input.click(); });
    drop.addEventListener('click', function (e) {
      if (e.target === input) return; // 파일 선택 클릭이 다시 열리지 않게
      input.click();
    });
    drop.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    input.addEventListener('change', function () {
      handleFiles(input.files);
      input.value = '';
    });
    ['dragenter', 'dragover'].forEach(function (type) {
      drop.addEventListener(type, function (e) { e.preventDefault(); drop.classList.add('dragover'); });
    });
    ['dragleave', 'drop'].forEach(function (type) {
      drop.addEventListener(type, function (e) { e.preventDefault(); drop.classList.remove('dragover'); });
    });
    drop.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
    });

    $('btnSample').addEventListener('click', loadSamples);
    $('ctaSample').addEventListener('click', loadSamples);
    $('ctaSample2').addEventListener('click', loadSamples);

    $('btnPasteToggle').addEventListener('click', function () {
      var box = $('pasteBox');
      var open = box.hidden;
      box.hidden = !open;
      this.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) $('pasteInput').focus();
    });
    $('btnPasteRun').addEventListener('click', function () {
      var text = $('pasteInput').value;
      if (!text.trim()) { toast('붙여넣은 내용이 없습니다.', true); return; }
      if (state.plan !== 'pro' && state.datasets.length >= FREE_FILE_LIMIT) {
        toast('Free 플랜은 파일 ' + FREE_FILE_LIMIT + '개까지입니다.', true);
        return;
      }
      if (addDataset('붙여넣은 표 ' + (state.datasets.length + 1), text)) {
        renderFiles();
        syncRangeDefault();
        compute();
        $('pasteInput').value = '';
        toast('붙여넣은 표를 읽었습니다.');
      }
    });

    $('rangeStart').addEventListener('change', function () {
      state.filters.start = this.value || null;
      state.filters.auto = false;
      compute();
    });
    $('rangeEnd').addEventListener('change', function () {
      state.filters.end = this.value || null;
      state.filters.auto = false;
      compute();
    });
    $('btnResetFilter').addEventListener('click', function () {
      state.filters = { start: null, end: null, channels: null, auto: true };
      $('rangeStart').value = '';
      $('rangeEnd').value = '';
      syncRangeDefault();
      compute();
    });

    $('btnReportWindow').addEventListener('click', openReport);
    $('btnCsvSummary').addEventListener('click', function () { exportCSV('summary'); });
    $('btnCsvDaily').addEventListener('click', function () { exportCSV('daily'); });
    $('btnCsvCampaign').addEventListener('click', function () { exportCSV('campaign'); });
    $('btnCopySummary').addEventListener('click', copySummary);

    $('btnLicense').addEventListener('click', verifyLicense);
    $('licenseInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') verifyLicense(); });

    var startPro = function () {
      if (state.plan === 'pro') { toast('이미 Pro 플랜이 열려 있습니다.'); return; }
      setPlan('pro', { plan: 'pro', expires: '데모', key: 'DEMO' });
      toast('결제 연동 전이라 Pro를 임시로 열었습니다. 실제 판매 시 라이선스 키가 필요합니다.');
    };
    $('btnBuy').addEventListener('click', startPro);
    $('btnBuyAgency').addEventListener('click', startPro);
    $('planChip').addEventListener('click', function () {
      if (state.plan === 'pro') {
        setPlan('free', null);
        toast('Free 플랜으로 되돌렸습니다.');
      } else {
        toast('현재 Free 플랜입니다. 요금제에서 Pro를 열 수 있습니다.');
      }
    });

    ['clientName', 'brandName', 'reportNote'].forEach(function (id) {
      var node = $(id);
      var key = id === 'clientName' ? STORE.client : id === 'brandName' ? STORE.brand : null;
      if (key) {
        var saved = safeGet(key);
        if (saved) node.value = saved;
        node.addEventListener('input', function () { safeSet(key, node.value); });
      }
    });
  }

  function init() {
    loadPlan();
    bind();
    renderFiles();
    compute();
  }

  // 화면 없이 배선을 점검할 수 있도록 최소한의 핸들을 노출한다(고객 데이터는 담지 않음).
  window.__reportfit = {
    state: state,
    loadSamples: loadSamples,
    addDataset: addDataset,
    renderFiles: renderFiles,
    compute: compute,
    syncRangeDefault: syncRangeDefault,
    setPlan: setPlan
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
