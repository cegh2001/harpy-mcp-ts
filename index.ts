import { completable, MCPServer } from "mcp-use";
import { z } from "zod";
import { fetchHarpyJson } from "./src/harpy-client.js";
import {
  compareProductPricesInputSchema,
  findBestPlacesInputSchema,
  getMarketOverviewInputSchema,
  regionFilterSchema,
  searchProductsInputSchema,
  VALID_REGIONS,
} from "./src/schemas.js";

const server = new MCPServer({
  name: "harpy-mcp-ts",
  title: "Harpy Radar MCP Server (TypeScript)",
  version: "0.1.0",
  description:
    "Read-only MCP server exposing Venezuelan basic-basket prices, BCV/parallel FX rates, anomaly digests, and shopping optimization from Harpy Radar.",
});

function jsonResourceResult(uri: URL, payload: unknown) {
  return {
    contents: [
      {
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function jsonToolSuccess(payload: unknown) {
  const structured =
    typeof payload === "object" && payload !== null && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : { result: payload };
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
    structuredContent: structured,
  };
}

function jsonToolError(payload: unknown) {
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
  };
}

function normalizeParamString(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

// ---------------------------------------------------------------------------
// Static Resources (4)
// ---------------------------------------------------------------------------

server.resource(
  {
    name: "catalog-items",
    uri: "harpy://catalog/items",
    title: "Canonical Basket Catalog (41 Items)",
    description:
      "All 41 canonical Venezuelan basic-basket products with slugs, categories, base units, monthly weights, and search terms.",
    mimeType: "application/json",
  },
  async (uri) => {
    const res = await fetchHarpyJson("/api/catalog");
    return jsonResourceResult(uri, res.ok ? res.data : res.errorPayload);
  }
);

server.resource(
  {
    name: "rates-latest",
    uri: "harpy://rates/latest",
    title: "Latest BCV & Parallel Exchange Rates",
    description:
      "Latest official BCV USD/EUR exchange rate, parallel market rate, gap percentage, and 30-day history.",
    mimeType: "application/json",
  },
  async (uri) => {
    const res = await fetchHarpyJson("/api/rates");
    return jsonResourceResult(uri, res.ok ? res.data : res.errorPayload);
  }
);

server.resource(
  {
    name: "anomalies-latest",
    uri: "harpy://anomalies/latest",
    title: "Daily Price Anomaly Digest & Flagged Items",
    description:
      "Latest daily AI anomaly digest explaining wide cross-retailer price spreads alongside flagged products and outlier counts.",
    mimeType: "application/json",
  },
  async (uri) => {
    const res = await fetchHarpyJson("/api/anomalies");
    return jsonResourceResult(uri, res.ok ? res.data : res.errorPayload);
  }
);

server.resource(
  {
    name: "system-health",
    uri: "harpy://system/health",
    title: "System & Worker Connector Health",
    description:
      "Database connectivity and latest worker job heartbeats across FX sync, retailer scrapers, and anomaly arbitration.",
    mimeType: "application/json",
  },
  async (uri) => {
    const res = await fetchHarpyJson("/api/health");
    return jsonResourceResult(uri, res.ok ? res.data : res.errorPayload);
  }
);

// ---------------------------------------------------------------------------
// URI Template Resources (2) with Completions
// ---------------------------------------------------------------------------

server.resourceTemplate(
  {
    name: "basket-by-region",
    uriTemplate: "harpy://basket/{region}",
    title: "Monthly Basket Index by Region",
    description:
      "Full 41-item basket index snapshot (raw, robust without outliers, median, average, OVF benchmark delta) filtered by region ('all', 'la-guaira', 'caracas').",
    mimeType: "application/json",
    complete: {
      region: [...VALID_REGIONS],
    },
  },
  async (uri, params) => {
    const rawRegion = normalizeParamString(params.region);
    const parsedRegion = regionFilterSchema.safeParse(rawRegion);
    if (!parsedRegion.success) {
      return jsonResourceResult(uri, {
        error: "INVALID_REGION",
        received: rawRegion,
        allowed: VALID_REGIONS,
      });
    }
    const res = await fetchHarpyJson(
      `/api/basket?region=${encodeURIComponent(parsedRegion.data)}`
    );
    return jsonResourceResult(uri, res.ok ? res.data : res.errorPayload);
  }
);

server.resourceTemplate(
  {
    name: "product-detail",
    uriTemplate: "harpy://products/{slug}",
    title: "Canonical Product Price Comparison",
    description:
      "Detailed cross-retailer price comparison, product tiers, outlier flags, alternative SKUs, and 30-day history for a canonical slug.",
    mimeType: "application/json",
    complete: {
      slug: async (value) => {
        const res = await fetchHarpyJson<{
          items?: Array<{ slug: string }>;
        }>("/api/catalog");
        if (!res.ok || !Array.isArray(res.data.items)) return [];
        const prefix = value.trim().toLowerCase();
        return res.data.items
          .map((item) => item.slug)
          .filter((slug) => slug.toLowerCase().startsWith(prefix))
          .slice(0, 50);
      },
    },
  },
  async (uri, params) => {
    const slug = normalizeParamString(params.slug);
    const res = await fetchHarpyJson(
      `/api/products/${encodeURIComponent(slug)}`
    );
    return jsonResourceResult(uri, res.ok ? res.data : res.errorPayload);
  }
);

// ---------------------------------------------------------------------------
// Tools (4, read-only, mutually exclusive routing)
// ---------------------------------------------------------------------------

server.tool(
  {
    name: "find_best_places_to_buy",
    description:
      "Finds the cheapest store(s) to buy one or more products, comparing the best single store vs. optimal split across chains. Accepts free-text product names (e.g. 'harina PAN', 'aceite') OR canonical slugs directly — call this IMMEDIATELY without calling search_products first. Map local cities to region (Maiquetía/Vargas -> 'la-guaira', Distrito Capital -> 'caracas'). Use for any 'where is it cheapest to buy X?' or shopping list question. Do NOT use for category browsing or price history.",
    inputSchema: findBestPlacesInputSchema,
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async (input) => {
    const res = await fetchHarpyJson<{
      region?: string;
      resolvedItems?: unknown[];
      unmatchedItems?: unknown[];
    }>("/api/shopping/best-places", {
      method: "POST",
      body: JSON.stringify(input),
    });
    if (!res.ok) return jsonToolError(res.errorPayload);
    const resolved = res.data.resolvedItems ?? [];
    const unmatched = res.data.unmatchedItems ?? [];
    if (resolved.length === 0 && unmatched.length > 0) {
      return jsonToolError({
        error: "NO_MATCHING_PRODUCTS",
        region: res.data.region ?? input.region,
        unmatchedItems: unmatched,
        availableSlugsHint:
          "Read resource harpy://catalog/items for all 41 valid slugs.",
        nextAction:
          "Retry find_best_places_to_buy using a valid canonical slug or Spanish product name from suggestions.",
      });
    }
    return jsonToolSuccess(res.data);
  }
);

server.tool(
  {
    name: "search_products",
    description:
      "Browses and filters the 41-item canonical catalog by keyword, category, region, tier, or stock (compact payload). Use ONLY for exploratory discovery (e.g. 'what proteins are tracked?', 'list basic-tier grains'). Do NOT use to look up slugs before find_best_places_to_buy, and do NOT use for 'where should I buy X?' questions.",
    inputSchema: searchProductsInputSchema,
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async (input) => {
    const qs = new URLSearchParams({
      compact: "true",
      region: input.region,
      category: input.category,
      tier: input.tier,
      onlyInStock: String(input.onlyInStock),
    });
    if (input.q) qs.set("q", input.q);
    const res = await fetchHarpyJson(`/api/products?${qs.toString()}`);
    return res.ok ? jsonToolSuccess(res.data) : jsonToolError(res.errorPayload);
  }
);

server.tool(
  {
    name: "compare_product_prices",
    description:
      "Compares all supermarket offers, package sizes, product tiers, outlier flags, and 30-day history for one exact canonical product slug. Use ONLY when the user wants a detailed comparison of brands, presentations, or price history for a single specific item. Do NOT use to find where a shopping list is cheapest (use find_best_places_to_buy) and do NOT use for category browsing (use search_products). If the slug does not exist, returns isError: true with structured suggestions to retry automatically.",
    inputSchema: compareProductPricesInputSchema,
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async (input) => {
    const qs = new URLSearchParams({
      region: input.region,
      tier: input.tier,
      onlyInStock: String(input.onlyInStock),
    });
    const res = await fetchHarpyJson(
      `/api/products/${encodeURIComponent(input.slug)}?${qs.toString()}`
    );
    return res.ok ? jsonToolSuccess(res.data) : jsonToolError(res.errorPayload);
  }
);

server.tool(
  {
    name: "get_market_overview",
    description:
      "Returns a compact snapshot of BCV/parallel FX rates, exchange gap, robust monthly basket cost, top anomalous products, and today's AI anomaly digest. Use for macro market questions ('how is the basket today?', 'what is the BCV rate?', 'why is price dispersion high?'). Do NOT use to find where to buy individual items.",
    inputSchema: getMarketOverviewInputSchema,
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async (input) => {
    const res = await fetchHarpyJson(
      `/api/overview?region=${encodeURIComponent(input.region)}`
    );
    return res.ok ? jsonToolSuccess(res.data) : jsonToolError(res.errorPayload);
  }
);

// ---------------------------------------------------------------------------
// Prompt (1) for testing MCP Prompts + completable() in Inspector
// ---------------------------------------------------------------------------

server.prompt(
  {
    name: "shopping-advisor",
    description:
      "Guided shopping advisor prompt using Harpy Radar prices in a chosen Venezuelan region.",
    schema: z.object({
      items: z.string().describe("Comma-separated shopping items"),
      region: completable(z.string(), [...VALID_REGIONS]),
    }),
  },
  async ({ items, region }) => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: `Encuentra las mejores cadenas para comprar (${items}) en la región "${region}" usando find_best_places_to_buy y explica el ahorro entre compra dividida vs. una sola tienda.`,
        },
      },
    ],
  })
);

export default server;
