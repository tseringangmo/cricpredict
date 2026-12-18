/**
 * server.ts — Entry point for the CricPredict application.
 *
 * This file does one thing: starts the Express server on the configured port.
 * We keep this separate from app.ts so that the Express app can be imported
 * and tested without automatically starting a server.
 */

import app from "./app";

// Read the port from environment variables, default to 3000 if not set
const PORT = process.env.PORT || 3000;

// Start the server and log a confirmation message
app.listen(PORT, () => {
  console.log(`
  ╔═══════════════════════════════════════════════╗
  ║         🏏 CricPredict API is running!        ║
  ║                                               ║
  ║   Local:  http://localhost:${PORT}              ║
  ║                                               ║
  ║   Endpoints:                                  ║
  ║     GET  /api/matches   — Upcoming matches    ║
  ║     POST /api/predict   — Make a prediction   ║
  ║     GET  /api/history   — Prediction history  ║
  ║     GET  /api/accuracy  — Accuracy stats      ║
  ║     POST /api/result    — Record result       ║
  ╚═══════════════════════════════════════════════╝
  `);
});
