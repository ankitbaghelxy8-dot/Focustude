import type {
  DiscoveryRun,
  FocusTubeCategory,
  HomeFeedData,
  LearningDashboardData,
  SystemStatus,
  UserProfile,
  VideoItem,
} from '../types/focustube';
import { localDemoStore } from './localDemoStore';

let memoryAuthToken: string | null = null;
let backendAvailable: boolean | null = null;

export function setAuthToken(token: string | null) {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json() : await res.text();

  if (!res.ok) {
    const message =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    const error = new Error(message) as Error & { code?: string; status?: number };
    if (typeof data === 'object' && data && 'code' in data) {
      error.code = String((data as { code: unknown }).code);
    }
    error.status = res.status;
    throw error;
  }

  if (!isJson) {
    const error = new Error('Backend API unavailable (non-JSON response)') as Error & {
      status?: number;
    };
    error.status = 404;
    throw error;
  }

  backendAvailable = true;
  return data as T;
}

function shouldFallbackToDemo(err: unknown): boolean {
  if (backendAvailable === false) return true;
  if (err instanceof TypeError) {
    // Network / offline error
    return true;
  }
  const status = (err as { status?: number })?.status;
  // Static hosts like Vercel return 404 or 405 for Express /api/* routes when only dist/ is deployed
  if (status === 404 || status === 405) {
    backendAvailable = false;
    return true;
  }
  return false;
}

async function withDemoFallback<T>(remoteCall: () => Promise<T>, fallbackCall: () => T): Promise<T> {
  if (backendAvailable === false) {
    return fallbackCall();
  }
  try {
    return await remoteCall();
  } catch (err) {
    if (shouldFallbackToDemo(err)) {
      return fallbackCall();
    }
    throw err;
  }
}

export function formatViews(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M views`;
  if (count >= 1_000) return `${Math.round(count / 1_000)}K views`;
  return `${count} views`;
}

export function formatMinutesHuman(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export const api = {
  getSystemStatus: () =>
    withDemoFallback(
      () => apiFetch<SystemStatus>('/api/system/status'),
      () => localDemoStore.getSystemStatus()
    ),
  getMe: () =>
    withDemoFallback(
      () => apiFetch<{ user: UserProfile }>('/api/auth/me'),
      () => localDemoStore.getMe()
    ),
  login: async (email: string, password: string) => {
    try {
      return await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    } catch (err) {
      if (shouldFallbackToDemo(err)) {
        throw new Error(
          'Account sign-in requires the Node.js backend server. You can continue using all FocusTube learning features in Guest Demo Mode.'
        );
      }
      throw err;
    }
  },
  register: async (name: string, email: string, password: string) => {
    try {
      return await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
    } catch (err) {
      if (shouldFallbackToDemo(err)) {
        throw new Error(
          'Account registration requires the Node.js backend server. You can continue using all FocusTube learning features in Guest Demo Mode.'
        );
      }
      throw err;
    }
  },
  updatePreferences: (prefs: Partial<UserProfile>) =>
    withDemoFallback(
      () =>
        apiFetch<{ user: UserProfile }>('/api/user/preferences', {
          method: 'PATCH',
          body: JSON.stringify(prefs),
        }),
      () => localDemoStore.updatePreferences(prefs)
    ),
  getHomeFeed: (category: FocusTubeCategory | 'All' = 'All') =>
    withDemoFallback(
      () => apiFetch<HomeFeedData>(`/api/videos/home?category=${encodeURIComponent(category)}`),
      () => localDemoStore.getHomeFeed(category)
    ),
  getVideos: (params: {
    category?: FocusTubeCategory | 'All';
    q?: string;
    sort?: 'score' | 'views' | 'recent';
    duration?: 'all' | 'short' | 'medium' | 'long';
    status?: 'approved' | 'review' | 'rejected' | 'all_moderation';
    page?: number;
    limit?: number;
  }) => {
    const search = new URLSearchParams();
    if (params.category) search.set('category', params.category);
    if (params.q) search.set('q', params.q);
    if (params.sort) search.set('sort', params.sort);
    if (params.duration) search.set('duration', params.duration);
    if (params.status) search.set('status', params.status);
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    return withDemoFallback(
      () =>
        apiFetch<{
          videos: VideoItem[];
          total: number;
          page: number;
          limit: number;
          hasMore: boolean;
        }>(`/api/videos?${search.toString()}`),
      () => localDemoStore.getVideos(params)
    );
  },
  getVideoDetail: (id: string) =>
    withDemoFallback(
      () =>
        apiFetch<{ video: VideoItem; related: VideoItem[]; nextVideo: VideoItem | null }>(
          `/api/videos/${encodeURIComponent(id)}`
        ),
      () => localDemoStore.getVideoDetail(id)
    ),
  searchYouTubeLive: async (params: {
    query: string;
    category?: FocusTubeCategory | 'All';
    pageToken?: string;
  }) => {
    try {
      return await apiFetch<{
        videos: VideoItem[];
        nextPageToken: string | null;
        stats: {
          fetched: number;
          approved: number;
          held: number;
          rejected: number;
          skippedDuplicates: number;
        };
      }>('/api/youtube/search', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    } catch (err) {
      if (shouldFallbackToDemo(err)) {
        throw new Error(
          'Live YouTube + Gemini search requires the Node.js backend server with YOUTUBE_API_KEY and GEMINI_API_KEY. Browsing curated educational videos in Demo Mode.'
        );
      }
      throw err;
    }
  },
  evaluateVideoAI: async (payload: {
    videoUrlOrId?: string;
    title?: string;
    description?: string;
    channelTitle?: string;
    durationSeconds?: number;
    categoryHint?: string;
  }) => {
    try {
      return await apiFetch<{
        video: { id: string; title: string; channelTitle: string; durationFormatted: string };
        evaluation: {
          score: number;
          status: 'approved' | 'review' | 'rejected';
          matchedCategory: FocusTubeCategory;
          educationalValue: number;
          practicalUsefulness: number;
          clickbaitRisk: number;
          entertainmentBias: number;
          reasoning: string;
          keyTakeaways: string[];
        };
        savedToLibrary: boolean;
      }>('/api/ai/evaluate', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (shouldFallbackToDemo(err)) {
        throw new Error(
          'Live Gemini AI evaluation requires the Node.js backend server with GEMINI_API_KEY configured.'
        );
      }
      throw err;
    }
  },
  getSavedVideos: () =>
    withDemoFallback(
      () => apiFetch<{ videos: VideoItem[] }>('/api/saved'),
      () => localDemoStore.getSavedVideos()
    ),
  saveVideo: (videoId: string) =>
    withDemoFallback(
      () =>
        apiFetch<{ saved: boolean; videoId: string }>(`/api/saved/${encodeURIComponent(videoId)}`, {
          method: 'POST',
        }),
      () => localDemoStore.saveVideo(videoId)
    ),
  unsaveVideo: (videoId: string) =>
    withDemoFallback(
      () =>
        apiFetch<{ saved: boolean; videoId: string }>(`/api/saved/${encodeURIComponent(videoId)}`, {
          method: 'DELETE',
        }),
      () => localDemoStore.unsaveVideo(videoId)
    ),
  trackProgress: (payload: {
    videoId: string;
    addSeconds?: number;
    watchedSeconds?: number;
    markCompleted?: boolean;
  }) =>
    withDemoFallback(
      () =>
        apiFetch<{
          videoId: string;
          watchedSeconds: number;
          completed: boolean;
          dashboard: LearningDashboardData;
        }>('/api/progress/track', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
      () => localDemoStore.trackProgress(payload)
    ),
  getDashboard: () =>
    withDemoFallback(
      () => apiFetch<LearningDashboardData>('/api/progress/dashboard'),
      () => localDemoStore.getDashboard()
    ),
  getDiscoveryRuns: () =>
    withDemoFallback(
      () => apiFetch<{ runs: DiscoveryRun[] }>('/api/discovery/runs'),
      () => localDemoStore.getDiscoveryRuns()
    ),
  triggerDiscovery: async (category?: FocusTubeCategory) => {
    try {
      return await apiFetch<{ result: unknown; runs: DiscoveryRun[] }>('/api/discovery/trigger', {
        method: 'POST',
        body: JSON.stringify(category ? { category } : {}),
      });
    } catch (err) {
      if (shouldFallbackToDemo(err)) {
        return {
          result: {
            status: 'skipped_demo',
            message:
              'Automatic discovery requires the Node.js backend server with YOUTUBE_API_KEY and GEMINI_API_KEY. Demo library is active.',
          },
          runs: [],
        };
      }
      throw err;
    }
  },
};
