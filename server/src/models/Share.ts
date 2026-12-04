import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { HydratedDocument, Model, Schema, model, models } from "mongoose";

export const KEY_LIFETIME_MS = 45 * 60 * 1000;
export const SHARE_LIFETIME_MS = 24 * 60 * 60 * 1000;

export interface ShareRecord {
  _id: string;
  title: string;
  code: string;
  collab_state?: Buffer;
  language: string;
  text_color: string;
  key: string;
  time_shared: Date;
  expires_at: Date;
  share_count: number;
  manager_token_hash: string;
}

export type ShareDocument = HydratedDocument<ShareRecord>;

const shareSchema = new Schema<ShareRecord>(
  {
    _id: { type: String, required: true },
    title: { type: String, required: true, maxlength: 100 },
    code: { type: String, default: "", maxlength: 100_000 },
    collab_state: { type: Buffer },
    language: { type: String, required: true, maxlength: 40 },
    text_color: { type: String, required: true, default: "dark" },
    key: { type: String, required: true },
    time_shared: { type: Date, required: true },
    expires_at: { type: Date, required: true },
    share_count: { type: Number, required: true, default: 0 },
    manager_token_hash: { type: String, required: true, select: false },
  },
  { versionKey: false },
);

const Share =
  (models.Share as Model<ShareRecord> | undefined) ?? model<ShareRecord>("Share", shareSchema);

export default Share;

export function createShareId() {
  return randomBytes(6).toString("base64url");
}

export function createAccessKey() {
  return randomBytes(8).toString("hex").toUpperCase();
}

export function createManagerToken() {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export async function getShareWithCurrentKey(id: string, includeManagerToken = false) {
  const findShare = () => {
    const query = Share.findById(id);
    if (includeManagerToken) query.select("+manager_token_hash");
    return query;
  };

  let share = await findShare();
  if (!share || !share.expires_at || share.expires_at.getTime() <= Date.now()) return null;

  if (Date.now() - share.time_shared.getTime() >= KEY_LIFETIME_MS) {
    await Share.updateOne(
      { _id: id, time_shared: share.time_shared, expires_at: { $gt: new Date() } },
      { $set: { key: createAccessKey(), time_shared: new Date() } },
    );
    share = await findShare();
  }

  return share?.expires_at && share.expires_at.getTime() > Date.now() ? share : null;
}

export function publicShare(share: ShareDocument) {
  return {
    id: share._id,
    title: share.title,
    code: share.code,
    language: share.language,
    textColor: share.text_color,
    share_count: share.share_count,
    expiresAt: share.expires_at,
  };
}
