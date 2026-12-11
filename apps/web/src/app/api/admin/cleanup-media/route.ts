import { NextResponse } from "next/server";
import { assertRole } from "@/lib/authz";
import { logger } from "@/lib/logger";
import { cleanupOrphanMedia } from "@/lib/storage/media-storage";
import { appendAuditLog, mutateStore } from "@/lib/store";

const DEFAULT_ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;

export async function POST(request: Request): Promise<NextResponse> {
  let admin;
  try {
    admin = await assertRole(["admin"]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNAUTHORIZED";
    if (message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Chỉ quản trị viên mới có quyền dọn dẹp tệp media rác." },
        { status: 403 },
      );
    }
    return NextResponse.json(
      { error: "Vui lòng đăng nhập bằng tài khoản quản trị viên." },
      { status: 401 },
    );
  }

  let olderThanMs = DEFAULT_ORPHAN_AGE_MS;
  try {
    const rawText = await request.text();
    if (rawText.trim()) {
      const body = JSON.parse(rawText) as { olderThanMs?: unknown };
      if (typeof body.olderThanMs === "number" && Number.isFinite(body.olderThanMs) && body.olderThanMs >= 0) {
        olderThanMs = body.olderThanMs;
      }
    }
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu yêu cầu JSON không hợp lệ." },
      { status: 400 },
    );
  }

  const result = await cleanupOrphanMedia(olderThanMs);

  mutateStore((store) => {
    appendAuditLog(store, {
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "media.cleanup",
      targetType: "media",
      targetId: "uploads",
      detail: `Dọn dẹp ${result.removedCount} tệp ảnh rác và ${result.removedHashes} bản ghi pHash dư thừa (ngưỡng ${olderThanMs}ms)`,
    });
  });

  logger.info("admin-cleanup-media", "cleanup_executed", {
    actorId: admin.id,
    removedCount: result.removedCount,
    removedHashes: result.removedHashes,
    olderThanMs,
  });

  return NextResponse.json({
    ok: true,
    removedCount: result.removedCount,
    removedFiles: result.removedFiles,
    removedHashes: result.removedHashes,
  });
}
