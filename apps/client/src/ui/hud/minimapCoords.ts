export type ParsedWorldCoords = { x: number; y: number } | { error: string };

/** Phân tích chuỗi tọa độ world `x,y` và kiểm tra biên theo kích thước bản đồ. */
export function parseWorldCoords(raw: string, size: { width: number; height: number }): ParsedWorldCoords {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: 'Nhập tọa độ theo dạng x,y (VD: 2312,3493).' };
  }
  const match = /^(\d+)\s*,\s*(\d+)$/.exec(trimmed);
  if (!match) {
    return { error: 'Sai cú pháp. Nhập dạng x,y (VD: 2312,3493).' };
  }
  const x = Number(match[1]);
  const y = Number(match[2]);
  if (x < 0 || y < 0 || x >= size.width || y >= size.height) {
    const maxX = Math.max(0, size.width - 1);
    const maxY = Math.max(0, size.height - 1);
    return { error: `Tọa độ ngoài phạm vi bản đồ (0..${maxX}, 0..${maxY}).` };
  }
  return { x, y };
}
