/**
 * Xuất chuỗi CSV chuẩn RFC 4180 có UTF-8 BOM (\uFEFF) để Microsoft Excel mở tiếng Việt không lỗi font,
 * đồng thời chặn lỗi CSV Formula Injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildSafeCsv(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  return `\uFEFF${lines.join("\r\n")}`;
}
