# Harpy Radar MCP Server (TypeScript)

Read-only [Model Context Protocol (MCP)](https://modelcontextprotocol.io) server built with `mcp-use` and Zod, wrapping the Harpy Radar REST API (`http://localhost:3000`) as a thin protocol adapter.

## Setup

```bash
pnpm install
```

Optional environment variables (see `.env.example`):

- `HARPY_API_BASE_URL` (default: `http://localhost:3000`)

## Development & Inspectors

Start the MCP server + built-in `mcp-use` Inspector:

```bash
pnpm dev -- --port 3002
```

Launch the official MCP Inspector (`@modelcontextprotocol/inspector`, which also lists URI Resource Templates and Completions) against a running server:

```bash
pnpm run inspector:official
```

Typecheck and production build:

```bash
pnpm typecheck
pnpm build
```

## Capabilities

### Resources (`harpy://`)

- `harpy://catalog/items` — 41 canonical Venezuelan basic-basket products
- `harpy://rates/latest` — Latest BCV official & parallel FX rates + 30-day history
- `harpy://anomalies/latest` — Latest daily AI anomaly digest & flagged products
- `harpy://system/health` — Database & worker job heartbeats
- `harpy://basket/{region}` — Regional basket index (`all`, `la-guaira`, `caracas`) with completions
- `harpy://products/{slug}` — Cross-retailer comparison & 30-day history with slug completions

### Tools (read-only)

- `find_best_places_to_buy` — Single-store vs. split-store shopping optimization (accepts free-text or slugs)
- `search_products` — Catalog discovery by keyword, category, region, tier, and stock
- `compare_product_prices` — Cross-retailer comparison for one exact slug (returns `isError: true` + suggestions on unknown slug)
- `get_market_overview` — Compact BCV/parallel rates, robust basket index, and daily anomaly digest

### Prompts

- `shopping-advisor` — Guided shopping comparison prompt with region autocomplete
