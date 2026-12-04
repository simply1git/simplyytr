# YouTube Algorithm, Candidate Prediction, Suggested VPH & Search Methodology

**Source Video Studied:** [`Entire Youtube Algorithm Explained (Worlds most advanced guide)`](https://www.youtube.com/watch?v=huHFNReVll8&t=807s) (`36m30s` / `2190s`, Module 3 of *YouTube Virality Accelerator*)  
**Creator:** Beyondnikhil (`@beyondnikhill`)  
**Deep-Dive Anchor Timestamp:** `13:27` (`t=807s`) — *Step 2: Candidate Generation — Part 2: Predict the Reaction*

---

## 1. Core Architecture: Prediction Machine & "The Pool" (Not Random Group Testing)

- **Common Myth:** YouTube pushes an upload to a small test group; if they like it, pushes to a second larger group; otherwise kills the video.
- **Actual Mechanics (`The Pool` + `Prediction Connection`):**
  1. Upon upload, YouTube immediately parses your **title, description, thumbnail visuals, video frames, audio track, and spoken transcript words** to understand exact topic boundaries and places the video into **The Pool** waiting container.
  2. When a viewer opens YouTube, the algorithm pulls **viewer micro-signals** (Gmail/account demographics, Google search history, watch history, average watch session length, click/skip/hover/comment/autoplay behavior, device type, location context, time of day) and **pulls matching candidates out of The Pool before granting a single impression**.

---

## 2. The 4-Step Algorithmic Loop ("3 Steps + 1 Extra")

### Step 1: Collect & Refine Data (3 Levels)
- **Level 1 — Raw Data:**
  - *Interest:* impressions, thumbnail clicks, autoplay views, autoplay watch duration.
  - *Engagement:* video watch duration, completion rate, viewer's daily average minutes spent on YouTube.
  - *Satisfaction:* likes, dislikes, comments, shares, surveys.
  - *Behavioural / Context:* **time of day**, **location context** (e.g., gym vs. home), **device type** (Phone vs. Desktop vs. TV — recommendations shift dramatically by device).
- **Level 2 — Features (Refined Data):** Derived ratios such as `CTR` (`clicks / impressions`), `AVD`, and topic/spoken-entity classification.
- **Level 3 — Advanced Features:** Multi-day trajectory predictions computed from Level 2 metrics — notably **"Potential CTR"** (e.g., predicting Friday's expected CTR from Mon–Thu performance) and viewer duration tolerance by hour.

### Step 2: Candidate Generation (`t=807s` Focus)
1. **Part 1 — Collect a Wide Set** (~thousands from billions): pulled from **Subscriptions**, **Recent Viewing History** (topic & format matches), **Collaborative Filtering** (what similar viewers loved), or **Search intent**.
2. **Part 2 — Predict the Reaction (`13:27` / `t=807s`):** Before showing an impression in Browse/Home, YouTube predicts four questions for each candidate:
   - *Will this person like/enjoy it?* (**Satisfaction Prediction**)
   - *Will they click it?* (**Click / Potential CTR Prediction**)
   - *How long will they watch?* (**Expected Watch Time per Impression** — `Predicted CTR × Expected Watch Duration`)
   - *Do they want older/evergreen or fresh/new videos right now?* (**Recency Preference**)
3. **Part 3 — Filter:** Prunes thousands down to ~100–200 best contextual fits for the moment.

### Step 3: Ranking & Slotting (Session Optimization)
- Ranks exact feed slots (`Slot 1`, `Slot 2`, `Slot 3`, `Slot 4...`) using:
  - **Time-Already-Spent Budget:** If a viewer averages **2 hours/day** and has already spent **1h 40m** today, YouTube suppresses 60m+ uploads (*"no time today"*) and elevates **`<20 min` videos** (*"I have time"*).
  - **Feed Variety:** Mixes diverse interests across slots so single-topic fatigue doesn't end the watch session.
  - **Exploration Slot:** Dedicated test/calibration slot for low-data **new videos / new creators** (e.g., 100–500 views, 2 days old) to compare actual viewer response against initial predictions.

### Step 4 (Extra): Learn & Adjust
- **Prediction First, Then Check:** After recommending, YouTube measures *Actual Reaction vs. Prediction*.
- *"The Algorithm Changed"* usually means either viewer format/length taste shifted or YouTube tuned its weekly optimization weight (session duration vs. satisfaction) — the core architecture stays unchanged.
- **Delayed Blow-Ups (30d / 60d / 1 Year Later):** When a low-predicted video reaches viewers via Search or Exploration and triggers *"better than my prediction"* metrics, YouTube recalibrates confidence upward and opens broader Browse/Suggested traffic months later.

---

## 3. Suggestion Tab ("Next-Token Prediction" & Outlier `VPH` Arbitrage)

- **Core Principle:** *"Like ChatGPT predicts the next word, YouTube predicts the next most similar video"* to keep the session alive after the current video ends.
- **Duration & Format Continuity:** If a viewer finishes a **50-minute** video on a topic, YouTube preferentially suggests another **50-minute** video on that topic (even when dozens of 5-minute clips exist).
- **Outlier Supply/Demand Gap + Live `VPH` Guardrail:**
  - Look for small channels (e.g., `5K subscribers`, `10 videos`) where 9 uploads sit at `10K views` and **1 outlier hit `1M views`** (`Supply = 1`, `Demand = 1M+`).
  - **Non-Negotiable VPH Rule:** Always check **current Views Per Hour (`VPH`)** right now! Lifetime views with near-zero VPH indicate dead current demand; high active VPH means Suggested Tab traffic is flowing *today* — publish a **strictly similar yet higher-quality** video so Suggested places yours directly beneath the outlier.

---

## 4. Search Results & Low-Supply Keyword Arbitrage

- **3 Search Ranking Pillars:**
  1. **Relevance:** Exact alignment across title, description, visuals, and **spoken audio words** inside the video.
  2. **Engagement:** Past searchers' watch time & satisfaction on that query.
  3. **Quality & Topical Channel History ("Channel History Matters"):** Channels consistently publishing around one niche accumulate **Topical Authority** and outrank general/unrelated channels uploading the exact same title. *(Validates strict niche focus & dedicated `@shorts` / `@clips` channel isolation — never mix unrelated topics onto one channel).*
- **Few-Videos Keyword Arbitrage:** Target rising specific search queries/entities where viewer search demand outstrips existing video supply (e.g., a breakout character/framework inside a viral trend) to capture #1 Search placement immediately even on small channels.

---

## 5. How This Knowledge Is Integrated Into SIMPLYYTR

- **`scratch/shorts-pipeline/scripts/channel_fetcher.py`:**
  - Enriches **War Map (`scout_youtube_niche`)** & creator feeds with real **`publishDate` parsing**, **`age_label`**, live computed **`vph` (`views / age_hours`)**, **`vph_status`** (`ACTIVE_MOMENTUM`, `STEADY`, `LOW_OR_STALE`), and **`duration_tier`** (`SHORT_LOOP`, `TIME_BUDGET_UNDER_20M`, `DEEP_DIVE_NEXT_TOKEN`), plus aggregate `active_vph_breakouts` and `keyword_supply_gap` signals (`ACTIVE_OUTLIER_SUGGESTED_GAP` vs `LEGACY_OUTLIER_LOW_VPH` vs `LOW_SUPPLY_KEYWORD_WEDGE`).
- **`local_tools/youtube/youtube_packaging_suite.py`:**
  - Adds **`algorithm_prediction_blueprint`** to every generated clip & episode package covering **`pool_indexing_keywords`**, the **4 Reaction Predictions at `t=807s`** (`reaction_model_807s`: Potential CTR Lever, Expected Watch Time per Impression, Satisfaction Trigger, Time-Budget & Suggested Duration Slot), **`search_ranking_pillars`** (Spoken-Audio Relevance, Channel History Lock, Low-Supply Keyword Wedge), and **`exploration_and_recalibration_note`**.
- **`scratch/shorts-pipeline/scripts/dynamic_podcast_pipeline.py` & `apps/web/src/app/api/pipeline/podcast/route.ts`:**
  - Replaces static `% 11` placeholder scoring with deterministic transcript/duration packaging evaluation `_compute_clip_packaging_score()` (evaluating hook strength, conviction/emotion cues, quotability, and clean loop/time-budget fit).
- **Studio UI (`apps/web/src/components/studio/{CreatorsIngestView,InspectorDeck,types}.ts`):**
  - Displays live **`VPH` badges**, **published age**, and **Duration Slot / Supply Gap strategy** on War Map Scout cards.
  - Surfaces **`YouTube Algorithm Fit (Step 2 t=807s)`** inside `InspectorDeck -> Publish -> Thumbs & 4 P's` showing Reaction Model signals, Pool Keywords, Channel History focus, and Exploration readiness.

