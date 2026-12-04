import "dotenv/config";
import cors from "cors";
import express, { ErrorRequestHandler } from "express";
import { createServer } from "node:http";
import sharesRouter from "./routes/shares";
import Share from "./models/Share";
import { connectToDatabase } from "./db";

const app = express();
const allowedOrigins = (process.env.CLIENT_ORIGIN ?? "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS."));
  },
  allowedHeaders: ["Content-Type", "X-Access-Key", "X-Manager-Token"],
  methods: ["GET", "POST", "OPTIONS"],
}));
app.use(express.json({ limit: "500kb" }));
app.use("/api/shares", sharesRouter);
app.get("/health", (_request, response) => response.json({ status: "ok" }));

async function start() {
const [{ Hocuspocus }, { default: crossws }, Y] = await Promise.all([
  import("@hocuspocus/server"),
  import("crossws/adapters/node"),
  import("yjs"),
]);
const collaboration = new Hocuspocus({
  async onLoadDocument({ documentName }) {
    await connectToDatabase();
    const shareId = documentName.split("\0", 1)[0];
    const share = await Share.findById(shareId);
    if (!share || !share.expires_at || share.expires_at.getTime() <= Date.now()) {
      throw new Error(`Share ${shareId} not found or expired.`);
    }
    const document = new Y.Doc();
    if (share.collab_state) Y.applyUpdate(document, share.collab_state);
    else {
      document.getText("code").insert(0, share.code);
      document.getMap("settings").set("language", share.language);
      document.getMap("settings").set("textColor", share.text_color);
    }
    return document;
  },
  async onStoreDocument({ document, documentName, instance }) {
    const shareId = documentName.split("\0", 1)[0];
    const share = await Share.findById(shareId);
    if (!share || !share.expires_at || share.expires_at.getTime() <= Date.now()) {
      await instance.closeConnections(documentName);
      return;
    }
    const code = document.getText("code");
    if (code.length > 100_000) code.delete(100_000, code.length - 100_000);
    const settings = document.getMap("settings");
    const language = settings.get("language");
    const textColor = settings.get("textColor");
    await Share.updateOne(
      { _id: shareId, expires_at: { $gt: new Date() } },
      {
        $set: {
          code: code.toString(),
          collab_state: Buffer.from(Y.encodeStateAsUpdate(document)),
          language: typeof language === "string" && language.length <= 40 ? language : "plaintext",
          text_color: typeof textColor === "string" && ["dark", "snow", "mint", "gold", "lilac", "coral"].includes(textColor) ? textColor : "dark",
        },
      },
    );
  },
});

const server = createServer(app);
const websocket = crossws({
  hooks: {
    open(peer) {
      const connection = collaboration.handleConnection(peer.websocket as unknown as Parameters<typeof collaboration.handleConnection>[0], peer.request as Request, {});
      (peer as typeof peer & { hocuspocus?: typeof connection }).hocuspocus = connection;
    },
    message(peer, message) {
      (peer as typeof peer & { hocuspocus?: { handleMessage(data: Uint8Array): void } }).hocuspocus?.handleMessage(message.uint8Array());
    },
    close(peer, event) {
      (peer as typeof peer & { hocuspocus?: { handleClose(event: { code: number; reason: string }): void } }).hocuspocus?.handleClose({ code: event.code ?? 1000, reason: event.reason ?? "" });
    },
  },
});
server.on("upgrade", (request, socket, head) => { void websocket.handleUpgrade(request, socket, head); });

const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  console.error("Express request failed:", error);
  if (error instanceof SyntaxError) {
    response.status(400).json({ error: "Request body must contain valid JSON." });
    return;
  }
  response.status(500).json({ error: "Unexpected server error." });
};
app.use(errorHandler);

const port = Number(process.env.PORT ?? 4000);
server.listen(port, () => {
  console.log(`Watching You API listening on port ${port}`);
});
}

void start().catch((error: unknown) => {
  console.error("Could not start Watching You API:", error);
  process.exitCode = 1;
});
