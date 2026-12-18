/**
 * groqService.ts — Uses the Groq SDK to call LLaMA 3.1 and generate match predictions.
 *
 * The core idea: we give the LLM context about a cricket match (teams, venue, format)
 * and ask it to reason step by step (Chain-of-Thought), then output a structured JSON
 * prediction at the end.
 */

import Groq from "groq-sdk";
import dotenv from "dotenv";
import { MatchDetails } from "./cricApiService";

dotenv.config();

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** The structured prediction we extract from the LLM's response. */
export interface LLMPrediction {
  team1WinProbability: number;
  team2WinProbability: number;
  reasoning: string;
}

// ---------------------------------------------------------------------------
// Prompt construction
// ---------------------------------------------------------------------------

/**
 * buildPrompt — Creates the text prompt we'll send to the LLM.
 *
 * Key design decisions:
 * - We use Chain-of-Thought (CoT) prompting: we explicitly ask the model to
 *   "think step by step" before giving its final answer. This tends to produce
 *   more accurate and explainable outputs.
 * - We ask the model to end its response with a specific JSON block so we can
 *   reliably extract the structured prediction from free-form text.
 *
 * @param matchData - The match details (teams, venue, format) from CricAPI.
 * @returns A string prompt ready to send to the LLM.
 */
export function buildPrompt(matchData: MatchDetails): string {
  return `You are an expert cricket analyst. I need you to predict the outcome of an upcoming cricket match.

Here are the match details:
- Team 1: ${matchData.team1}
- Team 2: ${matchData.team2}
- Venue: ${matchData.venue}
- Format: ${matchData.matchFormat}

Please think through this step by step:

1. **Team Strength Analysis**: Evaluate each team's recent form, key players, and overall strength. Consider their historical performance in this format.

2. **Venue & Conditions**: Analyze how the venue might favor one team over the other. Consider pitch conditions, weather patterns, and home advantage.

3. **Head-to-Head**: Consider the historical head-to-head record between these two teams in this format.

4. **Final Prediction**: Based on your analysis above, assign win probabilities to each team. The probabilities must add up to 100.

IMPORTANT: After your analysis, you MUST end your response with a JSON block in exactly this format (no extra keys, no markdown fences around it):
{"team1WinProbability": <number>, "team2WinProbability": <number>, "reasoning": "<one paragraph summary>"}`;
}

// ---------------------------------------------------------------------------
// LLM call + response parsing
// ---------------------------------------------------------------------------

/**
 * getPrediction — Sends the prompt to LLaMA 3.1 via Groq and extracts the prediction.
 *
 * How it works:
 * 1. Initialises the Groq SDK client (reads GROQ_API_KEY from .env automatically).
 * 2. Builds a prompt using buildPrompt().
 * 3. Calls the Groq chat completions API with model "llama-3.1-70b-versatile".
 * 4. Extracts the JSON block from the response text using a regex.
 * 5. Parses the JSON and returns a typed LLMPrediction object.
 *
 * If anything goes wrong (missing key, network error, unparseable response),
 * we throw a descriptive error instead of crashing silently.
 *
 * @param matchData - Match details from CricAPI.
 * @returns A structured LLMPrediction with probabilities and reasoning.
 */
export async function getPrediction(
  matchData: MatchDetails
): Promise<LLMPrediction> {
  // Step 1: Check that the API key is set
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GROQ_API_KEY is not set. Please add it to your .env file. " +
        "You can get a free key at https://console.groq.com/keys"
    );
  }

  // Step 2: Create the Groq client
  const groq = new Groq({ apiKey });

  // Step 3: Build the prompt
  const prompt = buildPrompt(matchData);

  try {
    // Step 4: Call the Groq API
    const chatCompletion = await groq.chat.completions.create({
      messages: [
        {
          role: "system",
          content:
            "You are a cricket analysis expert. Provide detailed, well-reasoned predictions. Always end with the requested JSON block.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      model: "llama-3.1-70b-versatile",
      temperature: 0.7, // a bit of creativity, but not too wild
      max_tokens: 2048,
    });

    // Step 5: Get the raw text from the LLM response
    const responseText =
      chatCompletion.choices?.[0]?.message?.content || "";

    if (!responseText) {
      throw new Error("LLM returned an empty response.");
    }

    // Step 6: Extract the JSON block from the response text.
    // We look for the last occurrence of a JSON object containing our expected keys.
    // The regex matches a JSON object with "team1WinProbability" somewhere inside it.
    const jsonRegex = /\{[^{}]*"team1WinProbability"\s*:\s*\d+[^{}]*\}/g;
    const matches = responseText.match(jsonRegex);

    if (!matches || matches.length === 0) {
      throw new Error(
        "Could not find a valid prediction JSON block in the LLM response. " +
          `Raw response: ${responseText.slice(0, 500)}`
      );
    }

    // Take the last match (in case the model included JSON examples earlier)
    const jsonString = matches[matches.length - 1];

    // Step 7: Parse the JSON
    let parsed: any;
    try {
      parsed = JSON.parse(jsonString);
    } catch (parseError) {
      throw new Error(
        `Found a JSON-like block but failed to parse it: ${jsonString}`
      );
    }

    // Step 8: Validate the parsed object has the fields we need
    if (
      typeof parsed.team1WinProbability !== "number" ||
      typeof parsed.team2WinProbability !== "number"
    ) {
      throw new Error(
        `Parsed JSON is missing required numeric fields: ${jsonString}`
      );
    }

    return {
      team1WinProbability: parsed.team1WinProbability,
      team2WinProbability: parsed.team2WinProbability,
      reasoning: parsed.reasoning || "No reasoning provided by the model.",
    };
  } catch (error: any) {
    // Re-throw our own errors; wrap unexpected ones
    if (error.message?.includes("GROQ_API_KEY")) throw error;
    if (error.message?.includes("Could not find")) throw error;
    if (error.message?.includes("Failed to parse")) throw error;
    if (error.message?.includes("missing required")) throw error;
    if (error.message?.includes("empty response")) throw error;

    throw new Error(
      `Groq API call failed: ${error.message || "Unknown error"}`
    );
  }
}
