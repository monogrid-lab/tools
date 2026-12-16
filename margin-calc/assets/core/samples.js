/* MonoGrid Lab — 셀러 마진 계산기: 샘플 프리셋 3종 (전부 가상의 예시 숫자) */
(function (root) {
  'use strict';

  var SAMPLES = [
    {
      id: 'fashion',
      label: '패션',
      title: '패션 · 스마트스토어',
      summary: '49,000원 니트를 네이버 유입 주문으로 팔 때',
      note: '수수료 6.63%(부가세 포함)와 무료배송 택배비를 넣은 예시입니다.',
      input: {
        name: '패션 니트 (예시)',
        channelId: 'smartstore-naver',
        price: 49000,
        discount: 5000,
        buyerShipping: 0,
        cost: 16500,
        shipCost: 3000,
        packCost: 700,
        etcCost: 0,
        adSpend: 4000,
        feeRate: 6.63,
        feeVatSeparate: false,
        vatMode: 'general',
        simplifiedRate: 1.5,
        vatCredit: true,
        monthlyQty: 120,
        fixedCost: 300000
      }
    },
    {
      id: 'food',
      label: '식품',
      title: '식품 · 쿠팡',
      summary: '19,900원 견과류를 쿠팡에서 팔 때',
      note: '쿠팡 표기 10.8%는 부가세 별도라 실제로는 11.88%가 빠지는 예시입니다.',
      input: {
        name: '견과류 세트 (예시)',
        channelId: 'coupang',
        price: 19900,
        discount: 1000,
        buyerShipping: 3000,
        cost: 7800,
        shipCost: 3000,
        packCost: 400,
        etcCost: 0,
        adSpend: 1200,
        feeRate: 10.8,
        feeVatSeparate: true,
        vatMode: 'general',
        simplifiedRate: 1.5,
        vatCredit: true,
        monthlyQty: 400,
        fixedCost: 200000
      }
    },
    {
      id: 'living',
      label: '생활용품',
      title: '생활용품 · 자사몰',
      summary: '29,000원 주방용품을 자사몰 카드결제로 팔 때',
      note: 'PG 3.4%(부가세 별도)와 구매자 배송비 2,500원을 넣은 예시입니다.',
      input: {
        name: '주방용품 (예시)',
        channelId: 'own-pg',
        price: 29000,
        discount: 2000,
        buyerShipping: 2500,
        cost: 9600,
        shipCost: 2800,
        packCost: 600,
        etcCost: 0,
        adSpend: 3500,
        feeRate: 3.4,
        feeVatSeparate: true,
        vatMode: 'general',
        simplifiedRate: 1.5,
        vatCredit: true,
        monthlyQty: 200,
        fixedCost: 150000
      }
    }
  ];

  root.MG_SAMPLES = SAMPLES;
})(typeof globalThis !== 'undefined' ? globalThis : this);
