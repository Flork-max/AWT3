import { defineConfig, devices } from '@playwright/test';
export default defineConfig({testDir:'./e2e',use:{baseURL:'http://127.0.0.1:3001',...devices['Desktop Chrome']},webServer:{command:'npm run dev -- --port 3001',url:'http://127.0.0.1:3001',reuseExistingServer:!process.env.CI,env:{DESKFLOW_API_URL:process.env.DESKFLOW_API_URL??'http://localhost:3000/api/v1'}}});
