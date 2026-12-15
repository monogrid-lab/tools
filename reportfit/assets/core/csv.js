/*!
 * ReportFit — CSV 파서 / 작성기 (의존성 없음)
 * 브라우저와 테스트 러너 양쪽에서 쓰는 순수 함수 모음.
 */
(function (root, factory) {
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.RF = root.RF || {};
  root.RF.csv = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function stripBom(text) {
    if (text && text.charCodeAt(0) === 0xfeff) return text.slice(1);
    return text;
  }

  // 앞부분 몇 줄만 보고 구분자를 고른다(따옴표 안의 문자는 세지 않는다).
  function sniffDelimiter(text) {
    var candidates = [',', '\t', ';', '|'];
    var sample = text.slice(0, 4000).split(/\r?\n/).slice(0, 5);
    var best = ',';
    var bestScore = -1;
    for (var c = 0; c < candidates.length; c++) {
      var d = candidates[c];
      var scores = [];
      for (var i = 0; i < sample.length; i++) {
        var line = sample[i];
        if (!line) continue;
        var count = 0;
        var inQuotes = false;
        for (var j = 0; j < line.length; j++) {
          var ch = line[j];
          if (ch === '"') inQuotes = !inQuotes;
          else if (ch === d && !inQuotes) count++;
        }
        scores.push(count);
      }
      if (!scores.length) continue;
      var first = scores[0];
      var consistent = first > 0;
      for (var k = 1; k < scores.length; k++) {
        if (scores[k] !== first) { consistent = false; break; }
      }
      var score = first + (consistent ? 100 : 0);
      if (score > bestScore) { bestScore = score; best = d; }
    }
    return best;
  }

  /**
   * CSV/TSV 텍스트를 표로 바꾼다.
   * @returns {{header: string[], rows: string[][], delimiter: string, ragged: number}}
   */
  function parse(text, options) {
    var opts = options || {};
    var src = stripBom(String(text == null ? '' : text));
    var delimiter = opts.delimiter || sniffDelimiter(src);
    var rows = [];
    var field = '';
    var row = [];
    var inQuotes = false;
    var i = 0;
    var len = src.length;

    while (i < len) {
      var ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"') {
        // 값 중간의 따옴표는 일반 문자로 취급한다(관대한 파싱).
        if (field.length === 0) { inQuotes = true; i++; continue; }
        field += ch; i++; continue;
      }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = []; field = ''; i++; continue;
      }
      field += ch; i++;
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }

    // 완전히 빈 줄은 버린다.
    rows = rows.filter(function (r) {
      for (var k = 0; k < r.length; k++) {
        if (String(r[k]).trim() !== '') return true;
      }
      return false;
    });

    if (!rows.length) return { header: [], rows: [], delimiter: delimiter, ragged: 0 };

    var header = rows[0].map(function (h) { return String(h).trim(); });
    var body = rows.slice(1);
    var ragged = 0;
    for (var r = 0; r < body.length; r++) {
      if (body[r].length !== header.length) {
        ragged++;
        while (body[r].length < header.length) body[r].push('');
        if (body[r].length > header.length) body[r] = body[r].slice(0, header.length);
      }
    }
    return { header: header, rows: body, delimiter: delimiter, ragged: ragged };
  }

  function escapeCell(value, delimiter) {
    var s = value == null ? '' : String(value);
    var d = delimiter || ',';
    var needsQuote = s.indexOf(d) >= 0 || s.indexOf('"') >= 0 || /[\r\n]/.test(s);
    if (!needsQuote) return s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  /** 2차원 배열을 CSV 문자열로. 엑셀 한글 깨짐을 막으려면 bom 옵션을 켠다. */
  function toCSV(rows, options) {
    var opts = options || {};
    var delimiter = opts.delimiter || ',';
    var lines = rows.map(function (row) {
      return row.map(function (cell) { return escapeCell(cell, delimiter); }).join(delimiter);
    });
    var text = lines.join('\r\n');
    return opts.bom ? '\ufeff' + text : text;
  }

  /** 붙여넣기 입력(탭 구분) 지원용 */
  function parsePasted(text) {
    var src = String(text == null ? '' : text);
    if (src.indexOf('\t') >= 0) return parse(src, { delimiter: '\t' });
    return parse(src, { delimiter: sniffDelimiter(src) });
  }

  return {
    parse: parse,
    parsePasted: parsePasted,
    toCSV: toCSV,
    stripBom: stripBom,
    sniffDelimiter: sniffDelimiter
  };
});
