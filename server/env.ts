import 'dotenv/config';

export const ENV = {
  port: Number(process.env.PORT ?? 3001),
  llmBaseUrl: (process.env.LLM_BASE_URL ?? 'http://localhost:8080/api').replace(/\/+$/, ''),
  llmApiKey: process.env.LLM_API_KEY ?? '',
  llmModel: process.env.LLM_MODEL ?? 'local-think',
};

if (!ENV.llmApiKey) {
  console.warn('[env] LLM_API_KEY is not set — LLM calls will fail. Copy .env.example to .env and fill it in.');
}
