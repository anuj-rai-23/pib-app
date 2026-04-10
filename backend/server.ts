import express from "express";
import * as cheerio from "cheerio";
import cors from "cors";
import axios from "axios";
import fs from "fs";
import path from "path";

const app = express();
const BASE_URL = "https://www.pib.gov.in";
const URL = `${BASE_URL}/allRel.aspx?reg=3&lang=1`;
const CACHE_DIR = path.join(__dirname, "cache");
app.use(cors());

if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR);
}

type ArticleMeta = {
  sub_heading: string;
  title: string;
  link: string;
};

type ArticleDetail = {
  title: string;
  subtitle: string;
  content: string;
};

type FinalArticle = ArticleMeta & ArticleDetail & {
  date: string;
  summary: string;
};

class PIBService {
  baseUrl: string;

  constructor() {
    this.baseUrl = BASE_URL;
  }

  // ✏️ Summarizer
  summarize(text: string, maxSentences: number = 3): string {
    const sentences = text.split(/(?<=[.!?])\s+/);
    const wordFreq: Record<string, number> = {};

    const stopWords = new Set(["the", "is", "in", "and", "to", "of"]);

    const words = text.toLowerCase().match(/\w+/g) || [];
    for (const word of words) {
      if (!stopWords.has(word)) {
        wordFreq[word] = (wordFreq[word] || 0) + 1;
      }
    }

    const sentenceScores: Record<string, number> = {};

    for (const sentence of sentences) {
      const sentenceWords = sentence.toLowerCase().match(/\w+/g) || [];
      for (const word of sentenceWords) {
        if (wordFreq[word]) {
          sentenceScores[sentence] =
            (sentenceScores[sentence] || 0) + wordFreq[word];
        }
      }
    }

    const bestSentences = Object.entries(sentenceScores)
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxSentences)
      .map(([sentence]) => sentence);

    return bestSentences.join(" ");
  }

  // 📁 Cache helpers
  private getCachePath(targetDate: Date): string {
    return path.join(CACHE_DIR, `pib_${targetDate.toISOString().split("T")[0]}.json`);
  }

  private isCacheValid(targetDate: Date): boolean {
    const today = new Date().toISOString().split("T")[0];
    const target = targetDate.toISOString().split("T")[0];
    return target < today && fs.existsSync(this.getCachePath(targetDate));
  }

  private loadCache(targetDate: Date): FinalArticle[] {
    const filePath = this.getCachePath(targetDate);
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  }

  private saveCache(targetDate: Date, data: FinalArticle[]) {
    const filePath = this.getCachePath(targetDate);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  }

  // 🔍 Extract hidden fields
  extractHiddenFields(html: string): Record<string, string> {
    const $ = cheerio.load(html);
    const data: Record<string, string> = {};

    $("input[type='hidden']").each((_, el) => {
      const name = $(el).attr("name");
      const value = $(el).attr("value") || "";
      if (name) data[name] = value;
    });

    return data;
  }

  // 📰 Fetch article list
  async fetchArticlesByDate(targetDate: Date): Promise<ArticleMeta[]> {
    const client = axios.create({
      headers: {
        "User-Agent": "Mozilla/5.0",
        Referer: `${BASE_URL}/allRel.aspx?reg=3&lang=1`,
      },
    });
      console.log(`Fetching articles for date: ${targetDate.toISOString().split("T")[0]}`);

    const res = await client.get(`${this.baseUrl}/allRel.aspx?reg=3&lang=1`);
    const payload = this.extractHiddenFields(res.data);

    payload["__EVENTTARGET"] = "ctl00$ContentPlaceHolder1$ddlYear";
    payload["__EVENTARGUMENT"] = "";
    payload["ctl00$ContentPlaceHolder1$ddlYear"] = String(targetDate.getFullYear());
    payload["ctl00$Bar1$ddlregion"] = "3";
    payload["ctl00$Bar1$ddlLang1"] = "1";
    payload["ctl00$ContentPlaceHolder1$hydregionid"] = "3";
    payload["ctl00$ContentPlaceHolder1$hydlangid"] = "1";
    payload["ctl00$ContentPlaceHolder1$ddlMinistry"] = "0";
    payload["ctl00$ContentPlaceHolder1$ddlday"] = String(targetDate.getDate());
    payload["ctl00$ContentPlaceHolder1$ddlMonth"] = String(targetDate.getMonth() + 1);

    const response = await client.post(
      `${this.baseUrl}/allRel.aspx?reg=3&lang=1`,
      new URLSearchParams(payload)
    );

    const $ = cheerio.load(response.data);
    const articles: ArticleMeta[] = [];

    $("li").each((_, li) => {
      const subheading = $(li).find("h3.font104").text().trim();
      if (!subheading) return;

      $(li)
        .find("a")
        .each((_, a) => {
          const title = $(a).text().trim();
          const link = $(a).attr("href");

          if (link) {
            articles.push({
              sub_heading: subheading,
              title,
              link: `${this.baseUrl}${link}&reg=3&lang=1`,
            });
          }
        });
    });

    return articles;
  }

  // 🧾 Fetch details
  async fetchArticleDetails(url: string): Promise<ArticleDetail> {
    try {
      const response = await axios.get(url);
      const $ = cheerio.load(response.data);

      const title = $("#Titleh2").text().trim() || "";
      const subtitle = $("#ltrSubtitle").text().trim() || "";

      const paragraphs: string[] = [];
      $("div.innner-page-main-about-us-content-right-part p").each((_, p) => {
        paragraphs.push($(p).text().trim());
      });

      return {
        title,
        subtitle,
        content: paragraphs.join(" "),
      };
    } catch {
      return { title: "", subtitle: "", content: "" };
    }
  }

  // 📄 Main pipeline
  async getArticles(targetDate: Date): Promise<FinalArticle[]> {
    if (this.isCacheValid(targetDate)) {
      return this.loadCache(targetDate);
    }

    const articles = await this.fetchArticlesByDate(targetDate);
    if (!articles.length) return [];

    const results = await Promise.all(
      articles.map((a) => this.fetchArticleDetails(a.link))
    );

    const finalData: FinalArticle[] = [];

    for (let i = 0; i < articles.length; i++) {
      const meta = articles[i];
      const detail = results[i];

      const title = detail.title || meta.title;
      const subtitle = detail.subtitle;
      const content = detail.content;
      const summary = content ? this.summarize(content) : "";

      finalData.push({
        date: targetDate.toISOString().split("T")[0],
        sub_heading: meta.sub_heading,
        title,
        subtitle,
        content,
        summary,
        link: meta.link,
      });
    }

    const today = new Date().toISOString().split("T")[0];
    const target = targetDate.toISOString().split("T")[0];

    if (target < today) {
      this.saveCache(targetDate, finalData);
    }

    return finalData;
  }
}
/**
 * API Route
 */
app.get("/api/pib", async (req, res) => {
  const date = req.query.date as string;

  if (!date) {
    return res.status(400).json({
      success: false,
      error: "Date query param is required (YYYY-MM-DD)",
    });
  }

  const parsedDate = new Date(date);

  if (isNaN(parsedDate.getTime())) {
    return res.status(400).json({
      success: false,
      error: "Invalid date format. Use YYYY-MM-DD",
    });
  }

  try {
    const pibService = new PIBService();

    const articles = await pibService.fetchArticlesByDate(parsedDate);

    const results = await Promise.all(
      articles.slice(0, 10).map(async (a) => {
        const details = await pibService.fetchArticleDetails(a.link);

        const content = details.content || "";
        const summary = content
          ? pibService.summarize(content, 2)
          : "";

        return {
          subHeading: a.sub_heading,
          title: details.title || a.title,
          subtitle: details.subtitle || "",
          summary,
          content,
          sourceUrl: a.link,
        };
      })
    );

    return res.json({
      success: true,
      date: parsedDate.toISOString().split("T")[0],
      total: results.length,
      articles: results,
    });

  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,
      error: "Failed to fetch PIB articles",
    });
  }
});

app.listen(3000, () => {
  console.log("Backend running at http://localhost:3000");
});