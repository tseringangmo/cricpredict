// ─────────────────────────────────────────────
// Prediction History Store
// Saves every prediction to a local JSON file.
// Can compare predictions against actual results
// to track accuracy over time.
// ─────────────────────────────────────────────

import fs from "fs";
import path from "path";
import { PredictionRecord, Prediction, BrowsableMatch } from "../types";

const HISTORY_FILE = path.join(process.cwd(), "prediction-history.json");

export class PredictionHistory {

  // ── Load all records from disk ────────────────────────────────────────────
  load(): PredictionRecord[] {
    try {
      if (!fs.existsSync(HISTORY_FILE)) return [];
      const raw = fs.readFileSync(HISTORY_FILE, "utf-8");
      return JSON.parse(raw) as PredictionRecord[];
    } catch {
      return [];
    }
  }

  // ── Save a new prediction ─────────────────────────────────────────────────
  save(match: BrowsableMatch, prediction: Prediction): PredictionRecord {
    const records = this.load();

    const record: PredictionRecord = {
      id: `pred-${Date.now()}`,
      savedAt: new Date().toISOString(),
      match,
      prediction,
      // If match already has an actual result, check accuracy immediately
      actualWinner: match.actualWinner,
      isCorrect: match.actualWinner
        ? match.actualWinner.toLowerCase().includes(prediction.predictedWinner.toLowerCase()) ||
          prediction.predictedWinner.toLowerCase().includes(match.actualWinner.toLowerCase())
        : undefined,
    };

    records.unshift(record); // newest first
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(records, null, 2));
    console.log(`[History] Saved prediction #${records.length} → ${HISTORY_FILE}`);
    return record;
  }

  // ── Update a record with actual result (for accuracy check) ──────────────
  updateWithResult(matchId: string, actualWinner: string, actualResult: string): PredictionRecord | null {
    const records = this.load();
    const idx = records.findIndex((r) => r.match.id === matchId || r.prediction.matchId === matchId);

    if (idx === -1) {
      console.warn(`[History] No prediction found for match ${matchId}`);
      return null;
    }

    const record = records[idx];
    record.actualWinner = actualWinner;
    record.match.actualWinner = actualWinner;
    record.match.actualResult = actualResult;
    record.match.status = "completed";

    // Check if prediction was correct (flexible string match)
    record.isCorrect =
      actualWinner.toLowerCase().includes(record.prediction.predictedWinner.toLowerCase()) ||
      record.prediction.predictedWinner.toLowerCase().includes(actualWinner.toLowerCase());

    records[idx] = record;
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(records, null, 2));
    return record;
  }

  // ── Get accuracy stats ────────────────────────────────────────────────────
  getStats(): {
    total: number;
    checked: number;
    correct: number;
    accuracy: number;
    byFormat: Record<string, { total: number; correct: number }>;
  } {
    const records = this.load();
    const checked = records.filter((r) => r.isCorrect !== undefined);
    const correct = checked.filter((r) => r.isCorrect === true);

    const byFormat: Record<string, { total: number; correct: number }> = {};
    for (const r of checked) {
      const fmt = r.match.format || "Other";
      if (!byFormat[fmt]) byFormat[fmt] = { total: 0, correct: 0 };
      byFormat[fmt].total++;
      if (r.isCorrect) byFormat[fmt].correct++;
    }

    return {
      total: records.length,
      checked: checked.length,
      correct: correct.length,
      accuracy: checked.length > 0 ? Math.round((correct.length / checked.length) * 100) : 0,
      byFormat,
    };
  }

  // ── Get all records (newest first) ───────────────────────────────────────
  getAll(): PredictionRecord[] {
    return this.load();
  }

  // ── Clear all history ─────────────────────────────────────────────────────
  clear(): void {
    fs.writeFileSync(HISTORY_FILE, "[]");
  }
}
