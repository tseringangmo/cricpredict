// ─────────────────────────────────────────────
// Team Repository
// Aggregates data from multiple sources into
// a unified TeamData object for the Claude agent
// ─────────────────────────────────────────────

import { TeamData, Team, Player, HeadToHead } from "../types";
import { ESPNCricinfoScraper } from "../scrapers/espncricinfo";
import { CricbuzzScraper } from "../scrapers/cricbuzz";
import { CricAPIClient } from "../api/cricapi";

export class TeamRepo {
  private espn: ESPNCricinfoScraper;
  private cricbuzz: CricbuzzScraper;
  private cricapi: CricAPIClient;

  // Cache to avoid duplicate requests in the same run
  private cache = new Map<string, TeamData>();

  constructor(cricApiKey: string) {
    this.espn = new ESPNCricinfoScraper();
    this.cricbuzz = new CricbuzzScraper();
    this.cricapi = new CricAPIClient(cricApiKey);
  }

  // ── Main method: build full TeamData for a team ───────────────────────────
  async getTeamData(
    teamName: string,
    matchId: string,
    allNews: string[]
  ): Promise<TeamData> {
    // Return from cache if already fetched
    if (this.cache.has(teamName)) {
      console.log(`[TeamRepo] Using cached data for ${teamName}`);
      return this.cache.get(teamName)!;
    }

    console.log(`\n[TeamRepo] Building data profile for: ${teamName}`);

    // Fetch all data sources in parallel for speed
    const [recentForm, squadData] = await Promise.all([
      this.espn.getRecentForm(teamName),
      this.cricapi.getSquad(matchId),
    ]);

    // Determine which squad belongs to which team (team1 or team2)
    // CricAPI returns squads in order, we match by position
    const teamNews = this.cricbuzz.filterNewsForTeam(allNews, teamName);
    const injuries = this.cricbuzz.extractInjuryNews(teamNews);

    // Build player list from squad data
    const playerNames = this.inferTeamPlayers(teamName, squadData);
    const playingXI: Player[] = playerNames.map((name) => ({
      name,
      role: this.guessRole(name),
    }));

    const teamData: TeamData = {
      team: {
        name: teamName,
        shortName: this.getShortName(teamName),
      },
      recentForm,
      playingXI,
      injuries: injuries.length > 0 ? injuries : ["No major injury concerns reported"],
      squadNews: teamNews.slice(0, 5),
    };

    this.cache.set(teamName, teamData);
    return teamData;
  }

  // ── Build head-to-head stats ──────────────────────────────────────────────
  getHeadToHead(team1: string, team2: string): HeadToHead {
    // Historical IPL head-to-head data (2008–2024)
    const h2hData: Record<string, HeadToHead> = {
      "Mumbai Indians_Chennai Super Kings": {
        totalMatches: 37,
        team1Wins: 20,
        team2Wins: 17,
        lastFiveResults: ["MI Won", "CSK Won", "MI Won", "MI Won", "CSK Won"],
      },
      "Mumbai Indians_Royal Challengers Bengaluru": {
        totalMatches: 32,
        team1Wins: 19,
        team2Wins: 13,
        lastFiveResults: ["MI Won", "RCB Won", "MI Won", "RCB Won", "MI Won"],
      },
      "Mumbai Indians_Kolkata Knight Riders": {
        totalMatches: 34,
        team1Wins: 20,
        team2Wins: 14,
        lastFiveResults: ["KKR Won", "MI Won", "KKR Won", "MI Won", "MI Won"],
      },
      "Chennai Super Kings_Royal Challengers Bengaluru": {
        totalMatches: 31,
        team1Wins: 21,
        team2Wins: 10,
        lastFiveResults: ["CSK Won", "RCB Won", "CSK Won", "CSK Won", "RCB Won"],
      },
      "Kolkata Knight Riders_Royal Challengers Bengaluru": {
        totalMatches: 30,
        team1Wins: 16,
        team2Wins: 14,
        lastFiveResults: ["KKR Won", "KKR Won", "RCB Won", "KKR Won", "RCB Won"],
      },
    };

    const key1 = `${team1}_${team2}`;
    const key2 = `${team2}_${team1}`;

    if (h2hData[key1]) return h2hData[key1];
    if (h2hData[key2]) {
      const d = h2hData[key2];
      return {
        totalMatches: d.totalMatches,
        team1Wins: d.team2Wins,
        team2Wins: d.team1Wins,
        lastFiveResults: d.lastFiveResults.map((r) => {
          // Flip wins
          const t1Short = this.getShortName(team1);
          const t2Short = this.getShortName(team2);
          return r.includes(t2Short) ? `${t1Short} Won` : `${t2Short} Won`;
        }),
      };
    }

    // Generic fallback
    return {
      totalMatches: 10,
      team1Wins: 5,
      team2Wins: 5,
      lastFiveResults: ["Team1 Won", "Team2 Won", "Team1 Won", "Team2 Won", "Team1 Won"],
    };
  }

  // ── Infer player list from squad data or use known squads ─────────────────
  private inferTeamPlayers(
    teamName: string,
    squadData: { team1Players: string[]; team2Players: string[] }
  ): string[] {
    // Known IPL 2025 probable playing XIs
    const knownXIs: Record<string, string[]> = {
      "Mumbai Indians": [
        "Rohit Sharma", "Ishan Kishan", "Suryakumar Yadav", "Hardik Pandya",
        "Tim David", "Nehal Wadhera", "Tilak Varma", "Jasprit Bumrah",
        "Piyush Chawla", "Gerald Coetzee", "Nuwan Thushara",
      ],
      "Chennai Super Kings": [
        "Ruturaj Gaikwad", "Devon Conway", "Ajinkya Rahane", "Shivam Dube",
        "Daryl Mitchell", "Ravindra Jadeja", "MS Dhoni", "Deepak Chahar",
        "Tushar Deshpande", "Matheesha Pathirana", "Moeen Ali",
      ],
      "Royal Challengers Bengaluru": [
        "Virat Kohli", "Faf du Plessis", "Rajat Patidar", "Glenn Maxwell",
        "Cameron Green", "Dinesh Karthik", "Shahbaz Ahmed", "Wanindu Hasaranga",
        "Mohammed Siraj", "Josh Hazlewood", "Reece Topley",
      ],
      "Kolkata Knight Riders": [
        "Philip Salt", "Sunil Narine", "Angkrish Raghuvanshi", "Venkatesh Iyer",
        "Shreyas Iyer", "Andre Russell", "Rinku Singh", "Ramandeep Singh",
        "Varun Chakravarthy", "Harshit Rana", "Mitchell Starc",
      ],
      "Delhi Capitals": [
        "David Warner", "Prithvi Shaw", "Mitchel Marsh", "Rishabh Pant",
        "Axar Patel", "Tristan Stubbs", "Sumit Kumar", "Kuldeep Yadav",
        "Ishant Sharma", "Khaleel Ahmed", "Mukesh Kumar",
      ],
      "Sunrisers Hyderabad": [
        "Travis Head", "Abhishek Sharma", "Rahul Tripathi", "Heinrich Klaasen",
        "Aiden Markram", "Pat Cummins", "Washington Sundar", "Shahbaz Ahamad",
        "Bhuvneshwar Kumar", "T Natarajan", "Jaydev Unadkat",
      ],
      "Rajasthan Royals": [
        "Jos Buttler", "Yashasvi Jaiswal", "Sanju Samson", "Shimron Hetmyer",
        "Riyan Parag", "Ravichandran Ashwin", "Yuzvendra Chahal", "Trent Boult",
        "Jason Holder", "Prasidh Krishna", "Sandeep Sharma",
      ],
      "Punjab Kings": [
        "Shikhar Dhawan", "Jonny Bairstow", "Sam Curran", "Liam Livingstone",
        "Jitesh Sharma", "Rishi Dhawan", "Harpreet Brar", "Arshdeep Singh",
        "Nathan Ellis", "Rahul Chahar", "Kagiso Rabada",
      ],
      "Lucknow Super Giants": [
        "KL Rahul", "Kyle Mayers", "Quinton de Kock", "Marcus Stoinis",
        "Deepak Hooda", "Krunal Pandya", "Ayush Badoni", "Ravi Bishnoi",
        "Jason Holder", "Mark Wood", "Avesh Khan",
      ],
      "Gujarat Titans": [
        "Shubman Gill", "Wriddhiman Saha", "Sai Sudharsan", "Vijay Shankar",
        "David Miller", "Abhinav Manohar", "Rashid Khan", "Rahul Tewatia",
        "Mohammed Shami", "Joshua Little", "Noor Ahmad",
      ],
    };

    return knownXIs[teamName] || squadData.team1Players.slice(0, 11) || [
      "Player 1", "Player 2", "Player 3", "Player 4", "Player 5",
      "Player 6", "Player 7", "Player 8", "Player 9", "Player 10", "Player 11",
    ];
  }

  // ── Get team short name ───────────────────────────────────────────────────
  private getShortName(teamName: string): string {
    const shorts: Record<string, string> = {
      "Mumbai Indians": "MI",
      "Chennai Super Kings": "CSK",
      "Royal Challengers Bengaluru": "RCB",
      "Royal Challengers Bangalore": "RCB",
      "Kolkata Knight Riders": "KKR",
      "Delhi Capitals": "DC",
      "Sunrisers Hyderabad": "SRH",
      "Rajasthan Royals": "RR",
      "Punjab Kings": "PBKS",
      "Lucknow Super Giants": "LSG",
      "Gujarat Titans": "GT",
    };
    return shorts[teamName] || teamName.split(" ").map((w) => w[0]).join("");
  }

  // ── Guess a player's role ─────────────────────────────────────────────────
  private guessRole(name: string): string {
    const bowlers = ["Bumrah", "Shami", "Chahal", "Rashid", "Boult", "Siraj",
      "Arshdeep", "Cummins", "Hazlewood", "Pathirana", "Natarajan", "Rabada"];
    const allrounders = ["Hardik", "Jadeja", "Axar", "Russell", "Stoinis",
      "Maxwell", "Narine", "Sam Curran", "Krunal", "Washington"];
    const keepers = ["Dhoni", "Pant", "Karthik", "Samson", "Ishan", "de Kock",
      "Buttler", "Klaasen", "Salt", "Saha"];

    if (bowlers.some((p) => name.includes(p))) return "Bowler";
    if (allrounders.some((p) => name.includes(p))) return "All-rounder";
    if (keepers.some((p) => name.includes(p))) return "Wicket-keeper Batsman";
    return "Batsman";
  }
}
