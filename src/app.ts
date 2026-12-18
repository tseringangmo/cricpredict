/**
 * app.ts — Express application setup.
 *
 * This file creates and configures the Express app:
 *   1. Loads environment variables from .env
 *   2. Adds JSON body parsing middleware
 *   3. Adds a simple request logging middleware
 *   4. Mounts our API routes under /api
 *   5. Adds a health check route at the root
 *
 * Note: This file only CREATES the app. The actual server.listen() call
 * happens in server.ts — this separation makes the app easier to test.
 */

import express, { Request, Response, NextFunction } from "express";
import dotenv from "dotenv";
import predictRoutes from "./routes/predict.routes";

// Load environment variables from .env file into process.env
dotenv.config();

// Create the Express application
const app = express();

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

/**
 * JSON body parser — allows us to read JSON from request bodies (req.body).
 * Without this, POST request bodies would be undefined.
 */
app.use(express.json());

/**
 * Request logging middleware — logs every incoming request.
 * This is useful during development to see what's hitting your server.
 * Format: [HH:MM:SS] METHOD /path
 */
app.use((req: Request, _res: Response, next: NextFunction) => {
  const timestamp = new Date().toLocaleTimeString();
  console.log(`[${timestamp}] ${req.method} ${req.path}`);
  next(); // pass control to the next middleware/route handler
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

/** Mount all prediction-related routes under /api */
app.use("/api", predictRoutes);

/** Health check — a simple GET / to verify the server is running. */
app.get("/", (_req: Request, res: Response) => {
  res.json({
    name: "CricPredict API",
    version: "1.0.0",
    description: "Cricket match prediction system powered by LLaMA 3.1",
    endpoints: [
      "GET  /api/matches  — Fetch upcoming matches",
      "POST /api/predict  — Generate a prediction",
      "GET  /api/history   — View all predictions",
      "GET  /api/accuracy  — View prediction accuracy",
      "POST /api/result    — Record a match result",
    ],
  });
});

export default app;
