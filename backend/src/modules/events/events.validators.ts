import { z } from 'zod';
import { eventCategory } from '../../db/schema.js';
import { paginationSchema } from '../../shared/validation.js';

export const MAX_SEATS = 1_000_000;
export const MAX_PRICE = 1_000_000;

/** Accepts 499, 499.5 or "499.50" and normalises to a two-decimal string. */
export const money = z
  .union([z.string().trim(), z.number()])
  .transform(String)
  .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, 'Enter a non-negative amount with up to 2 decimals'))
  .refine((value) => Number(value) <= MAX_PRICE, `Price cannot exceed ${MAX_PRICE}`)
  .transform((value) => {
    const [whole = '0', fraction = ''] = value.split('.');
    return `${BigInt(whole)}.${fraction.padEnd(2, '0')}`;
  });

const fields = {
  eventCode: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.string().regex(/^[A-Z0-9-]{3,32}$/, 'Use 3-32 letters, digits or hyphens')),
  name: z.string().trim().min(3).max(150),
  venue: z.string().trim().min(2).max(150),
  category: z.enum(eventCategory.enumValues),
  description: z.string().trim().max(2000),
  eventDate: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  ticketPrice: money,
};

export const createEventSchema = z.object({
  ...fields,
  description: fields.description.default(''),
  totalSeats: z.number().int().min(1).max(MAX_SEATS),
});

/** Seat counts are deliberately absent: inventory changes only through add-seats and bookings. */
export const updateEventSchema = z
  .object(fields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update');

export const addSeatsSchema = z.object({
  seats: z.number().int().min(1).max(MAX_SEATS),
});

const isoDate = z.iso.date();
const isoDateTime = z.iso.datetime({ offset: true });
/** A bare date covers the whole UTC day. */
const bound = (time: string) =>
  z
    .union([isoDateTime, isoDate.transform((day) => `${day}T${time}Z`)])
    .transform((v) => new Date(v));

export const SORT_ORDERS = ['soonest', 'latest', 'price_asc', 'price_desc'] as const;

export const adminListSchema = paginationSchema.extend({
  q: z.string().trim().max(150).optional(),
});

export const searchSchema = paginationSchema
  .extend({
    name: z.string().trim().max(150).optional(),
    venue: z.string().trim().max(150).optional(),
    category: z.enum(eventCategory.enumValues).optional(),
    from: bound('00:00:00.000').optional(),
    to: bound('23:59:59.999').optional(),
    minPrice: money.optional(),
    maxPrice: money.optional(),
    sort: z.enum(SORT_ORDERS).optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    path: ['to'],
    message: 'The end date must not be before the start date',
  })
  .refine((q) => !q.minPrice || !q.maxPrice || Number(q.minPrice) <= Number(q.maxPrice), {
    path: ['maxPrice'],
    message: 'Maximum price must not be below minimum price',
  });

export type CreateEventInput = z.output<typeof createEventSchema>;
export type UpdateEventInput = z.output<typeof updateEventSchema>;
export type SearchQuery = z.output<typeof searchSchema>;
