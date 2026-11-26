import { notFound } from "next/navigation";
import ProductForm from "@/components/admin/ProductForm";
import { updateProduct } from "@/app/admin/actions";
import { queryOne } from "@/lib/db";
import type { ProductRow } from "@/lib/products";

export const dynamic = "force-dynamic";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const product = await queryOne<ProductRow>(
    `SELECT id, slug, name, category, price, currency, sizes, inventory, low_stock_threshold, description, images, image_alt, material, video_url, status, featured, sort_order, created_at, updated_at
     FROM products
     WHERE id = $1`,
    [id]
  );

  if (!product) {
    notFound();
  }

  return (
    <div>
      <h1 className="font-display text-3xl text-ink">Edit product</h1>
      <div className="mt-6 max-w-3xl rounded-lg border border-paper-line bg-white p-6">
        <ProductForm
          product={product}
          action={updateProduct.bind(null, id)}
        />
      </div>
    </div>
  );
}
