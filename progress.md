Original prompt: пересобери быстренько, обнови сам репо, и залей там гитхаб страницу для теста

Mobile Pages test using the existing singleplayer engine, isolated from desktop and multiplayer.

Build from repository root with `node mini/build.mjs` after npm ci. Use --committed to exclude uncommitted changes in packages and apps. Pages serves docs/. Telegram launch uses the WebApp SDK. No bot credentials, server or multiplayer required for solo play.

Verified in Chrome at 390x844: country selection, budget action, reload, alliance proposal, month 12, restart. Remaining: real Telegram WebView test and bot setup.
