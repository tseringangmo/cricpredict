# 🏏 CricPredict — Cricket Match Prediction System

A cricket match prediction API powered by **LLaMA 3.1** (via Groq). Feed it a match ID from CricAPI, and it uses Chain-of-Thought reasoning to predict the winner with probabilities and detailed analysis.

## Tech Stack

| Technology | Purpose |
|---|---|
| **TypeScript** | Type-safe JavaScript |
| **Node.js + Express** | REST API server |
| **Groq SDK** | Calls LLaMA 3.1 for AI predictions |
| **Axios** | HTTP client for CricAPI |
| **Node fs module** | JSON file-based persistence (no database) |
| **dotenv** | Environment variable management |

## Project Structure

```
cricpredict/
├── src/
│   ├── services/
│   │   ├── cricApiService.ts   # Fetches match data from CricAPI
│   │   └── groqService.ts      # Builds prompts & calls LLaMA 3.1
│   ├── storage/
│   │   └── predictionStore.ts  # Reads/writes predictions to JSON file
│   ├── routes/
│   │   └── predict.routes.ts   # All API route handlers
│   ├── app.ts                  # Express app config & middleware
│   └── server.ts               # Entry point — starts the server
├── data/
│   └── predictions.json        # File-based prediction storage
├── .env.example                # Template for environment variables
├── package.json
├── tsconfig.json
└── README.md
```

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy the example file and fill in your API keys:

```bash
cp .env.example .env
```

Then edit `.env`:

```env
GROQ_API_KEY=your_groq_api_key_here    # Get from https://console.groq.com/keys
CRICAPI_KEY=your_cricapi_key_here      # Get from https://cricapi.com/
PORT=3000
```

### 3. Run the development server

```bash
npm run dev
```

You should see:

```
🏏 CricPredict API is running!
Local: http://localhost:3000
```

### 4. Build for production (optional)

```bash
npm run build
npm start
```

## API Endpoints & Example Requests

### Get Upcoming Matches

Fetch current/upcoming cricket matches from CricAPI.

```bash
curl http://localhost:3000/api/matches
```

### Generate a Prediction

Send a match ID to get an AI-powered prediction.

```bash
curl -X POST http://localhost:3000/api/predict \
  -H "Content-Type: application/json" \
  -d '{"matchId": "your-match-id-here"}'
```

### View Prediction History

Retrieve all saved predictions.

```bash
curl http://localhost:3000/api/history
```

### View Accuracy Statistics

See how accurate the predictions have been.

```bash
curl http://localhost:3000/api/accuracy
```

### Record a Match Result

After a match finishes, record the actual winner to track prediction accuracy.

```bash
curl -X POST http://localhost:3000/api/result \
  -H "Content-Type: application/json" \
  -d '{"matchId": "your-match-id-here", "actualWinner": "India"}'
```

## How It Works

1. **Fetch Match Data** — The app calls CricAPI to get details about a cricket match (teams, venue, format).

2. **Build a Prompt** — Match details are formatted into a Chain-of-Thought prompt that asks LLaMA 3.1 to:
   - Analyse team strengths
   - Consider venue and conditions
   - Review head-to-head records
   - Output structured win probabilities

3. **Call the LLM** — The prompt is sent to LLaMA 3.1 via the Groq SDK. The model responds with step-by-step reasoning followed by a JSON prediction block.

4. **Parse & Store** — The JSON prediction is extracted from the response using regex, parsed, and saved to `data/predictions.json`.

5. **Track Accuracy** — When actual match results are recorded via the `/api/result` endpoint, the system compares predictions to outcomes and calculates overall accuracy.

## License

MIT
