import { z } from "zod";
import { ItemStatusSchema, ItemTypeSchema } from "./common.js";

export const CreateItemRequestSchema = z.object({
  type: ItemTypeSchema,
  title: z.string().min(2).max(140),
  description: z.string().min(5).max(4000),
  locationName: z.string().min(2).max(200),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  occurredAt: z.string().datetime(),
});
export type CreateItemRequest = z.infer<typeof CreateItemRequestSchema>;

/**
 * Public representation of an Item.
 * Never includes hiddenDetails, reporter email, or reporter phone.
 */
export const PublicItemSchema = z.object({
  id: z.string().uuid(),
  type: ItemTypeSchema,
  status: ItemStatusSchema,
  title: z.string(),
  description: z.string(),
  category: z.string().nullable(),
  attributes: z.record(z.string()),
  containsSensitivePii: z.boolean(),
  imageUrl: z.string().nullable(),
  locationName: z.string(),
  occurredAt: z.string(),
  createdAt: z.string(),
});
export type PublicItem = z.infer<typeof PublicItemSchema>;

export const PublicItemListSchema = z.object({
  items: z.array(PublicItemSchema),
});
export type PublicItemList = z.infer<typeof PublicItemListSchema>;
