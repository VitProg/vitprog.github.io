import { createHash, randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  openSync,
  fsyncSync,
  closeSync,
  unlinkSync,
  linkSync,
  createReadStream,
  statSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';

function imagePath(id: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('Invalid image ID.');
  }
  const database =
    process.env.DATABASE_PATH ??
    (process.env.NODE_ENV === 'production'
      ? '/data/vikbite.sqlite'
      : resolve('data/vikbite.sqlite'));
  const directory = resolve(process.env.ASSET_STORAGE_DIR ?? resolve(dirname(database), 'uploads'));
  mkdirSync(directory, { recursive: true, mode: 0o750 });
  return resolve(directory, id);
}
function checksum(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}
export function writeAssetFile(id: string, bytes: Buffer, expectedChecksum: string): void {
  if (checksum(bytes) !== expectedChecksum) {
    throw new Error('Image checksum mismatch.');
  }
  const target = imagePath(id);
  if (existsSync(target) && checksum(readFileSync(target)) === expectedChecksum) {
    return;
  }
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 });
    const descriptor = openSync(temporary, 'r+');
    try {
      fsyncSync(descriptor);
    } finally {
      closeSync(descriptor);
    }
    renameSync(temporary, target);
  } finally {
    if (existsSync(temporary)) {
      unlinkSync(temporary);
    }
  }
}
export function readAssetFile(id: string, expectedChecksum: string): Buffer {
  const bytes = readFileSync(imagePath(id));
  if (checksum(bytes) !== expectedChecksum) {
    throw new Error('Stored image checksum mismatch.');
  }
  return bytes;
}

export function publishAssetFile(id: string, mimeType: string): string {
  const source = imagePath(id);
  const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const directory = resolve(dirname(source), 'public');
  mkdirSync(directory, { recursive: true, mode: 0o750 });
  const name = `${id}.${extension}`;
  const target = resolve(directory, name);
  if (!existsSync(target)) {
    linkSync(source, target);
  }
  return `/uploads/${name}`;
}
export function publicAssetPath(name: string): string | undefined {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|webp|jpg)$/i.test(
      name,
    )
  ) {
    return;
  }
  const id = name.slice(0, name.lastIndexOf('.'));
  const target = resolve(dirname(imagePath(id)), 'public', name);
  return existsSync(target) ? target : undefined;
}
export { createReadStream, statSync };

export { imagePath as assetFilePath };
