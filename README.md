<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/d940b9c4-c684-4d48-a9be-deff5dcf5dd1

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Run the app on localhost:
   `npm run dev`

For iPad testing on a trusted Wi-Fi network, replace WIFI_IP with the
computer's Wi-Fi address and run `npm run dev -- --host WIFI_IP --port 3001 --strictPort`.
Stop the test server when finished. Keep the development server off the public internet.

## Cloudflare Pages

Use `npm run build` and publish only `dist`. The game needs no API keys or
environment variables. Vite copies `public/_headers` into the build. The policy
permits the game's own assets and blocks framing and third-party scripts.
