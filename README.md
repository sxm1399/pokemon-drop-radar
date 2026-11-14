# Pokémon Drop Radar

A one-page tracker for Pokémon TCG drops, drawings and restocks (Delta Reign, 30th Celebration and UPCs) across Walmart, Costco, Target, GameStop, Sam's Club and more, plus MSRP vs market price charts and a ZIP-code "Near me" tab with friend stock reports.

- `public/index.html` is the whole page (HTML, CSS, JS and data in one file). All data lives in the `DATA` object near the top of the script.
- `netlify/functions/reports.mts` is the `/api/reports` endpoint: friends post "in stock / sold out" reports by ZIP, stored in Netlify Blobs and grouped by the first 3 digits of the ZIP. Reports older than 3 days are hidden and cleaned up.
- Deployed on Netlify from this repo (`netlify.toml` publishes `public/`).
