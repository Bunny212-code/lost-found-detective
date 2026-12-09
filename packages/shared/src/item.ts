import { z } from "zod";
import { ItemStatusSchema, ItemTypeSchema } from "./common.js";

export const SENSITIVE_PHOTO_PLACEHOLDER = "/api/items/sensitive-placeholder" as const;

export const CreateItemRequestSchema = z.object({
  title: z.string().min(2).max(140),
  description: z.string().min(5).max(4000),
  category: z.string().min(1).max(80).optional(),
  locationText: z.string().min(2).max(200),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  eventTime: z.string().datetime(),
  custodyLocation: z.string().min(2).max(200).optional(),
});
export type CreateItemRequest = z.infer<typeof CreateItemRequestSchema>;

/**
 * Public representation of an Item.
 * Never includes hiddenDetails, reporter email, reporter phone, or reporter contact info.
 */
export const PublicItemSchema = z.object({
  id: z.string().uuid(),
  type: ItemTypeSchema,
  status: ItemStatusSchema,
  title: z.string(),
  description: z.string(),
  category: z.string().nullable(),
  color: z.string().nullable(),
  brand: z.string().nullable(),
  distinguishingFeatures: z.array(z.string()).nullable(),
  condition: z.string().nullable(),
  isSensitive: z.boolean(),
  needsReview: z.boolean().default(false),
  photoUrl: z.string().nullable(),
  locationText: z.string(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  eventTime: z.string(),
  createdAt: z.string(),
});
export type PublicItem = z.infer<typeof PublicItemSchema>;

/**
 * Private representation of an Item for the reporter and staff.
 */
export const PrivateItemSchema = PublicItemSchema.extend({
  reporterId: z.string().uuid(),
  custodyLocation: z.string().nullable(),
  hiddenDetails: z.record(z.string()).nullable(),
  sensitiveReason: z.string().nullable().optional(),
});
export type PrivateItem = z.infer<typeof PrivateItemSchema>;

export const PublicItemListSchema = z.object({
  items: z.array(PublicItemSchema),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});
export type PublicItemList = z.infer<typeof PublicItemListSchema>;
