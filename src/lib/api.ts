import type {
  DiscoveryRun,
  FocusTubeCategory,
  HomeFeedData,
  LearningDashboardData,
  SystemStatus,
  UserProfile,
  VideoItem,
} from '../types/focustube';

let memoryAuthToken: string | null = null;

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
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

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

  return data as T;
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
  getSystemStatus: () => apiFetch<SystemStatus>('/api/system/status'),
  getMe: () => apiFetch<{ user: UserProfile }>('/api/auth/me'),
  login: (email: string, password: string) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (name: string, email: string, password: string) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),
  updatePreferences: (prefs: Partial<UserProfile>) =>
    apiFetch<{ user: UserProfile }>('/api/user/preferences', {
      method: 'PATCH',
      body: JSON.stringify(prefs),
    }),
  getHomeFeed: (category: FocusTubeCategory | 'All' = 'All') =>
    apiFetch<HomeFeedData>(`/api/videos/home?category=${encodeURIComponent(category)}`),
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
    return apiFetch<{
      videos: VideoItem[];
      total: number;
      page: number;
      limit: number;
      hasMore: boolean;
    }>(`/api/videos?${search.toString()}`);
  },
  getVideoDetail: (id: string) =>
    apiFetch<{ video: VideoItem; related: VideoItem[]; nextVideo: VideoItem | null }>(
      `/api/videos/${encodeURIComponent(id)}`
    ),
  searchYouTubeLive: (params: {
    query: string;
    category?: FocusTubeCategory | 'All';
    pageToken?: string;
  }) =>
    apiFetch<{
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
    }),
  evaluateVideoAI: (payload: {
    videoUrlOrId?: string;
    title?: string;
    description?: string;
    channelTitle?: string;
    durationSeconds?: number;
    categoryHint?: string;
  }) =>
    apiFetch<{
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
    }),
  getSavedVideos: () => apiFetch<{ videos: VideoItem[] }>('/api/saved'),
  saveVideo: (videoId: string) =>
    apiFetch<{ saved: boolean; videoId: string }>(`/api/saved/${encodeURIComponent(videoId)}`, {
      method: 'POST',
    }),
  unsaveVideo: (videoId: string) =>
    apiFetch<{ saved: boolean; videoId: string }>(`/api/saved/${encodeURIComponent(videoId)}`, {
      method: 'DELETE',
    }),
  trackProgress: (payload: {
    videoId: string;
    addSeconds?: number;
    watchedSeconds?: number;
    markCompleted?: boolean;
  }) =>
    apiFetch<{
      videoId: string;
      watchedSeconds: number;
      completed: boolean;
      dashboard: LearningDashboardData;
    }>('/api/progress/track', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getDashboard: () => apiFetch<LearningDashboardData>('/api/progress/dashboard'),
  getDiscoveryRuns: () => apiFetch<{ runs: DiscoveryRun[] }>('/api/discovery/runs'),
  triggerDiscovery: (category?: FocusTubeCategory) =>
    apiFetch<{ result: unknown; runs: DiscoveryRun[] }>('/api/discovery/trigger', {
      method: 'POST',
      body: JSON.stringify(category ? { category } : {}),
    }),
};
