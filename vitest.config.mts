import { defineConfig } from "vitest/config";

export default defineConfig({
  // Mengikuti alias "@/..." dari tsconfig.json.
  resolve: { tsconfigPaths: true },
  test: {
    // Membaca DATABASE_URL dari .env untuk tes integrasi.
    setupFiles: ["dotenv/config"],
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    environment: "node",
  },
});
