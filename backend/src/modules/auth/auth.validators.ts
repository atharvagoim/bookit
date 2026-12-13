import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

const name = z.string().trim().min(2, 'Enter your name').max(100);
// 72 bytes is bcrypt's limit, which Supabase Auth uses.
const newPassword = z.string().min(8, 'Use at least 8 characters').max(72);
const currentPassword = z.string().min(1, 'Enter your current password').max(72);

export const registerSchema = z.object({
  name,
  email,
  password: newPassword,
  age: z.number().int().min(13, 'You must be 13 or older').max(120).optional(),
});
export const renameSchema = z.object({ name });
export const emailChangeSchema = z.object({ email, password: currentPassword });
export const passwordChangeSchema = z.object({ currentPassword, newPassword });

export const demoSchema = z.object({ role: z.enum(['customer', 'admin']) });

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(72),
});
