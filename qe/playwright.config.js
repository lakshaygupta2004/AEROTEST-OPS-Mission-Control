import { defineConfig } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const environment = process.env.QE_ENV || 'local';
if (!['local', 'staging'].includes(environment)) {
  throw new Error('QE_ENV must be local or staging');
}
const port = environment === 'staging' ? 4191 : 4190;
const baseURL = `http://127.0.0.1:${port}`;
const output = path.resolve(root, process.env.QE_OUTPUT_DIR || `artifacts/${environment}`);
const channel = process.env.QE_BROWSER_CHANNEL || (process.platform === 'win32' && !process.env.CI ? 'msedge' : undefined);

export default defineConfig({
  testDir: path.join(root, 'tests'),
  testMatch: '**/*.spec.js',
  testIgnore: [
    ...(process.env.QE_INCLUDE_FAULTS === 'true' ? [] : ['**/faults/**']),
    ...(process.env.QE_INCLUDE_GENERATED === 'true' ? [] : ['**/generated/**']),
  ],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 2,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  outputDir: path.join(output, 'test-results'),
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join(output, 'html-report'), open: 'never' }],
    ['json', { outputFile: path.join(output, 'report.json') }],
    ['junit', { outputFile: path.join(output, 'junit.xml') }],
  ],
  use: {
    baseURL,
    browserName: 'chromium',
    ...(channel && channel !== 'chromium' ? { channel } : {}),
    headless: true,
    viewport: { width: 1280, height: 800 },
    locale: 'en-US',
    timezoneId: 'UTC',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `"${process.execPath}" app/server.js`,
    cwd: root,
    url: baseURL,
    env: { QE_ENV: environment },
    reuseExistingServer: process.env.QE_REUSE_SERVER === 'true',
    timeout: 15_000,
  },
});
