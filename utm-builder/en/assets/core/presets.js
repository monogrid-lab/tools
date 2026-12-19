/*!
 * MonoGrid Lab — 채널별 UTM 프리셋
 * 국내 마케터가 흔히 쓰는 표기를 원클릭으로 채웁니다. 값은 언제든 고칠 수 있습니다.
 */
var MGPRESETS = (function () {
  'use strict';

  var PRESETS = [
    {
      id: 'naver-sa',
      name: 'Naver Search Ads',
      short: 'Naver Search',
      source: 'naver',
      medium: 'cpc',
      note: 'Keyword search ads. Naver also appends its own parameters such as n_media and n_query.'
    },
    {
      id: 'naver-display',
      name: 'Naver GFA Display',
      short: 'Naver GFA',
      source: 'naver',
      medium: 'display',
      note: 'Display and banner impressions. Keep medium as display to separate it from search ads.'
    },
    {
      id: 'kakao',
      name: 'Kakao Moment',
      short: 'Kakao',
      source: 'kakao',
      medium: 'cpc',
      note: 'KakaoTalk and Daum placements. Switch medium to display to track banner placements separately.'
    },
    {
      id: 'meta',
      name: 'Meta (Facebook & Instagram)',
      short: 'Meta',
      source: 'facebook',
      medium: 'paid_social',
      note: 'Meta adds fbclid automatically. To track Instagram separately, set source to instagram.'
    },
    {
      id: 'google',
      name: 'Google Ads',
      short: 'Google',
      source: 'google',
      medium: 'cpc',
      note: 'Google Ads adds gclid by default. When using UTM, read it alongside auto-tagging.'
    },
    {
      id: 'youtube',
      name: 'YouTube',
      short: 'YouTube',
      source: 'youtube',
      medium: 'video',
      note: 'Video description and pinned comment link. Put the video ID in content to split by video.'
    },
    {
      id: 'email',
      name: 'Newsletter & email',
      short: 'Newsletter',
      source: 'newsletter',
      medium: 'email',
      note: 'Email body and buttons. Separate sends by content (e.g. 2026w51).'
    },
    {
      id: 'qr',
      name: 'Offline QR',
      short: 'Offline QR',
      source: 'offline',
      medium: 'qr',
      note: 'QR for flyers, store POP and business cards. Use content to tell placements apart.'
    }
  ];

  function get(id) {
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].id === id) { return PRESETS[i]; }
    }
    return null;
  }

  return { list: PRESETS, get: get };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = MGPRESETS; }
