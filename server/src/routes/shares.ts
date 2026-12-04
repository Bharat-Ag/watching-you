import { Router, Request, Response } from "express";
import Share, {
  createAccessKey,
  createManagerToken,
  createShareId,
  getShareWithCurrentKey,
  hashToken,
  publicShare,
  safeEqual,
} from "../models/Share";
import { connectToDatabase } from "../db";

const router = Router();
const allowedTextColors = new Set(["dark", "snow", "mint", "gold", "lilac", "coral"]);

function sendError(response: Response, status: number, error: string, extra: Record<string, unknown> = {}) {
  return response.status(status).set("Cache-Control", "no-store").json({ error, ...extra });
}

function sendJson(response: Response, data: unknown, status = 200) {
  return response.status(status).set("Cache-Control", "no-store").json(data);
}

router.post("/", async (request: Request, response: Response) => {
  const body: unknown = request.body;
  if (!body || typeof body !== "object") {
    return sendError(response, 400, "A share payload is required.");
  }

  const { title, code, language, textColor } = body as Record<string, unknown>;
  if (
    typeof code !== "string" ||
    code.trim().length === 0 ||
    code.length > 100_000 ||
    (title !== undefined && typeof title !== "string") ||
    (language !== undefined && typeof language !== "string")
  ) {
    return sendError(response, 400, "Enter code under 100,000 characters.");
  }
  if (
    textColor !== undefined &&
    (typeof textColor !== "string" || !allowedTextColors.has(textColor))
  ) {
    return sendError(response, 400, "Choose one of the available text colors.");
  }

  const normalizedTitle = typeof title === "string" ? title.trim().slice(0, 100) : "";
  const normalizedLanguage =
    typeof language === "string" ? language.trim().slice(0, 40) : "plaintext";
  const managerToken = createManagerToken();

  try {
    await connectToDatabase();
    const share = await Share.create({
      _id: createShareId(),
      title: normalizedTitle || "Untitled snippet",
      code,
      language: normalizedLanguage || "plaintext",
      text_color: typeof textColor === "string" ? textColor : "dark",
      key: createAccessKey(),
      time_shared: new Date(),
      share_count: 0,
      manager_token_hash: hashToken(managerToken),
    });

    return sendJson(response, { id: share._id, key: share.key, managerToken }, 201);
  } catch (error) {
    console.error("Could not create code share:", error);
    return sendError(response, 500, "Could not create the share. Check the database connection.");
  }
});

router.get("/:shareId", async (request: Request, response: Response) => {
  const shareId = request.params.shareId;
  if (typeof shareId !== "string") return sendError(response, 400, "Invalid share ID.");
  try {
    await connectToDatabase();
    let share = await Share.findById(shareId);
    if (!share) return sendError(response, 404, "Share not found.");

    if (share.share_count === 0) {
      const firstOpen = await Share.findOneAndUpdate(
        { _id: shareId, share_count: 0 },
        { $inc: { share_count: 1 } },
        { new: true },
      );
      if (firstOpen) return sendJson(response, publicShare(firstOpen));
      share = await Share.findById(shareId);
      if (!share) return sendError(response, 404, "Share not found.");
    }

    share = await getShareWithCurrentKey(shareId);
    if (!share) return sendError(response, 404, "Share not found.");

    const suppliedKey = request.get("x-access-key") ?? "";
    if (!safeEqual(suppliedKey, share.key)) {
      return sendError(response, 401, "Enter the current access key.", { requiresKey: true });
    }

    const opened = await Share.findOneAndUpdate(
      { _id: shareId, key: share.key },
      { $inc: { share_count: 1 } },
      { new: true },
    );
    if (!opened) {
      return sendError(response, 401, "The access key changed. Enter the current key.", { requiresKey: true });
    }
    return sendJson(response, publicShare(opened));
  } catch (error) {
    console.error("Could not load code share:", error);
    return sendError(response, 500, "Could not load the share. Check the database connection.");
  }
});

router.post("/:shareId/unlock", async (request: Request, response: Response) => {
  const shareId = request.params.shareId;
  if (typeof shareId !== "string") return sendError(response, 400, "Invalid share ID.");
  try {
    await connectToDatabase();
    const share = await getShareWithCurrentKey(shareId);
    if (!share) return sendError(response, 404, "Share not found.");

    const body: unknown = request.body;
    const key =
      body && typeof body === "object" && "key" in body && typeof body.key === "string"
        ? body.key
        : "";
    if (!safeEqual(key, share.key)) {
      return sendError(response, 401, "That access key is incorrect or expired.");
    }
    return sendJson(response, publicShare(share));
  } catch (error) {
    console.error("Could not unlock code share:", error);
    return sendError(response, 500, "Could not unlock the share. Check the database connection.");
  }
});

router.get("/:shareId/manage", async (request: Request, response: Response) => {
  const shareId = request.params.shareId;
  if (typeof shareId !== "string") return sendError(response, 400, "Invalid share ID.");
  const token = request.get("x-manager-token") ?? "";
  if (!token) return sendError(response, 401, "Manager token is required.");

  try {
    await connectToDatabase();
    const share = await getShareWithCurrentKey(shareId, true);
    if (!share) return sendError(response, 404, "Share not found.");

    const storedHash = share.manager_token_hash;
    if (!safeEqual(hashToken(token), storedHash)) {
      return sendError(response, 401, "Invalid manager link.");
    }

    return sendJson(response, {
      id: share._id,
      title: share.title,
      key: share.key,
      time_shared: share.time_shared,
      share_count: share.share_count,
    });
  } catch (error) {
    console.error("Could not load share key:", error);
    return sendError(response, 500, "Could not load the access key. Check the database connection.");
  }
});

export default router;
