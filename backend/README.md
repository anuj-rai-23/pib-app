# Backend (Node.js + TypeScript)

Express HTTP API that scrapes PIB listings and article pages using **axios** and **cheerio**, applies a simple extractive summary to body text, and caches completed days on disk.

## Prerequisites

- Node.js (LTS recommended) and npm.

## Setup and install

From this directory:

```bash
npm install
```

## Run (development)

```bash
npm run dev
```

This runs [`server.ts`](server.ts) with **ts-node-dev**. The server listens on **port 3000** (`http://localhost:3000`).

## Typecheck / compile (optional)

[`tsconfig.json`](tsconfig.json) emits JavaScript to `dist/`:

```bash
npx tsc
```

For production you would typically run the compiled output with Node instead of `ts-node-dev`.

## API

### `GET /api/pib`

Returns up to **10** articles for the requested calendar date (the route slices the full list before fetching details).

**Query parameters**

- **`date`** (required) — `YYYY-MM-DD`.

**Success (200)** — JSON body:

- `success` — `true`
- `date` — normalized date string (`YYYY-MM-DD`)
- `total` — number of articles returned (at most 10)
- `articles` — array of objects:
  - `subHeading` — ministry/category line from the listing
  - `title` — article title (from detail page when available)
  - `subtitle` — subtitle when present
  - `summary` — short extractive summary (up to 2 sentences in this route)
  - `content` — full paragraph text from the article body
  - `sourceUrl` — PIB URL for the article

**Errors**

- **400** — missing `date`, or unparseable date. Body: `{ "success": false, "error": "<message>" }`.
- **500** — scrape or processing failure. Body: `{ "success": false, "error": "Failed to fetch PIB articles" }`.

CORS is enabled for browser clients.

## Caching

JSON files are stored under [`cache/`](cache/) as `pib_YYYY-MM-DD.json`. Cache is used only when the requested date is **before today**; same-day requests are always fetched live.

## Stack

- Express 5, TypeScript, ts-node-dev  
- axios, cheerio, cors  

`package.json` also lists **puppeteer**; the current [`server.ts`](server.ts) implementation does not use it for the `/api/pib` flow.
