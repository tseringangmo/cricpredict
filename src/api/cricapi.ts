// ─────────────────────────────────────────────
// CricAPI Client (Extended)
// Supports ALL cricket matches:
//   - Live matches (any format)
//   - Upcoming matches (any format)
//   - Recent/completed matches (for accuracy checking)
// Docs: https://cricapi.com/how-to-use/
// ─────────────────────────────────────────────

import axios from "axios";
import { UpcomingMatch, LiveMatchData, BrowsableMatch, MatchStatus, MatchFormat } from "../types";

const BASE_URL = "https://api.cricapi.com/v1";

export class CricAPIClient {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  // ── Helper: GET request ───────────────────────────────────────────────────
  private async get(endpoint: string, params: Record<string, any> = {}) {
    try {
      const response = await axios.get(`${BASE_URL}/${endpoint}`, {
        params: { apikey: this.apiKey, ...params },
        timeout: 12000,
      });
      return response.data;
    } catch (error: any) {
      console.warn(`[CricAPI] Request failed for ${endpoint}: ${error.message}`);
      return null;
    }
  }

  // ── Get ALL browsable matches: live + upcoming + recent ───────────────────
  async getAllMatches(): Promise<BrowsableMatch[]> {
    console.log("[CricAPI] Fetching all matches (live + upcoming + recent)...");

    if (!this.apiKey || this.apiKey === "your_cricapi_key_here") {
      console.warn("[CricAPI] No API key — using fallback match list");
      return this.getFallbackAllMatches();
    }

    // Fetch current scores (includes live + upcoming)
    const scoreData = await this.get("cricScore");
    // Fetch recent completed matches
    const recentData = await this.get("matches", { offset: 0 });

    const matches: BrowsableMatch[] = [];
    const seen = new Set<string>();

    // ── Parse live/upcoming from cricScore ──
    if (scoreData?.data) {
      for (const m of scoreData.data) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);

        const status = this.parseStatus(m);
        matches.push({
          id: m.id,
          team1: m.t1 || "TBA",
          team2: m.t2 || "TBA",
          venue: m.venue || "TBD",
          date: m.date || "",
          time: m.dateTimeGMT || "",
          status,
          format: this.parseFormat(m.matchType, m.name),
          series: m.series || m.name || "Cricket",
          currentScore: m.t1s || m.t2s
            ? `${m.t1}: ${m.t1s || "—"}  |  ${m.t2}: ${m.t2s || "—"}`
            : undefined,
          liveStatus: m.status,
        });
      }
    }

    // ── Parse recent/completed from matches endpoint ──
    if (recentData?.data) {
      for (const m of recentData.data) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);

        const winner = this.extractWinner(m);
        matches.push({
          id: m.id,
          team1: m.teams?.[0] || m.t1 || "Team 1",
          team2: m.teams?.[1] || m.t2 || "Team 2",
          venue: m.venue || "TBD",
          date: m.date || m.dateTimeGMT || "",
          time: m.dateTimeGMT || "",
          status: "completed",
          format: this.parseFormat(m.matchType, m.name),
          series: m.series || m.name || "Cricket",
          actualResult: m.status || "",
          actualWinner: winner,
          score: m.score
            ? m.score.map((s: any) => `${s.inning}: ${s.r}/${s.w} (${s.o} ov)`).join("  |  ")
            : undefined,
        });
      }
    }

    if (matches.length === 0) return this.getFallbackAllMatches();

    // Sort: live first, then upcoming, then completed (most recent first)
    return matches.sort((a, b) => {
      const order = { live: 0, upcoming: 1, completed: 2 };
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
  }

  // ── Get upcoming IPL matches only (used by original flow) ─────────────────
  async getUpcomingIPLMatches(): Promise<UpcomingMatch[]> {
    const all = await this.getAllMatches();
    const ipl = all.filter(
      (m) =>
        (m.status === "upcoming" || m.status === "live") &&
        (m.series.toLowerCase().includes("ipl") ||
          m.format === "IPL" ||
          (this.isIPLTeam(m.team1) && this.isIPLTeam(m.team2)))
    );

    if (ipl.length === 0) return this.getFallbackUpcomingMatches();

    return ipl.slice(0, 5).map((m) => ({
      id: m.id,
      team1: m.team1,
      team2: m.team2,
      venue: m.venue,
      date: m.date,
      time: m.time,
      matchNumber: m.series,
    }));
  }

  // ── Get live score details ────────────────────────────────────────────────
  async getLiveScore(matchId: string): Promise<LiveMatchData | null> {
    console.log(`[CricAPI] Fetching live score for ${matchId}...`);
    const data = await this.get("match_info", { id: matchId });
    if (!data?.data) return null;

    const m = data.data;
    return {
      matchId,
      status: m.status || "In Progress",
      currentScore: m.score?.[0]
        ? `${m.score[0].r}/${m.score[0].w} (${m.score[0].o} ov)`
        : undefined,
      oversPlayed: m.score?.[0]?.o?.toString(),
      requiredRunRate: undefined,
      currentRunRate: undefined,
    };
  }

  // ── Get match result (for completed matches) ──────────────────────────────
  async getMatchResult(matchId: string): Promise<{ winner: string; result: string } | null> {
    const data = await this.get("match_info", { id: matchId });
    if (!data?.data) return null;

    const m = data.data;
    const winner = this.extractWinner(m);
    return {
      winner,
      result: m.status || "Match completed",
    };
  }

  // ── Get squad ─────────────────────────────────────────────────────────────
  async getSquad(matchId: string): Promise<{ team1Players: string[]; team2Players: string[] }> {
    const data = await this.get("match_squad", { id: matchId });
    if (!data?.data) return { team1Players: [], team2Players: [] };

    const squads = data.data;
    return {
      team1Players: squads?.[0]?.players?.map((p: any) => p.name) || [],
      team2Players: squads?.[1]?.players?.map((p: any) => p.name) || [],
    };
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private parseStatus(m: any): MatchStatus {
    const status = (m.status || "").toLowerCase();
    if (status.includes("live") || status.includes("progress") || status.includes("innings"))
      return "live";
    if (status.includes("won") || status.includes("drawn") || status.includes("tied") || status.includes("no result"))
      return "completed";
    return "upcoming";
  }

  private parseFormat(matchType: string, name: string = ""): MatchFormat {
    const t = (matchType || "").toLowerCase();
    const n = name.toLowerCase();
    if (n.includes("ipl")) return "IPL";
    if (t === "t20" || n.includes("t20i")) return t === "t20" && (n.includes("international") || n.includes("t20i")) ? "T20I" : "T20";
    if (t === "odi") return "ODI";
    if (t === "test") return "Test";
    if (t === "t20i") return "T20I";
    return "Other";
  }

  private extractWinner(m: any): string {
    const status = m.status || m.matchWinner || "";
    // "Mumbai Indians won by 6 wickets" → extract team name
    const wonMatch = status.match(/^(.+?)\s+won/i);
    if (wonMatch) return wonMatch[1].trim();
    if (m.matchWinner) return m.matchWinner;
    return "";
  }

  private isIPLTeam(name: string = ""): boolean {
    const teams = ["Mumbai Indians", "Chennai Super Kings", "Royal Challengers",
      "Kolkata Knight Riders", "Delhi Capitals", "Sunrisers Hyderabad",
      "Rajasthan Royals", "Punjab Kings", "Lucknow Super Giants", "Gujarat Titans",
      "MI", "CSK", "RCB", "KKR", "DC", "SRH", "RR", "PBKS", "LSG", "GT"];
    return teams.some((t) => name.toLowerCase().includes(t.toLowerCase()));
  }

  // ── Fallback data ─────────────────────────────────────────────────────────
  private getFallbackAllMatches(): BrowsableMatch[] {
    const today = new Date().toISOString().split("T")[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];

    return [
      // Live
      {
        id: "live-1",
        team1: "India", team2: "Australia",
        venue: "Narendra Modi Stadium, Ahmedabad",
        date: today, time: "14:00 IST",
        status: "live", format: "T20I",
        series: "India vs Australia T20I Series 2025",
        currentScore: "India: 145/4 (16.2 ov)  |  Australia: yet to bat",
        liveStatus: "India innings in progress",
      },
      {
        id: "live-2",
        team1: "Mumbai Indians", team2: "Chennai Super Kings",
        venue: "Wankhede Stadium, Mumbai",
        date: today, time: "19:30 IST",
        status: "live", format: "IPL",
        series: "IPL 2025",
        currentScore: "MI: 178/5 (18.0 ov)  |  CSK: yet to bat",
        liveStatus: "MI innings in progress",
      },
      // Upcoming
      {
        id: "upcoming-1",
        team1: "Royal Challengers Bengaluru", team2: "Kolkata Knight Riders",
        venue: "M. Chinnaswamy Stadium, Bengaluru",
        date: tomorrow, time: "19:30 IST",
        status: "upcoming", format: "IPL",
        series: "IPL 2025",
      },
      {
        id: "upcoming-2",
        team1: "England", team2: "Pakistan",
        venue: "Lord's Cricket Ground, London",
        date: tomorrow, time: "11:00 IST",
        status: "upcoming", format: "Test",
        series: "England vs Pakistan Test Series 2025",
      },
      {
        id: "upcoming-3",
        team1: "Sunrisers Hyderabad", team2: "Delhi Capitals",
        venue: "Rajiv Gandhi International Stadium, Hyderabad",
        date: tomorrow, time: "15:30 IST",
        status: "upcoming", format: "IPL",
        series: "IPL 2025",
      },
      // Completed
      {
        id: "completed-1",
        team1: "Rajasthan Royals", team2: "Punjab Kings",
        venue: "Sawai Mansingh Stadium, Jaipur",
        date: yesterday, time: "19:30 IST",
        status: "completed", format: "IPL",
        series: "IPL 2025",
        actualResult: "Rajasthan Royals won by 23 runs",
        actualWinner: "Rajasthan Royals",
        score: "RR: 192/4 (20 ov)  |  PBKS: 169/8 (20 ov)",
      },
      {
        id: "completed-2",
        team1: "South Africa", team2: "New Zealand",
        venue: "Newlands, Cape Town",
        date: yesterday, time: "16:00 IST",
        status: "completed", format: "ODI",
        series: "SA vs NZ ODI Series 2025",
        actualResult: "New Zealand won by 4 wickets",
        actualWinner: "New Zealand",
        score: "SA: 241/8 (50 ov)  |  NZ: 244/6 (48.3 ov)",
      },
      {
        id: "completed-3",
        team1: "Gujarat Titans", team2: "Lucknow Super Giants",
        venue: "Narendra Modi Stadium, Ahmedabad",
        date: yesterday, time: "15:30 IST",
        status: "completed", format: "IPL",
        series: "IPL 2025",
        actualResult: "Gujarat Titans won by 7 wickets",
        actualWinner: "Gujarat Titans",
        score: "LSG: 158/7 (20 ov)  |  GT: 162/3 (18.4 ov)",
      },
    ];
  }

  private getFallbackUpcomingMatches(): UpcomingMatch[] {
    return this.getFallbackAllMatches()
      .filter((m) => m.status === "upcoming" || m.status === "live")
      .map((m) => ({ id: m.id, team1: m.team1, team2: m.team2, venue: m.venue, date: m.date, time: m.time }));
  }
}
