import "dotenv/config";
import cors from "cors";
import express, { ErrorRequestHandler } from "express";
import sharesRouter from "./routes/shares";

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
app.listen(port, () => {
  console.log(`CodeShare API listening on port ${port}`);
});
