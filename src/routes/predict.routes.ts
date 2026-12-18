/**
 * predict.routes.ts — All API routes for CricPredict.
 *
 * This file wires together the three services (CricAPI, Groq LLM, and file storage)
 * into Express route handlers. Each handler follows the same pattern:
 *   1. Validate the request input.
 *   2. Call the relevant service(s).
 *   3. Return a JSON response with appropriate HTTP status codes.
 *   4. Wrap everything in try/catch so errors don't crash the server.
 */

import { Router, Request, Response } from "express";
import { getUpcomingMatches, getMatchDetails } from "../services/cricApiService";
import { getPrediction } from "../services/groqService";
import {
  savePrediction,
  getAllPredictions,
  updateResult,
  getAccuracyStats,
  Prediction,
} from "../storage/predictionStore";

// Create an Express Router — this lets us define routes in a separate file
// and then attach them to the main app in app.ts.
const router = Router();

// ---------------------------------------------------------------------------
// GET /api/matches — Fetch upcoming cricket matches from CricAPI
// ---------------------------------------------------------------------------
router.get("/matches", async (req: Request, res: Response) => {
  try {
    const matches = await getUpcomingMatches();
    res.json({ success: true, data: matches });
  } catch (error: any) {
    console.error("Error fetching matches:", error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ---------------------------------------------------------------------------
// POST /api/predict — Generate a prediction for a specific match
//
// Request body: { "matchId": "some-id-from-cricapi" }
//
// What happens behind the scenes:
//   1. Fetch match details from CricAPI (team names, venue, format).
//   2. Send those details to LLaMA 3.1 via Groq to get a prediction.
//   3. Save the prediction to our JSON file.
//   4. Return the saved prediction to the client.
// ---------------------------------------------------------------------------
router.post("/predict", async (req: Request, res: Response) => {
  try {
    const { matchId } = req.body;

    // Validate input — matchId is required
    if (!matchId) {
      res.status(400).json({
        success: false,
        error: 'Missing required field: "matchId". Send it in the request body.',
      });
      return;
    }

    // Step 1: Get match details from CricAPI
    console.log(`[Predict] Fetching details for match: ${matchId}`);
    const matchData = await getMatchDetails(matchId);

    // Step 2: Get prediction from LLaMA 3.1 via Groq
    console.log(`[Predict] Asking LLM for prediction: ${matchData.team1} vs ${matchData.team2}`);
    const llmPrediction = await getPrediction(matchData);

    // Step 3: Build a Prediction object and save it
    const prediction: Prediction = {
      id: `pred_${Date.now()}`, // simple unique ID using timestamp
      matchId: matchData.matchId,
      team1: matchData.team1,
      team2: matchData.team2,
      predictedAt: new Date().toISOString(),
      team1WinProbability: llmPrediction.team1WinProbability,
      team2WinProbability: llmPrediction.team2WinProbability,
      reasoning: llmPrediction.reasoning,
      actualResult: null, // unknown until the match finishes
      isCorrect: null, // unknown until we compare prediction vs reality
    };

    const saved = savePrediction(prediction);

    // Step 4: Return the saved prediction
    console.log(`[Predict] Prediction saved: ${saved.id}`);
    res.status(201).json({ success: true, data: saved });
  } catch (error: any) {
    console.error("Error generating prediction:", error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ---------------------------------------------------------------------------
// GET /api/history — Return all saved predictions
// ---------------------------------------------------------------------------
router.get("/history", (req: Request, res: Response) => {
  try {
    const predictions = getAllPredictions();
    res.json({ success: true, data: predictions });
  } catch (error: any) {
    console.error("Error fetching history:", error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ---------------------------------------------------------------------------
// GET /api/accuracy — Return prediction accuracy statistics
// ---------------------------------------------------------------------------
router.get("/accuracy", (req: Request, res: Response) => {
  try {
    const stats = getAccuracyStats();
    res.json({ success: true, data: stats });
  } catch (error: any) {
    console.error("Error calculating accuracy:", error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ---------------------------------------------------------------------------
// POST /api/result — Record the actual result of a match
//
// Request body: { "matchId": "...", "actualWinner": "Team Name" }
//
// After a match finishes, call this endpoint to record who won.
// The system will then compare the prediction to the actual result
// and mark it as correct or incorrect.
// ---------------------------------------------------------------------------
router.post("/result", (req: Request, res: Response) => {
  try {
    const { matchId, actualWinner } = req.body;

    // Validate input — both fields are required
    if (!matchId || !actualWinner) {
      res.status(400).json({
        success: false,
        error:
          'Missing required fields: "matchId" and "actualWinner". Send both in the request body.',
      });
      return;
    }

    const updated = updateResult(matchId, actualWinner);

    if (!updated) {
      res.status(404).json({
        success: false,
        error: `No prediction found for matchId: ${matchId}`,
      });
      return;
    }

    console.log(`[Result] Updated ${updated.length} prediction(s) for match: ${matchId}`);
    res.json({ success: true, data: updated });
  } catch (error: any) {
    console.error("Error updating result:", error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
