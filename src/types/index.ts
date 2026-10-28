// ─────────────────────────────────────────────
// Core domain types for the IPL Predictor
// ─────────────────────────────────────────────

export interface Team {
  name: string;
  shortName: string;
}

export interface Player {
  name: string;
  role: string; // batsman, bowler, all-rounder, wicket-keeper
  recentForm?: string;
  stats?: PlayerStats;
}

export interface PlayerStats {
  batting?: {
    matches: number;
    runs: number;
    average: number;
    strikeRate: number;
    fifties: number;
    hundreds: number;
  };
  bowling?: {
    matches: number;
    wickets: number;
    economy: number;
    average: number;
  };
}

export interface RecentMatch {
  opponent: string;
  result: string; // "Won" | "Lost"
  score: string;
  date: string;
}

export interface VenueStats {
  name: string;
  city: string;
  averageFirstInningsScore?: number;
  averageSecondInningsScore?: number;
  winsBattingFirst?: number;
  winsBowlingFirst?: number;
  pitchDescription?: string;
}

export interface TeamData {
  team: Team;
  recentForm: RecentMatch[];        // Last 5 matches
  playingXI: Player[];              // Current squad
  injuries: string[];               // Injury news
  squadNews: string[];              // General squad updates
  headToHead?: HeadToHead;
}

export interface HeadToHead {
  totalMatches: number;
  team1Wins: number;
  team2Wins: number;
  lastFiveResults: string[];
}

export interface UpcomingMatch {
  id: string;
  team1: string;
  team2: string;
  venue: string;
  date: string;
  time: string;
  matchNumber?: string;
}

export interface Prediction {
  matchId: string;
  team1: string;
  team2: string;
  predictedWinner: string;
  winProbability: {
    team1: number;
    team2: number;
  };
  confidence: "High" | "Medium" | "Low";
  reasoning: string;
  keyFactors: string[];
  venue: string;
  date: string;
  predictionType: "pre-match" | "live";
  // Live match fields (optional)
  currentScore?: string;
  oversPlayed?: string;
  liveUpdate?: string;
}

export interface LiveMatchData {
  matchId: string;
  status: string;
  currentScore?: string;
  oversPlayed?: string;
  requiredRunRate?: string;
  currentRunRate?: string;
  lastWicket?: string;
  recentOvers?: string;
}

// ── Extended match type for browsing all matches ──────────────────────────
export type MatchStatus = "live" | "upcoming" | "completed";
export type MatchFormat = "T20" | "ODI" | "Test" | "T20I" | "IPL" | "Other";

export interface BrowsableMatch {
  id: string;
  team1: string;
  team2: string;
  venue: string;
  date: string;
  time: string;
  status: MatchStatus;
  format: MatchFormat;
  series: string;
  // Completed match fields
  actualResult?: string;       // e.g. "Mumbai Indians won by 6 wickets"
  actualWinner?: string;       // team name
  score?: string;              // final score string
  // Live match fields
  currentScore?: string;
  liveStatus?: string;
}

// ── Prediction record saved to history ───────────────────────────────────
export interface PredictionRecord {
  id: string;                  // unique record id
  savedAt: string;             // ISO timestamp
  match: BrowsableMatch;
  prediction: Prediction;
  // Accuracy check (filled in when match completes)
  actualWinner?: string;
  isCorrect?: boolean;
}
