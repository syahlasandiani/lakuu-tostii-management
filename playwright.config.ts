import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";

// Pengujian browser berjalan di server terpisah (port 3100) yang terhubung ke database uji,
// supaya data pengembangan tidak tersentuh dan tidak bentrok dengan `npm run dev`.
const port = 3100;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  // Tes berbagi satu database dan beberapa akun, jadi dijalankan berurutan.
  workers: 1,
  use: { baseURL },
  projects: [
    { name: "laptop", use: { ...devices["Desktop Chrome"] } },
    // Lebar 360 piksel, ukuran HP terkecil yang didukung.
    {
      name: "hp",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 360, height: 780 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `npx next build && npx next start -p ${port}`,
    url: `${baseURL}/login`,
    reuseExistingServer: false,
    timeout: 240_000,
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? "" },
  },
});
