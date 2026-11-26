import { query, queryOne } from "@/lib/db";
import { PLACEHOLDER_IMAGE, type Product, type ProductStatus } from "@/lib/site";

/** Row shape as it comes back from `products` in Aiven PostgreSQL. */
export interface ProductRow {
  id: string;
  slug: string;
  name: string;
  category: string;
  price: number;
  sale_price?: number | string | null;
  currency: string;
  sizes: string[];
  inventory: Record<string, number>;
  low_stock_threshold: number;
  description: string;
  images: string[];
  image_alt: string;
  material: string;
  video_url: string;
  status: ProductStatus;
  featured: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

const PRODUCT_COLUMNS = `
  p.id, p.slug, p.name, p.category, p.price, p.currency, p.sizes,
  p.inventory, p.low_stock_threshold, p.description, p.images, p.image_alt,
  p.material, p.video_url, p.status, p.featured, p.sort_order,
  p.created_at, p.updated_at,
  (
    SELECT promo.sale_price
    FROM promotions promo
    WHERE promo.product_id = p.id
      AND promo.active = true
      AND promo.starts_at <= now()
      AND promo.ends_at > now()
    ORDER BY promo.sale_price ASC
    LIMIT 1
  ) AS sale_price`;

function rotationFor(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  const magnitude = (Math.abs(hash) % 26) / 10;
  const sign = hash % 2 === 0 ? 1 : -1;
  return Number((magnitude * sign).toFixed(2));
}

function logProductQueryError(label: string, error: unknown) {
  console.error(label, error instanceof Error ? error.message : error);
}

function toProduct(row: ProductRow): Product {
  const regularPrice = Number(row.price);
  const salePrice = row.sale_price == null ? null : Number(row.sale_price);
  const inventory = row.inventory ?? {};
  const stockBySize = (row.sizes ?? []).map((size) =>
    Math.max(0, Number(inventory[size] ?? 0))
  );
  const stockTotal = stockBySize.reduce((total, quantity) => total + quantity, 0);
  const status =
    row.status === "coming-soon" || (row.sizes ?? []).length === 0
      ? row.status
      : stockTotal === 0
        ? "sold-out"
        : row.status !== "new"
          ? row.status
          : stockTotal === 1
            ? "last-one"
            : stockTotal <= Number(row.low_stock_threshold ?? 1)
              ? "low-stock"
              : "new";

  return {
    id: row.slug,
    name: row.name,
    category: row.category,
    price: salePrice !== null && salePrice < regularPrice ? salePrice : regularPrice,
    regularPrice,
    currency: "GHS",
    description: row.description,
    sizes: (row.sizes || []).filter((size) => Number(inventory[size] ?? 0) > 0),
    status,
    images: row.images && row.images.length > 0 ? row.images : [PLACEHOLDER_IMAGE],
    imageAlt: row.image_alt || row.name,
    material: row.material || "",
    videoUrl: row.video_url || null,
    rotate: rotationFor(row.id),
  };
}

export async function getFeaturedProducts(): Promise<Product[]> {
  try {
    const rows = await query<ProductRow>(
      `SELECT ${PRODUCT_COLUMNS} FROM products p WHERE p.featured = true ORDER BY p.sort_order ASC`
    );
    return rows.map(toProduct);
  } catch (error: unknown) {
    logProductQueryError("Failed to load featured products:", error);
    return [];
  }
}

export async function getAllProducts(): Promise<Product[]> {
  try {
    const rows = await query<ProductRow>(
      `SELECT ${PRODUCT_COLUMNS} FROM products p ORDER BY p.sort_order ASC`
    );
    return rows.map(toProduct);
  } catch (error: unknown) {
    logProductQueryError("Failed to load products:", error);
    return [];
  }
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  try {
    const row = await queryOne<ProductRow>(
      `SELECT ${PRODUCT_COLUMNS} FROM products p WHERE p.slug = $1`,
      [slug]
    );
    if (!row) return null;
    return toProduct(row);
  } catch (error: unknown) {
    logProductQueryError("Failed to load product:", error);
    return null;
  }
}
