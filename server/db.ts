import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AIStatus,
  DiscoveryRun,
  FocusTubeCategory,
  LearningDashboardData,
  UserProfile,
  VideoItem,
} from '../src/types/focustube.ts';
import { FOCUSTUBE_CATEGORIES } from '../src/types/focustube.ts';
import { CURATED_DEMO_VIDEOS, type SeedVideo } from '../src/data/demoVideos.ts';

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'focustube.db');

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT,
      is_guest INTEGER NOT NULL DEFAULT 0,
      selected_categories TEXT NOT NULL,
      daily_goal_minutes INTEGER NOT NULL DEFAULT 30,
      theme TEXT NOT NULL DEFAULT 'dark',
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS videos (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      channel_title TEXT NOT NULL,
      thumbnail_url TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL,
      duration_formatted TEXT NOT NULL,
      view_count INTEGER NOT NULL DEFAULT 0,
      published_at TEXT NOT NULL,
      category TEXT NOT NULL,
      ai_score INTEGER NOT NULL,
      ai_status TEXT NOT NULL,
      ai_reasoning TEXT NOT NULL,
      educational_value INTEGER NOT NULL DEFAULT 85,
      practical_usefulness INTEGER NOT NULL DEFAULT 85,
      clickbait_risk INTEGER NOT NULL DEFAULT 5,
      entertainment_bias INTEGER NOT NULL DEFAULT 10,
      educational_highlights TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      trending_rank INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_saved_videos (
      user_id TEXT NOT NULL,
      video_id TEXT NOT NULL,
      saved_at TEXT NOT NULL,
      PRIMARY KEY (user_id, video_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_watch_history (
      user_id TEXT NOT NULL,
      video_id TEXT NOT NULL,
      watched_seconds INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      last_watched_at TEXT NOT NULL,
      PRIMARY KEY (user_id, video_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS daily_learning_stats (
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      minutes_learned INTEGER NOT NULL DEFAULT 0,
      videos_watched INTEGER NOT NULL DEFAULT 0,
      videos_completed INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, date),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS discovery_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      query TEXT NOT NULL,
      videos_fetched INTEGER NOT NULL DEFAULT 0,
      videos_approved INTEGER NOT NULL DEFAULT 0,
      videos_held INTEGER NOT NULL DEFAULT 0,
      videos_rejected INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      error_message TEXT,
      run_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_videos_status_category ON videos(ai_status, category);
    CREATE INDEX IF NOT EXISTS idx_videos_score ON videos(ai_score DESC);
  `);

  ensureGuestLearner();
  seedDemoEducationalVideos();
}

export const GUEST_USER_ID = 'guest-learner';

function ensureGuestLearner() {
  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(GUEST_USER_ID);
  if (!existing) {
    const now = new Date().toISOString();
    const defaultCats = JSON.stringify([
      'Technology & AI',
      'Programming & Coding',
      'Computer Science',
      'Science & Mathematics',
      'Productivity',
    ]);
    db.prepare(`
      INSERT INTO users (id, email, name, password_hash, is_guest, selected_categories, daily_goal_minutes, theme, onboarding_completed, created_at)
      VALUES (?, ?, ?, NULL, 1, ?, 30, 'dark', 0, ?)
    `).run(GUEST_USER_ID, 'guest@focustube.local', 'Focused Learner', defaultCats, now);

    // Seed subtle sample weekly stats for the guest learner so the dashboard chart is alive immediately
    const today = new Date();
    const sampleMinutes = [22, 35, 18, 42, 30, 25, 15];
    const insertStat = db.prepare(`
      INSERT OR IGNORE INTO daily_learning_stats (user_id, date, minutes_learned, videos_watched, videos_completed)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (let i = 6; i >= 1; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const mins = sampleMinutes[6 - i];
      insertStat.run(GUEST_USER_ID, dateStr, mins, Math.max(1, Math.round(mins / 14)), mins >= 30 ? 1 : 0);
    }
  }
}

// Curated demo educational videos imported from ../src/data/demoVideos.ts

function seedDemoEducationalVideos() {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM videos').get() as { cnt: number };
  if (countRow.cnt > 0) {
    return;
  }

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO videos (
      id, title, description, channel_id, channel_title, thumbnail_url,
      duration_seconds, duration_formatted, view_count, published_at,
      category, ai_score, ai_status, ai_reasoning,
      educational_value, practical_usefulness, clickbait_risk, entertainment_bias,
      educational_highlights, is_demo, trending_rank, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, 1, ?, ?, ?
    )
  `);

  const insertMany = db.transaction((items: SeedVideo[]) => {
    for (const v of items) {
      insert.run(
        v.id,
        v.title,
        v.description,
        v.channelId,
        v.channelTitle,
        v.thumbnailUrl,
        v.durationSeconds,
        v.durationFormatted,
        v.viewCount,
        v.publishedAt,
        v.category,
        v.aiScore,
        v.aiStatus,
        v.aiReasoning,
        v.educationalValue,
        v.practicalUsefulness,
        v.clickbaitRisk,
        v.entertainmentBias,
        JSON.stringify(v.educationalHighlights),
        v.trendingRank,
        now,
        now
      );
    }
  });

  insertMany(CURATED_DEMO_VIDEOS);
}

export function mapVideoRow(row: Record<string, unknown>, extra?: { watchedSeconds?: number; completed?: boolean; saved?: boolean }): VideoItem {
  let highlights: string[] = [];
  try {
    highlights = JSON.parse(String(row.educational_highlights || '[]'));
  } catch {
    highlights = [];
  }
  const cat = String(row.category);
  const validCategory = (FOCUSTUBE_CATEGORIES as readonly string[]).includes(cat)
    ? (cat as FocusTubeCategory)
    : 'Technology & AI';

  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description),
    channelId: String(row.channel_id),
    channelTitle: String(row.channel_title),
    thumbnailUrl: String(row.thumbnail_url),
    durationSeconds: Number(row.duration_seconds),
    durationFormatted: String(row.duration_formatted),
    viewCount: Number(row.view_count),
    publishedAt: String(row.published_at),
    category: validCategory,
    aiScore: Number(row.ai_score),
    aiStatus: String(row.ai_status) as AIStatus,
    aiReasoning: String(row.ai_reasoning),
    educationalValue: Number(row.educational_value),
    practicalUsefulness: Number(row.practical_usefulness),
    clickbaitRisk: Number(row.clickbait_risk),
    entertainmentBias: Number(row.entertainment_bias),
    educationalHighlights: highlights,
    isDemo: Boolean(row.is_demo),
    trendingRank: Number(row.trending_rank),
    createdAt: String(row.created_at),
    watchedSeconds: extra?.watchedSeconds ?? (row.watched_seconds !== undefined ? Number(row.watched_seconds) : undefined),
    completed: extra?.completed ?? (row.completed !== undefined ? Boolean(row.completed) : undefined),
    saved: extra?.saved ?? (row.is_saved !== undefined ? Boolean(row.is_saved) : undefined),
  };
}

export function mapUserRow(row: Record<string, unknown>): UserProfile {
  let categories: FocusTubeCategory[] = [];
  try {
    categories = JSON.parse(String(row.selected_categories || '[]'));
  } catch {
    categories = ['Technology & AI', 'Programming & Coding'];
  }
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    isGuest: Boolean(row.is_guest),
    selectedCategories: categories,
    dailyGoalMinutes: Number(row.daily_goal_minutes),
    theme: String(row.theme) === 'light' ? 'light' : 'dark',
    onboardingCompleted: Boolean(row.onboarding_completed),
  };
}

export function upsertVideoRecord(video: Omit<VideoItem, 'createdAt' | 'watchedSeconds' | 'completed' | 'saved'>) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO videos (
      id, title, description, channel_id, channel_title, thumbnail_url,
      duration_seconds, duration_formatted, view_count, published_at,
      category, ai_score, ai_status, ai_reasoning,
      educational_value, practical_usefulness, clickbait_risk, entertainment_bias,
      educational_highlights, is_demo, trending_rank, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?
    )
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      view_count = excluded.view_count,
      ai_score = excluded.ai_score,
      ai_status = excluded.ai_status,
      ai_reasoning = excluded.ai_reasoning,
      educational_value = excluded.educational_value,
      practical_usefulness = excluded.practical_usefulness,
      clickbait_risk = excluded.clickbait_risk,
      entertainment_bias = excluded.entertainment_bias,
      educational_highlights = excluded.educational_highlights,
      trending_rank = excluded.trending_rank,
      updated_at = excluded.updated_at
  `).run(
    video.id,
    video.title,
    video.description,
    video.channelId,
    video.channelTitle,
    video.thumbnailUrl,
    video.durationSeconds,
    video.durationFormatted,
    video.viewCount,
    video.publishedAt,
    video.category,
    video.aiScore,
    video.aiStatus,
    video.aiReasoning,
    video.educationalValue,
    video.practicalUsefulness,
    video.clickbaitRisk,
    video.entertainmentBias,
    JSON.stringify(video.educationalHighlights),
    video.isDemo ? 1 : 0,
    video.trendingRank,
    now,
    now
  );
}

export function getDashboardData(userId: string): LearningDashboardData {
  const userRow = db.prepare('SELECT daily_goal_minutes FROM users WHERE id = ?').get(userId) as { daily_goal_minutes: number } | undefined;
  const dailyGoalMinutes = userRow?.daily_goal_minutes ?? 30;

  const totals = db.prepare(`
    SELECT
      COUNT(*) as total_watched,
      SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) as total_completed
    FROM user_watch_history
    WHERE user_id = ? AND (watched_seconds > 0 OR completed = 1)
  `).get(userId) as { total_watched: number; total_completed: number | null };

  const minutesRow = db.prepare(`
    SELECT COALESCE(SUM(minutes_learned), 0) as total_minutes
    FROM daily_learning_stats
    WHERE user_id = ?
  `).get(userId) as { total_minutes: number };

  const savedRow = db.prepare(`
    SELECT COUNT(*) as saved_count FROM user_saved_videos WHERE user_id = ?
  `).get(userId) as { saved_count: number };

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const weeklyStats: LearningDashboardData['weeklyStats'] = [];
  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const statStmt = db.prepare(`
    SELECT minutes_learned, videos_watched, videos_completed
    FROM daily_learning_stats
    WHERE user_id = ? AND date = ?
  `);

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const row = statStmt.get(userId, dateStr) as { minutes_learned: number; videos_watched: number; videos_completed: number } | undefined;
    weeklyStats.push({
      date: dateStr,
      label: dayLabels[d.getDay()],
      minutesLearned: row?.minutes_learned ?? 0,
      videosWatched: row?.videos_watched ?? 0,
      videosCompleted: row?.videos_completed ?? 0,
    });
  }

  const todayMinutes = weeklyStats[weeklyStats.length - 1]?.minutesLearned ?? 0;

  // Compute learning streak (consecutive days backwards from today or yesterday with >0 minutes learned)
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const row = statStmt.get(userId, dateStr) as { minutes_learned: number } | undefined;
    if ((row?.minutes_learned ?? 0) > 0) {
      streak++;
    } else if (i === 0) {
      // Allow today to still be in progress if yesterday had activity
      continue;
    } else {
      break;
    }
  }

  const historyRows = db.prepare(`
    SELECT
      h.video_id, h.watched_seconds, h.completed, h.last_watched_at,
      v.title, v.channel_title, v.category, v.duration_seconds, v.duration_formatted, v.ai_score, v.thumbnail_url
    FROM user_watch_history h
    JOIN videos v ON v.id = h.video_id
    WHERE h.user_id = ?
    ORDER BY h.last_watched_at DESC
    LIMIT 12
  `).all(userId) as Array<Record<string, unknown>>;

  const recentHistory = historyRows.map((r) => ({
    videoId: String(r.video_id),
    title: String(r.title),
    channelTitle: String(r.channel_title),
    category: String(r.category) as FocusTubeCategory,
    durationSeconds: Number(r.duration_seconds),
    durationFormatted: String(r.duration_formatted),
    watchedSeconds: Number(r.watched_seconds),
    completed: Boolean(r.completed),
    aiScore: Number(r.ai_score),
    thumbnailUrl: String(r.thumbnail_url),
    lastWatchedAt: String(r.last_watched_at),
  }));

  return {
    totalVideosWatched: totals?.total_watched ?? 0,
    totalLearningMinutes: minutesRow?.total_minutes ?? 0,
    completedVideosCount: totals?.total_completed ?? 0,
    savedVideosCount: savedRow?.saved_count ?? 0,
    dailyGoalMinutes,
    todayMinutes,
    learningStreakDays: streak,
    weeklyStats,
    recentHistory,
  };
}

export function getDiscoveryRuns(limit = 20): DiscoveryRun[] {
  const rows = db.prepare(`
    SELECT id, category, query, videos_fetched, videos_approved, videos_held, videos_rejected, status, error_message, run_at
    FROM discovery_runs
    ORDER BY id DESC
    LIMIT ?
  `).all(limit) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    category: String(r.category),
    query: String(r.query),
    videosFetched: Number(r.videos_fetched),
    videosApproved: Number(r.videos_approved),
    videosHeld: Number(r.videos_held),
    videosRejected: Number(r.videos_rejected),
    status: String(r.status) as DiscoveryRun['status'],
    errorMessage: r.error_message ? String(r.error_message) : null,
    runAt: String(r.run_at),
  }));
}
