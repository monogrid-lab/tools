/*!
 * MonoGrid Lab — 샘플 데이터 (전부 가상 주소·가상 수치)
 */
var MGSAMPLES = (function () {
  'use strict';

  var SINGLE = {
    url: 'https://shop.example.com/sale/winter',
    source: 'naver',
    medium: 'cpc',
    campaign: '202612_naver_cpc_brand',
    content: 'main-banner-a',
    term: 'winter knit'
  };

  var BULK = [
    'https://shop.example.com/sale/winter,naver,cpc,202612_naver_cpc_brand,main-banner-a,winter knit',
    'https://shop.example.com/sale/winter,kakao,display,202612_kakao_display_retarget,feed-1,',
    'https://shop.example.com/product/1024,facebook,paid_social,202612_facebook_paid_social_launch,reels-a,',
    'https://shop.example.com/event/newyear,newsletter,email,202612_newsletter_email_always,header-btn,',
    'https://shop.example.com/store/1234,offline,qr,202612_offline_qr_brand,pop-seoul,'
  ].join('\n');

  var BULK_HEADER = 'url,source,medium,campaign,content,term\n' + BULK;

  return {
    single: SINGLE,
    bulk: BULK,
    bulkWithHeader: BULK_HEADER,
    bulkRows: BULK.split('\n')
  };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = MGSAMPLES; }
