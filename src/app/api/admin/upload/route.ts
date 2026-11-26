import { NextResponse } from "next/server";
import { getAdminUser } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8MB
const MAX_VIDEO_BYTES = 60 * 1024 * 1024; // 60MB

export async function POST(request: Request) {
  const user = await getAdminUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }

  const isImage = file.type.startsWith("image/");
  const isVideo = file.type.startsWith("video/");
  if (!isImage && !isVideo) {
    return NextResponse.json(
      { error: "Only image or video files are allowed." },
      { status: 400 }
    );
  }

  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytes) {
    return NextResponse.json(
      {
        error: isVideo
          ? "Video is too large (max 60MB)."
          : "Image is too large (max 8MB).",
      },
      { status: 400 }
    );
  }

  const extension = file.name.includes(".")
    ? file.name.slice(file.name.lastIndexOf("."))
    : "";

  try {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const row = await queryOne<{ id: string }>(
      "INSERT INTO media (filename, mime_type, data, size) VALUES ($1, $2, $3, $4) RETURNING id",
      [file.name, file.type, buffer, file.size]
    );

    if (!row) {
      return NextResponse.json(
        { error: "Failed to save file to database." },
        { status: 500 }
      );
    }

    const publicUrl = `/api/media/${row.id}${extension}`;
    return NextResponse.json({ url: publicUrl, path: row.id });
  } catch (err: unknown) {
    console.error("Upload failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload file." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const user = await getAdminUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { url, path: pathFromBody } = await request
    .json()
    .catch(() => ({ url: undefined, path: undefined }));

  let mediaId = pathFromBody;
  if (!mediaId && url) {
    // If url is /api/media/uuid.png
    const match = url.match(/\/api\/media\/([a-zA-Z0-9_-]+)/);
    if (match) {
      mediaId = match[1];
    }
  }

  if (!mediaId) {
    return NextResponse.json(
      { error: "No media id or url provided." },
      { status: 400 }
    );
  }

  try {
    const cleanId = mediaId.split(".")[0];
    await query("DELETE FROM media WHERE id = $1", [cleanId]);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    console.error("Media deletion error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete media." },
      { status: 500 }
    );
  }
}
