import { NextResponse } from "next/server";
import { isValidMediaFilename, readLocalMedia } from "@/lib/storage/media-storage";

interface MediaRouteContext {
  params: Promise<{ filename: string }>;
}

export async function GET(
  request: Request,
  context: MediaRouteContext,
): Promise<NextResponse> {
  const { filename } = await context.params;
  if (!isValidMediaFilename(filename)) {
    return NextResponse.json(
      { error: "Tên tệp hình ảnh không hợp lệ." },
      { status: 400 },
    );
  }

  const media = await readLocalMedia(filename);
  if (!media) {
    return NextResponse.json(
      { error: "Không tìm thấy tệp hình ảnh." },
      { status: 404 },
    );
  }

  const headers = new Headers({
    "Content-Type": media.contentType,
    "Content-Length": String(media.size),
    ETag: media.etag,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });

  const ifNoneMatch = request.headers.get("if-none-match")?.trim();
  if (ifNoneMatch && ifNoneMatch === media.etag) {
    return new NextResponse(null, { status: 304, headers });
  }

  return new NextResponse(new Uint8Array(media.buffer), {
    status: 200,
    headers,
  });
}
