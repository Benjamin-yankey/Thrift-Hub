import { query, queryOne } from "@/lib/db";
import { PLACEHOLDER_IMAGE, type Product, type ProductStatus } from "@/lib/site";

/** Row shape as it comes back from `products` in Aiven PostgreSQL. */
export interface ProductRow {
  id: string;
  slug: string;
  name: string;
  category: string;
  price: number;
  currency: string;
  sizes: string[];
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

const PRODUCT_COLUMNS =
  "id, slug, name, category, price, currency, sizes, description, images, image_alt, material, video_url, status, featured, sort_order, created_at, updated_at";

function rotationFor(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  const magnitude = (Math.abs(hash) % 26) / 10;
  const sign = hash % 2 === 0 ? 1 : -1;
  return Number((magnitude * sign).toFixed(2));
}

function toProduct(row: ProductRow): Product {
  return {
    id: row.slug,
    name: row.name,
    category: row.category,
    price: Number(row.price),
    currency: "GHS",
    description: row.description,
    sizes: row.sizes || [],
    status: row.status,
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
      `SELECT ${PRODUCT_COLUMNS} FROM products WHERE featured = true ORDER BY sort_order ASC`
    );
    return rows.map(toProduct);
  } catch (error: any) {
    console.error("Failed to load featured products:", error?.message || error);
    return [];
  }
}

export async function getAllProducts(): Promise<Product[]> {
  try {
    const rows = await query<ProductRow>(
      `SELECT ${PRODUCT_COLUMNS} FROM products ORDER BY sort_order ASC`
    );
    return rows.map(toProduct);
  } catch (error: any) {
    console.error("Failed to load products:", error?.message || error);
    return [];
  }
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  try {
    const row = await queryOne<ProductRow>(
      `SELECT ${PRODUCT_COLUMNS} FROM products WHERE slug = $1`,
      [slug]
    );
    if (!row) return null;
    return toProduct(row);
  } catch (error: any) {
    console.error("Failed to load product:", error?.message || error);
    return null;
  }
}
