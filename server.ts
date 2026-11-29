import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createServer as createViteServer } from 'vite';
import {
  db,
  getDashboardData,
  getDiscoveryRuns,
  GUEST_USER_ID,
  initDatabase,
  mapUserRow,
  mapVideoRow,
  upsertVideoRecord,
} from './server/db.ts';
import { evaluateVideoWithGemini, isGeminiConfigured } from './server/geminiFilter.ts';
import {
  fetchYouTubeVideoById,
  isYouTubeConfigured,
  parseISODuration,
  runScheduledDiscoveryCycle,
  searchAndFilterYouTubeVideos,
  startDiscoveryScheduler,
} from './server/youtubeService.ts';
import { FOCUSTUBE_CATEGORIES, type FocusTubeCategory } from './src/types/focustube.ts';

initDatabase();

const JWT_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const PORT = Number(process.env.PORT || 3000);

interface AuthPayload {
  userId: string;
}

function getAuthenticatedUserId(req: express.Request): string {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
      if (decoded?.userId) {
        const exists = db.prepare('SELECT id FROM users WHERE id = ?').get(decoded.userId);
        if (exists) return decoded.userId;
      }
    } catch {
      // Invalid/expired token falls back to guest learner
    }
  }
  return GUEST_USER_ID;
}

function signToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '14d' });
}

function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.replace('/', '').slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = parsed.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const parts = parsed.pathname.split('/');
    const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts');
    if (embedIdx >= 0 && parts[embedIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[embedIdx + 1])) {
      return parts[embedIdx + 1];
    }
  } catch {
    return null;
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // System & health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'FocusTube', timestamp: new Date().toISOString() });
  });

  app.get('/api/system/status', (_req, res) => {
    const counts = db
      .prepare(`
        SELECT
          SUM(CASE WHEN ai_status = 'approved' THEN 1 ELSE 0 END) as approved,
          SUM(CASE WHEN ai_status = 'review' THEN 1 ELSE 0 END) as held,
          SUM(CASE WHEN ai_status = 'rejected' THEN 1 ELSE 0 END) as rejected
        FROM videos
      `)
      .get() as { approved: number | null; held: number | null; rejected: number | null };

    const lastRun = db
      .prepare('SELECT run_at FROM discovery_runs ORDER BY id DESC LIMIT 1')
      .get() as { run_at: string } | undefined;

    const yt = isYouTubeConfigured();
    const gem = isGeminiConfigured();
    const mode = yt && gem ? 'live' : yt || gem ? 'hybrid' : 'demo';

    res.json({
      youtubeConfigured: yt,
      geminiConfigured: gem,
      mode,
      approvedVideoCount: counts?.approved ?? 0,
      heldVideoCount: counts?.held ?? 0,
      rejectedVideoCount: counts?.rejected ?? 0,
      lastDiscoveryAt: lastRun?.run_at ?? null,
    });
  });

  // Auth routes
  app.get('/api/auth/me', (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'User profile not found' });
      return;
    }
    res.json({ user: mapUserRow(row) });
  });

  app.post('/api/auth/register', (req, res) => {
    const { email, password, name } = req.body as { email?: string; password?: string; name?: string };
    if (!email || !password || !name) {
      res.status(400).json({ error: 'Name, email, and password are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const id = crypto.randomUUID();
    const passwordHash = bcrypt.hashSync(password, 10);
    const now = new Date().toISOString();
    const defaultCats = JSON.stringify([
      'Technology & AI',
      'Programming & Coding',
      'Computer Science',
      'Science & Mathematics',
    ]);

    db.prepare(`
      INSERT INTO users (id, email, name, password_hash, is_guest, selected_categories, daily_goal_minutes, theme, onboarding_completed, created_at)
      VALUES (?, ?, ?, ?, 0, ?, 30, 'dark', 0, ?)
    `).run(id, cleanEmail, name.trim().slice(0, 60), passwordHash, defaultCats, now);

    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
    const token = signToken(id);
    res.status(201).json({ token, user: mapUserRow(row) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const row = db
      .prepare('SELECT * FROM users WHERE email = ? AND is_guest = 0')
      .get(cleanEmail) as (Record<string, unknown> & { password_hash?: string }) | undefined;

    if (!row || !row.password_hash || !bcrypt.compareSync(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signToken(String(row.id));
    res.json({ token, user: mapUserRow(row) });
  });

  app.patch('/api/user/preferences', (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { selectedCategories, dailyGoalMinutes, theme, onboardingCompleted, name } = req.body as {
      selectedCategories?: string[];
      dailyGoalMinutes?: number;
      theme?: 'light' | 'dark';
      onboardingCompleted?: boolean;
      name?: string;
    };

    const current = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
    if (!current) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const validCats = Array.isArray(selectedCategories)
      ? selectedCategories.filter((c): c is FocusTubeCategory =>
          (FOCUSTUBE_CATEGORIES as readonly string[]).includes(c)
        )
      : JSON.parse(String(current.selected_categories));

    const goal =
      typeof dailyGoalMinutes === 'number' && dailyGoalMinutes >= 5 && dailyGoalMinutes <= 480
        ? Math.round(dailyGoalMinutes)
        : Number(current.daily_goal_minutes);

    const nextTheme = theme === 'light' || theme === 'dark' ? theme : String(current.theme);
    const nextOnboarding =
      typeof onboardingCompleted === 'boolean' ? (onboardingCompleted ? 1 : 0) : Number(current.onboarding_completed);
    const nextName = typeof name === 'string' && name.trim().length > 0 ? name.trim().slice(0, 60) : String(current.name);

    db.prepare(`
      UPDATE users
      SET selected_categories = ?, daily_goal_minutes = ?, theme = ?, onboarding_completed = ?, name = ?
      WHERE id = ?
    `).run(JSON.stringify(validCats), goal, nextTheme, nextOnboarding, nextName, userId);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
    res.json({ user: mapUserRow(updated) });
  });

  // Home feed (structured sections, strictly approved videos, no infinite scrolling)
  app.get('/api/videos/home', (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const categoryParam = typeof req.query.category === 'string' ? req.query.category : 'All';
    const userRow = db.prepare('SELECT selected_categories FROM users WHERE id = ?').get(userId) as { selected_categories: string } | undefined;
    let preferredCategories: string[] = [];
    try {
      preferredCategories = JSON.parse(userRow?.selected_categories || '[]');
    } catch {
      preferredCategories = [];
    }

    const baseSelect = `
      SELECT v.*,
        h.watched_seconds, h.completed,
        CASE WHEN s.video_id IS NOT NULL THEN 1 ELSE 0 END as is_saved
      FROM videos v
      LEFT JOIN user_watch_history h ON h.video_id = v.id AND h.user_id = ?
      LEFT JOIN user_saved_videos s ON s.video_id = v.id AND s.user_id = ?
    `;

    // 1. Continue Watching (in-progress, not completed)
    const continueRows = db
      .prepare(`
        ${baseSelect}
        WHERE v.ai_status = 'approved' AND h.watched_seconds > 0 AND h.completed = 0
        ORDER BY h.last_watched_at DESC
        LIMIT 4
      `)
      .all(userId, userId) as Array<Record<string, unknown>>;

    // 2. Category filter condition if user selected a category chip on Home
    const hasCatFilter = categoryParam !== 'All' && (FOCUSTUBE_CATEGORIES as readonly string[]).includes(categoryParam);

    // 3. Daily Learning Picks (top AI score, matching preferred or selected category)
    let dailyPickRows: Array<Record<string, unknown>>;
    if (hasCatFilter) {
      dailyPickRows = db
        .prepare(`
          ${baseSelect}
          WHERE v.ai_status = 'approved' AND v.category = ?
          ORDER BY v.ai_score DESC, v.trending_rank DESC
          LIMIT 4
        `)
        .all(userId, userId, categoryParam) as Array<Record<string, unknown>>;
    } else if (preferredCategories.length > 0) {
      const placeholders = preferredCategories.map(() => '?').join(',');
      dailyPickRows = db
        .prepare(`
          ${baseSelect}
          WHERE v.ai_status = 'approved' AND v.category IN (${placeholders})
          ORDER BY v.ai_score DESC, v.trending_rank DESC
          LIMIT 4
        `)
        .all(userId, userId, ...preferredCategories) as Array<Record<string, unknown>>;
    } else {
      dailyPickRows = db
        .prepare(`
          ${baseSelect}
          WHERE v.ai_status = 'approved'
          ORDER BY v.ai_score DESC
          LIMIT 4
        `)
        .all(userId, userId) as Array<Record<string, unknown>>;
    }

    // 4. Recommended Educational Videos
    let recommendedRows: Array<Record<string, unknown>>;
    if (hasCatFilter) {
      recommendedRows = db
        .prepare(`
          ${baseSelect}
          WHERE v.ai_status = 'approved' AND v.category = ?
          ORDER BY v.educational_value DESC, v.practical_usefulness DESC
          LIMIT 8
        `)
        .all(userId, userId, categoryParam) as Array<Record<string, unknown>>;
    } else if (preferredCategories.length > 0) {
      const placeholders = preferredCategories.map(() => '?').join(',');
      recommendedRows = db
        .prepare(`
          ${baseSelect}
          WHERE v.ai_status = 'approved'
          ORDER BY CASE WHEN v.category IN (${placeholders}) THEN 0 ELSE 1 END, v.ai_score DESC, v.practical_usefulness DESC
          LIMIT 8
        `)
        .all(userId, userId, ...preferredCategories) as Array<Record<string, unknown>>;
    } else {
      recommendedRows = db
        .prepare(`
          ${baseSelect}
          WHERE v.ai_status = 'approved'
          ORDER BY v.ai_score DESC
          LIMIT 8
        `)
        .all(userId, userId) as Array<Record<string, unknown>>;
    }

    // 5. Trending Educational Videos
    const trendingRows = db
      .prepare(`
        ${baseSelect}
        WHERE v.ai_status = 'approved' ${hasCatFilter ? 'AND v.category = ?' : ''}
        ORDER BY v.trending_rank DESC, v.view_count DESC
        LIMIT 6
      `)
      .all(...(hasCatFilter ? [userId, userId, categoryParam] : [userId, userId])) as Array<Record<string, unknown>>;

    // 6. Recently Added
    const recentRows = db
      .prepare(`
        ${baseSelect}
        WHERE v.ai_status = 'approved' ${hasCatFilter ? 'AND v.category = ?' : ''}
        ORDER BY v.published_at DESC, v.created_at DESC
        LIMIT 6
      `)
      .all(...(hasCatFilter ? [userId, userId, categoryParam] : [userId, userId])) as Array<Record<string, unknown>>;

    res.json({
      continueWatching: continueRows.map((r) => mapVideoRow(r)),
      dailyPicks: dailyPickRows.map((r) => mapVideoRow(r)),
      recommended: recommendedRows.map((r) => mapVideoRow(r)),
      trending: trendingRows.map((r) => mapVideoRow(r)),
      recentlyAdded: recentRows.map((r) => mapVideoRow(r)),
    });
  });

  // Paginated Explore / Filter Videos
  app.get('/api/videos', (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const category = typeof req.query.category === 'string' ? req.query.category : 'All';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'score';
    const duration = typeof req.query.duration === 'string' ? req.query.duration : 'all';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'approved';
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(24, Math.max(4, Number(req.query.limit || 9)));
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (statusFilter === 'all_moderation') {
      conditions.push("v.ai_status IN ('approved', 'review', 'rejected')");
    } else if (statusFilter === 'review' || statusFilter === 'rejected') {
      conditions.push('v.ai_status = ?');
      params.push(statusFilter);
    } else {
      conditions.push("v.ai_status = 'approved'");
    }

    if (category && category !== 'All' && (FOCUSTUBE_CATEGORIES as readonly string[]).includes(category)) {
      conditions.push('v.category = ?');
      params.push(category);
    }

    if (q) {
      conditions.push('(v.title LIKE ? OR v.channel_title LIKE ? OR v.description LIKE ? OR v.category LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }

    if (duration === 'short') {
      conditions.push('v.duration_seconds < 900');
    } else if (duration === 'medium') {
      conditions.push('v.duration_seconds >= 900 AND v.duration_seconds <= 2700');
    } else if (duration === 'long') {
      conditions.push('v.duration_seconds > 2700');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    let orderBy = 'v.ai_score DESC, v.trending_rank DESC';
    if (sort === 'views') orderBy = 'v.view_count DESC';
    if (sort === 'recent') orderBy = 'v.published_at DESC, v.created_at DESC';

    const countRow = db
      .prepare(`SELECT COUNT(*) as total FROM videos v ${whereClause}`)
      .get(...params) as { total: number };

    const rows = db
      .prepare(`
        SELECT v.*,
          h.watched_seconds, h.completed,
          CASE WHEN s.video_id IS NOT NULL THEN 1 ELSE 0 END as is_saved
        FROM videos v
        LEFT JOIN user_watch_history h ON h.video_id = v.id AND h.user_id = ?
        LEFT JOIN user_saved_videos s ON s.video_id = v.id AND s.user_id = ?
        ${whereClause}
        ORDER BY ${orderBy}
        LIMIT ? OFFSET ?
      `)
      .all(userId, userId, ...params, limit, offset) as Array<Record<string, unknown>>;

    res.json({
      videos: rows.map((r) => mapVideoRow(r)),
      total: countRow.total,
      page,
      limit,
      hasMore: offset + rows.length < countRow.total,
    });
  });

  // Single video watch detail + related + next learning video
  app.get('/api/videos/:id', (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { id } = req.params;

    const row = db
      .prepare(`
        SELECT v.*,
          h.watched_seconds, h.completed,
          CASE WHEN s.video_id IS NOT NULL THEN 1 ELSE 0 END as is_saved
        FROM videos v
        LEFT JOIN user_watch_history h ON h.video_id = v.id AND h.user_id = ?
        LEFT JOIN user_saved_videos s ON s.video_id = v.id AND s.user_id = ?
        WHERE v.id = ?
      `)
      .get(userId, userId, id) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Video not found' });
      return;
    }

    const video = mapVideoRow(row);

    const relatedRows = db
      .prepare(`
        SELECT v.*,
          h.watched_seconds, h.completed,
          CASE WHEN s.video_id IS NOT NULL THEN 1 ELSE 0 END as is_saved
        FROM videos v
        LEFT JOIN user_watch_history h ON h.video_id = v.id AND h.user_id = ?
        LEFT JOIN user_saved_videos s ON s.video_id = v.id AND s.user_id = ?
        WHERE v.ai_status = 'approved' AND v.id != ?
        ORDER BY CASE WHEN v.category = ? THEN 0 ELSE 1 END, v.ai_score DESC
        LIMIT 6
      `)
      .all(userId, userId, id, video.category) as Array<Record<string, unknown>>;

    const related = relatedRows.map((r) => mapVideoRow(r));
    const nextVideo = related[0] ?? null;

    res.json({ video, related, nextVideo });
  });

  // Live YouTube search + Gemini AI filtering
  app.post('/api/youtube/search', async (req, res) => {
    const { query, category, pageToken } = req.body as {
      query?: string;
      category?: FocusTubeCategory | 'All';
      pageToken?: string;
    };

    if (!query || query.trim().length < 2) {
      res.status(400).json({ error: 'Please enter a search keyword (at least 2 characters).' });
      return;
    }

    if (!isYouTubeConfigured()) {
      res.status(503).json({
        error: 'YOUTUBE_API_KEY is not configured. Configure it in Settings > Secrets to search live YouTube videos.',
        code: 'YOUTUBE_NOT_CONFIGURED',
      });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Gemini AI filtering is required to verify live YouTube results.',
        code: 'GEMINI_NOT_CONFIGURED',
      });
      return;
    }

    try {
      const result = await searchAndFilterYouTubeVideos({
        query: query.trim(),
        category,
        pageToken,
        maxResults: 8,
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to search and filter YouTube videos.';
      res.status(502).json({ error: message });
    }
  });

  // Evaluate a specific YouTube URL/ID or metadata via Gemini AI
  app.post('/api/ai/evaluate', async (req, res) => {
    const { videoUrlOrId, title, description, channelTitle, durationSeconds, categoryHint } = req.body as {
      videoUrlOrId?: string;
      title?: string;
      description?: string;
      channelTitle?: string;
      durationSeconds?: number;
      categoryHint?: string;
    };

    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Configure GEMINI_API_KEY in Settings > Secrets to run live AI evaluation.',
        code: 'GEMINI_NOT_CONFIGURED',
      });
      return;
    }

    try {
      let targetMeta: {
        id: string;
        title: string;
        description: string;
        channelId: string;
        channelTitle: string;
        thumbnailUrl: string;
        durationSeconds: number;
        durationFormatted: string;
        viewCount: number;
        publishedAt: string;
      } | null = null;

      if (videoUrlOrId) {
        const videoId = extractYouTubeId(videoUrlOrId);
        if (!videoId) {
          res.status(400).json({ error: 'Invalid YouTube URL or 11-character video ID.' });
          return;
        }
        if (isYouTubeConfigured()) {
          const ytItem = await fetchYouTubeVideoById(videoId);
          if (!ytItem || !ytItem.snippet?.title) {
            res.status(404).json({ error: 'Video not found on YouTube.' });
            return;
          }
          const parsedDur = parseISODuration(ytItem.contentDetails?.duration || 'PT0S');
          targetMeta = {
            id: ytItem.id,
            title: ytItem.snippet.title,
            description: ytItem.snippet.description || '',
            channelId: ytItem.snippet.channelId || '',
            channelTitle: ytItem.snippet.channelTitle || 'Unknown Channel',
            thumbnailUrl:
              ytItem.snippet.thumbnails?.high?.url ||
              `https://i.ytimg.com/vi/${ytItem.id}/hqdefault.jpg`,
            durationSeconds: parsedDur.seconds,
            durationFormatted: parsedDur.formatted,
            viewCount: Number(ytItem.statistics?.viewCount || 0),
            publishedAt: ytItem.snippet.publishedAt || new Date().toISOString(),
          };
        } else if (!title) {
          res.status(503).json({
            error: 'YOUTUBE_API_KEY is not set, so video metadata cannot be fetched automatically from a URL. Provide a title and description to test Gemini AI evaluation.',
            code: 'YOUTUBE_NOT_CONFIGURED',
          });
          return;
        }
      }

      if (!targetMeta) {
        if (!title || title.trim().length < 3) {
          res.status(400).json({ error: 'Provide either a YouTube URL/ID or a video title & description.' });
          return;
        }
        const secs = Math.max(30, Number(durationSeconds || 600));
        const mins = Math.floor(secs / 60);
        const rem = secs % 60;
        const syntheticId = videoUrlOrId ? extractYouTubeId(videoUrlOrId) || `custom_${crypto.randomBytes(4).toString('hex')}` : `custom_${crypto.randomBytes(4).toString('hex')}`;
        targetMeta = {
          id: syntheticId,
          title: title.trim(),
          description: (description || '').trim(),
          channelId: 'custom-channel',
          channelTitle: (channelTitle || 'Independent Educator').trim(),
          thumbnailUrl: `https://i.ytimg.com/vi/${syntheticId}/hqdefault.jpg`,
          durationSeconds: secs,
          durationFormatted: `${mins}:${String(rem).padStart(2, '0')}`,
          viewCount: 0,
          publishedAt: new Date().toISOString(),
        };
      }

      const evaluation = await evaluateVideoWithGemini({
        id: targetMeta.id,
        title: targetMeta.title,
        description: targetMeta.description,
        channelTitle: targetMeta.channelTitle,
        durationSeconds: targetMeta.durationSeconds,
        durationFormatted: targetMeta.durationFormatted,
        viewCount: targetMeta.viewCount,
        categoryHint,
      });

      const savedToLibrary = Boolean(videoUrlOrId && extractYouTubeId(videoUrlOrId) && isYouTubeConfigured());
      if (savedToLibrary) {
        upsertVideoRecord({
          ...targetMeta,
          category: evaluation.matchedCategory,
          aiScore: evaluation.score,
          aiStatus: evaluation.status,
          aiReasoning: evaluation.reasoning,
          educationalValue: evaluation.educationalValue,
          practicalUsefulness: evaluation.practicalUsefulness,
          clickbaitRisk: evaluation.clickbaitRisk,
          entertainmentBias: evaluation.entertainmentBias,
          educationalHighlights: evaluation.keyTakeaways,
          isDemo: false,
          trendingRank: evaluation.score,
        });
      }

      res.json({
        video: targetMeta,
        evaluation,
        savedToLibrary,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI evaluation failed.';
      res.status(502).json({ error: message });
    }
  });

  // Saved / Watch Later
  app.get('/api/saved', (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const rows = db
      .prepare(`
        SELECT v.*,
          h.watched_seconds, h.completed,
          1 as is_saved, s.saved_at
        FROM user_saved_videos s
        JOIN videos v ON v.id = s.video_id
        LEFT JOIN user_watch_history h ON h.video_id = v.id AND h.user_id = ?
        WHERE s.user_id = ?
        ORDER BY s.saved_at DESC
      `)
      .all(userId, userId) as Array<Record<string, unknown>>;

    res.json({ videos: rows.map((r) => mapVideoRow(r)) });
  });

  app.post('/api/saved/:videoId', (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { videoId } = req.params;
    const videoExists = db.prepare('SELECT id FROM videos WHERE id = ?').get(videoId);
    if (!videoExists) {
      res.status(404).json({ error: 'Video not found' });
      return;
    }
    db.prepare(`
      INSERT OR IGNORE INTO user_saved_videos (user_id, video_id, saved_at)
      VALUES (?, ?, ?)
    `).run(userId, videoId, new Date().toISOString());
    res.json({ saved: true, videoId });
  });

  app.delete('/api/saved/:videoId', (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { videoId } = req.params;
    db.prepare('DELETE FROM user_saved_videos WHERE user_id = ? AND video_id = ?').run(userId, videoId);
    res.json({ saved: false, videoId });
  });

  // Learning Progress & Watch History
  app.post('/api/progress/track', (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { videoId, addSeconds, watchedSeconds, markCompleted } = req.body as {
      videoId?: string;
      addSeconds?: number;
      watchedSeconds?: number;
      markCompleted?: boolean;
    };

    if (!videoId) {
      res.status(400).json({ error: 'videoId is required' });
      return;
    }

    const videoRow = db
      .prepare('SELECT id, duration_seconds FROM videos WHERE id = ?')
      .get(videoId) as { id: string; duration_seconds: number } | undefined;

    if (!videoRow) {
      res.status(404).json({ error: 'Video not found' });
      return;
    }

    const now = new Date().toISOString();
    const todayStr = now.slice(0, 10);

    const existing = db
      .prepare('SELECT watched_seconds, completed FROM user_watch_history WHERE user_id = ? AND video_id = ?')
      .get(userId, videoId) as { watched_seconds: number; completed: number } | undefined;

    const isNewWatch = !existing;
    const prevSeconds = existing?.watched_seconds ?? 0;
    const prevCompleted = Boolean(existing?.completed);

    let nextSeconds = prevSeconds;
    let deltaSeconds = 0;

    if (typeof addSeconds === 'number' && addSeconds > 0) {
      deltaSeconds = Math.min(3600, Math.round(addSeconds));
      nextSeconds = Math.min(videoRow.duration_seconds, prevSeconds + deltaSeconds);
    } else if (typeof watchedSeconds === 'number' && watchedSeconds >= 0) {
      const clamped = Math.min(videoRow.duration_seconds, Math.round(watchedSeconds));
      deltaSeconds = Math.max(0, clamped - prevSeconds);
      nextSeconds = Math.max(prevSeconds, clamped);
    }

    const nextCompleted =
      typeof markCompleted === 'boolean'
        ? markCompleted
        : prevCompleted || (videoRow.duration_seconds > 0 && nextSeconds >= videoRow.duration_seconds * 0.9);

    db.prepare(`
      INSERT INTO user_watch_history (user_id, video_id, watched_seconds, completed, last_watched_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, video_id) DO UPDATE SET
        watched_seconds = excluded.watched_seconds,
        completed = excluded.completed,
        last_watched_at = excluded.last_watched_at
    `).run(userId, videoId, nextSeconds, nextCompleted ? 1 : 0, now);

    // Update daily learning statistics
    const addMinutes = deltaSeconds > 0 ? Math.max(1, Math.round(deltaSeconds / 60)) : markCompleted && !prevCompleted ? Math.max(1, Math.round(videoRow.duration_seconds / 60)) : 0;
    const completedDelta = nextCompleted && !prevCompleted ? 1 : 0;
    const watchedDelta = isNewWatch ? 1 : 0;

    db.prepare(`
      INSERT INTO daily_learning_stats (user_id, date, minutes_learned, videos_watched, videos_completed)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, date) DO UPDATE SET
        minutes_learned = minutes_learned + excluded.minutes_learned,
        videos_watched = videos_watched + excluded.videos_watched,
        videos_completed = videos_completed + excluded.videos_completed
    `).run(userId, todayStr, addMinutes, watchedDelta, completedDelta);

    res.json({
      videoId,
      watchedSeconds: nextSeconds,
      completed: nextCompleted,
      dashboard: getDashboardData(userId),
    });
  });

  app.get('/api/progress/dashboard', (req, res) => {
    const userId = getAuthenticatedUserId(req);
    res.json(getDashboardData(userId));
  });

  // Discovery Runs
  app.get('/api/discovery/runs', (_req, res) => {
    res.json({ runs: getDiscoveryRuns(15) });
  });

  app.post('/api/discovery/trigger', async (req, res) => {
    const { category } = (req.body || {}) as { category?: FocusTubeCategory };
    const validCat =
      category && (FOCUSTUBE_CATEGORIES as readonly string[]).includes(category) ? category : undefined;
    const result = await runScheduledDiscoveryCycle(validCat);
    res.json({ result, runs: getDiscoveryRuns(15) });
  });

  // Mount Vite middleware in development, or serve static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FocusTube server listening on http://localhost:${PORT}`);
    startDiscoveryScheduler();
  });
}

startServer().catch((err) => {
  console.error('Failed to start FocusTube server:', err);
  process.exit(1);
});
