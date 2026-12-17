/*!
 * MonoGrid Lab — QR 코드 생성기 (순수 자바스크립트, 외부 API·CDN·폰트 없음)
 * ------------------------------------------------------------------
 * 바이트 모드(UTF-8) 전용. 버전 1~40, 오류정정 L/M/Q/H, 마스크 8종 자동 선택.
 * 표준(ISO/IEC 18004) 구조를 그대로 구현했고, 외부 통신 코드는 한 줄도 없습니다.
 *
 * 사용:
 *   var qr = MGQR.encode('https://example.com/?utm_source=naver', { ecc: 'M' });
 *   qr.ok        // true / false (너무 길면 false + error='too_long')
 *   qr.version   // 1~40
 *   qr.size      // 모듈 수 (가로·세로)
 *   qr.modules   // [y][x] true = 진한 모듈
 *   MGQR.svg(qr, { scale: 8, border: 4, label: '…' })  // SVG 문자열
 *   MGQR.capacity('M').maxChars                      // 최대 바이트 수
 */
var MGQR = (function () {
  'use strict';

  /* RS 블록 표: 버전 1~40 × [L,M,Q,H], 각 항목은 [개수,전체부호어,데이터부호어] 반복 */
  var RS_TABLE = [
  /* v1  */ [[1,26,19], [1,26,16], [1,26,13], [1,26,9]],
  /* v2  */ [[1,44,34], [1,44,28], [1,44,22], [1,44,16]],
  /* v3  */ [[1,70,55], [1,70,44], [2,35,17], [2,35,13]],
  /* v4  */ [[1,100,80], [2,50,32], [2,50,24], [4,25,9]],
  /* v5  */ [[1,134,108], [2,67,43], [2,33,15,2,34,16], [2,33,11,2,34,12]],
  /* v6  */ [[2,86,68], [4,43,27], [4,43,19], [4,43,15]],
  /* v7  */ [[2,98,78], [4,49,31], [2,32,14,4,33,15], [4,39,13,1,40,14]],
  /* v8  */ [[2,121,97], [2,60,38,2,61,39], [4,40,18,2,41,19], [4,40,14,2,41,15]],
  /* v9  */ [[2,146,116], [3,58,36,2,59,37], [4,36,16,4,37,17], [4,36,12,4,37,13]],
  /* v10 */ [[2,86,68,2,87,69], [4,69,43,1,70,44], [6,43,19,2,44,20], [6,43,15,2,44,16]],
  /* v11 */ [[4,101,81], [1,80,50,4,81,51], [4,50,22,4,51,23], [3,36,12,8,37,13]],
  /* v12 */ [[2,116,92,2,117,93], [6,58,36,2,59,37], [4,46,20,6,47,21], [7,42,14,4,43,15]],
  /* v13 */ [[4,133,107], [8,59,37,1,60,38], [8,44,20,4,45,21], [12,33,11,4,34,12]],
  /* v14 */ [[3,145,115,1,146,116], [4,64,40,5,65,41], [11,36,16,5,37,17], [11,36,12,5,37,13]],
  /* v15 */ [[5,109,87,1,110,88], [5,65,41,5,66,42], [5,54,24,7,55,25], [11,36,12,7,37,13]],
  /* v16 */ [[5,122,98,1,123,99], [7,73,45,3,74,46], [15,43,19,2,44,20], [3,45,15,13,46,16]],
  /* v17 */ [[1,135,107,5,136,108], [10,74,46,1,75,47], [1,50,22,15,51,23], [2,42,14,17,43,15]],
  /* v18 */ [[5,150,120,1,151,121], [9,69,43,4,70,44], [17,50,22,1,51,23], [2,42,14,19,43,15]],
  /* v19 */ [[3,141,113,4,142,114], [3,70,44,11,71,45], [17,47,21,4,48,22], [9,39,13,16,40,14]],
  /* v20 */ [[3,135,107,5,136,108], [3,67,41,13,68,42], [15,54,24,5,55,25], [15,43,15,10,44,16]],
  /* v21 */ [[4,144,116,4,145,117], [17,68,42], [17,50,22,6,51,23], [19,46,16,6,47,17]],
  /* v22 */ [[2,139,111,7,140,112], [17,74,46], [7,54,24,16,55,25], [34,37,13]],
  /* v23 */ [[4,151,121,5,152,122], [4,75,47,14,76,48], [11,54,24,14,55,25], [16,45,15,14,46,16]],
  /* v24 */ [[6,147,117,4,148,118], [6,73,45,14,74,46], [11,54,24,16,55,25], [30,46,16,2,47,17]],
  /* v25 */ [[8,132,106,4,133,107], [8,75,47,13,76,48], [7,54,24,22,55,25], [22,45,15,13,46,16]],
  /* v26 */ [[10,142,114,2,143,115], [19,74,46,4,75,47], [28,50,22,6,51,23], [33,46,16,4,47,17]],
  /* v27 */ [[8,152,122,4,153,123], [22,73,45,3,74,46], [8,53,23,26,54,24], [12,45,15,28,46,16]],
  /* v28 */ [[3,147,117,10,148,118], [3,73,45,23,74,46], [4,54,24,31,55,25], [11,45,15,31,46,16]],
  /* v29 */ [[7,146,116,7,147,117], [21,73,45,7,74,46], [1,53,23,37,54,24], [19,45,15,26,46,16]],
  /* v30 */ [[5,145,115,10,146,116], [19,75,47,10,76,48], [15,54,24,25,55,25], [23,45,15,25,46,16]],
  /* v31 */ [[13,145,115,3,146,116], [2,74,46,29,75,47], [42,54,24,1,55,25], [23,45,15,28,46,16]],
  /* v32 */ [[17,145,115], [10,74,46,23,75,47], [10,54,24,35,55,25], [19,45,15,35,46,16]],
  /* v33 */ [[17,145,115,1,146,116], [14,74,46,21,75,47], [29,54,24,19,55,25], [11,45,15,46,46,16]],
  /* v34 */ [[13,145,115,6,146,116], [14,74,46,23,75,47], [44,54,24,7,55,25], [59,46,16,1,47,17]],
  /* v35 */ [[12,151,121,7,152,122], [12,75,47,26,76,48], [39,54,24,14,55,25], [22,45,15,41,46,16]],
  /* v36 */ [[6,151,121,14,152,122], [6,75,47,34,76,48], [46,54,24,10,55,25], [2,45,15,64,46,16]],
  /* v37 */ [[17,152,122,4,153,123], [29,74,46,14,75,47], [49,54,24,10,55,25], [24,45,15,46,46,16]],
  /* v38 */ [[4,152,122,18,153,123], [13,74,46,32,75,47], [48,54,24,14,55,25], [42,45,15,32,46,16]],
  /* v39 */ [[20,147,117,4,148,118], [40,75,47,7,76,48], [43,54,24,22,55,25], [10,45,15,67,46,16]],
  /* v40 */ [[19,148,118,6,149,119], [18,75,47,31,76,48], [34,54,24,34,55,25], [20,45,15,61,46,16]],
  ];

  /* 정렬 패턴 좌표: 버전별 행/열 좌표 */
  var ALIGN_POS = [
  /* v1  */ [],
  /* v2  */ [6,18],
  /* v3  */ [6,22],
  /* v4  */ [6,26],
  /* v5  */ [6,30],
  /* v6  */ [6,34],
  /* v7  */ [6,22,38],
  /* v8  */ [6,24,42],
  /* v9  */ [6,26,46],
  /* v10 */ [6,28,50],
  /* v11 */ [6,30,54],
  /* v12 */ [6,32,58],
  /* v13 */ [6,34,62],
  /* v14 */ [6,26,46,66],
  /* v15 */ [6,26,48,70],
  /* v16 */ [6,26,50,74],
  /* v17 */ [6,30,54,78],
  /* v18 */ [6,30,56,82],
  /* v19 */ [6,30,58,86],
  /* v20 */ [6,34,62,90],
  /* v21 */ [6,28,50,72,94],
  /* v22 */ [6,26,50,74,98],
  /* v23 */ [6,30,54,78,102],
  /* v24 */ [6,28,54,80,106],
  /* v25 */ [6,32,58,84,110],
  /* v26 */ [6,30,58,86,114],
  /* v27 */ [6,34,62,90,118],
  /* v28 */ [6,26,50,74,98,122],
  /* v29 */ [6,30,54,78,102,126],
  /* v30 */ [6,26,52,78,104,130],
  /* v31 */ [6,30,56,82,108,134],
  /* v32 */ [6,34,60,86,112,138],
  /* v33 */ [6,30,58,86,114,142],
  /* v34 */ [6,34,62,90,118,146],
  /* v35 */ [6,30,54,78,102,126,150],
  /* v36 */ [6,24,50,76,102,128,154],
  /* v37 */ [6,28,54,80,106,132,158],
  /* v38 */ [6,32,58,84,110,136,162],
  /* v39 */ [6,26,54,82,110,138,166],
  /* v40 */ [6,30,58,86,114,142,170],
  ];

  var LEVELS = ['L', 'M', 'Q', 'H'];
  var FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };
  var BYTE_MODE = 4;

  /* GF(256) 지수·로그 표 (원시 다항식 0x11d) */
  var EXP = new Array(512);
  var LOG = new Array(256);
  (function () {
    var x = 1, i;
    for (i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) { x ^= 0x11d; }
    }
    for (i = 255; i < 512; i++) { EXP[i] = EXP[i - 255]; }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) { return 0; }
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i++) {
      var next = new Array(poly.length + 1);
      for (var j = 0; j < next.length; j++) { next[j] = 0; }
      for (var k = 0; k < poly.length; k++) {
        next[k] ^= poly[k];
        next[k + 1] ^= gfMul(poly[k], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, degree) {
    var gen = rsGenerator(degree);
    var rem = new Array(degree);
    for (var i = 0; i < degree; i++) { rem[i] = 0; }
    for (var d = 0; d < data.length; d++) {
      var factor = data[d] ^ rem[0];
      rem.shift();
      rem.push(0);
      for (var j = 0; j < degree; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return rem;
  }

  function levelIndex(level) {
    var idx = LEVELS.indexOf(String(level || 'M').toUpperCase());
    return idx < 0 ? 1 : idx;
  }

  function groupsFor(version, idx) {
    var row = RS_TABLE[version - 1][idx];
    var out = [];
    for (var i = 0; i < row.length; i += 3) {
      out.push({ count: row[i], total: row[i + 1], data: row[i + 2] });
    }
    return out;
  }

  function dataCodewords(version, idx) {
    var groups = groupsFor(version, idx), sum = 0;
    for (var i = 0; i < groups.length; i++) { sum += groups[i].count * groups[i].data; }
    return sum;
  }

  function totalCodewords(version, idx) {
    var groups = groupsFor(version, idx), sum = 0;
    for (var i = 0; i < groups.length; i++) { sum += groups[i].count * groups[i].total; }
    return sum;
  }

  /* UTF-8 바이트 배열 (TextEncoder 없는 환경에서도 동작) */
  function utf8Bytes(str) {
    var out = [], i, c, c2, cp;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      } else if (c >= 0xd800 && c < 0xdc00) {
        c2 = str.charCodeAt(++i);
        if (c2 >= 0xdc00 && c2 < 0xe000) {
          cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
          out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
        } else {
          out.push(0xef, 0xbf, 0xbd); /* 짝 없는 서로게이트 → U+FFFD */
          i--;
        }
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      }
    }
    return out;
  }

  function utf8Length(str) {
    return utf8Bytes(str).length;
  }

  function countBits(version) {
    return version <= 9 ? 8 : 16;
  }

  function pickVersion(byteLen, idx, minVersion) {
    var start = minVersion || 1;
    for (var v = start; v <= 40; v++) {
      var need = 4 + countBits(v) + byteLen * 8;
      if (need <= dataCodewords(v, idx) * 8) { return v; }
    }
    return 0;
  }

  function capacity(level) {
    var idx = levelIndex(level);
    var maxBytes = 0, maxVersion = 40;
    for (var v = 1; v <= 40; v++) {
      var bytes = Math.floor((dataCodewords(v, idx) * 8 - 4 - countBits(v)) / 8);
      if (bytes > maxBytes) { maxBytes = bytes; }
    }
    return {
      level: LEVELS[idx],
      maxBytes: maxBytes,
      maxChars: maxBytes,
      dataCodewords: dataCodewords(maxVersion, idx),
      perVersion: null
    };
  }

  function buildCodewords(bytes, version, idx) {
    var bits = [], i, j;
    function put(value, len) {
      for (var b = len - 1; b >= 0; b--) { bits.push((value >>> b) & 1); }
    }
    put(BYTE_MODE, 4);
    put(bytes.length, countBits(version));
    for (i = 0; i < bytes.length; i++) { put(bytes[i], 8); }

    var capacityBits = dataCodewords(version, idx) * 8;
    var terminator = Math.min(4, capacityBits - bits.length);
    for (i = 0; i < terminator; i++) { bits.push(0); }
    while (bits.length % 8 !== 0) { bits.push(0); }

    var data = [];
    for (i = 0; i < bits.length; i += 8) {
      var byte = 0;
      for (j = 0; j < 8; j++) { byte = (byte << 1) | bits[i + j]; }
      data.push(byte);
    }
    var padBytes = [0xec, 0x11], k = 0;
    while (data.length < capacityBits / 8) {
      data.push(padBytes[k % 2]);
      k++;
    }

    var groups = groupsFor(version, idx);
    var blocks = [];
    for (i = 0; i < groups.length; i++) {
      for (j = 0; j < groups[i].count; j++) {
        blocks.push({ total: groups[i].total, data: groups[i].data });
      }
    }
    var offset = 0;
    for (i = 0; i < blocks.length; i++) {
      blocks[i].bytes = data.slice(offset, offset + blocks[i].data);
      offset += blocks[i].data;
      blocks[i].ec = rsRemainder(blocks[i].bytes, blocks[i].total - blocks[i].data);
    }

    var ecLen = blocks[0].total - blocks[0].data;
    var maxData = 0;
    for (i = 0; i < blocks.length; i++) { maxData = Math.max(maxData, blocks[i].data); }
    var out = [];
    for (i = 0; i < maxData; i++) {
      for (j = 0; j < blocks.length; j++) {
        if (i < blocks[j].data) { out.push(blocks[j].bytes[i]); }
      }
    }
    for (i = 0; i < ecLen; i++) {
      for (j = 0; j < blocks.length; j++) { out.push(blocks[j].ec[i]); }
    }
    return out;
  }

  function grid(size, fill) {
    var rows = [];
    for (var y = 0; y < size; y++) {
      var row = [];
      for (var x = 0; x < size; x++) { row.push(fill); }
      rows.push(row);
    }
    return rows;
  }

  function makeMatrix(version, codewords, level, forcedMask) {
    var size = version * 4 + 17;
    var mod = grid(size, false);
    var fn = grid(size, false);

    function setFn(x, y, dark) {
      mod[y][x] = !!dark;
      fn[y][x] = true;
    }

    var i, j, dx, dy, d;

    /* 타이밍 패턴 */
    for (i = 0; i < size; i++) {
      setFn(6, i, i % 2 === 0);
      setFn(i, 6, i % 2 === 0);
    }

    /* 파인더 패턴 + 분리 여백 */
    function finder(cx, cy) {
      for (dy = -4; dy <= 4; dy++) {
        for (dx = -4; dx <= 4; dx++) {
          var x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= size || y >= size) { continue; }
          d = Math.max(Math.abs(dx), Math.abs(dy));
          setFn(x, y, d !== 2 && d !== 4);
        }
      }
    }
    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);

    /* 정렬 패턴 (파인더와 겹치는 세 모서리만 제외 — 타이밍 위에는 표준대로 덮어씀) */
    var pos = ALIGN_POS[version - 1];
    var last = pos.length - 1;
    for (i = 0; i <= last; i++) {
      for (j = 0; j <= last; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) { continue; }
        for (dy = -2; dy <= 2; dy++) {
          for (dx = -2; dx <= 2; dx++) {
            d = Math.max(Math.abs(dx), Math.abs(dy));
            setFn(pos[j] + dx, pos[i] + dy, d !== 1);
          }
        }
      }
    }

    /* 포맷 정보 자리 예약 */
    for (i = 0; i <= 8; i++) {
      if (!fn[i][8]) { fn[i][8] = true; }
      if (!fn[8][i]) { fn[8][i] = true; }
    }
    for (i = 0; i < 8; i++) {
      if (!fn[size - 1 - i][8]) { fn[size - 1 - i][8] = true; }
      if (!fn[8][size - 1 - i]) { fn[8][size - 1 - i] = true; }
    }

    /* 버전 정보 자리 예약 (버전 7 이상) */
    if (version >= 7) {
      for (i = 0; i < 18; i++) {
        var a = size - 11 + (i % 3), b = Math.floor(i / 3);
        fn[b][a] = true;
        fn[a][b] = true;
      }
    }

    /* 데이터 배치 (오른쪽 아래에서 지그재그, 세로 타이밍 열 건너뜀) */
    var bitIndex = 0, totalBits = codewords.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) { right = 5; }
      for (var vert = 0; vert < size; vert++) {
        for (j = 0; j < 2; j++) {
          var xx = right - j;
          var upward = ((right + 1) & 2) === 0;
          var yy = upward ? size - 1 - vert : vert;
          if (!fn[yy][xx] && bitIndex < totalBits) {
            mod[yy][xx] = ((codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) === 1;
            bitIndex++;
          }
        }
      }
    }

    function maskAt(mask, x, y) {
      switch (mask) {
        case 0: return (x + y) % 2 === 0;
        case 1: return y % 2 === 0;
        case 2: return x % 3 === 0;
        case 3: return (x + y) % 3 === 0;
        case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
        case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
        case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
        case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
        default: return false;
      }
    }

    function applyMask(mask) {
      var out = grid(size, false);
      for (var y = 0; y < size; y++) {
        for (var x = 0; x < size; x++) {
          out[y][x] = fn[y][x] ? mod[y][x] : (mod[y][x] !== maskAt(mask, x, y));
        }
      }
      return out;
    }

    function drawFormat(target, mask) {
      var data = (FORMAT_BITS[LEVELS[level]] << 3) | mask;
      var rem = data;
      for (var k = 0; k < 10; k++) {
        rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      }
      var bits = ((data << 10) | rem) ^ 0x5412;
      function bit(n) { return ((bits >>> n) & 1) === 1; }
      var n;
      for (n = 0; n <= 5; n++) { target[n][8] = bit(n); }
      target[7][8] = bit(6);
      target[8][8] = bit(7);
      target[8][7] = bit(8);
      for (n = 9; n < 15; n++) { target[8][14 - n] = bit(n); }
      for (n = 0; n < 8; n++) { target[8][size - 1 - n] = bit(n); }
      for (n = 8; n < 15; n++) { target[size - 15 + n][8] = bit(n); }
      target[size - 8][8] = true;
    }

    function drawVersionInfo(target) {
      if (version < 7) { return; }
      var rem = version;
      for (var k = 0; k < 12; k++) {
        rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      }
      var bits = (version << 12) | rem;
      for (var n = 0; n < 18; n++) {
        var dark = ((bits >>> n) & 1) === 1;
        var a = size - 11 + (n % 3), b = Math.floor(n / 3);
        target[b][a] = dark;
        target[a][b] = dark;
      }
    }

    function penalty(g) {
      var score = 0, x, y, run, dark, totalDark = 0;

      for (y = 0; y < size; y++) {
        run = 1;
        for (x = 1; x < size; x++) {
          if (g[y][x] === g[y][x - 1]) {
            run++;
          } else {
            if (run >= 5) { score += 3 + (run - 5); }
            run = 1;
          }
        }
        if (run >= 5) { score += 3 + (run - 5); }
      }
      for (x = 0; x < size; x++) {
        run = 1;
        for (y = 1; y < size; y++) {
          if (g[y][x] === g[y - 1][x]) {
            run++;
          } else {
            if (run >= 5) { score += 3 + (run - 5); }
            run = 1;
          }
        }
        if (run >= 5) { score += 3 + (run - 5); }
      }

      for (y = 0; y < size - 1; y++) {
        for (x = 0; x < size - 1; x++) {
          var c = g[y][x];
          if (c === g[y][x + 1] && c === g[y + 1][x] && c === g[y + 1][x + 1]) { score += 3; }
        }
      }

      var patternA = [true, false, true, true, true, false, true, false, false, false, false];
      var patternB = [false, false, false, false, true, false, true, true, true, false, true];
      function matches(get, start) {
        var okA = true, okB = true;
        for (var k = 0; k < 11; k++) {
          if (get(start + k) !== patternA[k]) { okA = false; }
          if (get(start + k) !== patternB[k]) { okB = false; }
        }
        return okA || okB;
      }
      for (y = 0; y < size; y++) {
        for (x = 0; x + 11 <= size; x++) {
          if (matches(function (k) { return g[y][k]; }, x)) { score += 40; }
        }
      }
      for (x = 0; x < size; x++) {
        for (y = 0; y + 11 <= size; y++) {
          if (matches(function (k) { return g[k][x]; }, y)) { score += 40; }
        }
      }

      for (y = 0; y < size; y++) {
        for (x = 0; x < size; x++) { if (g[y][x]) { totalDark++; } }
      }
      var ratio = totalDark * 100 / (size * size);
      var k2 = Math.floor(Math.abs(ratio - 50) / 5);
      score += k2 * 10;
      return score;
    }

    var mask = forcedMask;
    var chosen = null;
    if (mask === null || typeof mask === 'undefined') {
      var best = Infinity;
      for (var m = 0; m < 8; m++) {
        var candidate = applyMask(m);
        drawFormat(candidate, m);
        drawVersionInfo(candidate);
        var p = penalty(candidate);
        if (p < best) { best = p; mask = m; chosen = candidate; }
      }
    } else {
      chosen = applyMask(mask);
      drawFormat(chosen, mask);
      drawVersionInfo(chosen);
    }

    return { modules: chosen, mask: mask, size: size };
  }

  function encode(text, opts) {
    opts = opts || {};
    var idx = levelIndex(opts.ecc);
    var level = LEVELS[idx];
    var str = String(text === null || typeof text === 'undefined' ? '' : text);
    var bytes = utf8Bytes(str);
    if (!bytes.length) {
      return { ok: false, error: 'empty', level: level, bytes: 0 };
    }
    var version = pickVersion(bytes.length, idx, opts.minVersion || 1);
    if (!version) {
      return {
        ok: false,
        error: 'too_long',
        level: level,
        bytes: bytes.length,
        maxBytes: capacity(level).maxBytes
      };
    }
    if (typeof opts.version === 'number' && opts.version >= version && opts.version <= 40) {
      version = opts.version;
    }
    var codewords = buildCodewords(bytes, version, idx);
    var built = makeMatrix(version, codewords, idx, typeof opts.mask === 'number' ? opts.mask : null);
    return {
      ok: true,
      text: str,
      level: level,
      version: version,
      size: built.size,
      mask: built.mask,
      modules: built.modules,
      bytes: bytes.length,
      modules_count: built.size * built.size
    };
  }

  function svg(qr, opts) {
    opts = opts || {};
    var scale = opts.scale || 8;
    var border = typeof opts.border === 'number' ? opts.border : 4;
    var dark = opts.dark || '#101821';
    var light = opts.light || '#ffffff';
    var size = qr.size;
    var total = size + border * 2;
    var parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total +
      '" width="' + total * scale + '" height="' + total * scale +
      '" shape-rendering="crispEdges" role="img" aria-label="' + escapeXml(opts.label || 'QR 코드') + '">'];
    parts.push('<rect width="' + total + '" height="' + total + '" fill="' + light + '"/>');
    var path = [];
    for (var y = 0; y < size; y++) {
      var x = 0;
      while (x < size) {
        if (!qr.modules[y][x]) { x++; continue; }
        var start = x;
        while (x < size && qr.modules[y][x]) { x++; }
        path.push('M' + (start + border) + ' ' + (y + border) + 'h' + (x - start) + 'v1h-' + (x - start) + 'z');
      }
    }
    if (path.length) { parts.push('<path d="' + path.join('') + '" fill="' + dark + '"/>'); }
    parts.push('</svg>');
    return parts.join('');
  }

  function escapeXml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 디버그용 텍스트 렌더링 (테스트·검증에서 사용) */
  function toText(qr, border) {
    var b = typeof border === 'number' ? border : 2;
    var out = [], y, x, line;
    for (y = -b; y < qr.size + b; y++) {
      line = '';
      for (x = -b; x < qr.size + b; x++) {
        line += (y >= 0 && y < qr.size && x >= 0 && x < qr.size && qr.modules[y][x]) ? '1' : '0';
      }
      out.push(line);
    }
    return out.join('\n');
  }

  return {
    encode: encode,
    svg: svg,
    capacity: capacity,
    utf8Length: utf8Length,
    toText: toText,
    levels: LEVELS.slice()
  };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = MGQR; }
