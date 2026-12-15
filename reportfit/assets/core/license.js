/*!
 * ReportFit — 라이선스 키 검증 (오프라인)
 *
 * 형식: RF-<PRO|AGN>-<만료일 YYYYMMDD>-<체크섬 4자리>
 * 예:   RF-PRO-20271231-7K2Q
 *
 * 서버 없이 결제를 붙이는 단계의 게이트다. 체크섬은 위조를 '어렵게' 만들 뿐
 * 막지는 못하므로, 실제 판매 규모가 붙으면 서버측 서명 검증으로 교체해야 한다.
 * (docs/monetization.md 의 '라이선스 구조' 참고)
 */
(function (root, factory) {
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.RF = root.RF || {};
  root.RF.license = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var PEPPER = 'reportfit-2026-offline';
  var PLANS = { PRO: 'pro', AGN: 'agency' };

  function fnv1a(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h >>> 0;
  }

  function checksum(planCode, exp) {
    var base = planCode + '|' + exp + '|' + PEPPER;
    var n = fnv1a(base);
    var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 혼동 문자 제외
    var out = '';
    for (var i = 0; i < 4; i++) {
      out += alphabet.charAt(n % alphabet.length);
      n = Math.floor(n / alphabet.length) + 7;
    }
    return out;
  }

  function normalize(code) {
    return String(code == null ? '' : code).toUpperCase().replace(/\s+/g, '');
  }

  /**
   * @param {string} code 사용자가 넣은 키
   * @param {string} today ISO 날짜(YYYY-MM-DD). 미지정 시 오늘.
   * @returns {{ok: boolean, plan: string|null, expires: string|null, reason: string}}
   */
  function verify(code, today) {
    var text = normalize(code);
    if (!text) return { ok: false, plan: null, expires: null, reason: '키를 입력해 주세요.' };

    var m = text.match(/^RF-(PRO|AGN)-(\d{8})-([A-Z0-9]{4})$/);
    if (!m) return { ok: false, plan: null, expires: null, reason: '키 형식이 맞지 않습니다. (예: RF-PRO-20271231-7K2Q)' };

    var planCode = m[1];
    var expRaw = m[2];
    var given = m[3];
    var expected = checksum(planCode, expRaw);
    if (given !== expected) {
      return { ok: false, plan: null, expires: null, reason: '키를 확인할 수 없습니다. 결제 안내 메일의 키를 그대로 붙여넣어 주세요.' };
    }

    var y = parseInt(expRaw.slice(0, 4), 10);
    var mo = parseInt(expRaw.slice(4, 6), 10);
    var d = parseInt(expRaw.slice(6, 8), 10);
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) {
      return { ok: false, plan: null, expires: null, reason: '만료일이 올바르지 않습니다.' };
    }
    var expIso = expRaw.slice(0, 4) + '-' + expRaw.slice(4, 6) + '-' + expRaw.slice(6, 8);
    var todayIso = today || new Date().toISOString().slice(0, 10);
    if (expIso < todayIso) {
      return { ok: false, plan: null, expires: expIso, reason: '라이선스가 만료되었습니다 (' + expIso + ').' };
    }

    return { ok: true, plan: PLANS[planCode], expires: expIso, reason: '사용 가능한 키입니다. 만료일 ' + expIso };
  }

  /** 키 없이 체험할 때 쓰는 임시 플랜 판정 */
  function planOf(licenseState) {
    if (licenseState && licenseState.plan) return licenseState.plan;
    return 'free';
  }

  return {
    verify: verify,
    planOf: planOf,
    checksum: checksum,
    PLANS: PLANS
  };
});
