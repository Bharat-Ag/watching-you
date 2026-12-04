import mongoose from "mongoose";

let connectionPromise: Promise<typeof mongoose> | null = null;

export async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) return mongoose;

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured.");

  connectionPromise ??= mongoose.connect(uri, { dbName: "codeshare" }).catch((error: unknown) => {
    connectionPromise = null;
    throw error;
  });
  return connectionPromise;
}
