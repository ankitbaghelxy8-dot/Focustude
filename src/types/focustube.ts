export const FOCUSTUBE_CATEGORIES = [
  'Technology & AI',
  'Programming & Coding',
  'Computer Science',
  'Science & Mathematics',
  'Education & Career',
  'Business & Finance',
  'Personal Development',
  'English Learning',
  'History & Geography',
  'Practical Skills',
  'Government Exam Preparation',
  'Productivity',
] as const;

export type FocusTubeCategory = (typeof FOCUSTUBE_CATEGORIES)[number];

export type AIStatus = 'approved' | 'review' | 'rejected';

export interface VideoItem {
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
  category: FocusTubeCategory;
  aiScore: number;
  aiStatus: AIStatus;
  aiReasoning: string;
  educationalValue: number;
  practicalUsefulness: number;
  clickbaitRisk: number;
  entertainmentBias: number;
  educationalHighlights: string[];
  isDemo: boolean;
  trendingRank: number;
  createdAt: string;
  watchedSeconds?: number;
  completed?: boolean;
  saved?: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  isGuest: boolean;
  selectedCategories: FocusTubeCategory[];
  dailyGoalMinutes: number;
  theme: 'light' | 'dark';
  onboardingCompleted: boolean;
}

export interface DailyStat {
  date: string;
  label: string;
  minutesLearned: number;
  videosWatched: number;
  videosCompleted: number;
}

export interface WatchHistoryItem {
  videoId: string;
  title: string;
  channelTitle: string;
  category: FocusTubeCategory;
  durationSeconds: number;
  durationFormatted: string;
  watchedSeconds: number;
  completed: boolean;
  aiScore: number;
  thumbnailUrl: string;
  lastWatchedAt: string;
}

export interface LearningDashboardData {
  totalVideosWatched: number;
  totalLearningMinutes: number;
  completedVideosCount: number;
  savedVideosCount: number;
  dailyGoalMinutes: number;
  todayMinutes: number;
  learningStreakDays: number;
  weeklyStats: DailyStat[];
  recentHistory: WatchHistoryItem[];
}

export interface DiscoveryRun {
  id: number;
  category: string;
  query: string;
  videosFetched: number;
  videosApproved: number;
  videosHeld: number;
  videosRejected: number;
  status: 'completed' | 'skipped_demo' | 'error';
  errorMessage: string | null;
  runAt: string;
}

export interface SystemStatus {
  youtubeConfigured: boolean;
  geminiConfigured: boolean;
  mode: 'live' | 'hybrid' | 'demo';
  approvedVideoCount: number;
  heldVideoCount: number;
  rejectedVideoCount: number;
  lastDiscoveryAt: string | null;
}

export interface HomeFeedData {
  continueWatching: VideoItem[];
  dailyPicks: VideoItem[];
  recommended: VideoItem[];
  trending: VideoItem[];
  recentlyAdded: VideoItem[];
}
