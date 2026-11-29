import fs from 'node:fs/promises';
import path from 'node:path';

export interface LocalImage { name: string; size: number }
const supported = /\.(png|jpe?g|webp)$/i;

/** Only regular files immediately inside the import folder are selectable. */
export async function localImagePath(root: string, name: unknown): Promise<string> {
  if (typeof name !== 'string' || !name || name.includes('/') || name.includes('\\') || name.includes('\0') || !supported.test(name)) throw Error('Tên ảnh trong thư mục không hợp lệ.');
  const file = path.join(root, name);
  const stat = await fs.lstat(file);
  if (!stat.isFile()) throw Error('Chỉ nhập tệp ảnh trực tiếp trong thư mục; không dùng liên kết hoặc thư mục con.');
  return file;
}

export async function listLocalImages(root: string): Promise<LocalImage[]> {
  await fs.mkdir(root, { recursive: true });
  const files: LocalImage[] = [];
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    if (!entry.isFile() || !supported.test(entry.name)) continue;
    try { const file = await localImagePath(root, entry.name); files.push({ name: entry.name, size: (await fs.stat(file)).size }); }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
  }
  return files.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}
