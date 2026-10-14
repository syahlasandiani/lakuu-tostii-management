import { defineConfig, devices } from "@playwright/test";

// Tes alur di browser. Memakai server pengembangan yang sudah berjalan,
// atau menyalakannya sendiri bila belum ada.
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "tests/e2e",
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
    command: "npm run dev",
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
