/*!
 * MonoGrid Lab — 채널별 UTM 프리셋
 * 국내 마케터가 흔히 쓰는 표기를 원클릭으로 채웁니다. 값은 언제든 고칠 수 있습니다.
 */
var MGPRESETS = (function () {
  'use strict';

  var PRESETS = [
    {
      id: 'naver-sa',
      name: '네이버 검색광고',
      short: '네이버 검색',
      source: 'naver',
      medium: 'cpc',
      note: '키워드 검색 광고. 네이버는 n_media·n_query 같은 자체 파라미터도 함께 붙입니다.'
    },
    {
      id: 'naver-display',
      name: '네이버 성과형 디스플레이',
      short: '네이버 GFA',
      source: 'naver',
      medium: 'display',
      note: '지면·배너 노출. 검색광고와 구분하려면 매체를 display로 둡니다.'
    },
    {
      id: 'kakao',
      name: '카카오 모먼트',
      short: '카카오',
      source: 'kakao',
      medium: 'cpc',
      note: '카카오톡·다음 지면. 배너 지면만 따로 보려면 매체를 display로 바꾸세요.'
    },
    {
      id: 'meta',
      name: '메타 (페이스북·인스타그램)',
      short: '메타',
      source: 'facebook',
      medium: 'paid_social',
      note: '메타는 fbclid를 자동으로 붙입니다. 인스타그램만 따로 보려면 소스를 instagram으로.'
    },
    {
      id: 'google',
      name: '구글 애즈',
      short: '구글',
      source: 'google',
      medium: 'cpc',
      note: '구글 애즈는 gclid 자동 태그가 기본입니다. UTM을 쓰려면 자동 태그와 함께 해석하세요.'
    },
    {
      id: 'youtube',
      name: '유튜브',
      short: '유튜브',
      source: 'youtube',
      medium: 'video',
      note: '영상 설명·고정 댓글 링크. 영상별로 나누려면 콘텐츠에 영상 ID를 넣으세요.'
    },
    {
      id: 'email',
      name: '뉴스레터·이메일',
      short: '뉴스레터',
      source: 'newsletter',
      medium: 'email',
      note: '메일 본문·버튼. 발송 회차는 콘텐츠(예: 2026w51)로 나눕니다.'
    },
    {
      id: 'qr',
      name: '오프라인 QR',
      short: '오프라인 QR',
      source: 'offline',
      medium: 'qr',
      note: '전단·매장 POP·명함에 인쇄할 QR. 어느 지면인지는 콘텐츠로 구분합니다.'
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
