import { db, upsertVideoRecord } from './db.ts';
import { evaluateVideoWithGemini, isGeminiConfigured } from './geminiFilter.ts';
import type { FocusTubeCategory, VideoItem } from '../src/types/focustube.ts';
import { FOCUSTUBE_CATEGORIES } from '../src/types/focustube.ts';

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';

export function isYouTubeConfigured(): boolean {
  const key = process.env.YOUTUBE_API_KEY?.trim();
  return Boolean(key && key !== 'MY_YOUTUBE_API_KEY');
}

export function parseISODuration(iso: string): { seconds: number; formatted: string } {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return { seconds: 0, formatted: '0:00' };
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  const totalSeconds = hours * 3600 + minutes * 60 + seconds;
  const pad = (n: number) => String(n).padStart(2, '0');
  const formatted =
    hours > 0
      ? `${hours}:${pad(minutes)}:${pad(seconds)}`
      : `${minutes}:${pad(seconds)}`;
  return { seconds: totalSeconds, formatted };
}

export interface YouTubeSearchResponse {
  videos: VideoItem[];
  nextPageToken: string | null;
  stats: {
    fetched: number;
    approved: number;
    held: number;
    rejected: number;
    skippedDuplicates: number;
  };
}

interface YTSearchItem {
  id?: { videoId?: string };
}

interface YTVideoResource {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    channelId?: string;
    channelTitle?: string;
    publishedAt?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  contentDetails?: {
    duration?: string;
  };
  statistics?: {
    viewCount?: string;
  };
}

export async function fetchYouTubeVideoById(videoId: string): Promise<YTVideoResource | null> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_YOUTUBE_API_KEY') {
    throw new Error('YOUTUBE_API_KEY is not configured in environment variables.');
  }
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    throw new Error('Invalid YouTube video ID format.');
  }
  const url = new URL(`${YOUTUBE_API_BASE}/videos`);
  url.searchParams.set('part', 'snippet,contentDetails,statistics');
  url.searchParams.set('id', videoId);
  url.searchParams.set('key', apiKey);

  const res = await fetch(url.toString());
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`YouTube API error (${res.status}): ${body.slice(0, 240)}`);
  }
  const data = (await res.json()) as { items?: YTVideoResource[] };
  return data.items?.[0] ?? null;
}

export async function searchAndFilterYouTubeVideos(params: {
  query: string;
  category?: FocusTubeCategory | 'All';
  pageToken?: string;
  maxResults?: number;
}): Promise<YouTubeSearchResponse> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_YOUTUBE_API_KEY') {
    throw new Error('YOUTUBE_API_KEY is not configured.');
  }
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is required to score and filter live YouTube videos.');
  }

  const maxResults = Math.min(Math.max(params.maxResults ?? 8, 1), 15);
  const categoryPrefix =
    params.category && params.category !== 'All' ? `${params.category} ` : '';
  const searchQuery = `${categoryPrefix}${params.query} tutorial lecture explained`.trim();

  const searchUrl = new URL(`${YOUTUBE_API_BASE}/search`);
  searchUrl.searchParams.set('part', 'snippet');
  searchUrl.searchParams.set('type', 'video');
  searchUrl.searchParams.set('videoEmbeddable', 'true');
  searchUrl.searchParams.set('videoSyndicated', 'true');
  searchUrl.searchParams.set('safeSearch', 'strict');
  searchUrl.searchParams.set('relevanceLanguage', 'en');
  searchUrl.searchParams.set('maxResults', String(maxResults));
  searchUrl.searchParams.set('q', searchQuery);
  searchUrl.searchParams.set('key', apiKey);
  if (params.pageToken) {
    searchUrl.searchParams.set('pageToken', params.pageToken);
  }

  const searchRes = await fetch(searchUrl.toString());
  if (!searchRes.ok) {
    const errText = await searchRes.text();
    throw new Error(`YouTube Search API error (${searchRes.status}): ${errText.slice(0, 240)}`);
  }
  const searchJson = (await searchRes.json()) as {
    items?: YTSearchItem[];
    nextPageToken?: string;
  };

  const ids = (searchJson.items ?? [])
    .map((i) => i.id?.videoId)
    .filter((id): id is string => Boolean(id && /^[a-zA-Z0-9_-]{11}$/.test(id)));

  if (ids.length === 0) {
    return {
      videos: [],
      nextPageToken: searchJson.nextPageToken ?? null,
      stats: { fetched: 0, approved: 0, held: 0, rejected: 0, skippedDuplicates: 0 },
    };
  }

  // Check duplicates already stored in DB
  const existingStmt = db.prepare('SELECT id FROM videos WHERE id = ?');
  const newIds: string[] = [];
  let skippedDuplicates = 0;

  for (const id of ids) {
    if (existingStmt.get(id)) {
      skippedDuplicates++;
    } else {
      newIds.push(id);
    }
  }

  let approvedCount = 0;
  let heldCount = 0;
  let rejectedCount = 0;
  const approvedVideos: VideoItem[] = [];

  if (newIds.length > 0) {
    const detailUrl = new URL(`${YOUTUBE_API_BASE}/videos`);
    detailUrl.searchParams.set('part', 'snippet,contentDetails,statistics');
    detailUrl.searchParams.set('id', newIds.join(','));
    detailUrl.searchParams.set('key', apiKey);

    const detailRes = await fetch(detailUrl.toString());
    if (!detailRes.ok) {
      const errText = await detailRes.text();
      throw new Error(`YouTube Videos API error (${detailRes.status}): ${errText.slice(0, 240)}`);
    }
    const detailJson = (await detailRes.json()) as { items?: YTVideoResource[] };

    for (const item of detailJson.items ?? []) {
      const snippet = item.snippet;
      if (!snippet?.title) continue;
      const { seconds, formatted } = parseISODuration(item.contentDetails?.duration || 'PT0S');
      const viewCount = Number(item.statistics?.viewCount || 0);
      const thumbnailUrl =
        snippet.thumbnails?.high?.url ||
        snippet.thumbnails?.medium?.url ||
        snippet.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;

      const categoryHint = params.category && params.category !== 'All' ? params.category : undefined;
      const evaluation = await evaluateVideoWithGemini({
        id: item.id,
        title: snippet.title,
        description: snippet.description || '',
        channelTitle: snippet.channelTitle || 'Unknown Channel',
        durationSeconds: seconds,
        durationFormatted: formatted,
        viewCount,
        categoryHint,
      });

      const videoObj: Omit<VideoItem, 'createdAt' | 'watchedSeconds' | 'completed' | 'saved'> = {
        id: item.id,
        title: snippet.title,
        description: snippet.description || '',
        channelId: snippet.channelId || '',
        channelTitle: snippet.channelTitle || 'Unknown Channel',
        thumbnailUrl,
        durationSeconds: seconds,
        durationFormatted: formatted,
        viewCount,
        publishedAt: snippet.publishedAt || new Date().toISOString(),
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
        trendingRank: Math.min(100, Math.round(evaluation.score * 0.7 + Math.log10(Math.max(10, viewCount)) * 4)),
      };

      upsertVideoRecord(videoObj);

      if (evaluation.status === 'approved') {
        approvedCount++;
        approvedVideos.push({ ...videoObj, createdAt: new Date().toISOString() });
      } else if (evaluation.status === 'review') {
        heldCount++;
      } else {
        rejectedCount++;
      }
    }
  }

  return {
    videos: approvedVideos,
    nextPageToken: searchJson.nextPageToken ?? null,
    stats: {
      fetched: ids.length,
      approved: approvedCount,
      held: heldCount,
      rejected: rejectedCount,
      skippedDuplicates,
    },
  };
}

const DISCOVERY_QUERIES: Record<FocusTubeCategory, string> = {
  'Technology & AI': 'machine learning transformers architecture lecture',
  'Programming & Coding': 'software engineering systems programming tutorial',
  'Computer Science': 'computer science algorithms operating systems lecture',
  'Science & Mathematics': 'physics mathematics visual proof explained',
  'Education & Career': 'academic research writing career skills seminar',
  'Business & Finance': 'corporate finance macroeconomics unit economics explained',
  'Personal Development': 'cognitive psychology deep focus learning habits',
  'English Learning': 'academic english grammar writing pronunciation lesson',
  'History & Geography': 'world history economic geography documentary lecture',
  'Practical Skills': 'practical engineering repair first aid woodworking guide',
  'Government Exam Preparation': 'constitutional law quantitative aptitude exam lecture',
  Productivity: 'knowledge management time blocking deep work workflow',
};

let discoveryIndex = 0;
let discoveryIntervalHandle: NodeJS.Timeout | null = null;

export async function runScheduledDiscoveryCycle(targetCategory?: FocusTubeCategory) {
  const category = targetCategory ?? FOCUSTUBE_CATEGORIES[discoveryIndex % FOCUSTUBE_CATEGORIES.length];
  if (!targetCategory) {
    discoveryIndex = (discoveryIndex + 1) % FOCUSTUBE_CATEGORIES.length;
  }
  const query = DISCOVERY_QUERIES[category];
  const now = new Date().toISOString();

  if (!isYouTubeConfigured() || !isGeminiConfigured()) {
    const missing = [!isYouTubeConfigured() ? 'YOUTUBE_API_KEY' : null, !isGeminiConfigured() ? 'GEMINI_API_KEY' : null]
      .filter(Boolean)
      .join(' & ');
    db.prepare(`
      INSERT INTO discovery_runs (category, query, videos_fetched, videos_approved, videos_held, videos_rejected, status, error_message, run_at)
      VALUES (?, ?, 0, 0, 0, 0, 'skipped_demo', ?, ?)
    `).run(category, query, `Demo mode active (${missing} not configured).`, now);
    return {
      status: 'skipped_demo' as const,
      category,
      query,
      message: `Skipped live discovery because ${missing} is not set. Curated demo library remains active.`,
    };
  }

  try {
    const result = await searchAndFilterYouTubeVideos({
      query,
      category,
      maxResults: 6,
    });
    db.prepare(`
      INSERT INTO discovery_runs (category, query, videos_fetched, videos_approved, videos_held, videos_rejected, status, error_message, run_at)
      VALUES (?, ?, ?, ?, ?, ?, 'completed', NULL, ?)
    `).run(
      category,
      query,
      result.stats.fetched,
      result.stats.approved,
      result.stats.held,
      result.stats.rejected,
      now
    );
    return {
      status: 'completed' as const,
      category,
      query,
      stats: result.stats,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown discovery error';
    db.prepare(`
      INSERT INTO discovery_runs (category, query, videos_fetched, videos_approved, videos_held, videos_rejected, status, error_message, run_at)
      VALUES (?, ?, 0, 0, 0, 0, 'error', ?, ?)
    `).run(category, query, message, now);
    return {
      status: 'error' as const,
      category,
      query,
      message,
    };
  }
}

export function startDiscoveryScheduler() {
  if (discoveryIntervalHandle) return;
  const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
  discoveryIntervalHandle = setInterval(() => {
    void runScheduledDiscoveryCycle();
  }, SIX_HOURS_MS);
  discoveryIntervalHandle.unref();
}
