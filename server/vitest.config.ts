import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    // Tests are hermetic: never call real AI / Telegram / Upwork / Redis even if keys exist in the shell.
    env: {
      NODE_ENV: 'test',
      APP_ORIGINS: 'http://localhost:5173',
      LOG_LEVEL: 'silent',
      GROQ_API_KEY: '',
      GEMINI_API_KEY: '',
      TELEGRAM_BOT_TOKEN: '',
      UPWORK_ACCESS_TOKEN: '',
      REDIS_URL: '',
      MONGODB_URI: '',
      DEMO_FEED_SECONDS: '0',
    },
  },
});
