# 🏏 IPL 2025 Match Predictor

An LLM agent powered by **Claude (Anthropic)** that predicts IPL 2025 match winners and win probabilities — inspired by the [pick-ems NFL predictor](https://github.com/stevekrenzel/pick-ems).

---

## 📊 How It Works

```
CricAPI ──────────────┐
                      ├──► TeamRepo ──► Claude AI ──► Prediction
ESPNcricinfo ─────────┤              (Winner + Win %)
                      │
Cricbuzz (news) ──────┘
```

1. **CricAPI** fetches the match schedule, live scores, and playing XI squads
2. **ESPNcricinfo scraper** pulls recent team form (last 5 matches) and venue/pitch stats
3. **Cricbuzz scraper** collects injury updates and squad news
4. **TeamRepo** aggregates all data sources into a clean team profile
5. **Claude Agent** receives all data via a structured prompt, reasons step-by-step, and returns a JSON prediction with winner + win probability

---

## ⚙️ Prerequisites

Make sure these are installed before you begin:

- **Node.js v18+** — [Download here](https://nodejs.org)
  - Verify: `node --version` (should show v18.x or higher)
- **npm v9+** — comes with Node.js
  - Verify: `npm --version`

---

## 🔑 API Keys You'll Need

### 1. Anthropic API Key (Required)
This powers the Claude AI predictions.

1. Go to [console.anthropic.com](https://console.anthropic.com)
2. Sign up / log in
3. Click **"API Keys"** in the sidebar
4. Click **"Create Key"** → copy the key (starts with `sk-ant-...`)

### 2. CricAPI Key (Free Tier - Optional but Recommended)
This fetches live IPL match data and scores. The app works without it using fallback data.

1. Go to [cricapi.com](https://cricapi.com)
2. Click **"Register"** and create a free account
3. Go to your dashboard → copy your **API Key**
4. Free tier gives **100 requests/day** — enough for testing

---

## 🚀 Setup Steps

### Step 1: Clone / Download the Project

```bash
# If you have git:
git clone <your-repo-url>
cd ipl-predictor

# OR simply download and extract the zip, then:
cd ipl-predictor
```

### Step 2: Install Dependencies

This downloads all the required packages (TypeScript, Express, Anthropic SDK, etc.)

```bash
npm install
```

> ⏳ This takes 1-2 minutes. You'll see a progress bar.

### Step 3: Set Up Environment Variables

The app needs your API keys. Copy the example file:

```bash
# On Mac/Linux:
cp .env.example .env

# On Windows (Command Prompt):
copy .env.example .env

# On Windows (PowerShell):
Copy-Item .env.example .env
```

Now open `.env` in any text editor and fill in your keys:

```env
ANTHROPIC_API_KEY=sk-ant-your-actual-key-here
CRICAPI_KEY=your-cricapi-key-here
PORT=3000
```

> ⚠️ Never commit your `.env` file to git — it's already in `.gitignore`

### Step 4: Build the TypeScript Code

This compiles TypeScript → JavaScript (only needed once, or after code changes):

```bash
npm run build
```

> You should see no errors. A `dist/` folder will be created.

---

## 🖥️ Running the CLI

The CLI tool runs predictions directly in your terminal.

### Predict the Next Upcoming Match

```bash
npm start
```

This will:
1. Fetch upcoming IPL matches from CricAPI
2. Show you the list of matches
3. Automatically predict the first upcoming match
4. Display a formatted prediction with win probabilities

### Predict a Specific Match (by number)

```bash
# Predict match #2 from the list
npm start 2

# Predict match #3
npm start 3
```

### Predict ALL Upcoming Matches

```bash
npm start -- --all
```

This predicts every upcoming match and shows a summary table at the end.

### Live Match Prediction

For an ongoing match, use the `--live` flag with the match ID:

```bash
npm start -- --live <matchId> "<Team1>" "<Team2>"

# Example:
npm start -- --live "abc123" "Mumbai Indians" "Chennai Super Kings"
```

> To get a live match ID: check cricapi.com dashboard or use the web UI

### Development Mode (no build needed)

If you're editing the code and want to run directly:

```bash
# CLI in dev mode (runs TypeScript directly)
npm run dev:cli

# With arguments:
npx ts-node src/cli.ts --all
```

---

## 🌐 Running the Web Dashboard

The web dashboard gives you a beautiful browser UI to run predictions.

### Start the Web Server

```bash
npm run web
```

You should see:
```
═══════════════════════════════════════════════════════
🏏  IPL Predictor Web Server
═══════════════════════════════════════════════════════
🌐  Dashboard:  http://localhost:3000
🔌  API:        http://localhost:3000/api
❤️   Health:     http://localhost:3000/api/health
═══════════════════════════════════════════════════════
```

### Open the Dashboard

Open your browser and go to: **http://localhost:3000**

### Dashboard Features

| Tab | What it does |
|-----|-------------|
| 📋 Upcoming Matches | Shows all upcoming IPL 2025 matches. Click "Predict Winner" on any match |
| ⚙️ Custom Prediction | Choose any two IPL teams + venue to get a prediction |
| 🔴 Live Prediction | Enter a live match ID for in-game win probability updates |
| ℹ️ How It Works | Explains the data pipeline and architecture |

### Development Mode for Web

```bash
npm run dev:web
```

---

## 🔌 REST API Endpoints

If you want to integrate predictions into other tools:

```
GET  /api/health          Check if server is running and API keys are set
GET  /api/matches         List upcoming IPL matches
GET  /api/teams           List all 10 IPL 2025 teams
GET  /api/venues          List all IPL 2025 venues
POST /api/predict         Predict a match (pre-match)
POST /api/predict/live    Predict a live match
```

### Example: POST /api/predict

```bash
curl -X POST http://localhost:3000/api/predict \
  -H "Content-Type: application/json" \
  -d '{
    "team1": "Mumbai Indians",
    "team2": "Chennai Super Kings",
    "venue": "Wankhede Stadium, Mumbai",
    "date": "2025-04-15",
    "id": "mi-csk-1",
    "time": "19:30 IST"
  }'
```

Response:
```json
{
  "success": true,
  "data": {
    "predictedWinner": "Mumbai Indians",
    "winProbability": { "team1": 58, "team2": 42 },
    "confidence": "Medium",
    "keyFactors": ["..."],
    "reasoning": "...",
    "predictionType": "pre-match"
  }
}
```

---

## 🗂️ Project Structure

```
ipl-predictor/
├── src/
│   ├── types/
│   │   └── index.ts           # TypeScript interfaces (Team, Player, Prediction, etc.)
│   ├── api/
│   │   └── cricapi.ts         # CricAPI client (match schedule, live scores, squads)
│   ├── scrapers/
│   │   ├── espncricinfo.ts    # ESPNcricinfo scraper (team form, venue stats)
│   │   └── cricbuzz.ts        # Cricbuzz scraper (injury news, squad updates)
│   ├── repos/
│   │   └── teamRepo.ts        # Aggregates all data sources into a TeamData object
│   ├── agents/
│   │   └── predictionAgent.ts # Claude AI agent (builds prompts, calls Claude, parses output)
│   ├── ui/
│   │   ├── server.ts          # Express web server + REST API
│   │   └── public/
│   │       └── index.html     # Single-page web dashboard
│   ├── predictor.ts           # Main orchestrator (coordinates all modules)
│   └── cli.ts                 # CLI entry point with formatted terminal output
├── dist/                      # Compiled JavaScript (auto-generated by `npm run build`)
├── .env                       # Your API keys (create from .env.example)
├── .env.example               # Template for .env
├── package.json
├── tsconfig.json
└── README.md
```

---

## 🔧 Troubleshooting

### "ANTHROPIC_API_KEY is missing"
- Make sure you copied `.env.example` to `.env`
- Make sure the key in `.env` is your actual key, not the placeholder text

### "No upcoming matches found"
- This is normal if CricAPI has no current IPL data
- The app will use built-in fallback matches automatically
- During the IPL season (March–May), real matches will appear

### Scraping returns no data
- Cricbuzz and ESPNcricinfo may block requests occasionally
- The app has fallback data built in for all major scenarios
- Predictions will still work using the fallback data

### TypeScript compile errors
```bash
# Make sure you installed dependencies:
npm install

# Then rebuild:
npm run build
```

### Port already in use
```bash
# Change port in .env:
PORT=4000

# Then restart:
npm run web
```

---

## 🏏 All 10 IPL 2025 Teams

| Team | Short |
|------|-------|
| Mumbai Indians | MI |
| Chennai Super Kings | CSK |
| Royal Challengers Bengaluru | RCB |
| Kolkata Knight Riders | KKR |
| Delhi Capitals | DC |
| Sunrisers Hyderabad | SRH |
| Rajasthan Royals | RR |
| Punjab Kings | PBKS |
| Lucknow Super Giants | LSG |
| Gujarat Titans | GT |

---

## 🚧 Future Improvements

- [ ] Historical accuracy tracking (log predictions vs actual results)
- [ ] Toss result integration
- [ ] Head-to-head stats from live scraping
- [ ] Player-level stat integration for playing XI
- [ ] Notification system for match-day predictions
- [ ] Docker container for easy deployment

---

## 📄 License

MIT — use freely, improve, and share!
