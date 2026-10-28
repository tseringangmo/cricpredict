// ─────────────────────────────────────────────
// Cricket Predictor — Web Server
// New endpoints:
//   GET  /api/matches/all         → all matches (live+upcoming+completed)
//   POST /api/predict/match       → predict any BrowsableMatch
//   POST /api/accuracy/check      → compare prediction vs actual result
//   GET  /api/history             → prediction history + accuracy stats
//   POST /api/history/clear       → clear history
// ─────────────────────────────────────────────

import dotenv from "dotenv";
dotenv.config();

import express, { Request, Response } from "express";
import cors from "cors";
import path from "path";
import { CricketPredictor } from "../predictor";
import { BrowsableMatch, UpcomingMatch } from "../types";

const app = express();
const PORT = parseInt(process.env.PORT || "3000");

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

let predictor: CricketPredictor | null = null;
function getPredictor(): CricketPredictor {
  if (!predictor) predictor = new CricketPredictor();
  return predictor;
}

// ── Health ────────────────────────────────────────────────────────────────────
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    hasGroqKey: !!(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY !== "your_groq_api_key_here"),
    hasCricApiKey: !!(process.env.CRICAPI_KEY && process.env.CRICAPI_KEY !== "your_cricapi_key_here"),
    timestamp: new Date().toISOString(),
  });
});

// ── All matches (live + upcoming + completed) ─────────────────────────────────
app.get("/api/matches/all", async (_req: Request, res: Response) => {
  try {
    const matches = await getPredictor().getAllMatches();
    res.json({ success: true, data: matches });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Upcoming IPL matches (legacy) ─────────────────────────────────────────────
app.get("/api/matches", async (_req: Request, res: Response) => {
  try {
    const matches = await getPredictor().getUpcomingMatches();
    res.json({ success: true, data: matches });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Predict any match (BrowsableMatch) ───────────────────────────────────────
app.post("/api/predict/match", async (req: Request, res: Response) => {
  try {
    const match: BrowsableMatch = req.body;
    if (!match.team1 || !match.team2) {
      return res.status(400).json({ success: false, error: "team1 and team2 are required" });
    }
    // Set safe defaults
    match.id = match.id || `web-${Date.now()}`;
    match.venue = match.venue || "TBD";
    match.date = match.date || new Date().toISOString().split("T")[0];
    match.status = match.status || "upcoming";
    match.format = match.format || "T20";
    match.series = match.series || `${match.team1} vs ${match.team2}`;

    console.log(`[API] Predicting: ${match.team1} vs ${match.team2} [${match.format}] [${match.status}]`);
    const result = await getPredictor().predictMatch(match);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Legacy predict endpoint (UpcomingMatch) ───────────────────────────────────
app.post("/api/predict", async (req: Request, res: Response) => {
  try {
    const match: UpcomingMatch = req.body;
    if (!match.team1 || !match.team2) {
      return res.status(400).json({ success: false, error: "team1 and team2 are required" });
    }
    match.id = match.id || `web-${Date.now()}`;
    const prediction = await getPredictor().predictUpcomingMatch(match);
    res.json({ success: true, data: prediction });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Live prediction ───────────────────────────────────────────────────────────
app.post("/api/predict/live", async (req: Request, res: Response) => {
  try {
    const { matchId, team1, team2 } = req.body;
    if (!matchId || !team1 || !team2) {
      return res.status(400).json({ success: false, error: "matchId, team1, team2 required" });
    }
    // Build a BrowsableMatch for live
    const match: BrowsableMatch = {
      id: matchId, team1, team2, venue: "TBD",
      date: new Date().toISOString().split("T")[0], time: "",
      status: "live", format: "T20", series: `${team1} vs ${team2}`,
    };
    const result = await getPredictor().predictMatch(match);
    res.json({ success: true, data: result.prediction });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Accuracy check ────────────────────────────────────────────────────────────
app.post("/api/accuracy/check", async (req: Request, res: Response) => {
  try {
    const { matchId, actualWinner } = req.body;
    if (!matchId || !actualWinner) {
      return res.status(400).json({ success: false, error: "matchId and actualWinner required" });
    }
    const record = getPredictor().history.updateWithResult(matchId, actualWinner, `${actualWinner} won`);
    res.json({ success: true, data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Prediction history + stats ────────────────────────────────────────────────
app.get("/api/history", (_req: Request, res: Response) => {
  try {
    const records = getPredictor().getHistory();
    const stats = getPredictor().getAccuracyStats();
    res.json({ success: true, data: { records, stats } });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Clear history ─────────────────────────────────────────────────────────────
app.post("/api/history/clear", (_req: Request, res: Response) => {
  try {
    getPredictor().history.clear();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Team and venue lists ──────────────────────────────────────────────────────
app.get("/api/teams", (_req: Request, res: Response) => {
  res.json({ success: true, data: [
    { name: "Mumbai Indians", short: "MI" },
    { name: "Chennai Super Kings", short: "CSK" },
    { name: "Royal Challengers Bengaluru", short: "RCB" },
    { name: "Kolkata Knight Riders", short: "KKR" },
    { name: "Delhi Capitals", short: "DC" },
    { name: "Sunrisers Hyderabad", short: "SRH" },
    { name: "Rajasthan Royals", short: "RR" },
    { name: "Punjab Kings", short: "PBKS" },
    { name: "Lucknow Super Giants", short: "LSG" },
    { name: "Gujarat Titans", short: "GT" },
    { name: "India", short: "IND" },
    { name: "Australia", short: "AUS" },
    { name: "England", short: "ENG" },
    { name: "Pakistan", short: "PAK" },
    { name: "South Africa", short: "SA" },
    { name: "New Zealand", short: "NZ" },
  ]});
});

app.get("/api/venues", (_req: Request, res: Response) => {
  res.json({ success: true, data: [
    "Wankhede Stadium, Mumbai",
    "MA Chidambaram Stadium, Chennai",
    "M. Chinnaswamy Stadium, Bengaluru",
    "Eden Gardens, Kolkata",
    "Narendra Modi Stadium, Ahmedabad",
    "Arun Jaitley Stadium, Delhi",
    "Rajiv Gandhi International Stadium, Hyderabad",
    "Sawai Mansingh Stadium, Jaipur",
    "Lord's Cricket Ground, London",
    "Melbourne Cricket Ground, Melbourne",
  ]});
});

// ── Serve dashboard ───────────────────────────────────────────────────────────
app.get("*", (_req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`\n${"═".repeat(55)}`);
  console.log(`🏏  Cricket Predictor — Web Server`);
  console.log(`${"═".repeat(55)}`);
  console.log(`🌐  Dashboard : http://localhost:${PORT}`);
  console.log(`🔌  API Base  : http://localhost:${PORT}/api`);
  console.log(`${"═".repeat(55)}\n`);

  if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY === "your_groq_api_key_here") {
    console.warn("⚠️  GROQ_API_KEY not set — get your free key at https://console.groq.com");
  }
});

export default app;
