// ─────────────────────────────────────────────
// Cricket Predictor — Main Orchestrator
// Supports: IPL, T20I, ODI, Test (any format)
// Modes: pre-match, live, completed (accuracy check)
// ─────────────────────────────────────────────

import dotenv from "dotenv";
dotenv.config();

import { CricAPIClient } from "./api/cricapi";
import { CricbuzzScraper } from "./scrapers/cricbuzz";
import { ESPNCricinfoScraper } from "./scrapers/espncricinfo";
import { TeamRepo } from "./repos/teamRepo";
import { PredictionAgent } from "./agents/predictionAgent";
import { PredictionHistory } from "./repos/predictionHistory";
import { Prediction, UpcomingMatch, BrowsableMatch, PredictionRecord } from "./types";

export class CricketPredictor {
  private cricapi: CricAPIClient;
  private cricbuzz: CricbuzzScraper;
  private espn: ESPNCricinfoScraper;
  private teamRepo: TeamRepo;
  private agent: PredictionAgent;
  public history: PredictionHistory;

  constructor() {
    const cricApiKey = process.env.CRICAPI_KEY || "";
    const groqKey = process.env.GROQ_API_KEY || "";

    if (!groqKey || groqKey === "your_groq_api_key_here") {
      throw new Error(
        "GROQ_API_KEY is missing from .env file.\nGet your free key at: https://console.groq.com"
      );
    }

    this.cricapi = new CricAPIClient(cricApiKey);
    this.cricbuzz = new CricbuzzScraper();
    this.espn = new ESPNCricinfoScraper();
    this.teamRepo = new TeamRepo(cricApiKey);
    this.agent = new PredictionAgent(groqKey);
    this.history = new PredictionHistory();
  }

  // ── Get all browsable matches (live + upcoming + completed) ───────────────
  async getAllMatches(): Promise<BrowsableMatch[]> {
    return this.cricapi.getAllMatches();
  }

  // ── Get upcoming IPL matches only ─────────────────────────────────────────
  async getUpcomingMatches(): Promise<UpcomingMatch[]> {
    return this.cricapi.getUpcomingIPLMatches();
  }

  // ── Predict any match (pre-match or completed) ────────────────────────────
  async predictMatch(match: BrowsableMatch, saveToHistory = true): Promise<{
    prediction: Prediction;
    accuracyCheck?: { actualWinner: string; isCorrect: boolean; result: string };
  }> {
    console.log(`\n${"=".repeat(60)}`);
    console.log(`🏏 Predicting: ${match.team1} vs ${match.team2}`);
    console.log(`📍 ${match.venue} | 📅 ${match.date} | ${match.format} | ${match.status.toUpperCase()}`);
    console.log(`${"=".repeat(60)}`);

    // Fetch supporting data
    const allNews = await this.cricbuzz.getIPLNews();
    const venueStats = await this.espn.getVenueStats(match.venue);

    const [team1Data, team2Data] = await Promise.all([
      this.teamRepo.getTeamData(match.team1, match.id, allNews),
      this.teamRepo.getTeamData(match.team2, match.id, allNews),
    ]);

    // For live matches pass live data; for others just use pre-match
    let prediction: Prediction;
    if (match.status === "live") {
      const liveData = await this.cricapi.getLiveScore(match.id);
      if (liveData) {
        prediction = await this.agent.predictLive(team1Data, team2Data, venueStats, liveData, match.id);
      } else {
        prediction = await this.agent.predictPreMatch(team1Data, team2Data, venueStats, match.id);
      }
    } else {
      prediction = await this.agent.predictPreMatch(team1Data, team2Data, venueStats, match.id);
    }

    // Save to history
    let record: PredictionRecord | null = null;
    if (saveToHistory) {
      record = this.history.save(match, prediction);
    }

    // For completed matches: check accuracy immediately
    let accuracyCheck: { actualWinner: string; isCorrect: boolean; result: string } | undefined;
    if (match.status === "completed" && match.actualWinner) {
      const isCorrect =
        match.actualWinner.toLowerCase().includes(prediction.predictedWinner.toLowerCase()) ||
        prediction.predictedWinner.toLowerCase().includes(match.actualWinner.toLowerCase());

      accuracyCheck = {
        actualWinner: match.actualWinner,
        isCorrect,
        result: match.actualResult || "Match completed",
      };
    }

    return { prediction, accuracyCheck };
  }

  // ── Predict from UpcomingMatch (backward compat with old CLI) ─────────────
  async predictUpcomingMatch(match: UpcomingMatch): Promise<Prediction> {
    const browsable: BrowsableMatch = {
      ...match,
      status: "upcoming",
      format: "IPL",
      series: match.matchNumber || "IPL 2025",
    };
    const { prediction } = await this.predictMatch(browsable);
    return prediction;
  }

  // ── Check accuracy of a past prediction against real result ───────────────
  async checkAccuracy(matchId: string): Promise<PredictionRecord | null> {
    const result = await this.cricapi.getMatchResult(matchId);
    if (!result) {
      console.warn(`[Predictor] Could not fetch result for match ${matchId}`);
      return null;
    }
    return this.history.updateWithResult(matchId, result.winner, result.result);
  }

  // ── Get prediction accuracy stats ─────────────────────────────────────────
  getAccuracyStats() {
    return this.history.getStats();
  }

  // ── Get prediction history ────────────────────────────────────────────────
  getHistory(): PredictionRecord[] {
    return this.history.getAll();
  }
}

// Keep backward compatibility alias
export { CricketPredictor as IPLPredictor };
