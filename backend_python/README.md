# Backend (Python + FastAPI)

Async HTTP API that fetches PIB press releases for a date using **httpx** and **selectolax**, summarizes article text, and caches completed days as JSON.

## Prerequisites

- Python 3.10 or newer.

## Setup and install

Create a virtual environment (recommended), then install pinned dependencies:

```bash
cd backend_python
python -m venv .venv
```

Activate the venv:

- **Windows (PowerShell):** `.venv\Scripts\Activate.ps1`
- **macOS/Linux:** `source .venv/bin/activate`

```bash
pip install -r requirements.txt
```

### Pinned versions (as in `requirements.txt`)

| Package | Version |
|---------|---------|
| fastapi | 0.135.3 |
| uvicorn[standard] | 0.44.0 |
| httpx | 0.28.1 |
| selectolax | 0.4.7 |
| rich | 14.3.3 |

## Run (development)

**Option A — Uvicorn CLI (recommended)**

```bash
uvicorn main:app --reload
```

Default address: **`http://127.0.0.1:8000`**.

**Option B — run `main.py`**

```bash
python main.py
```

This starts Uvicorn with reload using the app defined in [`main.py`](main.py).

## API

### `GET /`

Health check. Returns JSON such as `{ "message": "PIB API is running" }`.

### `GET /articles`

Returns **all** articles found for the requested date (unlike the Node backend, which returns at most 10 in its HTTP route).

**Query parameters**

- **`date`** (required) — `YYYY-MM-DD`.

**Success (200)** — JSON body:

- `date` — requested date string
- `count` — number of articles
- `articles` — array of objects with: `date`, `sub_heading`, `title`, `subtitle`, `content`, `summary`, `link`

**Errors**

- **400** — invalid `date` format. FastAPI returns a `detail` message.

Interactive OpenAPI docs: **`http://127.0.0.1:8000/docs`** (Swagger UI) when the server is running.

## Caching

Files are written under [`cache/`](cache/) as `pib_YYYY-MM-DD.json`. Cache is read only for dates **strictly before today**; today is always fetched fresh.

## Implementation notes

- [`pib_service.py`](pib_service.py) contains scraping, summarization, and cache helpers. It uses **`rich`** for debug-style `print` output during requests.
