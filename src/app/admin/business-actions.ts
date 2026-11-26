"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminUser } from "@/lib/auth";
import { ORDER_STATUSES, type BusinessActionState, type OrderStatus } from "@/lib/business";
import { query, queryOne, withTransaction } from "@/lib/db";

async function requireAdmin() {
  const user = await getAdminUser();
  if (!user) redirect("/admin/login");
  return user;
}

function inventoryObject(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).map(([size, quantity]) => [
      size,
      Math.max(0, Number(quantity) || 0),
    ])
  );
}

function formError(error: unknown, fallback: string): BusinessActionState {
  return {
    status: "error",
    message: error instanceof Error ? error.message : fallback,
  };
}

function parseGhanaDateTime(value: string): Date {
  const parts = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::(\d{2}))?$/.exec(value);
  if (!parts) return new Date(Number.NaN);
  return new Date(`${parts[1]}:${parts[2] ?? "00"}Z`);
}

export async function createOrder(
  _previousState: BusinessActionState,
  formData: FormData
): Promise<BusinessActionState> {
  const admin = await requireAdmin();
  const customerName = String(formData.get("customer_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "")
    .trim()
    .replace(/[^\d+]/g, "");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const [productId, size] = String(formData.get("product_size") ?? "").split("::");
  const quantity = Number(formData.get("quantity"));
  const notes = String(formData.get("notes") ?? "").trim();

  if (!customerName) return { status: "error", message: "Customer name is required." };
  if (phone.replace(/[^0-9]/g, "").length < 7) {
    return { status: "error", message: "Enter a valid phone number." };
  }
  if (!productId || !size) {
    return { status: "error", message: "Choose a product and size." };
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { status: "error", message: "Quantity must be at least one." };
  }

  try {
    await withTransaction(async (db) => {
      const product = await db.queryOne<{
        id: string;
        slug: string;
        name: string;
        price: number | string;
        sizes: string[];
        inventory: Record<string, number>;
      }>(
        `SELECT id, slug, name, price, sizes, inventory
         FROM products WHERE id = $1 FOR UPDATE`,
        [productId]
      );
      if (!product || !(product.sizes ?? []).includes(size)) {
        throw new Error("That product size is no longer available.");
      }

      const inventory = inventoryObject(product.inventory);
      const available = inventory[size] ?? 0;
      if (available < quantity) {
        throw new Error(`Only ${available} of size ${size} remain in stock.`);
      }

      const customer = await db.queryOne<{ id: string }>(
        `INSERT INTO customers (name, phone, email)
         VALUES ($1, $2, $3)
         ON CONFLICT (phone) DO UPDATE SET
           name = EXCLUDED.name,
           email = CASE WHEN EXCLUDED.email = '' THEN customers.email ELSE EXCLUDED.email END,
           updated_at = now()
         RETURNING id`,
        [customerName, phone, email]
      );
      if (!customer) throw new Error("Could not save the customer record.");

      const promotion = await db.queryOne<{ sale_price: number | string }>(
        `SELECT sale_price FROM promotions
         WHERE product_id = $1 AND active = true
           AND starts_at <= now() AND ends_at > now()
         ORDER BY sale_price ASC LIMIT 1`,
        [product.id]
      );
      const regularPrice = Number(product.price);
      const promoPrice = promotion ? Number(promotion.sale_price) : regularPrice;
      const unitPrice = promoPrice < regularPrice ? promoPrice : regularPrice;
      const updatedInventory = { ...inventory, [size]: available - quantity };

      await db.query(
        "UPDATE products SET inventory = $1::jsonb WHERE id = $2",
        [JSON.stringify(updatedInventory), product.id]
      );
      const order = await db.queryOne<{ id: string }>(
        `INSERT INTO orders
          (customer_id, product_id, product_name, product_slug, size, quantity,
           unit_price, total_amount, status, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9)
         RETURNING id`,
        [
          customer.id,
          product.id,
          product.name,
          product.slug,
          size,
          quantity,
          unitPrice,
          unitPrice * quantity,
          notes,
        ]
      );
      if (!order) throw new Error("Could not save the order.");

      await db.query(
        `INSERT INTO admin_activity (actor_email, action, entity_type, entity_id, summary)
         VALUES ($1, 'created', 'order', $2, $3)`,
        [admin.email, order.id, `Created an order for ${customerName}: ${product.name} (${size}) × ${quantity}.`]
      );
    });
  } catch (error) {
    return formError(error, "Could not create the order.");
  }

  revalidateBusinessPages();
  redirect("/admin/orders");
}

export async function updateOrderStatus(
  orderId: string,
  _previousState: BusinessActionState,
  formData: FormData
): Promise<BusinessActionState> {
  const admin = await requireAdmin();
  const status = String(formData.get("status") ?? "") as OrderStatus;
  if (!ORDER_STATUSES.includes(status)) {
    return { status: "error", message: "Choose a valid order status." };
  }

  try {
    await withTransaction(async (db) => {
      const order = await db.queryOne<{
        id: string;
        customer_name: string;
        product_name: string;
        product_id: string | null;
        size: string;
        quantity: number;
        status: OrderStatus;
      }>(
        `SELECT o.id, c.name AS customer_name, o.product_name, o.product_id,
                o.size, o.quantity, o.status
         FROM orders o JOIN customers c ON c.id = o.customer_id
         WHERE o.id = $1 FOR UPDATE OF o`,
        [orderId]
      );
      if (!order) throw new Error("Order not found.");
      if (order.status === status) return;

      const wasReserved = order.status !== "cancelled";
      const willBeReserved = status !== "cancelled";
      if (wasReserved !== willBeReserved && order.product_id) {
        const product = await db.queryOne<{
          sizes: string[];
          inventory: Record<string, number>;
        }>(
          "SELECT sizes, inventory FROM products WHERE id = $1 FOR UPDATE",
          [order.product_id]
        );
        if (product) {
          const inventory = inventoryObject(product.inventory);
          const current = inventory[order.size] ?? 0;
          if (willBeReserved && current < order.quantity) {
            throw new Error(`Only ${current} of size ${order.size} remain in stock.`);
          }
          inventory[order.size] = willBeReserved
            ? current - order.quantity
            : current + order.quantity;
          await db.query(
            "UPDATE products SET inventory = $1::jsonb WHERE id = $2",
            [JSON.stringify(inventory), order.product_id]
          );
        }
      }

      await db.query("UPDATE orders SET status = $1 WHERE id = $2", [status, orderId]);
      await db.query(
        `INSERT INTO admin_activity (actor_email, action, entity_type, entity_id, summary)
         VALUES ($1, 'status_changed', 'order', $2, $3)`,
        [admin.email, orderId, `Changed ${order.customer_name}’s ${order.product_name} order to ${status}.`]
      );
    });
  } catch (error) {
    return formError(error, "Could not update the order.");
  }

  revalidateBusinessPages();
  return { status: "success", message: "Order updated." };
}

export async function createPromotion(
  _previousState: BusinessActionState,
  formData: FormData
): Promise<BusinessActionState> {
  const admin = await requireAdmin();
  const productId = String(formData.get("product_id") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const salePrice = Number(formData.get("sale_price"));
  const startInput = String(formData.get("starts_at") ?? "");
  const endInput = String(formData.get("ends_at") ?? "");
  const startsAt = parseGhanaDateTime(startInput);
  const endsAt = parseGhanaDateTime(endInput);

  if (!productId || !title) {
    return { status: "error", message: "Choose a product and enter a promotion name." };
  }
  if (!Number.isFinite(salePrice) || salePrice < 0) {
    return { status: "error", message: "Sale price must be zero or more." };
  }
  if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || endsAt <= startsAt) {
    return { status: "error", message: "Enter a valid date range in Ghana time." };
  }

  try {
    await withTransaction(async (db) => {
      const product = await db.queryOne<{ name: string; price: number | string }>(
        "SELECT name, price FROM products WHERE id = $1 FOR UPDATE",
        [productId]
      );
      if (!product) throw new Error("That product no longer exists.");
      if (salePrice >= Number(product.price)) {
        throw new Error("Sale price must be lower than the regular price.");
      }
      const overlap = await db.queryOne<{ id: string }>(
        `SELECT id FROM promotions
         WHERE product_id = $1 AND active = true
           AND starts_at < $3 AND ends_at > $2
         LIMIT 1`,
        [productId, startsAt.toISOString(), endsAt.toISOString()]
      );
      if (overlap) throw new Error("This product already has a promotion during that time.");

      const promotion = await db.queryOne<{ id: string }>(
        `INSERT INTO promotions (product_id, title, sale_price, starts_at, ends_at)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [productId, title, salePrice, startsAt.toISOString(), endsAt.toISOString()]
      );
      if (!promotion) throw new Error("Could not save the promotion.");
      await db.query(
        `INSERT INTO admin_activity (actor_email, action, entity_type, entity_id, summary)
         VALUES ($1, 'created', 'promotion', $2, $3)`,
        [admin.email, promotion.id, `Scheduled “${title}” for ${product.name}.`]
      );
    });
  } catch (error) {
    return formError(error, "Could not create the promotion.");
  }

  revalidateBusinessPages();
  redirect("/admin/promotions");
}

export async function deactivatePromotion(promotionId: string) {
  const admin = await requireAdmin();
  const promotion = await queryOne<{ title: string; product_name: string }>(
    `UPDATE promotions p SET active = false
     FROM products product
     WHERE p.id = $1 AND product.id = p.product_id
     RETURNING p.title, product.name AS product_name`,
    [promotionId]
  );
  if (promotion) {
    await query(
      `INSERT INTO admin_activity (actor_email, action, entity_type, entity_id, summary)
       VALUES ($1, 'deactivated', 'promotion', $2, $3)`,
      [admin.email, promotionId, `Paused “${promotion.title}” for ${promotion.product_name}.`]
    );
  }
  revalidateBusinessPages();
}

function revalidateBusinessPages() {
  for (const path of [
    "/",
    "/shop",
    "/admin",
    "/admin/orders",
    "/admin/customers",
    "/admin/promotions",
    "/admin/activity",
  ]) {
    revalidatePath(path);
  }
}
