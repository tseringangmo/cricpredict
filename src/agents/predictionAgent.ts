// ─────────────────────────────────────────────
// Groq Prediction Agent
// Uses Groq's free API with LLaMA 3 to predict:
//   - Match winner
//   - Win probability (%)
//   - Key factors & reasoning
//
// Groq API is OpenAI-compatible, so we use axios directly.
// Get your free key at: https://console.groq.com
// ─────────────────────────────────────────────

import axios from "axios";
import { TeamData, VenueStats, LiveMatchData, Prediction } from "../types";

interface PredictionSchema {
  thinking_steps: string[];
  key_factors: string[];
  team1_win_probability: number;
  team2_win_probability: number;
  predicted_winner: string;
  confidence: "High" | "Medium" | "Low";
  detailed_reasoning: string;
}

export class PredictionAgent {
  private apiKey: string;
  private model = "openai/gpt-oss-120b"; // Best free model on Groq

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  // ── Pre-match prediction ──────────────────────────────────────────────────
  async predictPreMatch(
    team1Data: TeamData,
    team2Data: TeamData,
    venueStats: VenueStats,
    matchId: string
  ): Promise<Prediction> {
    console.log(`\n[Groq/LLaMA3] Generating pre-match prediction...`);
    console.log(`[Groq] ${team1Data.team.name} vs ${team2Data.team.name}`);

    const prompt = this.buildPreMatchPrompt(team1Data, team2Data, venueStats);
    const result = await this.callGroq(prompt);

    return {
      matchId,
      team1: team1Data.team.name,
      team2: team2Data.team.name,
      predictedWinner: result.predicted_winner,
      winProbability: {
        team1: result.team1_win_probability,
        team2: result.team2_win_probability,
      },
      confidence: result.confidence,
      reasoning: result.detailed_reasoning,
      keyFactors: result.key_factors,
      venue: venueStats.name,
      date: new Date().toISOString().split("T")[0],
      predictionType: "pre-match",
    };
  }

  // ── Live match prediction ─────────────────────────────────────────────────
  async predictLive(
    team1Data: TeamData,
    team2Data: TeamData,
    venueStats: VenueStats,
    liveData: LiveMatchData,
    matchId: string
  ): Promise<Prediction> {
    console.log(`\n[Groq/LLaMA3] Generating live match prediction...`);

    const prompt = this.buildLivePrompt(team1Data, team2Data, venueStats, liveData);
    const result = await this.callGroq(prompt);

    return {
      matchId,
      team1: team1Data.team.name,
      team2: team2Data.team.name,
      predictedWinner: result.predicted_winner,
      winProbability: {
        team1: result.team1_win_probability,
        team2: result.team2_win_probability,
      },
      confidence: result.confidence,
      reasoning: result.detailed_reasoning,
      keyFactors: result.key_factors,
      venue: venueStats.name,
      date: new Date().toISOString().split("T")[0],
      predictionType: "live",
      currentScore: liveData.currentScore,
      oversPlayed: liveData.oversPlayed,
      liveUpdate: liveData.status,
    };
  }

  // ── Core Groq API call ────────────────────────────────────────────────────
  private async callGroq(userPrompt: string): Promise<PredictionSchema> {
    const systemPrompt = `You are an expert IPL cricket analyst with deep knowledge of T20 cricket tactics, IPL team histories, player form, venue conditions, and head-to-head records.

Analyze the provided match data and predict the outcome.

You MUST respond with ONLY a valid JSON object — no markdown fences, no explanation outside the JSON.

The JSON must follow this exact structure:
{
  "thinking_steps": ["step1", "step2", "step3"],
  "key_factors": ["factor1", "factor2", "factor3"],
  "team1_win_probability": <integer 0-100>,
  "team2_win_probability": <integer 0-100>,
  "predicted_winner": "<exact team name as given>",
  "confidence": "High" or "Medium" or "Low",
  "detailed_reasoning": "<2-3 paragraph analysis>"
}

Rules:
- team1_win_probability + team2_win_probability MUST equal exactly 100
- predicted_winner MUST be either the team1 name or team2 name exactly as given in the prompt
- confidence: High if probability > 65%, Medium if 55-65%, Low if below 55%
- thinking_steps: 3-5 steps showing your reasoning process
- key_factors: 3-5 most important factors influencing your prediction`;

    try {
      const response = await axios.post(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          model: this.model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          max_tokens: 1500,
          temperature: 0.3,
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-Type": "application/json",
          },
          timeout: 30000,
        }
      );

      const text = response.data.choices?.[0]?.message?.content || "";
      console.log(`[Groq] Response received (${text.length} chars)`);
      return this.parseResponse(text);
    } catch (error: any) {
      const msg = error.response?.data?.error?.message || error.message;
      console.error("[Groq] API call failed:", msg);
      throw new Error(`Groq API error: ${msg}`);
    }
  }

  // ── Build pre-match prompt ────────────────────────────────────────────────
  private buildPreMatchPrompt(
    team1: TeamData,
    team2: TeamData,
    venue: VenueStats
  ): string {
    const t1Form = team1.recentForm
      .map((m) => `  - vs ${m.opponent}: ${m.result} (${m.score})`)
      .join("\n");
    const t2Form = team2.recentForm
      .map((m) => `  - vs ${m.opponent}: ${m.result} (${m.score})`)
      .join("\n");

    const t1XI = team1.playingXI.map((p) => `  - ${p.name} (${p.role})`).join("\n");
    const t2XI = team2.playingXI.map((p) => `  - ${p.name} (${p.role})`).join("\n");

    const t1Wins = team1.recentForm.filter((m) => m.result === "Won").length;
    const t2Wins = team2.recentForm.filter((m) => m.result === "Won").length;

    return `
=== IPL 2025 PRE-MATCH PREDICTION REQUEST ===

MATCH: ${team1.team.name} vs ${team2.team.name}
VENUE: ${venue.name}, ${venue.city}

VENUE & PITCH:
- Avg 1st innings score: ${venue.averageFirstInningsScore}
- Avg 2nd innings score: ${venue.averageSecondInningsScore}
- Batting first wins: ${venue.winsBattingFirst}%
- Chasing wins: ${venue.winsBowlingFirst}%
- Pitch: ${venue.pitchDescription}

${team1.team.name.toUpperCase()} — Recent Form: ${t1Wins}/5 wins
${t1Form}

Playing XI:
${t1XI}

Injury News:
${team1.injuries.join("\n  ")}

${team2.team.name.toUpperCase()} — Recent Form: ${t2Wins}/5 wins
${t2Form}

Playing XI:
${t2XI}

Injury News:
${team2.injuries.join("\n  ")}

Based on the above, predict the winner. The two teams are exactly:
- Team 1: "${team1.team.name}"
- Team 2: "${team2.team.name}"

Respond ONLY with the JSON object.`;
  }

  // ── Build live match prompt ───────────────────────────────────────────────
  private buildLivePrompt(
    team1: TeamData,
    team2: TeamData,
    venue: VenueStats,
    live: LiveMatchData
  ): string {
    const t1Wins = team1.recentForm.filter((m) => m.result === "Won").length;
    const t2Wins = team2.recentForm.filter((m) => m.result === "Won").length;

    return `
=== IPL 2025 LIVE MATCH PREDICTION REQUEST ===

MATCH: ${team1.team.name} vs ${team2.team.name}
VENUE: ${venue.name}, ${venue.city}

LIVE SITUATION:
- Status: ${live.status}
- Current Score: ${live.currentScore || "N/A"}
- Overs Played: ${live.oversPlayed || "N/A"}
- Required Run Rate: ${live.requiredRunRate || "N/A"}
- Current Run Rate: ${live.currentRunRate || "N/A"}

VENUE: ${venue.pitchDescription}
Avg scores — 1st innings: ${venue.averageFirstInningsScore}, 2nd innings: ${venue.averageSecondInningsScore}

${team1.team.name} recent form: ${t1Wins}/5 wins
${team2.team.name} recent form: ${t2Wins}/5 wins

The two teams are exactly:
- Team 1: "${team1.team.name}"
- Team 2: "${team2.team.name}"

Based on the LIVE situation, predict the most likely winner. Respond ONLY with the JSON object.`;
  }

  // ── Parse LLaMA's JSON response ───────────────────────────────────────────
  private parseResponse(text: string): PredictionSchema {
    try {
      const clean = text
        .replace(/```json/gi, "")
        .replace(/```/g, "")
        .trim();

      // Extract first JSON object found (handles any extra text)
      const jsonMatch = clean.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("No JSON object found in response");

      const parsed = JSON.parse(jsonMatch[0]);

      const p1 = Math.max(0, Math.min(100, Math.round(parsed.team1_win_probability || 50)));
      const p2 = 100 - p1;

      return {
        thinking_steps: parsed.thinking_steps || [],
        key_factors: parsed.key_factors || [],
        team1_win_probability: p1,
        team2_win_probability: p2,
        predicted_winner: parsed.predicted_winner || "Unknown",
        confidence: parsed.confidence || "Medium",
        detailed_reasoning: parsed.detailed_reasoning || "Analysis not available.",
      };
    } catch (error) {
      console.error("[Groq] Failed to parse response:", text.substring(0, 300));
      return {
        thinking_steps: ["Unable to parse model response"],
        key_factors: ["Analysis inconclusive"],
        team1_win_probability: 50,
        team2_win_probability: 50,
        predicted_winner: "Too close to call",
        confidence: "Low",
        detailed_reasoning: "The model returned an unparseable response. Please try again.",
      };
    }
  }
}
