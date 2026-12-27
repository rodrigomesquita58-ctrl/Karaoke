const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'testes',
  timeout: 45000,
  expect: { timeout: 10000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: '100%',
  retries: 0,
  reporter: 'list',
  use: {
    trace: 'off',
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] },
  },
});
