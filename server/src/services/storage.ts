import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { config } from '../config.js';
import { HttpError } from '../middleware/common.js';

const ALLOWED: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif'
};

/** Checks the file's magic bytes so a renamed non-image cannot be uploaded. */
function sniff(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (buf.subarray(4, 8).toString() === 'ftyp' && buf.subarray(8, 12).toString().startsWith('avif')) return 'image/avif';
  return null;
}

export async function saveImage(file: { buffer: Buffer; originalname: string }): Promise<string> {
  const mime = sniff(file.buffer);
  if (!mime || !ALLOWED[mime]) throw new HttpError(400, 'Only JPEG, PNG, WebP or AVIF images are allowed');

  if (config.storage.driver === 'cloudinary') {
    const c = config.storage.cloudinary;
    if (!c.cloudName || !c.apiKey || !c.apiSecret) throw new HttpError(503, 'Cloudinary is not configured');
    cloudinary.config({ cloud_name: c.cloudName, api_key: c.apiKey, api_secret: c.apiSecret, secure: true });
    return new Promise<string>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: 'padma-and-pearl', resource_type: 'image' }, (err, result) => {
          if (err || !result) return reject(new HttpError(502, 'Image upload failed'));
          resolve(result.secure_url);
        })
        .end(file.buffer);
    });
  }

  fs.mkdirSync(config.storage.uploadDir, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ALLOWED[mime]}`;
  fs.writeFileSync(path.join(config.storage.uploadDir, name), file.buffer);
  return `/uploads/${name}`;
}
