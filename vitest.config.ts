import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Run tests in a zone with daylight-saving changes so date maths is really exercised.
process.env.TZ = 'Europe/Berlin'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
