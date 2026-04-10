import re
import asyncio
import json
from datetime import date
from collections import defaultdict
from rich import print
from heapq import nlargest
from pathlib import Path

import httpx
from selectolax.parser import HTMLParser

BASE_URL = "https://www.pib.gov.in"
CACHE_DIR = Path("cache")
CACHE_DIR.mkdir(exist_ok=True)


class PIBService:
    def __init__(self):
        self.base_url = BASE_URL

    # ✏️ Summarizer
    def summarize(self, text: str, max_sentences: int = 3) -> str:
        sentences = re.split(r'(?<=[.!?]) +', text)
        word_freq = defaultdict(int)

        for word in re.findall(r'\w+', text.lower()):
            if word not in {'the', 'is', 'in', 'and', 'to', 'of'}:
                word_freq[word] += 1

        sentence_scores = {}
        for sent in sentences:
            for word in re.findall(r'\w+', sent.lower()):
                if word in word_freq:
                    sentence_scores[sent] = sentence_scores.get(sent, 0) + word_freq[word]

        best_sentences = nlargest(max_sentences, sentence_scores, key=sentence_scores.get)
        return ' '.join(best_sentences)

    # 📁 Cache helpers
    def _get_cache_path(self, target_date: date) -> Path:
        return CACHE_DIR / f"pib_{target_date}.json"

    def _is_cache_valid(self, target_date: date) -> bool:
        # Cache only valid for past dates (not today)
        return target_date < date.today() and self._get_cache_path(target_date).exists()

    def _load_cache(self, target_date: date):
        path = self._get_cache_path(target_date)
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)

    def _save_cache(self, target_date: date, data):
        path = self._get_cache_path(target_date)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)

    def extract_hidden_fields(self, html):
        tree = HTMLParser(html)
        data = {}

        for node in tree.css("input[type=hidden]"):
            name = node.attributes.get("name")
            value = node.attributes.get("value", "")
            if name:
                data[name] = value

        return data


    # 📰 Fetch article list
    async def fetch_articles_by_date(self, target_date: date):
        # Step 1: Initial GET
        client = httpx.Client(headers={
            "User-Agent": "Mozilla/5.0",
            "Referer": BASE_URL+"/allRel.aspx?reg=3&lang=1"
        })

        res = client.get(self.base_url+"/allRel.aspx?reg=3&lang=1")
        payload = self.extract_hidden_fields(res.text)
        print("Initial payload:", payload)
        print(str(target_date.year), str(target_date.month), str(target_date.day))
        payload.update({
            "__EVENTTARGET": "ctl00$ContentPlaceHolder1$ddlYear",
            "__EVENTARGUMENT": "",
            "ctl00$ContentPlaceHolder1$ddlYear": str(target_date.year),
            "ctl00$Bar1$ddlregion": "3",
            "ctl00$Bar1$ddlLang1": "1",
            "ctl00$ContentPlaceHolder1$hydregionid": "3",
            "ctl00$ContentPlaceHolder1$hydlangid": "1",
            "ctl00$ContentPlaceHolder1$ddlMinistry": "0",
            "ctl00$ContentPlaceHolder1$ddlday": str(target_date.day),
            "ctl00$ContentPlaceHolder1$ddlMonth": str(target_date.month),
        })
        response = client.post(self.base_url+"/allRel.aspx?reg=3&lang=1", data=payload)

        tree = HTMLParser(response.text)
        print(response.text)
        articles = []

        for li in tree.css("li"):
            subheading_node = li.css_first("h3.font104")
            if not subheading_node:
                continue

            subheading = subheading_node.text(strip=True)

            for a in li.css("a"):
                title = a.text(strip=True)
                link = a.attributes.get("href")
                print("Found article:", title, link)

                if link:
                    articles.append({
                        "sub_heading": subheading,
                        "title": title,
                        "link": self.base_url + link + "&reg=3&lang=1"
                    })

        return articles

    # 🧾 Fetch details
    async def fetch_article_details(self, client, url):
        try:
            response = await client.get(url)
            tree = HTMLParser(response.text)

            title_block = tree.css_first("div.text-center.event-heading-background")

            title = ""
            subtitle = ""

            if title_block:
                title_node = title_block.css_first("#Titleh2")
                subtitle_node = title_block.css_first("#ltrSubtitle")

                if title_node:
                    title = title_node.text(strip=True)
                if subtitle_node:
                    subtitle = subtitle_node.text(strip=True)

            content_div = tree.css_first(
                "div.innner-page-main-about-us-content-right-part"
            )

            paragraphs_text = []

            if content_div:
                for p in content_div.css("p"):
                    paragraphs_text.append(p.text(strip=True))

            return {
                "title": title,
                "subtitle": subtitle,
                "content": " ".join(paragraphs_text),
            }

        except Exception:
            return {"title": "", "subtitle": "", "content": ""}

    # 📄 Main pipeline
    async def get_articles(self, target_date: date):
        # ✅ Return cached if valid
        if self._is_cache_valid(target_date):
            return self._load_cache(target_date)

        articles = await self.fetch_articles_by_date(target_date)
        print(articles)

        if not articles:
            return []

        async with httpx.AsyncClient(timeout=20) as client:
            tasks = [
                self.fetch_article_details(client, a["link"])
                for a in articles
            ]
            results = await asyncio.gather(*tasks)

        final_data = []

        for meta, detail in zip(articles, results):
            title = detail["title"] or meta["title"]
            subtitle = detail["subtitle"]
            content = detail["content"]

            summary = self.summarize(content) if content else ""

            final_data.append({
                "date": str(target_date),
                "sub_heading": meta["sub_heading"],
                "title": title,
                "subtitle": subtitle,
                "content": content,
                "summary": summary,
                "link": meta["link"]
            })

        # ✅ Save cache only if not today
        if target_date < date.today():
            self._save_cache(target_date, final_data)

        return final_data