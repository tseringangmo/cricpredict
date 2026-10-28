// ─────────────────────────────────────────────
// Cricket Predictor — CLI
//
// Commands:
//   npm start                → list & predict first upcoming match
//   npm start -- --all       → browse ALL matches (live+upcoming+completed)
//   npm start -- --live      → live matches only
//   npm start -- --completed → completed matches (accuracy check)
//   npm start -- --history   → show prediction history & accuracy stats
//   npm start -- --custom "Team1" "Team2" "Venue" ODI
// ─────────────────────────────────────────────

import dotenv from "dotenv";
dotenv.config();

import { CricketPredictor } from "./predictor";
import { Prediction, BrowsableMatch, PredictionRecord } from "./types";

// ── Terminal colours ──────────────────────────────────────────────────────────
const c = {
  reset:"\x1b[0m", bold:"\x1b[1m", dim:"\x1b[2m",
  green:"\x1b[32m", yellow:"\x1b[33m", blue:"\x1b[34m",
  cyan:"\x1b[36m", red:"\x1b[31m", magenta:"\x1b[35m",
};
const g = (s:string)=>`${c.green}${s}${c.reset}`;
const y = (s:string)=>`${c.yellow}${s}${c.reset}`;
const r = (s:string)=>`${c.red}${s}${c.reset}`;
const b = (s:string)=>`${c.bold}${s}${c.reset}`;
const d = (s:string)=>`${c.dim}${s}${c.reset}`;

function header(txt:string) {
  console.log(`\n${c.cyan}${c.bold}${"═".repeat(62)}${c.reset}`);
  console.log(`${c.cyan}${c.bold}  ${txt}${c.reset}`);
  console.log(`${c.cyan}${c.bold}${"═".repeat(62)}${c.reset}\n`);
}

function printMatch(m: BrowsableMatch, idx: number) {
  const statusIcon = m.status==="live" ? r("🔴 LIVE") : m.status==="completed" ? g("✅ Done") : `${c.blue}📋 Soon${c.reset}`;
  console.log(`  ${b(`[${idx+1}]`)} ${b(m.team1)} ${c.cyan}vs${c.reset} ${b(m.team2)}`);
  console.log(`       ${statusIcon}  ${y(m.format)}  ${d(m.series)}`);
  console.log(`       📍 ${d(m.venue)}  📅 ${d(m.date)}`);
  if (m.currentScore) console.log(`       ${r("Score:")} ${m.currentScore}`);
  if (m.actualResult) console.log(`       ${g("Result:")} ${m.actualResult}`);
  console.log();
}

function printPrediction(p: Prediction, accuracy?: {actualWinner:string;isCorrect:boolean;result:string}) {
  console.log(`\n${"─".repeat(62)}`);
  console.log(`${b("🏏")}  ${b(p.team1)} ${c.cyan}vs${c.reset} ${b(p.team2)}`);
  console.log(`${d(`📍 ${p.venue}  |  📅 ${p.date}  |  ${p.predictionType}`)}`);
  console.log(`${"─".repeat(62)}`);

  // Winner
  console.log(`\n${g(c.bold+"🏆 PREDICTED WINNER: "+p.predictedWinner+c.reset)}`);
  console.log(`${y("📊 Probabilities:")}  ${p.team1}: ${b(p.winProbability.team1+"%")}  |  ${p.team2}: ${b(p.winProbability.team2+"%")}`);
  console.log(`🎯 Confidence: ${b(p.confidence)}`);

  // Bar
  const W=42, t1b=Math.round(p.winProbability.team1/100*W), t2b=W-t1b;
  const isT1 = p.winProbability.team1 >= p.winProbability.team2;
  console.log(`\n${c.blue}Win probability bar:${c.reset}`);
  console.log(`  ${p.team1.substring(0,18).padEnd(18)} ${c.green}${"█".repeat(t1b)}${c.reset}${c.dim}${"░".repeat(t2b)}${c.reset} ${p.winProbability.team1}%`);
  console.log(`  ${p.team2.substring(0,18).padEnd(18)} ${c.dim}${"░".repeat(t1b)}${c.reset}${c.green}${"█".repeat(t2b)}${c.reset} ${p.winProbability.team2}%`);

  // Accuracy result for completed matches
  if (accuracy) {
    console.log(`\n${"─".repeat(40)}`);
    if (accuracy.isCorrect) {
      console.log(`${g("✅ PREDICTION WAS CORRECT!")}`);
    } else {
      console.log(`${r("❌ PREDICTION WAS WRONG")}`);
    }
    console.log(`   Actual result : ${b(accuracy.result)}`);
    console.log(`   Actual winner : ${b(accuracy.actualWinner)}`);
    console.log(`${"─".repeat(40)}`);
  }

  // Key factors
  if (p.keyFactors?.length) {
    console.log(`\n${y("🔑 Key Factors:")}`);
    p.keyFactors.forEach(f => console.log(`  • ${f}`));
  }

  // Reasoning (word wrapped)
  if (p.reasoning) {
    console.log(`\n${c.cyan}📝 Analysis:${c.reset}`);
    const words = p.reasoning.split(" ");
    let line = "  ";
    for (const w of words) {
      if (line.length + w.length > 75) { console.log(line); line = "  "+w+" "; }
      else line += w+" ";
    }
    if (line.trim()) console.log(line);
  }
  console.log(`\n${"─".repeat(62)}`);
}

function printHistory(records: PredictionRecord[], stats: any) {
  header("📊 Prediction History & Accuracy");

  console.log(`  Total predictions : ${b(stats.total)}`);
  console.log(`  Verified results  : ${b(stats.checked)}`);
  console.log(`  Correct           : ${g(stats.correct)}`);
  console.log(`  Accuracy          : ${y(stats.accuracy+"%")}`);

  if (stats.byFormat && Object.keys(stats.byFormat).length) {
    console.log(`\n  By Format:`);
    for (const [fmt, s] of Object.entries(stats.byFormat) as any) {
      const acc = s.total > 0 ? Math.round(s.correct/s.total*100) : 0;
      console.log(`    ${fmt.padEnd(8)} : ${s.correct}/${s.total} (${acc}%)`);
    }
  }

  if (!records.length) { console.log(`\n  No predictions saved yet.\n`); return; }

  console.log(`\n${"─".repeat(62)}`);
  console.log(`  ${"Date".padEnd(12)} ${"Match".padEnd(30)} ${"Predicted".padEnd(18)} ${"Result"}`);
  console.log(`${"─".repeat(62)}`);

  records.slice(0, 20).forEach(rec => {
    const date = new Date(rec.savedAt).toLocaleDateString();
    const match = `${rec.match.team1} vs ${rec.match.team2}`.substring(0,29);
    const predicted = rec.prediction.predictedWinner.substring(0,17);
    const icon = rec.isCorrect===true ? g("✅") : rec.isCorrect===false ? r("❌") : d("⏳");
    console.log(`  ${date.padEnd(12)} ${match.padEnd(30)} ${predicted.padEnd(18)} ${icon}`);
  });
  console.log(`${"─".repeat(62)}\n`);
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  header("🏏 Cricket Predictor — Powered by LLaMA 3.3 via Groq");

  if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY === "your_groq_api_key_here") {
    console.error(`${r("❌ GROQ_API_KEY not set in .env file")}`);
    console.log(`\n  Get your free key at: https://console.groq.com`);
    console.log(`  Then set it in .env:  GROQ_API_KEY=gsk_...`);
    process.exit(1);
  }

  const predictor = new CricketPredictor();
  const args = process.argv.slice(2);

  // ── --history ──────────────────────────────────────────────────────────────
  if (args.includes("--history")) {
    const records = predictor.getHistory();
    const stats = predictor.getAccuracyStats();
    printHistory(records, stats);
    return;
  }

  // ── --custom "Team1" "Team2" "Venue" Format ──────────────────────────────
  if (args.includes("--custom")) {
    const idx = args.indexOf("--custom");
    const team1 = args[idx+1] || "Team 1";
    const team2 = args[idx+2] || "Team 2";
    const venue = args[idx+3] || "TBD";
    const format = (args[idx+4] || "T20") as any;

    const match: BrowsableMatch = {
      id: `cli-${Date.now()}`, team1, team2, venue,
      date: new Date().toISOString().split("T")[0], time: "",
      status: "upcoming", format, series: `${team1} vs ${team2}`,
    };
    console.log(`${y("🎯 Custom prediction:")} ${b(team1)} vs ${b(team2)} — ${format} at ${venue}\n`);
    const { prediction, accuracyCheck } = await predictor.predictMatch(match);
    printPrediction(prediction, accuracyCheck);
    return;
  }

  // ── Fetch all matches ──────────────────────────────────────────────────────
  console.log(`${y("⏳ Fetching matches...")}\n`);
  const allMatches = await predictor.getAllMatches();

  // ── Filter based on flag ──────────────────────────────────────────────────
  let filtered = allMatches;
  if (args.includes("--live"))       filtered = allMatches.filter(m => m.status === "live");
  if (args.includes("--completed"))  filtered = allMatches.filter(m => m.status === "completed");
  if (args.includes("--upcoming"))   filtered = allMatches.filter(m => m.status === "upcoming");

  const label = args.includes("--live") ? "🔴 Live Matches"
              : args.includes("--completed") ? "✅ Completed Matches"
              : args.includes("--upcoming") ? "📋 Upcoming Matches"
              : "All Matches (Live + Upcoming + Completed)";

  console.log(`${b(label)} — ${filtered.length} found\n`);
  filtered.forEach((m, i) => printMatch(m, i));

  if (!filtered.length) {
    console.log(`${d("No matches found for this filter.")}\n`);
    return;
  }

  // ── Pick which match to predict ────────────────────────────────────────────
  const numArg = args.find(a => /^\d+$/.test(a));
  const matchIdx = numArg ? Math.min(parseInt(numArg)-1, filtered.length-1) : 0;
  const selected = filtered[matchIdx];

  console.log(`${y(`🔮 Predicting match [${matchIdx+1}]: ${selected.team1} vs ${selected.team2}`)}`);
  if (selected.status === "completed") {
    console.log(`${d("(This is a completed match — prediction will be checked against actual result)")}`);
  }
  console.log();

  const { prediction, accuracyCheck } = await predictor.predictMatch(selected);
  printPrediction(prediction, accuracyCheck);

  // Show accuracy tip for completed matches
  if (selected.status === "completed" && !selected.actualWinner) {
    console.log(`${d("💡 Tip: actual result not available in API data. You can manually check accuracy via the web dashboard.")}\n`);
  }

  console.log(`${d("💡 Tips:")}`);
  console.log(`${d("   npm start -- --all          → all matches")}`);
  console.log(`${d("   npm start -- --live         → live matches only")}`);
  console.log(`${d("   npm start -- --completed    → completed matches")}`);
  console.log(`${d("   npm start -- --history      → prediction history & accuracy stats")}`);
  console.log(`${d(`   npm start -- 3              → predict match #3 from the list`)}\n`);
}

main().catch(err => {
  console.error(`\n${r("Fatal error:")} ${err.message}`);
  process.exit(1);
});
