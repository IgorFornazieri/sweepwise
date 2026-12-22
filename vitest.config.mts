// Configuração do Vitest (os testes automáticos). Ele reaproveita o mesmo
// "motor" do Vite, por isso entende TypeScript e JSX sem configuração extra.
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  define: { __DEMO__: 'true' },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['src/test-setup.ts'],
    environment: 'node'
  }
})
