/* Prompt Guard — 샘플 데이터 2종 (한국어/English).
   전부 가상의 더미 데이터입니다. 실제 사람이나 서비스의 개인정보·비밀값이 아닙니다.
   - 이메일: example.com / example.kr
   - IP: RFC 5737 문서용 대역(192.0.2.x, 198.51.100.x, 203.0.113.x)과 사설 대역(10.x)
   - 카드: 4242 4242 4242 4242 (결제 테스트용 공개 번호, Luhn 통과)
   - 주민등록번호: 900101-1234567 (흔히 쓰이는 가짜 예시)
   - 사업자등록번호: 123-45-67891 / 1234567891 (체크 디지트만 맞춘 가상 번호)
   - 하이픈 없는 전화번호: 01098765432 (가상 번호)
   - API 키: 공개 문서에 쓰이는 자리표시자/가짜 문자열 */
var MGSAMPLES = {
  keywords: {
    meeting: { ko: "프로젝트 블루윙", en: "Project Bluewing" },
    dev: { ko: "", en: "" }
  },
  meeting: {
    ko:
      "[회의록] 12월 정기 운영회의 (가상 샘플)\n" +
      "일시: 2026-12-18(금) 10:00~11:00 / 장소: 서울 본사 3층 회의실\n" +
      "참석: 김민지(마케팅팀), 박서준(운영팀), 이하늘(고객지원팀)\n" +
      "\n" +
      "1. 지난주 고객 문의 요약\n" +
      "- 담당자 연락처: 김민지 010-2345-6789, 내선 02-555-0198\n" +
      "- 문자 수신 번호(하이픈 없음): 01098765432\n" +
      "- 대표 메일: minji.kim@example.com / 고객지원 cs-team@example.kr\n" +
      "- VIP 고객 문의가 많아 개인 응대 비중이 높음.\n" +
      "\n" +
      "2. 정산·환불 처리\n" +
      "- 환불 계좌 예시: 110-234-567890 (예금주 예시)\n" +
      "- 거래처 사업자등록번호 예시: 123-45-67891 (가상 번호)\n" +
      "- 사업자등록번호(하이픈 없음): 1234567891 (같은 가상 번호)\n" +
      "- 법인카드 결제 건 확인용 번호: 4242 4242 4242 4242 (테스트 카드)\n" +
      "- 고객 확인용 주민등록번호 예시: 900101-1234567\n" +
      "\n" +
      "3. 보안 메모\n" +
      "- 테스트 서버 접속 주소: 203.0.113.42, 사내망 10.24.0.18\n" +
      "- 프로젝트 코드명: 프로젝트 블루윙 (외부 공유 금지)\n" +
      "- 다음 회의: 2026-12-22(화) 10:00",
    en:
      "[Meeting notes] December operations sync (fictional sample)\n" +
      "Date: 2026-12-18 (Fri) 10:00-11:00 / Location: HQ, 3F meeting room\n" +
      "Attendees: Minji Kim (Marketing), Seojun Park (Operations), Haneul Lee (Customer Support)\n" +
      "\n" +
      "1. Last week's customer inquiries\n" +
      "- Contact: Minji Kim 010-2345-6789, desk 02-555-0198\n" +
      "- Text number (no hyphens): 01098765432\n" +
      "- Main inbox: minji.kim@example.com / support cs-team@example.kr\n" +
      "- Many VIP customers wrote in, so personal replies take most of the time.\n" +
      "\n" +
      "2. Refunds and billing\n" +
      "- Refund account example: 110-234-567890 (holder: example)\n" +
      "- Vendor business registration number: 123-45-67891 (fictional)\n" +
      "- Business registration number (no hyphens): 1234567891 (same fictional number)\n" +
      "- Corporate card used for test: 4242 4242 4242 4242 (test card)\n" +
      "- Customer identity example: 900101-1234567\n" +
      "\n" +
      "3. Security memo\n" +
      "- Test server: 203.0.113.42, internal network 10.24.0.18\n" +
      "- Project code name: Project Bluewing (do not share externally)\n" +
      "- Next meeting: 2026-12-22 (Tue) 10:00"
  },
  dev: {
    ko:
      "# 개발자 로그 / .env 샘플 (가상 데이터)\n" +
      "2026-12-18 09:14:02 INFO  api-server started on host 10.24.0.18 (public egress 203.0.113.42)\n" +
      "2026-12-18 09:14:07 WARN  retry=3 upstream=192.0.2.10 status=429\n" +
      "2026-12-18 09:14:11 ERROR auth failed for dev.ops@example.com from 198.51.100.7\n" +
      "2026-12-18 09:14:19 INFO  webhook delivered to ops.notify@example.com\n" +
      "\n" +
      "# .env (example)\n" +
      "OPENAI_API_KEY=sk-proj-DEMO_FAKE_KEY_0000000000000000\n" +
      "GOOGLE_MAPS_KEY=AIzaSyDUMMY_FAKE_KEY_000000000000000000\n" +
      "GITHUB_TOKEN=ghp_DUMMYFAKEKEY000000000000000000000000\n" +
      "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE\n" +
      "STRIPE_SECRET_KEY=sk_test_DUMMYfakekey0000000000000000\n" +
            "DB_PASSWORD=DemoPass_1234!\n" +
      "JWT_SECRET=dev_jwt_secret_value_123456\n" +
"SMTP_PASSWORD=MailPass_5678!\n" +
      "DATABASE_URL=postgres://app_demo:DemoPass_1234@db.example.com:5432/orders\n" +
      "NEXT_PUBLIC_API_BASE=http://10.24.0.18:8080/api\n" +
      "\n" +
      "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkdW1teS11c2VyIiwibmFtZSI6IkRlbW8gVXNlciIsImlhdCI6MTcwMDAwMDAwMH0.DUMMY_SIGNATURE_NOT_A_REAL_SECRET_000000000",
    en:
      "# Developer log / .env sample (fictional data)\n" +
      "2026-12-18 09:14:02 INFO  api-server started on host 10.24.0.18 (public egress 203.0.113.42)\n" +
      "2026-12-18 09:14:07 WARN  retry=3 upstream=192.0.2.10 status=429\n" +
      "2026-12-18 09:14:11 ERROR auth failed for dev.ops@example.com from 198.51.100.7\n" +
      "2026-12-18 09:14:19 INFO  webhook delivered to ops.notify@example.com\n" +
      "\n" +
      "# .env (example)\n" +
      "OPENAI_API_KEY=sk-proj-DEMO_FAKE_KEY_0000000000000000\n" +
      "GOOGLE_MAPS_KEY=AIzaSyDUMMY_FAKE_KEY_000000000000000000\n" +
      "GITHUB_TOKEN=ghp_DUMMYFAKEKEY000000000000000000000000\n" +
      "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE\n" +
      "STRIPE_SECRET_KEY=sk_test_DUMMYfakekey0000000000000000\n" +
            "DB_PASSWORD=DemoPass_1234!\n" +
      "JWT_SECRET=dev_jwt_secret_value_123456\n" +
"SMTP_PASSWORD=MailPass_5678!\n" +
      "DATABASE_URL=postgres://app_demo:DemoPass_1234@db.example.com:5432/orders\n" +
      "NEXT_PUBLIC_API_BASE=http://10.24.0.18:8080/api\n" +
      "\n" +
      "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkdW1teS11c2VyIiwibmFtZSI6IkRlbW8gVXNlciIsImlhdCI6MTcwMDAwMDAwMH0.DUMMY_SIGNATURE_NOT_A_REAL_SECRET_000000000"
  }
};
