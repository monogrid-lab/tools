/*!
 * MonoGrid Lab — CSV 읽기·쓰기 (일괄 UTM 링크용)
 * 표를 붙여넣거나 CSV 파일을 열어 여러 링크를 한 번에 만듭니다.
 */
var MGCSV = (function () {
  'use strict';

  var COLUMNS = ['url', 'source', 'medium', 'campaign', 'content', 'term'];
  var ALIASES = {
    url: ['url', 'link', 'landing', 'landing_url', 'target', 'target_url', 'address', 'addr', '주소', '링크', '랜딩', '페이지', '대상url'],
    source: ['source', 'utm_source', 'src', '소스', '유입원', '채널'],
    medium: ['medium', 'utm_medium', 'media', '매체', '미디엄'],
    campaign: ['campaign', 'utm_campaign', 'cmp', '캠페인', '캠페인명'],
    content: ['content', 'utm_content', 'creative', 'ad', '콘텐츠', '소재'],
    term: ['term', 'utm_term', 'keyword', 'query', '키워드', '검색어']
  };

  function detectDelimiter(text) {
    var lines = String(text).split(/\r?\n/).filter(function (line) { return line.trim(); });
    if (!lines.length) { return ','; }
    var sample = lines.slice(0, 5).join('\n');
    var counts = { ',': 0, '\t': 0, ';': 0 };
    var quoted = false;
    for (var i = 0; i < sample.length; i++) {
      var ch = sample.charAt(i);
      if (ch === '"') { quoted = !quoted; continue; }
      if (quoted) { continue; }
      if (counts.hasOwnProperty(ch)) { counts[ch]++; }
    }
    var best = ',', bestCount = -1;
    for (var key in counts) {
      if (counts[key] > bestCount) { best = key; bestCount = counts[key]; }
    }
    return best;
  }

  function parse(text, opts) {
    opts = opts || {};
    var src = String(text === null || typeof text === 'undefined' ? '' : text).replace(/^\ufeff/, '');
    var delim = opts.delimiter || detectDelimiter(src);
    var rows = [], row = [], field = '', quoted = false, i, ch;
    for (i = 0; i < src.length; i++) {
      ch = src.charAt(i);
      if (quoted) {
        if (ch === '"') {
          if (src.charAt(i + 1) === '"') { field += '"'; i++; }
          else { quoted = false; }
        } else {
          field += ch;
        }
        continue;
      }
      if (ch === '"') { quoted = true; continue; }
      if (ch === delim) { row.push(field); field = ''; continue; }
      if (ch === '\r') { continue; }
      if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        continue;
      }
      field += ch;
    }
    row.push(field);
    rows.push(row);

    rows = rows.filter(function (cells) {
      return cells.some(function (cell) { return String(cell).trim() !== ''; });
    });
    return { rows: rows, delimiter: delim };
  }

  function escapeCell(value, delim) {
    var s = String(value === null || typeof value === 'undefined' ? '' : value);
    if (s.indexOf('"') >= 0 || s.indexOf('\n') >= 0 || s.indexOf('\r') >= 0 || s.indexOf(delim) >= 0) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function stringify(rows, opts) {
    opts = opts || {};
    var delim = opts.delimiter || ',';
    var body = rows.map(function (cells) {
      return cells.map(function (cell) { return escapeCell(cell, delim); }).join(delim);
    }).join('\r\n');
    return (opts.bom ? '\ufeff' : '') + body + '\r\n';
  }

  function normalizeHeader(cell) {
    return String(cell).toLowerCase().replace(/^\ufeff/, '').replace(/[\s_\-]/g, '').trim();
  }

  function mapHeader(cells) {
    var map = {};
    for (var i = 0; i < cells.length; i++) {
      var name = normalizeHeader(cells[i]);
      for (var c = 0; c < COLUMNS.length; c++) {
        var column = COLUMNS[c];
        if (typeof map[column] !== 'undefined') { continue; }
        for (var a = 0; a < ALIASES[column].length; a++) {
          if (name === normalizeHeader(ALIASES[column][a])) { map[column] = i; }
        }
      }
    }
    return map;
  }

  function looksLikeHeader(cells) {
    var map = mapHeader(cells);
    var hits = 0;
    for (var key in map) { if (map.hasOwnProperty(key)) { hits++; } }
    if (hits < 2) { return false; }
    var filled = cells.filter(function (cell) { return String(cell).trim() !== ''; }).length;
    return hits >= Math.min(2, filled);
  }

  /* 표 → UTM 입력 목록 */
  function toRecords(text) {
    var parsed = parse(text);
    var rows = parsed.rows;
    if (!rows.length) { return { records: [], hasHeader: false, columns: [], delimiter: parsed.delimiter }; }
    var hasHeader = looksLikeHeader(rows[0]);
    var map = hasHeader ? mapHeader(rows[0]) : null;
    var body = hasHeader ? rows.slice(1) : rows;
    var records = [];
    for (var i = 0; i < body.length; i++) {
      var cells = body[i];
      var record = { line: i + (hasHeader ? 2 : 1), url: '', source: '', medium: '', campaign: '', content: '', term: '' };
      if (map) {
        for (var c = 0; c < COLUMNS.length; c++) {
          var idx = map[COLUMNS[c]];
          record[COLUMNS[c]] = typeof idx === 'number' && idx < cells.length ? String(cells[idx]).trim() : '';
        }
      } else {
        record.url = String(cells[0] || '').trim();
        record.source = String(cells[1] || '').trim();
        record.medium = String(cells[2] || '').trim();
        record.campaign = String(cells[3] || '').trim();
        record.content = String(cells[4] || '').trim();
        record.term = String(cells[5] || '').trim();
      }
      if (record.url || record.source || record.campaign) { records.push(record); }
    }
    var columns = hasHeader ? COLUMNS.filter(function (c) { return typeof map[c] === 'number'; }) : COLUMNS.slice();
    return { records: records, hasHeader: hasHeader, columns: columns, delimiter: parsed.delimiter };
  }

  return {
    COLUMNS: COLUMNS,
    ALIASES: ALIASES,
    detectDelimiter: detectDelimiter,
    parse: parse,
    stringify: stringify,
    toRecords: toRecords
  };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = MGCSV; }
