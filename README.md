# FocusTube — Watch Less. Learn More.

FocusTube is a distraction-free, AI-curated educational video discovery Progressive Web App (PWA) built with React, TypeScript, Tailwind CSS, Express, SQLite, YouTube Data API v3, and the Gemini API.

## Features

- **12 Educational Categories**: Technology & AI, Programming & Coding, Computer Science, Science & Mathematics, Education & Career, Business & Finance, Personal Development, English Learning, History & Geography, Practical Skills, Government Exam Preparation, and Productivity.
- **Gemini AI Video Filtering**: Server-side evaluation of title, description, channel metadata, duration, and educational depth using `gemini-4-hydrogen` (`80–100` Approved, `60–79` Hold/Review, `<60` Rejected).
- **YouTube Data API v3 Integration & Demo Mode**: Live educational search and periodic automatic discovery when `YOUTUBE_API_KEY` and `GEMINI_API_KEY` are configured, plus a pre-curated Demo Mode library when keys are omitted.
- **Dedicated Distraction-Free Watch Page**: Embedded privacy-enhanced YouTube player (`youtube-nocookie.com`), watch-time tracking, AI usefulness breakdown, Save to Watch Later, Mark as Completed, and Next Learning Video.
- **Personal Learning Dashboard**: Tracks daily learning goal (`30 / 60 / 120` min), weekly learning chart, learning streak, completed videos, and watch history persisted in SQLite (`data/focustube.db`).
- **Installable PWA**: Web App Manifest, Workbox offline caching via `vite-plugin-pwa`, custom raster icons, and an in-app install prompt.

## Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Set the following variables in your environment or `.env` (or AI Studio **Settings > Secrets**):
   - `GEMINI_API_KEY`: Google Gemini API key for AI video evaluation.
   - `YOUTUBE_API_KEY`: YouTube Data API v3 key for fetching live video metadata.
   - `APP_URL`: Hosted application URL.

3. **Run in development**:
   ```bash
   npm run dev
   ```
   The Express + Vite server runs on `http://localhost:3000`.

4. **Build and run in production**:
   ```bash
   npm run build
   npm start
   ```
