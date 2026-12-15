/*!
 * ReportFit — 표준 스키마 · 열 자동 매핑
 * 매체마다 다른 열 이름을 하나의 스키마로 맞춘다. (한국어/영문 헤더 사전)
 */
(function (root, factory) {
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.RF = root.RF || {};
  root.RF.schema = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FIELDS = [
    {
      key: 'date', label: '날짜', required: true, kind: 'date',
      hint: '일자별 리포트의 기준열',
      synonyms: ['날짜', '일자', '일시', '일', '기간', '보고서날짜', '집계일', 'date', 'day', 'daily', 'reportdate', '날자']
    },
    {
      key: 'channel', label: '매체', required: false, kind: 'text',
      hint: '없으면 파일 이름으로 추정',
      synonyms: ['매체', '매체명', '채널', '채널명', '광고매체', '플랫폼', '매체구분', 'channel', 'source', 'platform', 'network', 'publisher']
    },
    {
      key: 'campaign', label: '캠페인', required: false, kind: 'text',
      hint: '캠페인·광고그룹·키워드 열',
      synonyms: ['캠페인', '캠페인명', '캠페인이름', '광고캠페인', 'campaign', 'campaignname', '캠페인nm']
    },
    {
      key: 'impressions', label: '노출', required: false, kind: 'number',
      hint: '노출수',
      synonyms: ['노출', '노출수', '노출횟수', '노출건수', 'impressions', 'impression', 'impr', 'imps', 'views']
    },
    {
      key: 'clicks', label: '클릭', required: false, kind: 'number',
      hint: '클릭수',
      synonyms: ['클릭', '클릭수', '클릭횟수', '유효클릭', 'clicks', 'click', 'ctr클릭']
    },
    {
      key: 'cost', label: '비용', required: true, kind: 'number',
      hint: '광고비·지출',
      synonyms: ['비용', '광고비', '광고비용', '지출', '지출액', '소진', '소진액', '집행액', '집행금액', 'cost', 'spend', 'spent', 'amount', 'adcost']
    },
    {
      key: 'conversions', label: '전환', required: false, kind: 'number',
      hint: '전환수(구매·신청)',
      synonyms: ['전환', '전환수', '전환건수', '구매', '구매수', '구매건수', '신청', '신청수', '결제수', 'conversions', 'conversion', 'conv', 'orders', 'purchases']
    },
    {
      key: 'revenue', label: '매출', required: false, kind: 'number',
      hint: '전환매출(없으면 ROAS 계산 제외)',
      synonyms: ['매출', '매출액', '전환매출', '전환매출액', '광고매출', '구매금액', '주문금액', 'revenue', 'sales', 'convvalue', 'conversionvalue', 'gmv']
    }
  ];

  var CHANNEL_TOKENS = [
    { name: '네이버', tokens: ['naver', '네이버', 'gfa', '파워링크', '파워클릭', '검색광고', 'navergfa'] },
    { name: '메타', tokens: ['meta', '메타', 'facebook', '페이스북', 'instagram', '인스타', 'insta', 'fb'] },
    { name: '구글', tokens: ['google', '구글', 'adwords', 'gdn', '디스플레이', 'youtube', '유튜브', 'demandgen'] },
    { name: '카카오', tokens: ['kakao', '카카오', '모먼트', 'moment', '카카오모먼트'] },
    { name: '쿠팡', tokens: ['coupang', '쿠팡', '쿠팡ads', 'coupangads'] },
    { name: '틱톡', tokens: ['tiktok', '틱톡'] },
    { name: '당근', tokens: ['daangn', '당근', 'karrot'] },
    { name: 'X', tokens: ['twitter', '트위터', 'xads'] }
  ];

  function normalizeHeader(h) {
    return String(h == null ? '' : h)
      .replace(/^\ufeff/, '')
      .toLowerCase()
      .replace(/\([^)]*\)/g, '')      // (원), (KRW) 같은 단위 제거
      .replace(/\[[^\]]*\]/g, '')
      .replace(/[「」『』"'`]/g, '')
      .replace(/[\s_\-./·:]+/g, '')
      .trim();
  }

  /**
   * 헤더 배열에서 각 필드의 열 위치를 찾는다.
   * 1) 정확히 일치하는 열을 먼저 배정하고, 2) 남은 열에서 포함 관계(긴 동의어 우선)로 채운다.
   * 한 열이 두 필드에 중복 배정되지 않도록 taken 집합으로 막는다.
   */
  function detectMapping(header) {
    var normalized = header.map(normalizeHeader);
    var fields = {};
    var matchType = {};
    var taken = {};
    var f, s, c, field, syn;

    // 1단계: 정확 일치
    for (f = 0; f < FIELDS.length; f++) {
      field = FIELDS[f];
      for (s = 0; s < field.synonyms.length; s++) {
        syn = normalizeHeader(field.synonyms[s]);
        if (!syn) continue;
        for (c = 0; c < normalized.length; c++) {
          if (taken[c] || !normalized[c]) continue;
          if (normalized[c] === syn) {
            fields[field.key] = c;
            matchType[field.key] = 'exact';
            taken[c] = true;
            break;
          }
        }
        if (fields[field.key] != null) break;
      }
    }

    // 2단계: 포함 일치 (긴 동의어를 먼저 보아 '구매금액'이 '구매'보다 먼저 잡히게 한다)
    for (f = 0; f < FIELDS.length; f++) {
      field = FIELDS[f];
      if (fields[field.key] != null) continue;
      var synonyms = field.synonyms
        .map(function (x) { return normalizeHeader(x); })
        .filter(function (x) { return x.length >= 2; })
        .sort(function (a, b) { return b.length - a.length; });
      for (s = 0; s < synonyms.length; s++) {
        syn = synonyms[s];
        for (c = 0; c < normalized.length; c++) {
          if (taken[c] || !normalized[c]) continue;
          if (normalized[c].indexOf(syn) >= 0) {
            fields[field.key] = c;
            matchType[field.key] = 'contains';
            taken[c] = true;
            break;
          }
        }
        if (fields[field.key] != null) break;
      }
    }

    return { fields: fields, matchType: matchType };
  }

  function canonicalChannel(raw) {
    var text = String(raw == null ? '' : raw).trim();
    if (!text) return '';
    var lower = text.toLowerCase().replace(/\s+/g, '');
    for (var i = 0; i < CHANNEL_TOKENS.length; i++) {
      var item = CHANNEL_TOKENS[i];
      for (var t = 0; t < item.tokens.length; t++) {
        if (lower === item.tokens[t]) return item.name;
      }
    }
    for (var j = 0; j < CHANNEL_TOKENS.length; j++) {
      var item2 = CHANNEL_TOKENS[j];
      for (var k = 0; k < item2.tokens.length; k++) {
        if (item2.tokens[k].length >= 2 && lower.indexOf(item2.tokens[k]) >= 0) return item2.name;
      }
    }
    return text;
  }

  function guessChannelFromName(fileName) {
    return canonicalChannel(String(fileName == null ? '' : fileName).replace(/\.[a-z0-9]+$/i, '')) || '';
  }

  function fieldLabel(key) {
    for (var i = 0; i < FIELDS.length; i++) if (FIELDS[i].key === key) return FIELDS[i].label;
    return key;
  }

  return {
    FIELDS: FIELDS,
    normalizeHeader: normalizeHeader,
    detectMapping: detectMapping,
    canonicalChannel: canonicalChannel,
    guessChannelFromName: guessChannelFromName,
    fieldLabel: fieldLabel
  };
});
