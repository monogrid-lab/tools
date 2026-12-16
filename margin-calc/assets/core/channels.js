/* MonoGrid Lab — 셀러 마진 계산기: 채널 수수료 프리셋
   요율은 각 채널이 공개한 대표값(2026-12 확인)이며, 카테고리·판매자 등급·계약에 따라 다릅니다.
   vatSeparate=true 는 "표기 요율이 부가세 별도"라는 뜻으로, 실제 차감액은 요율 × 1.1 입니다. */
(function (root) {
  'use strict';

  var CHANNELS = [
    {
      id: 'custom',
      name: '직접 입력',
      rate: 0,
      vatSeparate: false,
      note: '정산서나 계약서에 적힌 실제 차감 요율을 넣으세요.'
    },
    {
      id: 'smartstore-naver',
      name: '스마트스토어 · 네이버 유입',
      rate: 6.63,
      vatSeparate: false,
      note: 'Npay 주문관리 3.63%(일반 등급) + 판매수수료 3% — 둘 다 부가세 포함 요율입니다.'
    },
    {
      id: 'smartstore-marketing',
      name: '스마트스토어 · 마케팅 링크 유입',
      rate: 4.63,
      vatSeparate: false,
      note: 'Npay 주문관리 3.63% + 판매자 마케팅 수수료 1%(부가세 포함).'
    },
    {
      id: 'coupang',
      name: '쿠팡 마켓플레이스',
      rate: 10.8,
      vatSeparate: true,
      note: '카테고리별 4~10.9%의 대표값 10.8%(부가세 별도) — 실제로는 11.88%가 빠집니다.'
    },
    {
      id: 'gmarket',
      name: 'G마켓 · 옥션',
      rate: 13,
      vatSeparate: false,
      note: '카테고리별 7~15%의 대표값 13%(부가세 포함).'
    },
    {
      id: '11st',
      name: '11번가',
      rate: 13,
      vatSeparate: false,
      note: '카테고리별 7~13%의 대표값 13%(부가세 포함).'
    },
    {
      id: 'own-pg',
      name: '자사몰 · 카드결제(PG)',
      rate: 3.4,
      vatSeparate: true,
      note: 'PG 일반 요율 3.4%(부가세 별도) 예시 — 실제 차감 3.74%. 계약 요율로 바꾸세요.'
    },
    {
      id: 'own-bank',
      name: '자사몰 · 무통장·계좌이체',
      rate: 0,
      vatSeparate: false,
      note: '결제 수수료가 없는 입금 수단입니다. 솔루션 이용료는 월 고정비에 넣으세요.'
    }
  ];

  var VAT_MODES = [
    { id: 'general', name: '일반과세 (매입세액 공제)', note: '매출 부가세에서 매입·수수료 부가세를 빼고 냅니다.' },
    { id: 'simplified', name: '간이과세 (업종 부가율)', note: '매출 × 업종 부가율 × 10%를 냅니다. 소매업 1.5%가 기본값입니다.' },
    { id: 'exempt', name: '면세 (부가세 없음)', note: '부가세를 받지도 내지도 않는 품목입니다.' }
  ];

  root.MG_CHANNELS = CHANNELS;
  root.MG_VAT_MODES = VAT_MODES;
})(typeof globalThis !== 'undefined' ? globalThis : this);
