import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminUser } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAdminUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "Missing product id." }, { status: 400 });
  }

  try {
    const existing = await queryOne<{
      slug: string;
      images: string[];
      video_url: string;
    }>("SELECT slug, images, video_url FROM products WHERE id = $1", [id]);

    if (existing) {
      const mediaUrls = [
        ...(existing.images ?? []),
        ...(existing.video_url ? [existing.video_url] : []),
      ];
      for (const url of mediaUrls) {
        const match = url.match(/\/api\/media\/([a-zA-Z0-9_-]+)/);
        if (match) {
          const cleanId = match[1].split(".")[0];
          await query("DELETE FROM media WHERE id = $1", [cleanId]).catch(
            () => {}
          );
        }
      }
    }

    await query("DELETE FROM products WHERE id = $1", [id]);

    revalidatePath("/admin");
    revalidatePath("/");
    revalidatePath("/shop");
    if (existing?.slug) {
      revalidatePath(`/shop/${existing.slug}`);
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    console.error("Failed to delete product:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete product." },
      { status: 500 }
    );
  }
}
