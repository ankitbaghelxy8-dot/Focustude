import { CURATED_DEMO_VIDEOS } from '../data/demoVideos';
import type {
  DiscoveryRun,
  FocusTubeCategory,
  HomeFeedData,
  LearningDashboardData,
  SystemStatus,
  UserProfile,
  VideoItem,
} from '../types/focustube';

const STORAGE_KEY = 'focustube_client_demo_state_v1';

interface LocalHistoryRecord {
  watchedSeconds: number;
  completed: boolean;
  lastWatchedAt: string;
}

interface LocalDailyStat {
  minutesLearned: number;
  videosWatched: number;
  videosCompleted: number;
}

interface LocalDemoState {
  user: UserProfile;
  savedIds: string[];
  history: Record<string, LocalHistoryRecord>;
  dailyStats: Record<string, LocalDailyStat>;
}

function createDefaultState(): LocalDemoState {
  const today = new Date();
  const sampleMinutes = [22, 35, 18, 42, 30, 25, 15];
  const dailyStats: Record<string, LocalDailyStat> = {};
  for (let i = 6; i >= 1; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const mins = sampleMinutes[6 - i];
    dailyStats[dateStr] = {
      minutesLearned: mins,
      videosWatched: Math.max(1, Math.round(mins / 14)),
      videosCompleted: mins >= 30 ? 1 : 0,
    };
  }

  return {
    user: {
      id: 'local-demo-learner',
      email: 'learner@focustube.app',
      name: 'Focused Learner',
      isGuest: true,
      selectedCategories: [
        'Technology & AI',
        'Programming & Coding',
        'Computer Science',
        'Science & Mathematics',
        'Productivity',
      ],
      dailyGoalMinutes: 30,
      theme: 'dark',
      onboardingCompleted: false,
    },
    savedIds: [],
    history: {},
    dailyStats,
  };
}

function readState(): LocalDemoState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createDefaultState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as LocalDemoState;
  } catch {
    return createDefaultState();
  }
}

function writeState(state: LocalDemoState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function hydrateVideos(state: LocalDemoState): VideoItem[] {
  return CURATED_DEMO_VIDEOS.map((v) => {
    const hist = state.history[v.id];
    return {
      ...v,
      isDemo: true,
      createdAt: v.publishedAt,
      watchedSeconds: hist?.watchedSeconds ?? 0,
      completed: hist?.completed ?? false,
      saved: state.savedIds.includes(v.id),
    };
  });
}

export const localDemoStore = {
  getSystemStatus(): SystemStatus {
    return {
      youtubeConfigured: false,
      geminiConfigured: false,
      mode: 'demo',
      approvedVideoCount: CURATED_DEMO_VIDEOS.length,
      heldVideoCount: 0,
      rejectedVideoCount: 0,
      lastDiscoveryAt: null,
    };
  },

  getMe(): { user: UserProfile } {
    return { user: readState().user };
  },

  updatePreferences(prefs: Partial<UserProfile>): { user: UserProfile } {
    const state = readState();
    state.user = {
      ...state.user,
      ...prefs,
      selectedCategories:
        Array.isArray(prefs.selectedCategories) && prefs.selectedCategories.length > 0
          ? prefs.selectedCategories
          : state.user.selectedCategories,
    };
    writeState(state);
    return { user: state.user };
  },

  getHomeFeed(category: FocusTubeCategory | 'All' = 'All'): HomeFeedData {
    const state = readState();
    const all = hydrateVideos(state);
    const preferred = new Set(state.user.selectedCategories);

    const byCat = category === 'All' ? all : all.filter((v) => v.category === category);

    const continueWatching = all
      .filter((v) => (v.watchedSeconds || 0) > 0 && !v.completed)
      .sort((a, b) => {
        const ta = state.history[a.id]?.lastWatchedAt || '';
        const tb = state.history[b.id]?.lastWatchedAt || '';
        return tb.localeCompare(ta);
      })
      .slice(0, 4);

    const dailyPool =
      category === 'All' ? all.filter((v) => preferred.has(v.category)) : byCat;
    const dailyPicks = (dailyPool.length > 0 ? dailyPool : byCat)
      .slice()
      .sort((a, b) => b.aiScore - a.aiScore || b.trendingRank - a.trendingRank)
      .slice(0, 4);

    const recommended = (category === 'All'
      ? all.slice().sort((a, b) => {
          const ap = preferred.has(a.category) ? 0 : 1;
          const bp = preferred.has(b.category) ? 0 : 1;
          if (ap !== bp) return ap - bp;
          return b.aiScore - a.aiScore;
        })
      : byCat.slice().sort((a, b) => b.aiScore - a.aiScore)
    ).slice(0, 8);

    const trending = byCat
      .slice()
      .sort((a, b) => b.trendingRank - a.trendingRank || b.viewCount - a.viewCount)
      .slice(0, 6);

    const recentlyAdded = byCat
      .slice()
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, 6);

    return {
      continueWatching,
      dailyPicks,
      recommended,
      trending,
      recentlyAdded,
    };
  },

  getVideos(params: {
    category?: FocusTubeCategory | 'All';
    q?: string;
    sort?: 'score' | 'views' | 'recent';
    duration?: 'all' | 'short' | 'medium' | 'long';
    page?: number;
    limit?: number;
  }) {
    const state = readState();
    let list = hydrateVideos(state);

    if (params.category && params.category !== 'All') {
      list = list.filter((v) => v.category === params.category);
    }

    if (params.q && params.q.trim()) {
      const q = params.q.trim().toLowerCase();
      list = list.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.channelTitle.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.category.toLowerCase().includes(q)
      );
    }

    if (params.duration === 'short') {
      list = list.filter((v) => v.durationSeconds < 900);
    } else if (params.duration === 'medium') {
      list = list.filter((v) => v.durationSeconds >= 900 && v.durationSeconds <= 2700);
    } else if (params.duration === 'long') {
      list = list.filter((v) => v.durationSeconds > 2700);
    }

    if (params.sort === 'views') {
      list.sort((a, b) => b.viewCount - a.viewCount);
    } else if (params.sort === 'recent') {
      list.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    } else {
      list.sort((a, b) => b.aiScore - a.aiScore || b.trendingRank - a.trendingRank);
    }

    const page = Math.max(1, params.page ?? 1);
    const limit = Math.max(4, params.limit ?? 12);
    const offset = (page - 1) * limit;
    const paged = list.slice(offset, offset + limit);

    return {
      videos: paged,
      total: list.length,
      page,
      limit,
      hasMore: offset + paged.length < list.length,
    };
  },

  getVideoDetail(id: string): {
    video: VideoItem;
    related: VideoItem[];
    nextVideo: VideoItem | null;
  } {
    const state = readState();
    const all = hydrateVideos(state);
    const video = all.find((v) => v.id === id);
    if (!video) {
      throw new Error('Video not found in curated library.');
    }
    const related = all
      .filter((v) => v.id !== id)
      .sort((a, b) => {
        const ac = a.category === video.category ? 0 : 1;
        const bc = b.category === video.category ? 0 : 1;
        if (ac !== bc) return ac - bc;
        return b.aiScore - a.aiScore;
      })
      .slice(0, 6);

    return {
      video,
      related,
      nextVideo: related[0] ?? null,
    };
  },

  getSavedVideos(): { videos: VideoItem[] } {
    const state = readState();
    const all = hydrateVideos(state);
    const map = new Map(all.map((v) => [v.id, v]));
    const ordered = state.savedIds
      .map((id) => map.get(id))
      .filter((v): v is VideoItem => Boolean(v));
    return { videos: ordered };
  },

  saveVideo(videoId: string): { saved: boolean; videoId: string } {
    const state = readState();
    if (!state.savedIds.includes(videoId)) {
      state.savedIds = [videoId, ...state.savedIds];
      writeState(state);
    }
    return { saved: true, videoId };
  },

  unsaveVideo(videoId: string): { saved: boolean; videoId: string } {
    const state = readState();
    state.savedIds = state.savedIds.filter((id) => id !== videoId);
    writeState(state);
    return { saved: false, videoId };
  },

  trackProgress(payload: {
    videoId: string;
    addSeconds?: number;
    watchedSeconds?: number;
    markCompleted?: boolean;
  }) {
    const state = readState();
    const video = CURATED_DEMO_VIDEOS.find((v) => v.id === payload.videoId);
    if (!video) {
      throw new Error('Video not found');
    }

    const now = new Date().toISOString();
    const todayStr = now.slice(0, 10);
    const existing = state.history[payload.videoId];
    const isNewWatch = !existing;
    const prevSeconds = existing?.watchedSeconds ?? 0;
    const prevCompleted = existing?.completed ?? false;

    let nextSeconds = prevSeconds;
    let deltaSeconds = 0;

    if (typeof payload.addSeconds === 'number' && payload.addSeconds > 0) {
      deltaSeconds = Math.min(3600, Math.round(payload.addSeconds));
      nextSeconds = Math.min(video.durationSeconds, prevSeconds + deltaSeconds);
    } else if (typeof payload.watchedSeconds === 'number' && payload.watchedSeconds >= 0) {
      const clamped = Math.min(video.durationSeconds, Math.round(payload.watchedSeconds));
      deltaSeconds = Math.max(0, clamped - prevSeconds);
      nextSeconds = Math.max(prevSeconds, clamped);
    }

    const nextCompleted =
      typeof payload.markCompleted === 'boolean'
        ? payload.markCompleted
        : prevCompleted || (video.durationSeconds > 0 && nextSeconds >= video.durationSeconds * 0.9);

    state.history[payload.videoId] = {
      watchedSeconds: nextSeconds,
      completed: nextCompleted,
      lastWatchedAt: now,
    };

    const addMinutes =
      deltaSeconds > 0
        ? Math.max(1, Math.round(deltaSeconds / 60))
        : payload.markCompleted && !prevCompleted
          ? Math.max(1, Math.round(video.durationSeconds / 60))
          : 0;

    const currentDaily = state.dailyStats[todayStr] ?? {
      minutesLearned: 0,
      videosWatched: 0,
      videosCompleted: 0,
    };

    state.dailyStats[todayStr] = {
      minutesLearned: currentDaily.minutesLearned + addMinutes,
      videosWatched: currentDaily.videosWatched + (isNewWatch ? 1 : 0),
      videosCompleted: currentDaily.videosCompleted + (nextCompleted && !prevCompleted ? 1 : 0),
    };

    writeState(state);

    return {
      videoId: payload.videoId,
      watchedSeconds: nextSeconds,
      completed: nextCompleted,
      dashboard: this.getDashboard(),
    };
  },

  getDashboard(): LearningDashboardData {
    const state = readState();
    const historyEntries = Object.entries(state.history);
    const totalVideosWatched = historyEntries.filter(
      ([, h]) => h.watchedSeconds > 0 || h.completed
    ).length;
    const completedVideosCount = historyEntries.filter(([, h]) => h.completed).length;

    const totalLearningMinutes = Object.values(state.dailyStats).reduce(
      (sum, d) => sum + d.minutesLearned,
      0
    );

    const today = new Date();
    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weeklyStats: LearningDashboardData['weeklyStats'] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const row = state.dailyStats[dateStr];
      weeklyStats.push({
        date: dateStr,
        label: dayLabels[d.getDay()],
        minutesLearned: row?.minutesLearned ?? 0,
        videosWatched: row?.videosWatched ?? 0,
        videosCompleted: row?.videosCompleted ?? 0,
      });
    }

    const todayMinutes = weeklyStats[weeklyStats.length - 1]?.minutesLearned ?? 0;

    let streak = 0;
    for (let i = 0; i < 60; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const mins = state.dailyStats[dateStr]?.minutesLearned ?? 0;
      if (mins > 0) streak++;
      else if (i === 0) continue;
      else break;
    }

    const videoMap = new Map(CURATED_DEMO_VIDEOS.map((v) => [v.id, v]));
    const recentHistory = historyEntries
      .sort((a, b) => b[1].lastWatchedAt.localeCompare(a[1].lastWatchedAt))
      .slice(0, 12)
      .map(([videoId, h]) => {
        const v = videoMap.get(videoId);
        if (!v) return null;
        return {
          videoId,
          title: v.title,
          channelTitle: v.channelTitle,
          category: v.category,
          durationSeconds: v.durationSeconds,
          durationFormatted: v.durationFormatted,
          watchedSeconds: h.watchedSeconds,
          completed: h.completed,
          aiScore: v.aiScore,
          thumbnailUrl: v.thumbnailUrl,
          lastWatchedAt: h.lastWatchedAt,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return {
      totalVideosWatched,
      totalLearningMinutes,
      completedVideosCount,
      savedVideosCount: state.savedIds.length,
      dailyGoalMinutes: state.user.dailyGoalMinutes,
      todayMinutes,
      learningStreakDays: streak,
      weeklyStats,
      recentHistory,
    };
  },

  getDiscoveryRuns(): { runs: DiscoveryRun[] } {
    return { runs: [] };
  },
};
