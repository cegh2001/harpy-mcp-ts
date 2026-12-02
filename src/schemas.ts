import { z } from "zod";

export const VALID_REGIONS = ["all", "la-guaira", "caracas"] as const;

export const regionFilterSchema = z
  .enum(VALID_REGIONS)
  .default("all")
  .describe(
    "Geographic region filter. Map 'Maiquetía', 'Catia La Mar', 'Vargas', or 'La Guaira' to 'la-guaira'; 'Caracas' or 'Distrito Capital' to 'caracas'; otherwise 'all'."
  );

export const tierFilterSchema = z
  .enum(["all", "basic", "standard", "premium_imported"])
  .default("all")
  .describe(
    "Product quality/price tier filter: 'basic' (economy/local budget), 'standard' (mainstream national brands), 'premium_imported' (imported/gourmet), or 'all' (includes untagged SKUs)."
  );

export const categoryFilterSchema = z
  .enum([
    "all",
    "grains_flours",
    "legumes",
    "oils_fats",
    "dairy_eggs",
    "proteins",
    "pantry",
    "personal_care",
    "household_cleaning",
  ])
  .default("all")
  .describe("Canonical Venezuelan basic-basket category filter.");

export const findBestPlacesInputSchema = z.object({
  items: z
    .array(
      z.object({
        queryOrSlug: z
          .string()
          .trim()
          .min(1)
          .max(120)
          .describe(
            "Free-text Spanish product name (e.g. 'harina PAN', 'aceite', 'arroz') OR canonical slug directly."
          ),
        quantity: z
          .number()
          .finite()
          .positive()
          .max(100)
          .default(1)
          .describe("Quantity in product base units (kg, l, or unit)."),
      })
    )
    .min(1)
    .max(25)
    .describe("One or more items the user wants to price and buy."),
  region: regionFilterSchema,
  tier: tierFilterSchema,
  excludeOutliers: z
    .boolean()
    .default(true)
    .describe("Exclude statistical MAD price outliers when recommending stores."),
  onlyInStock: z
    .boolean()
    .default(true)
    .describe("Consider only in-stock retailer offers."),
});

export const searchProductsInputSchema = z.object({
  q: z
    .string()
    .trim()
    .max(120)
    .optional()
    .describe("Optional substring filter by product name or slug."),
  category: categoryFilterSchema,
  region: regionFilterSchema,
  tier: tierFilterSchema,
  onlyInStock: z
    .boolean()
    .default(false)
    .describe("When true, exclude products with zero in-stock offers."),
});

export const compareProductPricesInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .describe(
      "Exact canonical product slug (e.g. 'harina-maiz-precocida', 'arroz-blanco', 'atun-lata'). If unknown, a 404 returns valid slug suggestions."
    ),
  region: regionFilterSchema,
  tier: tierFilterSchema,
  onlyInStock: z
    .boolean()
    .default(false)
    .describe("When true, show only in-stock retailer offers."),
});

export const getMarketOverviewInputSchema = z.object({
  region: regionFilterSchema,
});
