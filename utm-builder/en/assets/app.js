/*!
 * MonoGrid Lab — UTM 빌더 화면 제어
 * 모든 계산은 이 브라우저 안에서 끝납니다 (fetch·XHR·외부 요청 없음).
 */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

  var el = {
    urlInput: $('urlInput'),
    urlStatus: $('urlStatus'),
    fSource: $('fSource'),
    fMedium: $('fMedium'),
    fCampaign: $('fCampaign'),
    fContent: $('fContent'),
    fTerm: $('fTerm'),
    optLower: $('optLower'),
    optSlug: $('optSlug'),
    optEncode: $('optEncode'),
    optReplace: $('optReplace'),
    campaignHint: $('campaignHint'),
    nameDate: $('nameDate'),
    namePattern: $('namePattern'),
    nameObjective: $('nameObjective'),
    nameDetail: $('nameDetail'),
    nameApply: $('nameApply'),
    nameResult: $('nameResult'),
    nameIssues: $('nameIssues'),
    linkOut: $('linkOut'),
    copyBtn: $('copyBtn'),
    copyCleanBtn: $('copyCleanBtn'),
    lengthMeta: $('lengthMeta'),
    copyNote: $('copyNote'),
    resultStatus: $('resultStatus'),
    statusText: $('statusText'),
    paramBody: $('paramBody'),
    qrSvg: $('qrSvg'),
    qrMeta: $('qrMeta'),
    qrEcc: $('qrEcc'),
    qrScale: $('qrScale'),
    qrSvgBtn: $('qrSvgBtn'),
    qrPngBtn: $('qrPngBtn'),
    qrError: $('qrError'),
    qrBigSvg: $('qrBigSvg'),
    qrBigMeta: $('qrBigMeta'),
    qrBigSvgBtn: $('qrBigSvgBtn'),
    qrBigPngBtn: $('qrBigPngBtn'),
    presetButtons: $('presetButtons'),
    presetNote: $('presetNote'),
    sampleBtn: $('sampleBtn'),
    resetBtn: $('resetBtn'),
    bulkInput: $('bulkInput'),
    bulkBtn: $('bulkBtn'),
    bulkFile: $('bulkFile'),
    bulkSampleBtn: $('bulkSampleBtn'),
    bulkAddCurrent: $('bulkAddCurrent'),
    bulkDownload: $('bulkDownload'),
    bulkClear: $('bulkClear'),
    bulkSummary: $('bulkSummary'),
    bulkWrap: $('bulkWrap'),
    bulkBody: $('bulkBody'),
    bulkEmpty: $('bulkEmpty'),
    bulkScrollHint: $('bulkScrollHint')
  };

  var state = { link: '', clean: '', qr: null, bulk: [] };

  function options() {
    return {
      lowercase: el.optLower.checked,
      slug: el.optSlug.checked,
      encodeNonAscii: el.optEncode.checked,
      replaceExisting: el.optReplace.checked
    };
  }

  function inputs() {
    return {
      url: el.urlInput.value,
      source: el.fSource.value,
      medium: el.fMedium.value,
      campaign: el.fCampaign.value,
      content: el.fContent.value,
      term: el.fTerm.value
    };
  }

  function clear(node) {
    while (node && node.firstChild) { node.removeChild(node.firstChild); }
  }

  function badge(text, tone) {
    var span = document.createElement('span');
    span.className = 'badge badge-' + (tone || 'info');
    span.textContent = text;
    return span;
  }

  function setLinkStatus(tone, message) {
    el.resultStatus.setAttribute('data-tone', tone || '');
    clear(el.statusText);
    el.statusText.textContent = message;
  }

  function setUrlStatus(tone, message) {
    el.urlStatus.textContent = message;
    el.urlStatus.style.color = tone === 'error' ? '#8f1f1f' : '';
    el.urlInput.setAttribute('aria-invalid', tone === 'error' ? 'true' : 'false');
  }

  /* ── 링크 결과 ───────────────────────────────────────── */
  function renderParams(result) {
    clear(el.paramBody);
    var keys = MGUTM.UTM_KEYS;
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var value = '';
      for (var j = 0; j < result.params.length; j++) {
        if (result.params[j].key === key) { value = result.params[j].value; }
      }
      var tr = document.createElement('tr');
      var th = document.createElement('td');
      th.className = 'pname';
      th.textContent = key;
      var td = document.createElement('td');
      td.className = 'pvalue' + (value ? '' : ' empty');
      td.textContent = value || '—';
      tr.appendChild(th);
      tr.appendChild(td);
      el.paramBody.appendChild(tr);
    }
  }

  function renderWarnings(result) {
    var messages = [];
    var i;
    for (i = 0; i < result.errors.length; i++) { messages.push(result.errors[i].message); }
    for (i = 0; i < result.warnings.length; i++) { messages.push(result.warnings[i].message); }
    if (!messages.length) { return; }
    clear(el.statusText);
    var head = document.createElement('span');
    if (result.errors.length) {
      el.resultStatus.setAttribute('data-tone', 'error');
      head.textContent = 'Some things need fixing.';
    } else {
      el.resultStatus.setAttribute('data-tone', 'warn');
      head.textContent = messages.length + ' item(s) to check.';
    }
    el.statusText.appendChild(head);
    var ul = document.createElement('ul');
    for (i = 0; i < messages.length; i++) {
      var li = document.createElement('li');
      li.textContent = messages[i];
      ul.appendChild(li);
    }
    el.statusText.appendChild(ul);
  }

  function update() {
    var result = MGUTM.build(inputs(), options());

    el.linkOut.value = result.ok ? result.link : '';
    el.lengthMeta.textContent = result.ok ? result.link.length.toLocaleString('en-US') + ' chars' : '0 chars';
    state.link = result.ok ? result.link : '';
    state.clean = result.ok ? result.base : '';

    renderParams(result);

    if (!result.ok) {
      setLinkStatus('error', 'Check the URL.');
      renderWarnings(result);
      setUrlStatus('error', result.errors[0].message);
      state.link = '';
    } else if (result.noParams) {
      setLinkStatus('warn', 'UTM values are empty. Pick a channel preset or fill in source and medium.');
      setUrlStatus('ok', 'URL format is valid. Fill in UTM values to finish the link.');
      renderWarnings(result);
    } else if (result.warnings.length) {
      renderWarnings(result);
      setUrlStatus('ok', 'URL format is valid.');
    } else {
      setLinkStatus('ok', 'Campaign link is ready. Copy it and use it.');
      setUrlStatus('ok', 'URL format is valid.');
    }

    updateNamingHint();
    renderQr();
  }

  /* ── URL 붙여넣기 → 기존 UTM 값 채우기 ──────────────── */
  function syncUtmFromUrl() {
    var found = MGUTM.utmFromQuery(el.urlInput.value);
    var map = [
      ['utm_source', el.fSource],
      ['utm_medium', el.fMedium],
      ['utm_campaign', el.fCampaign],
      ['utm_content', el.fContent],
      ['utm_term', el.fTerm]
    ];
    var filled = 0;
    for (var i = 0; i < map.length; i++) {
      var value = found[map[i][0]];
      if (value && !map[i][1].value.trim()) {
        map[i][1].value = value;
        filled++;
      }
    }
    return filled;
  }

  function onUrlInput() {
    var filled = syncUtmFromUrl();
    if (filled) {
      el.copyNote.textContent = 'Filled ' + filled + ' UTM value(s) from the pasted link into the fields.';
    }
    syncPresetMatch();
    previewName();
    update();
  }

  /* ── 캠페인 이름 ─────────────────────────────────────── */
  function updateNamingHint() {
    var value = el.fCampaign.value;
    var issues = MGUTM.checkNaming(value);
    clear(el.nameIssues);
    var serious = 0;
    for (var i = 0; i < issues.length; i++) {
      if (issues[i].code === 'empty') { continue; }
      if (issues[i].level === 'warn') { serious++; }
      var li = document.createElement('li');
      li.textContent = (issues[i].level === 'warn' ? '⚠ ' : '· ') + issues[i].message;
      li.style.color = issues[i].level === 'warn' ? '#8f1f1f' : '#5b6270';
      el.nameIssues.appendChild(li);
    }
    if (value.trim()) {
      el.campaignHint.textContent = serious
        ? 'The campaign name has ' + serious + ' issue(s) to fix. See the check results below.'
        : 'The campaign name follows the rules.';
    }
  }

  function previewName() {
    var name = MGUTM.campaignName({
      pattern: el.namePattern.value,
      date: el.nameDate.value,
      source: MGUTM.normalizeValue(el.fSource.value, options()) || 'channel',
      medium: MGUTM.normalizeValue(el.fMedium.value, options()),
      objective: el.nameObjective.value,
      detail: el.nameDetail.value
    });
    el.nameResult.textContent = 'e.g. ' + (name || 'channel_conv');
    return name;
  }

  function applyName() {
    var name = previewName();
    if (name) {
      el.fCampaign.value = name;
      update();
    }
  }

  /* ── QR ──────────────────────────────────────────────── */
  function qrFilename(ext) {
    var base = MGUTM.normalizeValue(el.fCampaign.value, { lowercase: true, slug: true }) || 'utm-link';
    base = base.replace(/[^a-z0-9_\-]/g, '').slice(0, 40) || 'utm-link';
    return base + '-qr.' + ext;
  }

  function renderQr() {
    var text = state.link;
    el.qrError.hidden = true;
    if (!text) {
      clear(el.qrSvg);
      clear(el.qrBigSvg);
      el.qrMeta.textContent = 'The QR code is drawn when the link is ready.';
      el.qrBigMeta.textContent = 'The large QR code is drawn when the link is ready.';
      state.qr = null;
      return;
    }
    var qr;
    try {
      qr = MGQR.encode(text, { ecc: el.qrEcc.value });
    } catch (err) {
      qr = { ok: false, error: 'encode_failed' };
    }
    if (!qr.ok) {
      state.qr = null;
      clear(el.qrSvg);
      clear(el.qrBigSvg);
      el.qrMeta.textContent = 'Could not draw the QR code.';
      el.qrBigMeta.textContent = '';
      if (qr.error === 'too_long') {
        el.qrError.hidden = false;
        el.qrError.textContent = 'The link is too long for a QR code (' + qr.bytes + ' bytes / max ' +
          qr.maxBytes + ' bytes, error correction ' + qr.level + '). Shorten the URL or lower error correction to L.';
      }
      return;
    }
    state.qr = qr;
    clear(el.qrSvg);
    clear(el.qrBigSvg);
    var small = document.createElement('div');
    small.innerHTML = MGQR.svg(qr, { scale: 4, border: 4, label: 'Campaign link QR' });
    while (small.firstChild) { el.qrSvg.appendChild(small.firstChild); }
    var big = document.createElement('div');
    big.innerHTML = MGQR.svg(qr, { scale: 8, border: 4, label: 'Print campaign link QR' });
    while (big.firstChild) { el.qrBigSvg.appendChild(big.firstChild); }

    var meta = 'Version ' + qr.version + ' · ' + qr.size + '×' + qr.size + ' modules · error correction ' + qr.level;
    if (qr.version >= 20) {
      meta += ' · modules are dense; a shorter URL is recommended.';
    }
    el.qrMeta.textContent = meta;
    el.qrBigMeta.textContent = meta + ' · print at least 2 cm wide';
  }

  function download(blob, name) {
    if (window.navigator && window.navigator.msSaveOrOpenBlob) {
      window.navigator.msSaveOrOpenBlob(blob, name);
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function downloadSvg() {
    if (!state.qr) { return; }
    var scale = Number(el.qrScale.value) || 8;
    var svg = MGQR.svg(state.qr, { scale: scale, border: 4, label: 'Campaign link QR' });
    download(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), qrFilename('svg'));
  }

  function downloadPng() {
    if (!state.qr) { return; }
    var qr = state.qr;
    var scale = Number(el.qrScale.value) || 8;
    var border = 4;
    var total = (qr.size + border * 2) * scale;
    var canvas = document.createElement('canvas');
    canvas.width = total;
    canvas.height = total;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, total, total);
    ctx.fillStyle = '#101821';
    for (var y = 0; y < qr.size; y++) {
      for (var x = 0; x < qr.size; x++) {
        if (qr.modules[y][x]) {
          ctx.fillRect((x + border) * scale, (y + border) * scale, scale, scale);
        }
      }
    }
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) {
        if (blob) { download(blob, qrFilename('png')); }
      }, 'image/png');
    }
  }

  /* ── 복사 ────────────────────────────────────────────── */
  function copyText(text, note) {
    if (!text) { return; }
    function done() {
      el.copyNote.textContent = note;
      setTimeout(function () { el.copyNote.textContent = '\u00a0'; }, 2600);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'readonly');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); done(); } catch (err) { el.copyNote.textContent = 'Clipboard access is blocked. Long-press the link to copy it manually.'; }
    document.body.removeChild(area);
  }

  /* ── 프리셋·샘플 ─────────────────────────────────────── */
  function renderPresets() {
    clear(el.presetButtons);
    var list = MGPRESETS.list;
    for (var i = 0; i < list.length; i++) {
      (function (preset) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-soft btn-sm';
        btn.textContent = preset.short;
        btn.setAttribute('data-preset', preset.id);
        btn.setAttribute('aria-pressed', 'false');
        btn.setAttribute('title', preset.name);
        btn.addEventListener('click', function () { applyPreset(preset); });
        el.presetButtons.appendChild(btn);
      })(list[i]);
    }
  }

  function applyPreset(preset) {
    el.fSource.value = preset.source;
    el.fMedium.value = preset.medium;
    syncPresetMatch();
    previewName();
    update();
  }

  /* 프리셋 강조·안내를 현재 소스·매체 값에 맞춘다.
     (샘플 채우기·입력 지우기·직접 입력·UTM 붙여넣기 뒤에도 어긋나지 않게) */
  function syncPresetMatch() {
    var src = (el.fSource.value || '').replace(/^\s+|\s+$/g, '').toLowerCase();
    var med = (el.fMedium.value || '').replace(/^\s+|\s+$/g, '').toLowerCase();
    var list = MGPRESETS.list;
    var matched = null;
    var i;
    if (src && med) {
      for (i = 0; i < list.length; i++) {
        if (list[i].source.toLowerCase() === src && list[i].medium.toLowerCase() === med) { matched = list[i]; break; }
      }
    }
    var buttons = el.presetButtons.querySelectorAll('button');
    for (i = 0; i < buttons.length; i++) {
      var on = !!(matched && buttons[i].getAttribute('data-preset') === matched.id);
      buttons[i].classList.toggle('btn-primary', on);
      buttons[i].classList.toggle('btn-soft', !on);
      buttons[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (matched) {
      el.presetNote.textContent = matched.name + ' — ' + matched.note;
      el.presetNote.hidden = false;
    } else {
      el.presetNote.textContent = '';
      el.presetNote.hidden = true;
    }
  }

  function fillSample() {
    var sample = MGSAMPLES.single;
    el.urlInput.value = sample.url;
    el.fSource.value = sample.source;
    el.fMedium.value = sample.medium;
    el.fCampaign.value = sample.campaign;
    el.fContent.value = sample.content;
    el.fTerm.value = sample.term;
    syncPresetMatch();
    previewName();
    update();
  }

  function resetAll() {
    el.urlInput.value = '';
    el.fSource.value = '';
    el.fMedium.value = '';
    el.fCampaign.value = '';
    el.fContent.value = '';
    el.fTerm.value = '';
    syncPresetMatch();
    previewName();
    update();
    el.urlInput.focus();
  }

  /* ── 일괄 ────────────────────────────────────────────── */
  function runBulk() {
    var parsed = MGCSV.toRecords(el.bulkInput.value);
    var results = [];
    var okCount = 0, warnCount = 0, total = 0;
    for (var i = 0; i < parsed.records.length; i++) {
      var record = parsed.records[i];
      var built = MGUTM.build(record, options());
      var messages = [];
      var j;
      for (j = 0; j < built.errors.length; j++) { messages.push(built.errors[j].message); }
      var warnings = [];
      for (j = 0; j < built.warnings.length; j++) { warnings.push(built.warnings[j].message); }
      var ok = built.ok && !built.noParams && !built.errors.length;
      if (ok) { okCount++; }
      if (ok && warnings.length) { warnCount++; }
      total++;
      results.push({
        line: record.line,
        campaign: record.campaign,
        source: record.source,
        medium: record.medium,
        content: record.content,
        term: record.term,
        url: record.url,
        link: built.link,
        ok: ok,
        messages: messages.concat(warnings)
      });
    }
    state.bulk = results;
    renderBulk(okCount, total, warnCount);
  }

  function renderBulk(okCount, total, warnCount) {
    clear(el.bulkBody);
    var hasRows = state.bulk.length > 0;
    el.bulkWrap.hidden = !hasRows;
    el.bulkEmpty.hidden = hasRows;
    el.bulkScrollHint.hidden = !hasRows;
    el.bulkDownload.disabled = okCount === 0;

    if (!hasRows) {
      el.bulkSummary.textContent = 'Paste a table and press “Build link”. Rows with format errors are marked in the table.';
      return;
    }
    el.bulkSummary.textContent = okCount + ' links built · ' + warnCount + ' to check · ' +
      (total - okCount) + ' errors (' + total + ' input rows)';

    for (var i = 0; i < state.bulk.length; i++) {
      var row = state.bulk[i];
      var tr = document.createElement('tr');
      if (!row.ok) { tr.className = 'bulk-row-error'; }

      var tdNum = document.createElement('td');
      tdNum.className = 'num';
      tdNum.textContent = String(i + 1);
      tr.appendChild(tdNum);

      var tdCampaign = document.createElement('td');
      tdCampaign.textContent = row.campaign || '—';
      tr.appendChild(tdCampaign);

      var tdLink = document.createElement('td');
      tdLink.className = 'bulk-link';
      var span = document.createElement('span');
      span.textContent = row.ok ? row.link : (row.link || row.url || '(no URL)');
      tdLink.appendChild(span);
      if (row.messages.length) {
        var reason = document.createElement('span');
        reason.textContent = row.messages[0];
        reason.style.color = row.ok ? '#8a6100' : '#8f1f1f';
        reason.style.fontFamily = 'inherit';
        reason.style.marginTop = '3px';
        tdLink.appendChild(reason);
      }
      tr.appendChild(tdLink);

      var tdStatus = document.createElement('td');
      if (!row.ok) {
        tdStatus.appendChild(badge('Error', 'bad'));
      } else if (row.messages.length) {
        tdStatus.appendChild(badge('Check', 'warn'));
      } else {
        tdStatus.appendChild(badge('Ready', 'ok'));
      }
      tr.appendChild(tdStatus);

      el.bulkBody.appendChild(tr);
    }
  }

  function bulkCsv() {
    var rows = [['#', 'status', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'finished link', 'notes']];
    for (var i = 0; i < state.bulk.length; i++) {
      var row = state.bulk[i];
      rows.push([
        String(i + 1),
        row.ok ? (row.messages.length ? 'check' : 'ready') : 'error',
        row.source,
        row.medium,
        row.campaign,
        row.content,
        row.term,
        row.ok ? row.link : '',
        row.messages.join(' / ')
      ]);
    }
    download(new Blob([MGCSV.stringify(rows, { bom: true })], { type: 'text/csv;charset=utf-8' }), 'utm-links.csv');
  }

  function addCurrentToBulk() {
    var current = inputs();
    var line = [current.url, current.source, current.medium, current.campaign, current.content, current.term].join(',');
    el.bulkInput.value = el.bulkInput.value.trim() ? el.bulkInput.value.trim() + '\n' + line : line;
    runBulk();
  }

  function readFile(file) {
    if (!file) { return; }
    var reader = new FileReader();
    reader.onload = function () {
      el.bulkInput.value = String(reader.result || '');
      runBulk();
    };
    reader.readAsText(file, 'utf-8');
  }

  /* ── 초기화 ──────────────────────────────────────────── */
  function todayString() {
    var now = new Date();
    var mm = now.getMonth() + 1;
    var dd = now.getDate();
    return now.getFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
  }

  function bind() {
    var fields = [el.fSource, el.fMedium, el.fCampaign, el.fContent, el.fTerm];
    for (var i = 0; i < fields.length; i++) {
      fields[i].addEventListener('input', function () { previewName(); update(); });
      fields[i].addEventListener('change', function () { previewName(); update(); });
    }
    el.urlInput.addEventListener('input', onUrlInput);
    el.urlInput.addEventListener('change', onUrlInput);
    el.fSource.addEventListener('input', syncPresetMatch);
    el.fSource.addEventListener('change', syncPresetMatch);
    el.fMedium.addEventListener('input', syncPresetMatch);
    el.fMedium.addEventListener('change', syncPresetMatch);
    var toggles = [el.optLower, el.optSlug, el.optEncode, el.optReplace];
    for (var j = 0; j < toggles.length; j++) {
      toggles[j].addEventListener('change', update);
    }
    el.nameApply.addEventListener('click', applyName);
    el.namePattern.addEventListener('change', previewName);
    el.nameObjective.addEventListener('change', previewName);
    el.nameDate.addEventListener('change', previewName);
    el.nameDetail.addEventListener('input', previewName);
    el.qrEcc.addEventListener('change', renderQr);
    el.qrSvgBtn.addEventListener('click', downloadSvg);
    el.qrPngBtn.addEventListener('click', downloadPng);
    el.qrBigSvgBtn.addEventListener('click', downloadSvg);
    el.qrBigPngBtn.addEventListener('click', downloadPng);
    el.copyBtn.addEventListener('click', function () { copyText(el.linkOut.value, 'Link copied.'); });
    el.copyCleanBtn.addEventListener('click', function () {
      var built = MGUTM.build({ url: el.urlInput.value }, { replaceExisting: true });
      copyText(built.ok ? built.link : '', 'Copied the URL without UTM.');
    });
    el.sampleBtn.addEventListener('click', fillSample);
    el.resetBtn.addEventListener('click', resetAll);
    el.bulkBtn.addEventListener('click', runBulk);
    el.bulkSampleBtn.addEventListener('click', function () {
      el.bulkInput.value = MGSAMPLES.bulk;
      runBulk();
    });
    el.bulkAddCurrent.addEventListener('click', addCurrentToBulk);
    el.bulkDownload.addEventListener('click', bulkCsv);
    el.bulkClear.addEventListener('click', function () {
      el.bulkInput.value = '';
      state.bulk = [];
      renderBulk(0, 0, 0);
    });
    el.bulkFile.addEventListener('change', function () {
      readFile(el.bulkFile.files && el.bulkFile.files[0]);
      el.bulkFile.value = '';
    });
  }

  function init() {
    el.nameDate.value = todayString();
    renderPresets();
    bind();
    fillSample();
    el.copyNote.textContent = '\u00a0';
    previewName();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
