# Drunken Goddess Reflux · Steam player counts

[Daily peaks CSV](data/daily-peaks.csv) · [Live player count and charts](https://drunkenreflux.com/) · [Data sources and methodology](https://drunkenreflux.com/about)

A Cloudflare Worker samples Steam App **4150720** every 15 minutes and stores successful readings in D1. This repository pairs the collector with a CSV of observed daily peaks, starting December 12, 2026. The first reading was at 08:39 UTC that day.

For example, on December 13 the highest of 96 readings was **80,937** concurrent players. On December 14 the highest was **63,089**, also from 96 readings. Both days cover the same UTC time window.

## Reading the CSV

| Field | Meaning |
| --- | --- |
| date_utc | Calendar date, from 00:00 UTC up to the next midnight |
| peak_players | Maximum concurrent Steam player count among that day's successful readings |
| samples | Number of distinct 15-minute intervals represented |
| coverage | full for 96 intervals, partial for 1–95 |

Steam's [GetNumberOfCurrentPlayers](https://partner.steamgames.com/doc/webapi/ISteamUserStats#GetNumberOfCurrentPlayers) returns a point-in-time count. It does not measure sales, unique players or daily active users. A peak between readings can go unseen. Even a full day covers 96 observations only.

The collector timestamps successful responses and keeps the first stored reading in each UTC quarter-hour. A failed request leaves a gap. Days without data are omitted. The CSV excludes the current UTC day and contains only our own collector's readings. The website also shows a separate launch archive and third-party records. A rolling 24-hour peak can span two calendar days.

## Reproduce the data

[GitHub Actions](https://github.com/Samguo2025/drunken-goddess-reflux-steam-stats/actions/workflows/daily-peaks.yml) checks for updates daily at 00:17 UTC. It commits the CSV only when data changes. The current UTC day stays out of the file until it ends.

Run `node export.mjs` with Node.js 22 or newer. It reads the [public daily aggregates](https://steam-player-count.gl-ghua.workers.dev/v1/daily?days=366), merges them by date into the CSV and preserves older rows. No account or API key is needed. For a spot check, group the [last 31 days of observations](https://steam-player-count.gl-ghua.workers.dev/v1/history?hours=744) by UTC date and compare each count and maximum.

## Run a separate collector

1. Install Wrangler and authenticate with your own Cloudflare account.
2. Run `npx wrangler d1 create reflux-steam-stats`. Copy `wrangler.example.toml` to `wrangler.toml` and replace the placeholder with your own database ID.
3. Run `npx wrangler d1 execute reflux-steam-stats --remote --file=schema.sql`, then `npx wrangler deploy`.
4. After the next scheduled run, check `/v1/health` and `/v1/current` on your Worker. To export your own readings, change the URL in `export.mjs` and use a separate CSV.

The published Worker uses scheduled writes and read-only HTTP endpoints. Production credentials and manual collection controls are excluded.

## Cite a result

Open the CSV on GitHub, press **y** for a link pinned to the commit, and include the UTC date, peak and sample count. For example:

> Drunken Reflux, *Drunken Goddess Reflux Steam player counts*, App 4150720, 2026-12-13 UTC. Observed peak 80,937 across 96 samples.

Independent community project. No affiliation with Valve, the developer or the publisher.
