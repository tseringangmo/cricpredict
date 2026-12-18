/**
 * predictionStore.ts — File-based storage for predictions using Node's built-in fs module.
 *
 * Instead of a database, we read/write a simple JSON file (data/predictions.json).
 * This keeps the project dependency-free and easy to understand.
 */

import fs from "fs";
import path from "path";

// ---------------------------------------------------------------------------
// Types — simple interfaces describing the shape of our data
// ---------------------------------------------------------------------------

/** A single prediction record stored in our JSON file. */
export interface Prediction {
  id: string;
  matchId: string;
  team1: string;
  team2: string;
  predictedAt: string; // ISO date string
  team1WinProbability: number;
  team2WinProbability: number;
  reasoning: string;
  actualResult: string | null; // filled in later when match result is known
  isCorrect: boolean | null; // filled in later after comparing prediction vs result
}

/** Stats returned by the accuracy endpoint. */
export interface AccuracyStats {
  totalPredictions: number;
  correctPredictions: number;
  accuracyPercentage: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Resolve the absolute path to our JSON data file.
 * path.join + __dirname ensures it works regardless of where you run the app from.
 */
const DATA_FILE = path.join(__dirname, "../../data/predictions.json");

/**
 * ensureFileExists — If the JSON file doesn't exist yet, create it with an
 * empty array so that later reads don't crash.
 */
function ensureFileExists(): void {
  const dir = path.dirname(DATA_FILE);
  // Create the "data" folder if it's missing
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  // Create the file with an empty array if it's missing
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2), "utf-8");
  }
}

/**
 * readPredictions — Reads and parses the JSON file into an array of Prediction objects.
 * Always calls ensureFileExists first so we never read a file that isn't there.
 */
function readPredictions(): Prediction[] {
  ensureFileExists();
  const raw = fs.readFileSync(DATA_FILE, "utf-8");
  return JSON.parse(raw) as Prediction[];
}

/**
 * writePredictions — Overwrites the JSON file with the given array.
 * We use JSON.stringify with 2-space indentation so the file is human-readable.
 */
function writePredictions(predictions: Prediction[]): void {
  ensureFileExists();
  fs.writeFileSync(DATA_FILE, JSON.stringify(predictions, null, 2), "utf-8");
}

// ---------------------------------------------------------------------------
// Public functions — these are what the route handlers call
// ---------------------------------------------------------------------------

/**
 * savePrediction — Appends a new prediction to the JSON file.
 *
 * @param prediction - The prediction object to save.
 * @returns The saved prediction (same object, for convenience).
 */
export function savePrediction(prediction: Prediction): Prediction {
  const predictions = readPredictions();
  predictions.push(prediction);
  writePredictions(predictions);
  return prediction;
}

/**
 * getAllPredictions — Returns every prediction we've ever saved.
 */
export function getAllPredictions(): Prediction[] {
  return readPredictions();
}

/**
 * updateResult — After a match finishes, call this to record who actually won.
 *
 * It finds all predictions for the given matchId, sets actualResult to the
 * winner's name, and checks isCorrect by comparing whether the team with the
 * higher predicted probability matches the actual winner.
 *
 * @param matchId      - The match to update.
 * @param actualWinner - Name of the team that won (must match team1 or team2).
 * @returns The updated prediction(s), or null if no prediction was found for that matchId.
 */
export function updateResult(
  matchId: string,
  actualWinner: string
): Prediction[] | null {
  const predictions = readPredictions();

  // Find every prediction for this match (there might be more than one)
  const matching = predictions.filter((p) => p.matchId === matchId);

  if (matching.length === 0) {
    return null; // no prediction found for this matchId
  }

  for (const prediction of matching) {
    prediction.actualResult = actualWinner;

    // Determine which team we predicted would win (the one with higher probability)
    const predictedWinner =
      prediction.team1WinProbability >= prediction.team2WinProbability
        ? prediction.team1
        : prediction.team2;

    // Compare our prediction to the actual result (case-insensitive for safety)
    prediction.isCorrect =
      predictedWinner.toLowerCase() === actualWinner.toLowerCase();
  }

  writePredictions(predictions);
  return matching;
}

/**
 * getAccuracyStats — Calculates how accurate our predictions have been so far.
 *
 * Only considers predictions where we've recorded an actual result (actualResult !== null).
 * Returns an object with totalPredictions, correctPredictions, and accuracyPercentage.
 */
export function getAccuracyStats(): AccuracyStats {
  const predictions = readPredictions();

  // Filter to only predictions that have a recorded result
  const resolved = predictions.filter((p) => p.actualResult !== null);
  const correct = resolved.filter((p) => p.isCorrect === true);

  const total = resolved.length;
  const accuracyPercentage =
    total === 0 ? 0 : Math.round((correct.length / total) * 100 * 100) / 100;

  return {
    totalPredictions: total,
    correctPredictions: correct.length,
    accuracyPercentage,
  };
}
