/**
 * cricApiService.ts — Talks to the CricAPI to fetch live cricket match data.
 *
 * CricAPI (https://cricapi.com/) provides endpoints for current/upcoming matches.
 * We use Axios to make HTTP requests and return simplified objects so the rest
 * of our app doesn't need to know about the raw API response shape.
 */

import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Simplified match info returned by getUpcomingMatches. */
export interface MatchSummary {
  matchId: string;
  team1: string;
  team2: string;
  date: string;
  venue: string;
}

/** Detailed match info returned by getMatchDetails. */
export interface MatchDetails {
  matchId: string;
  team1: string;
  team2: string;
  venue: string;
  matchFormat: string; // e.g. "T20", "ODI", "Test"
  date: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Base URL for CricAPI v2. All endpoints start here. */
const CRICAPI_BASE_URL = "https://api.cricapi.com/v1";

// ---------------------------------------------------------------------------
// Public functions
// ---------------------------------------------------------------------------

/**
 * getUpcomingMatches — Fetches current/upcoming cricket matches from CricAPI.
 *
 * How it works:
 * 1. Reads the API key from the .env file.
 * 2. Calls the CricAPI "currentMatches" endpoint.
 * 3. Maps the raw response into a clean list of { matchId, team1, team2, date, venue }.
 *
 * @returns An array of MatchSummary objects, or throws an error if something goes wrong.
 */
export async function getUpcomingMatches(): Promise<MatchSummary[]> {
  // Step 1: Make sure the API key is configured
  const apiKey = process.env.CRICAPI_KEY;
  if (!apiKey) {
    throw new Error(
      "CRICAPI_KEY is not set. Please add it to your .env file. " +
        "You can get a free key at https://cricapi.com/"
    );
  }

  try {
    // Step 2: Call the CricAPI currentMatches endpoint
    const response = await axios.get(`${CRICAPI_BASE_URL}/currentMatches`, {
      params: { apikey: apiKey, offset: 0 },
    });

    const data = response.data;

    // CricAPI returns { status: "success", data: [...] } on success
    if (data.status !== "success" || !Array.isArray(data.data)) {
      throw new Error(
        `CricAPI returned an unexpected response: ${data.status || "unknown status"}`
      );
    }

    // Step 3: Map each raw match into our simplified MatchSummary shape
    const matches: MatchSummary[] = data.data.map((match: any) => ({
      matchId: match.id || "unknown",
      team1: match.teamInfo?.[0]?.name || match.teams?.[0] || "TBD",
      team2: match.teamInfo?.[1]?.name || match.teams?.[1] || "TBD",
      date: match.dateTimeGMT || match.date || "TBD",
      venue: match.venue || "TBD",
    }));

    return matches;
  } catch (error: any) {
    // If it's our own thrown error, just re-throw it
    if (error.message?.includes("CRICAPI_KEY")) throw error;

    // Otherwise wrap it in a friendlier message
    throw new Error(
      `Failed to fetch matches from CricAPI: ${error.message || "Unknown error"}`
    );
  }
}

/**
 * getMatchDetails — Fetches detailed info about a specific match.
 *
 * How it works:
 * 1. Reads the API key from .env.
 * 2. Calls the CricAPI "match_info" endpoint with the given matchId.
 * 3. Returns a MatchDetails object with team names, venue, and format.
 *
 * @param matchId - The CricAPI match ID to look up.
 * @returns A MatchDetails object.
 */
export async function getMatchDetails(
  matchId: string
): Promise<MatchDetails> {
  const apiKey = process.env.CRICAPI_KEY;
  if (!apiKey) {
    throw new Error(
      "CRICAPI_KEY is not set. Please add it to your .env file. " +
        "You can get a free key at https://cricapi.com/"
    );
  }

  try {
    const response = await axios.get(`${CRICAPI_BASE_URL}/match_info`, {
      params: { apikey: apiKey, id: matchId },
    });

    const data = response.data;

    if (data.status !== "success" || !data.data) {
      throw new Error(
        `CricAPI returned an unexpected response for match ${matchId}: ${data.status || "unknown"}`
      );
    }

    const match = data.data;

    /**
     * Determine the match format (T20, ODI, Test).
     * CricAPI stores this in the "matchType" field, but the naming can vary,
     * so we normalise common values into our three categories.
     */
    const rawType: string = (match.matchType || "").toLowerCase();
    let matchFormat = "Unknown";
    if (rawType.includes("t20")) matchFormat = "T20";
    else if (rawType.includes("odi")) matchFormat = "ODI";
    else if (rawType.includes("test")) matchFormat = "Test";
    else matchFormat = match.matchType || "Unknown";

    return {
      matchId: match.id || matchId,
      team1: match.teamInfo?.[0]?.name || match.teams?.[0] || "TBD",
      team2: match.teamInfo?.[1]?.name || match.teams?.[1] || "TBD",
      venue: match.venue || "TBD",
      matchFormat,
      date: match.dateTimeGMT || match.date || "TBD",
    };
  } catch (error: any) {
    if (error.message?.includes("CRICAPI_KEY")) throw error;

    throw new Error(
      `Failed to fetch details for match ${matchId}: ${error.message || "Unknown error"}`
    );
  }
}
