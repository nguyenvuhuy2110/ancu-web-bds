const SAFE_ORIGIN = "https://ancu.local";

function hasAsciiControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Chỉ chấp nhận đường dẫn tương đối nội bộ an toàn (bắt đầu bằng `/` đơn,
 * không chứa ký tự điều khiển ASCII, dấu `\`, hay protocol-relative `//`),
 * ngăn chặn lỗ hổng Open Redirect sau khi đăng nhập.
 */
export function sanitizeNextPath(nextPath?: string | null): string | null {
  if (!nextPath) return null;
  if (hasAsciiControlChar(nextPath)) return null;

  const trimmed = nextPath.trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return null;
  }

  try {
    const parsed = new URL(trimmed, SAFE_ORIGIN);
    if (parsed.origin !== SAFE_ORIGIN || !parsed.pathname.startsWith("/")) {
      return null;
    }
  } catch {
    return null;
  }

  return trimmed;
}
