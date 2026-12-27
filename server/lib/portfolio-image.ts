export interface ValidatedPortfolioImage {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  width: number;
  height: number;
}

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_EDGE = 12_000;
const MAX_PIXELS = 60_000_000;

function dimensions(width: number, height: number): { width: number; height: number } {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_EDGE ||
    height > MAX_EDGE ||
    width * height > MAX_PIXELS
  ) {
    throw new Error('Image dimensions are outside the allowed limits.');
  }
  return { width, height };
}

function jpegDimensions(bytes: Buffer): { width: number; height: number } {
  let offset = 2;
  const sof = new Set([
    0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
  ]);
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (bytes[offset] === 0xff) {
      offset += 1;
    }
    const marker = bytes[offset++];
    if (marker === undefined || marker === 0xd9 || marker === 0xda) {
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (offset + 2 > bytes.length) {
      break;
    }
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) {
      break;
    }
    if (sof.has(marker)) {
      if (length < 7) {
        break;
      }
      return dimensions(bytes.readUInt16BE(offset + 5), bytes.readUInt16BE(offset + 3));
    }
    offset += length;
  }
  throw new Error('JPEG image dimensions could not be read.');
}

function webpDimensions(bytes: Buffer): { width: number; height: number } {
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const name = bytes.toString('ascii', offset, offset + 4);
    const length = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + length > bytes.length) {
      break;
    }
    if (name === 'VP8X' && length >= 10) {
      return dimensions(1 + bytes.readUIntLE(start + 4, 3), 1 + bytes.readUIntLE(start + 7, 3));
    }
    if (name === 'VP8L' && length >= 5 && bytes[start] === 0x2f) {
      const b1 = bytes.readUInt8(start + 1);
      const b2 = bytes.readUInt8(start + 2);
      const b3 = bytes.readUInt8(start + 3);
      const b4 = bytes.readUInt8(start + 4);
      const width = 1 + b1 + ((b2 & 0x3f) << 8);
      const height = 1 + ((b2 >> 6) & 0x03) + (b3 << 2) + ((b4 & 0x0f) << 10);
      return dimensions(width, height);
    }
    if (
      name === 'VP8 ' &&
      length >= 10 &&
      bytes[start + 3] === 0x9d &&
      bytes[start + 4] === 0x01 &&
      bytes[start + 5] === 0x2a
    ) {
      return dimensions(
        bytes.readUInt16LE(start + 6) & 0x3fff,
        bytes.readUInt16LE(start + 8) & 0x3fff,
      );
    }
    offset = start + length + (length % 2);
  }
  throw new Error('WebP image dimensions could not be read.');
}

export function validatePortfolioImage(bytes: Buffer): ValidatedPortfolioImage {
  if (bytes.length < 16 || bytes.length > MAX_FILE_BYTES) {
    throw new Error('Images must be between 16 bytes and 8 MiB.');
  }
  let mimeType: ValidatedPortfolioImage['mimeType'];
  let size: { width: number; height: number };
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    mimeType = 'image/png';
    if (bytes.toString('ascii', 12, 16) !== 'IHDR' || bytes.length < 24) {
      throw new Error('PNG header is invalid.');
    }
    size = dimensions(bytes.readUInt32BE(16), bytes.readUInt32BE(20));
  } else if (
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[bytes.length - 2] === 0xff &&
    bytes[bytes.length - 1] === 0xd9
  ) {
    mimeType = 'image/jpeg';
    size = jpegDimensions(bytes);
  } else if (
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP'
  ) {
    mimeType = 'image/webp';
    size = webpDimensions(bytes);
  } else {
    throw new Error('Only JPEG, PNG, and WebP images are allowed.');
  }
  return { mimeType, ...size };
}

export const portfolioImageMaxBytes = MAX_FILE_BYTES;
