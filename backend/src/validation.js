import { z } from 'zod';

export const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const AVATARS = ['teal', 'amber', 'violet', 'rose', 'lime', 'sky'];

export const newProfile = z.object({
  name: z.string().trim().min(1).max(30),
  avatar: z.enum(AVATARS).default('teal'),
  isKids: z.boolean().default(false),
  language: z.string().regex(/^[a-z]{2}-[A-Z]{2}$/).default('en-US'),
});

export const mediaType = z.enum(['movie', 'tv']);
const mediaId = z.coerce.number().int().positive();
const imagePath = z.string().regex(/^\/[\w.-]+$/).max(100).nullable().optional();

export const mediaRef = z.object({ mediaType, mediaId });

export const watchlistItem = mediaRef.extend({
  title: z.string().min(1).max(300),
  posterPath: imagePath,
  backdropPath: imagePath,
});

export const progress = mediaRef.extend({
  title: z.string().min(1).max(300),
  backdropPath: imagePath,
  positionSec: z.number().int().min(0).max(86_400),
  durationSec: z.number().int().min(0).max(86_400),
});

export const rating = mediaRef.extend({ rating: z.union([z.literal(-1), z.literal(0), z.literal(1)]) });

export const page = z.coerce.number().int().min(1).max(500).default(1);

// Express 5 passes thrown errors to the error handler, so validation failures surface as 400s there.
export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const err = new Error(result.error.issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`).join('; '));
    err.status = 400;
    throw err;
  }
  return result.data;
}
