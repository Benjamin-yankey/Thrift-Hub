import { queryOne } from "@/lib/db";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Clean the id in case extension was appended e.g. /api/media/uuid.png
  const cleanId = id.split(".")[0];

  try {
    const row = await queryOne<{
      filename: string;
      mime_type: string;
      data: Buffer;
    }>("SELECT filename, mime_type, data FROM media WHERE id = $1", [cleanId]);

    if (!row || !row.data) {
      return new Response("Media not found", { status: 404 });
    }

    return new Response(new Uint8Array(row.data), {
      status: 200,
      headers: {
        "Content-Type": row.mime_type || "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    console.error("Error fetching media:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}
