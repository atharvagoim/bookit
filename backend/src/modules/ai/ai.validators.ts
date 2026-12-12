import { z } from 'zod';
import { eventCategory } from '../../db/schema.js';

/** Same bounds as the event itself, so anything accepted here could be saved as an event. */
export const eventContentSchema = z.object({
  name: z.string().trim().min(3).max(150),
  venue: z.string().trim().min(2).max(150),
  category: z.enum(eventCategory.enumValues),
  eventDate: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  notes: z.string().trim().max(500).optional(),
});

export const interpretSearchSchema = z.object({
  query: z.string().trim().min(2).max(300),
});

export const supportSchema = z.object({
  question: z.string().trim().min(2).max(500),
});

export const assistantSchema = z.object({
  question: z.string().trim().min(2).max(500),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(2000) }))
    .max(8)
    .default([]),
});

export const analyticsSchema = z.object({
  question: z.string().trim().min(2).max(300),
});

export const insightsSchema = z.object({
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30),
});

export const recommendationsSchema = z.object({
  budget: z.number().positive().max(1_000_000).optional(),
  notes: z.string().trim().max(200).optional(),
});
