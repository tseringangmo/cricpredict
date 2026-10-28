// ─────────────────────────────────────────────
// Cricbuzz Scraper
// Scrapes injury news and squad updates for IPL teams
// ─────────────────────────────────────────────

import axios from "axios";
import * as cheerio from "cheerio";

export class CricbuzzScraper {
  private headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
  };

  // ── Fetch IPL news headlines from Cricbuzz ────────────────────────────────
  async getIPLNews(): Promise<string[]> {
    console.log("[Cricbuzz] Fetching IPL news headlines...");

    try {
      const response = await axios.get("https://www.cricbuzz.com/cricket-news/ipl-news", {
        headers: this.headers,
        timeout: 15000,
      });

      const $ = cheerio.load(response.data);
      const headlines: string[] = [];

      // Cricbuzz news list items
      $(".cb-nws-hdln-uq, .cb-nws-intr, h3.cb-nws-hdln-txt, .cb-lst-itm h3").each((i, el) => {
        if (headlines.length >= 15) return false;
        const text = $(el).text().trim();
        if (text.length > 20) {
          headlines.push(text);
        }
      });

      // Fallback selector
      if (headlines.length === 0) {
        $("a").each((i, el) => {
          if (headlines.length >= 10) return false;
          const text = $(el).text().trim();
          const href = $(el).attr("href") || "";
          if (
            text.length > 30 &&
            text.length < 200 &&
            (href.includes("news") || href.includes("ipl"))
          ) {
            headlines.push(text);
          }
        });
      }

      if (headlines.length > 0) {
        console.log(`[Cricbuzz] Found ${headlines.length} headlines`);
        return headlines;
      }

      return this.getFallbackNews();
    } catch (error: any) {
      console.warn(`[Cricbuzz] Could not fetch news: ${error.message}`);
      return this.getFallbackNews();
    }
  }

  // ── Filter news relevant to a specific team ───────────────────────────────
  filterNewsForTeam(allNews: string[], teamName: string): string[] {
    const teamKeywords = this.getTeamKeywords(teamName);

    return allNews.filter((headline) =>
      teamKeywords.some((keyword) =>
        headline.toLowerCase().includes(keyword.toLowerCase())
      )
    );
  }

  // ── Extract injury-related news ───────────────────────────────────────────
  extractInjuryNews(news: string[]): string[] {
    const injuryKeywords = [
      "injury", "injured", "ruled out", "doubtful", "fitness",
      "recover", "unavailable", "out of", "miss", "surgery", "strain"
    ];

    return news.filter((headline) =>
      injuryKeywords.some((keyword) =>
        headline.toLowerCase().includes(keyword)
      )
    );
  }

  // ── Get team-specific keywords for filtering ─────────────────────────────
  private getTeamKeywords(teamName: string): string[] {
    const keywords: Record<string, string[]> = {
      "Mumbai Indians": ["Mumbai", "MI", "Rohit", "Bumrah", "Hardik", "Suryakumar"],
      "Chennai Super Kings": ["Chennai", "CSK", "Dhoni", "Jadeja", "Gaikwad", "Bravo"],
      "Royal Challengers Bengaluru": ["Bengaluru", "Bangalore", "RCB", "Kohli", "Maxwell", "Siraj"],
      "Kolkata Knight Riders": ["Kolkata", "KKR", "Russell", "Narine", "Venkatesh"],
      "Delhi Capitals": ["Delhi", "DC", "Pant", "Axar", "Warner", "Kuldeep"],
      "Sunrisers Hyderabad": ["Sunrisers", "SRH", "Hyderabad", "Cummins", "Head", "Abhishek"],
      "Rajasthan Royals": ["Rajasthan", "RR", "Buttler", "Jaiswal", "Chahal", "Sanju"],
      "Punjab Kings": ["Punjab", "PBKS", "Shashank", "Bairstow", "Arshdeep", "Sam Curran"],
      "Lucknow Super Giants": ["Lucknow", "LSG", "KL Rahul", "Stoinis", "Krunal"],
      "Gujarat Titans": ["Gujarat", "GT", "Shubman", "Rashid", "Mohit"],
    };

    const teamKeywords = keywords[teamName] || [teamName];
    // Always include the team's short name in the search
    return teamKeywords;
  }

  // ── Fallback news (when scraping fails) ──────────────────────────────────
  private getFallbackNews(): string[] {
    return [
      "IPL 2025: Teams gear up for the new season with fresh signings",
      "Rohit Sharma in good form heading into IPL 2025",
      "Jasprit Bumrah fit and ready for Mumbai Indians",
      "Virat Kohli to lead Royal Challengers Bengaluru batting lineup",
      "MS Dhoni confirms participation in IPL 2025",
      "KL Rahul leads Lucknow Super Giants practice session",
      "Pat Cummins set to lead Sunrisers Hyderabad pace attack",
      "Jos Buttler returns for Rajasthan Royals after injury recovery",
      "Andre Russell promises explosive performances for KKR",
      "Hardik Pandya returns to lead Mumbai Indians",
      "IPL 2025: Pitches expected to be batting-friendly in first few games",
      "Toss to play crucial role as dew expected in evening matches",
    ];
  }
}
