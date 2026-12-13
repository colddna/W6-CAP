// Works out what an uploaded file really is from its first bytes (its "magic bytes").
// The file name and the Content-Type header come from the client and can say anything,
// so they are never trusted: a script renamed to photo.png still starts like a script.

const SIGNATURES = [
  // PNG: \x89 P N G \r \n \x1a \n
  { type: 'image/png', test: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  // JPEG: FF D8 FF
  { type: 'image/jpeg', test: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  // WebP: "RIFF" <4 bytes of size> "WEBP"
  {
    type: 'image/webp',
    test: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
  },
];

/** 'image/png' | 'image/jpeg' | 'image/webp', or null for anything else (SVG, GIF, HTML, scripts...). */
export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  return SIGNATURES.find((s) => s.test(buffer))?.type ?? null;
}

export const ALLOWED_IMAGE_TYPES = SIGNATURES.map((s) => s.type);
