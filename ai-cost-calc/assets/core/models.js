/* AI API 모델 단가 데이터 — 2026-12-18 확인, USD / 1M tokens (표준 등급)
   출처: 각 제공사 공식 요금표 (OpenAI · Anthropic · Google · Mistral · DeepSeek · xAI)
   input  = 입력(캐시 미스) 단가
   cached = 캐시 입력(읽기) 단가. 캐시 할인이 없으면 input 과 같은 값.
   output = 출력 단가
   batch  = Batch API 할인율 (0.5 = 50%, 0 = 배치 없음)
   noteKey = 화면에 덧붙이는 주의 문구의 i18n 키 (선택) */

var MGMODELS = {
  updated: "2026-12-18",
  currency: "USD",
  unit: "1M tokens",
  providers: [
    { id: "openai", name: "OpenAI" },
    { id: "anthropic", name: "Anthropic" },
    { id: "google", name: "Google" },
    { id: "mistral", name: "Mistral" },
    { id: "deepseek", name: "DeepSeek" },
    { id: "xai", name: "xAI" }
  ],
  models: [
    /* OpenAI */
    { id: "gpt-6.3-astra", name: "GPT-6.3 Astra", provider: "openai", input: 8.00, cached: 0.40, output: 40.00, batch: 0.5 },
    { id: "gpt-6.2-sol", name: "GPT-6.2 Sol", provider: "openai", input: 2.00, cached: 0.10, output: 10.00, batch: 0.5 },
    { id: "gpt-6.1-terra", name: "GPT-6.1 Terra", provider: "openai", input: 1.00, cached: 0.05, output: 5.00, batch: 0.5 },
    { id: "gpt-6-luna", name: "GPT-6 Luna", provider: "openai", input: 0.10, cached: 0.01, output: 0.50, batch: 0.5 },
    { id: "gpt-5.4-mini", name: "GPT-5.4 mini", provider: "openai", input: 0.75, cached: 0.075, output: 4.50, batch: 0.5 },
    { id: "gpt-5.2", name: "GPT-5.2", provider: "openai", input: 1.75, cached: 0.175, output: 14.00, batch: 0.5 },

    /* Anthropic */
    { id: "claude-fable-5-2", name: "Claude Fable 5.2", provider: "anthropic", input: 8.00, cached: 0.20, output: 40.00, batch: 0.5 },
    { id: "claude-opus-5-5", name: "Claude Opus 5.5", provider: "anthropic", input: 4.00, cached: 0.20, output: 20.00, batch: 0.5 },
    { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", provider: "anthropic", input: 2.00, cached: 0.10, output: 10.00, batch: 0.5 },
    { id: "claude-sonnet-5", name: "Claude Sonnet 5", provider: "anthropic", input: 2.00, cached: 0.20, output: 10.00, batch: 0.5 },
    { id: "claude-haiku-5-5", name: "Claude Haiku 5.5", provider: "anthropic", input: 0.10, cached: 0.01, output: 0.50, batch: 0.5 },
    { id: "claude-haiku-4-5", name: "Claude Haiku 4.5", provider: "anthropic", input: 1.00, cached: 0.10, output: 5.00, batch: 0.5 },

    /* Google */
    { id: "gemini-4-argon", name: "Gemini 4 Argon", provider: "google", input: 4.00, cached: 0.20, output: 20.00, batch: 0.5 },
    { id: "gemini-4-neon", name: "Gemini 4 Neon", provider: "google", input: 3.00, cached: 0.15, output: 15.00, batch: 0.5 },
    { id: "gemini-4-hydrogen", name: "Gemini 4 Hydrogen", provider: "google", input: 1.50, cached: 0.075, output: 7.50, batch: 0.5 },
    { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", provider: "google", input: 0.75, cached: 0.075, output: 3.75, batch: 0.5, noteKey: "note.gemini38" },
    { id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite", provider: "google", input: 0.30, cached: 0.03, output: 2.50, batch: 0.5 },
    { id: "gemini-3.1-flash-lite", name: "Gemini 3.1 Flash-Lite", provider: "google", input: 0.25, cached: 0.025, output: 1.50, batch: 0.5 },

    /* Mistral */
    { id: "mistral-large-4", name: "Mistral Large 4", provider: "mistral", input: 0.70, cached: 0.07, output: 2.10, batch: 0.5 },
    { id: "mistral-medium-3-5", name: "Mistral Medium 3.5", provider: "mistral", input: 1.50, cached: 0.15, output: 7.50, batch: 0.5 },
    { id: "mistral-small-4", name: "Mistral Small 4", provider: "mistral", input: 0.15, cached: 0.15, output: 0.60, batch: 0.5, noteKey: "note.mistralSmall" },
    { id: "mistral-5-flash", name: "Mistral 5 Flash", provider: "mistral", input: 0.21, cached: 0.025, output: 0.60, batch: 0.5 },
    { id: "mistral-5-nano", name: "Mistral 5 Nano", provider: "mistral", input: 0.105, cached: 0.0125, output: 0.30, batch: 0.5 },

    /* DeepSeek — 피크 시간(UTC 평일 01–04, 06–10) 단가 */
    { id: "deepseek-v4-pro", name: "DeepSeek V4 Pro", provider: "deepseek", input: 1.32, cached: 0.044, output: 3.96, batch: 0, noteKey: "note.deepseek" },
    { id: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", provider: "deepseek", input: 0.30, cached: 0.006, output: 1.20, batch: 0, noteKey: "note.deepseek" },

    /* xAI */
    { id: "grok-4.7", name: "Grok 4.7", provider: "xai", input: 2.00, cached: 0.50, output: 6.00, batch: 0 },
    { id: "grok-4.3", name: "Grok 4.3", provider: "xai", input: 1.25, cached: 0.20, output: 2.50, batch: 0 }
  ]
};
