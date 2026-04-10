<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import axios from "axios";

const selectedDate = ref("");
const articles = ref<any[]>([]);
const loading = ref(false);
const expandedId = ref<string | null>(null);

onMounted(() => {
  document.title = "PIB News Reader";
});

async function fetchData() {
  if (!selectedDate.value) return;

  loading.value = true;

  try {
    const res = await axios.get("http://localhost:3000/api/pib", {
      params: { date: selectedDate.value },
    });

    articles.value = res.data.articles;
  } catch (err) {
    console.error(err);
  } finally {
    loading.value = false;
  }
}

const groupedArticles = computed(() => {
  const groups: Record<string, any[]> = {};
  for (const article of articles.value) {
    if (!groups[article.subHeading]) {
      groups[article.subHeading] = [];
    }
    groups[article.subHeading].push(article);
  }
  return groups;
});

function toggleExpand(id: string) {
  expandedId.value = expandedId.value === id ? null : id;
}
</script>

<template>
  <div class="app">
    <!-- 🌈 HERO -->
    <div class="hero">
      <h1>📰 PIB News Reader</h1>
      <p>Stay updated with official government releases</p>

      <div class="date-picker">
        <input type="date" v-model="selectedDate" />
        <button @click="fetchData">📡 Fetch News</button>
      </div>
    </div>

    <!-- ⏳ Loader -->
    <div v-if="loading" class="loader">
      <div class="tile-skeleton" v-for="i in 6" :key="i"></div>
    </div>

    <!-- 📄 Content -->
    <div v-else class="content">
      <div
        v-for="(group, heading) in groupedArticles"
        :key="heading"
        class="group"
      >
        <h2 class="group-title">📂 {{ heading }}</h2>

        <div class="grid">
          <div
            v-for="a in group"
            :key="a.sourceUrl"
            class="card"
          >
            <div class="card-top">
              <h3>📰 {{ a.title }}</h3>
              <p class="subtitle">🧾 {{ a.subtitle }}</p>
            </div>

            <div class="summary">
              💡 {{ a.summary || "No summary available" }}
            </div>

            <p class="content-text">
              {{
                expandedId === a.sourceUrl
                  ? a.content
                  : a.content.slice(0, 100) + "..."
              }}
            </p>

            <div class="actions">
              <button @click="toggleExpand(a.sourceUrl)">
                {{ expandedId === a.sourceUrl ? "🔽 Less" : "🔼 More" }}
              </button>

              <a :href="a.sourceUrl" target="_blank">🌐 Open</a>
            </div>
          </div>
        </div>
      </div>

      <p v-if="articles.length === 0 && !loading" class="empty">
        📅 Select a date to view articles.
      </p>
    </div>
  </div>
</template>

<style scoped>
.app {
  font-family: system-ui, sans-serif;
  background: linear-gradient(135deg, #eef2ff, #f0fdfa);
  min-height: 100vh;

  /* 🔥 IMPORTANT: kill any default page spacing issues */
  width: 100%;
  margin: 0;
  padding: 0;
  overflow-x: hidden;
}

/* HERO FULL BLEED */
.hero {
  background: linear-gradient(135deg, #6366f1, #06b6d4, #22c55e);
  color: white;
  text-align: center;

  width: 100vw;   /* 🔥 full bleed */
  margin: 0;
  padding: 60px 20px 35px;

  box-sizing: border-box;
}

/* Bigger controls */
.date-picker {
  display: flex;
  justify-content: center;
  gap: 14px;
  margin-top: 12px;
}

/* 📅 Bigger calendar */
.date-picker input {
  padding: 12px 14px;
  font-size: 1rem;
  border-radius: 10px;
  border: none;
  min-width: 170px;
}

/* 📡 Bigger button */
.date-picker button {
  padding: 12px 18px;
  font-size: 1rem;
  border-radius: 10px;

  border: none;
  background: white;
  color: #4f46e5;
  font-weight: 700;
  cursor: pointer;

  transition: 0.2s;
}

.date-picker button:hover {
  transform: scale(1.05);
  background: #e0e7ff;
}

/* CONTENT FULL WIDTH FIX */
.content {
  width: 100vw;  /* 🔥 removes side gap */
  margin: 0;
  padding: 20px 16px;
  box-sizing: border-box;
}

/* GROUP TITLE */
.group-title {
  font-size: 1.05rem;
  margin: 22px 0 10px;
  color: #4f46e5;
}

/* 🔥 GRID FIX (tight + balanced tiles) */
.grid {
  display: grid;

  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));

  gap: 14px;
  width: 100%;
}

/* CARD */
.card {
  background: white;
  border-radius: 14px;
  padding: 14px;

  min-height: 210px;

  display: flex;
  flex-direction: column;
  justify-content: space-between;

  box-shadow: 0 6px 18px rgba(0,0,0,0.08);

  transition: 0.25s ease;
}

.card:hover {
  transform: translateY(-6px);
  box-shadow: 0 12px 28px rgba(99,102,241,0.25);
}

/* 🔥 SMALLER TEXT INSIDE CARD */
.card h3 {
  font-size: 0.85rem;
  line-height: 1.3;
}

.subtitle {
  font-size: 0.7rem;
  color: #666;
}

.summary {
  font-size: 0.7rem;
  padding: 8px;
  border-radius: 8px;
  background: linear-gradient(135deg, #e0e7ff, #ccfbf1);
}

.content-text {
  font-size: 0.75rem;
  color: #333;
  line-height: 1.4;
}

/* ACTIONS */
.actions {
  display: flex;
  justify-content: space-between;
  margin-top: 10px;
}

button {
  background: linear-gradient(135deg, #4f46e5, #06b6d4);
  color: white;
  border: none;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 0.75rem;
  cursor: pointer;
}

a {
  font-size: 0.75rem;
  color: #06b6d4;
  font-weight: 600;
  text-decoration: none;
}

/* LOADER FULL WIDTH */
.loader {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 14px;

  width: 100vw;
  padding: 20px 16px;
}

.tile-skeleton {
  height: 200px;
  border-radius: 12px;
  background: linear-gradient(90deg, #eee, #ddd, #eee);
  animation: shimmer 1.2s infinite;
}
</style>