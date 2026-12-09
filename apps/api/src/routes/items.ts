import { Router, type Request, type Response } from "express";
import { z } from "zod";
import {
  CreateItemRequestSchema,
  ItemStatusSchema,
  ItemTypeSchema,
  PublicItemListSchema,
  type ItemType,
} from "@lost-found/shared";
import type { AppEnv } from "../config/env.js";
import { optionalAuth, parsePhotoUpload, requireAuth, requireRole } from "../middleware/index.js";
import {
  toPrivateItem,
  toPublicItem,
  type ItemRepository,
  type StorageService,
} from "../services/index.js";

export interface ItemsRouterDeps {
  itemRepo: ItemRepository;
  storage: StorageService;
  env: AppEnv;
  onItemCreated?: (itemId: string) => void;
}

const ListQuerySchema = z.object({
  type: ItemTypeSchema.optional(),
  status: ItemStatusSchema.optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export function createItemsRouter({
  itemRepo,
  storage,
  env,
  onItemCreated,
}: ItemsRouterDeps): Router {
  const router = Router();
  const uploadMiddleware = parsePhotoUpload(env.MAX_FILE_SIZE_MB);

  async function handleCreateItem(type: ItemType, req: Request, res: Response): Promise<void> {
    const parsed = CreateItemRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
      return;
    }

    let photoRef: string | null = null;
    if (req.validatedImage) {
      const saved = await storage.save(req.validatedImage);
      photoRef = saved.key;
    }

    const created = await itemRepo.create({
      type,
      status: onItemCreated ? "analysing" : "reported",
      reporterId: req.user!.id,
      title: parsed.data.title,
      description: parsed.data.description,
      photoRef,
      category: parsed.data.category ?? null,
      locationText: parsed.data.locationText,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
      eventTime: new Date(parsed.data.eventTime),
      custodyLocation: type === "found" ? (parsed.data.custodyLocation ?? null) : null,
    });

    if (onItemCreated) {
      onItemCreated(created.id);
    }

    const payload = await toPrivateItem(created, storage);
    res.status(201).json(payload);
  }

  router.post(
    "/lost",
    requireAuth(env),
    requireRole("owner", "staff"),
    uploadMiddleware,
    (req, res) => handleCreateItem("lost", req, res)
  );

  router.post(
    "/found",
    requireAuth(env),
    requireRole("finder", "staff"),
    uploadMiddleware,
    (req, res) => handleCreateItem("found", req, res)
  );

  router.get("/", async (req, res) => {
    const parsed = ListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid query parameters", details: parsed.error.flatten() });
      return;
    }

    const { items, total } = await itemRepo.list(parsed.data);
    const publicItems = await Promise.all(items.map((item) => toPublicItem(item, storage)));

    res.json(
      PublicItemListSchema.parse({
        items: publicItems,
        page: parsed.data.page,
        limit: parsed.data.limit,
        total,
      })
    );
  });

  router.get("/mine", requireAuth(env), async (req, res) => {
    const { items } = await itemRepo.list({
      reporterId: req.user!.id,
      page: 1,
      limit: 50,
    });
    const privateItems = await Promise.all(items.map((item) => toPrivateItem(item, storage)));
    res.json({ items: privateItems });
  });

  router.get("/media/:key", async (req, res) => {
    const key = req.params.key;
    if (!key) {
      res.status(400).json({ error: "Missing media key" });
      return;
    }
    try {
      const bytes = await storage.read(key);
      if (key.endsWith(".png")) res.type("image/png");
      else if (key.endsWith(".webp")) res.type("image/webp");
      else res.type("image/jpeg");
      res.send(bytes);
    } catch {
      res.status(404).json({ error: "Media not found" });
    }
  });

  router.get("/:id", optionalAuth(env), async (req, res) => {
    const idParam = z.string().uuid().safeParse(req.params.id);
    if (!idParam.success) {
      res.status(400).json({ error: "Invalid item id" });
      return;
    }

    const item = await itemRepo.findById(idParam.data);
    if (!item) {
      res.status(404).json({ error: "Item not found" });
      return;
    }

    const isPrivileged =
      req.user !== undefined && (req.user.role === "staff" || req.user.id === item.reporterId);

    if (isPrivileged) {
      res.json(await toPrivateItem(item, storage));
      return;
    }

    res.json(await toPublicItem(item, storage));
  });

  return router;
}
