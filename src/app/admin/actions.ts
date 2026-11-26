"use server";

/**
 * All product mutations for the admin CMS backed by Aiven PostgreSQL.
 * Each action re-checks the caller's admin session before mutating.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { getAdminUser, signOutAdmin } from "@/lib/auth";
import type { ProductStatus } from "@/lib/site";

const STATUSES: ProductStatus[] = [
  "new",
  "low-stock",
  "last-one",
  "sold-out",
  "coming-soon",
];

export type ProductFormState = {
  status: "idle" | "error";
  message: string;
};

async function requireAdmin() {
  const user = await getAdminUser();
  if (!user) {
    redirect("/admin/login");
  }
}

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-+|-+$)/g, "");
}

async function deleteStorageObjects(urls: string[]) {
  for (const url of urls) {
    const match = url.match(/\/api\/media\/([a-zA-Z0-9_-]+)/);
    if (match) {
      const cleanId = match[1].split(".")[0];
      await query("DELETE FROM media WHERE id = $1", [cleanId]).catch(() => {});
    }
  }
}

function parseProductForm(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const slugInput = String(formData.get("slug") ?? "").trim();
  const slug = slugify(slugInput || name);
  const category =
    String(formData.get("category") ?? "").trim() || "uncategorized";
  const price = Number(formData.get("price"));
  const currency = String(formData.get("currency") ?? "GHS").trim() || "GHS";
  const sizes = String(formData.get("sizes") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const description = String(formData.get("description") ?? "");
  const material = String(formData.get("material") ?? "").trim();
  const images = formData.getAll("images").map(String).filter(Boolean);
  const imageAlt = String(formData.get("image_alt") ?? "").trim();
  const videoUrl = String(formData.get("video_url") ?? "").trim();
  const statusRaw = String(formData.get("status") ?? "new");
  const status = (
    STATUSES.includes(statusRaw as ProductStatus) ? statusRaw : "new"
  ) as ProductStatus;
  const featured = formData.get("featured") === "on";
  const sortOrderRaw = formData.get("sort_order");
  const sortOrder =
    sortOrderRaw !== null && String(sortOrderRaw).trim() !== ""
      ? Number(sortOrderRaw)
      : null;

  if (!name) throw new Error("Name is required.");
  if (!slug) throw new Error("Could not derive a slug from that name.");
  if (!Number.isFinite(price) || price < 0) {
    throw new Error("Price must be a non-negative number.");
  }

  return {
    name,
    slug,
    category,
    price,
    currency,
    sizes,
    description,
    material,
    images,
    imageAlt,
    videoUrl,
    status,
    featured,
    sortOrder,
  };
}

export async function createProduct(
  _prevState: ProductFormState,
  formData: FormData
): Promise<ProductFormState> {
  await requireAdmin();

  let data;
  try {
    data = parseProductForm(formData);
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Invalid form data.",
    };
  }

  let sortOrder = data.sortOrder;
  if (sortOrder === null) {
    const maxRow = await queryOne<{ sort_order: number }>(
      "SELECT sort_order FROM products ORDER BY sort_order DESC LIMIT 1"
    );
    sortOrder = (maxRow?.sort_order ?? 0) + 1;
  }

  try {
    await query(
      `INSERT INTO products (slug, name, category, price, currency, sizes, description, material, images, image_alt, video_url, status, featured, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        data.slug,
        data.name,
        data.category,
        data.price,
        data.currency,
        data.sizes,
        data.description,
        data.material,
        data.images,
        data.imageAlt,
        data.videoUrl,
        data.status,
        data.featured,
        sortOrder,
      ]
    );
  } catch (error: any) {
    return {
      status: "error",
      message:
        error.code === "23505"
          ? "That slug is already in use by another product."
          : error.message || "Failed to create product.",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/shop");
  redirect("/admin");
}

export async function updateProduct(
  id: string,
  _prevState: ProductFormState,
  formData: FormData
): Promise<ProductFormState> {
  await requireAdmin();

  let data;
  try {
    data = parseProductForm(formData);
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Invalid form data.",
    };
  }

  const existing = await queryOne<{ slug: string; images: string[]; video_url: string }>(
    "SELECT slug, images, video_url FROM products WHERE id = $1",
    [id]
  );

  const removedImages: string[] = (existing?.images ?? []).filter(
    (url: string) => !data.images.includes(url)
  );
  const removedVideo: string[] =
    existing?.video_url && existing.video_url !== data.videoUrl
      ? [existing.video_url]
      : [];
  await deleteStorageObjects([...removedImages, ...removedVideo]);

  try {
    if (data.sortOrder !== null) {
      await query(
        `UPDATE products SET
           slug = $1, name = $2, category = $3, price = $4, currency = $5,
           sizes = $6, description = $7, material = $8, images = $9, image_alt = $10,
           video_url = $11, status = $12, featured = $13, sort_order = $14
         WHERE id = $15`,
        [
          data.slug,
          data.name,
          data.category,
          data.price,
          data.currency,
          data.sizes,
          data.description,
          data.material,
          data.images,
          data.imageAlt,
          data.videoUrl,
          data.status,
          data.featured,
          data.sortOrder,
          id,
        ]
      );
    } else {
      await query(
        `UPDATE products SET
           slug = $1, name = $2, category = $3, price = $4, currency = $5,
           sizes = $6, description = $7, material = $8, images = $9, image_alt = $10,
           video_url = $11, status = $12, featured = $13
         WHERE id = $14`,
        [
          data.slug,
          data.name,
          data.category,
          data.price,
          data.currency,
          data.sizes,
          data.description,
          data.material,
          data.images,
          data.imageAlt,
          data.videoUrl,
          data.status,
          data.featured,
          id,
        ]
      );
    }
  } catch (error: any) {
    return {
      status: "error",
      message:
        error.code === "23505"
          ? "That slug is already in use by another product."
          : error.message || "Failed to update product.",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/shop");
  revalidatePath(`/shop/${data.slug}`);
  if (existing?.slug && existing.slug !== data.slug) {
    revalidatePath(`/shop/${existing.slug}`);
  }
  redirect("/admin");
}

export async function deleteProduct(id: string) {
  await requireAdmin();

  try {
    const existing = await queryOne<{ slug: string; images: string[]; video_url: string }>(
      "SELECT slug, images, video_url FROM products WHERE id = $1",
      [id]
    );

    if (existing) {
      await deleteStorageObjects([
        ...(existing.images ?? []),
        ...(existing.video_url ? [existing.video_url] : []),
      ]);
    }

    await query("DELETE FROM products WHERE id = $1", [id]);

    revalidatePath("/admin");
    revalidatePath("/");
    revalidatePath("/shop");
    if (existing?.slug) {
      revalidatePath(`/shop/${existing.slug}`);
    }
  } catch (error: any) {
    console.error("Error in deleteProduct:", error);
    throw new Error(error?.message || "Failed to delete product from database.");
  }
}

export async function moveProduct(id: string, direction: "up" | "down") {
  await requireAdmin();

  const rows = await query<{ id: string; sort_order: number }>(
    "SELECT id, sort_order FROM products ORDER BY sort_order ASC"
  );

  const index = rows.findIndex((r) => r.id === id);
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (index === -1 || swapWith < 0 || swapWith >= rows.length) return;

  const a = rows[index];
  const b = rows[swapWith];

  await Promise.all([
    query("UPDATE products SET sort_order = $1 WHERE id = $2", [b.sort_order, a.id]),
    query("UPDATE products SET sort_order = $1 WHERE id = $2", [a.sort_order, b.id]),
  ]);

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/shop");
}

export async function setFeatured(id: string, featured: boolean) {
  await requireAdmin();
  await query("UPDATE products SET featured = $1 WHERE id = $2", [featured, id]);
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/shop");
}

export async function logout() {
  await signOutAdmin();
  redirect("/admin/login");
}
