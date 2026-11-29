import React, { useState } from 'react';
import { ArrowRight, Flame, Info, Sparkles, X } from 'lucide-react';
import type { FocusTubeCategory, HomeFeedData, SystemStatus, VideoItem } from '../types/focustube';
import { FOCUSTUBE_CATEGORIES } from '../types/focustube';
import { VideoCard } from './VideoCard';

interface HomeViewProps {
  feed: HomeFeedData | null;
  loading: boolean;
  error: string | null;
  selectedCategory: FocusTubeCategory | 'All';
  onSelectCategory: (category: FocusTubeCategory | 'All') => void;
  onWatch: (video: VideoItem) => void;
  onToggleSave: (video: VideoItem) => void;
  onNavigateExplore: () => void;
  onRetry: () => void;
  systemStatus: SystemStatus | null;
}

export const HomeView: React.FC<HomeViewProps> = ({
  feed,
  loading,
  error,
  selectedCategory,
  onSelectCategory,
  onWatch,
  onToggleSave,
  onNavigateExplore,
  onRetry,
  systemStatus,
}) => {
  const [bannerDismissed, setBannerDismissed] = useState(false);

  return (
    <div className="space-y-6">
      {/* Sticky YouTube-style Category Chips Bar */}
      <div className="sticky top-14 z-20 -mx-4 sm:-mx-6 lg:-mx-8 bg-white/95 dark:bg-[#0F0F0F]/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 py-2.5 border-b border-black/5 dark:border-white/5">
        <div
          className="flex items-center gap-2.5 overflow-x-auto no-scrollbar"
          role="tablist"
          aria-label="Educational categories"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'All'}
            onClick={() => onSelectCategory('All')}
            className={`min-h-[34px] rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'All'
                ? 'bg-[#0F0F0F] text-white dark:bg-[#F1F1F1] dark:text-[#0F0F0F]'
                : 'bg-[#F2F2F2] text-[#0F0F0F] dark:bg-[#272727] dark:text-[#F1F1F1] hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F]'
            }`}
          >
            All
          </button>
          {FOCUSTUBE_CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectCategory(category)}
                className={`min-h-[34px] rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0F0F0F] text-white dark:bg-[#F1F1F1] dark:text-[#0F0F0F]'
                    : 'bg-[#F2F2F2] text-[#0F0F0F] dark:bg-[#272727] dark:text-[#F1F1F1] hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Demo / Setup Notice when API keys are missing */}
      {systemStatus && systemStatus.mode !== 'live' && !bannerDismissed && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F2F2F2] dark:bg-[#212121] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <Info className="w-4 h-4 text-[#065FD4] dark:text-[#3EA6FF] shrink-0" />
            <p className="text-[#0F0F0F] dark:text-[#F1F1F1] truncate sm:whitespace-normal">
              <strong className="font-semibold">Demo Mode Active:</strong>{' '}
              {!systemStatus.youtubeConfigured && !systemStatus.geminiConfigured
                ? 'Configure YOUTUBE_API_KEY and GEMINI_API_KEY in Settings > Secrets for live YouTube discovery & AI filtering.'
                : !systemStatus.youtubeConfigured
                  ? 'Gemini AI Filter is connected. Add YOUTUBE_API_KEY in Settings > Secrets to fetch live YouTube videos.'
                  : 'YouTube API is connected. Add GEMINI_API_KEY in Settings > Secrets for live AI scoring.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss notice"
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-full text-[#606060] dark:text-[#AAAAAA] hover:bg-black/10 dark:hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 p-6 text-center">
          <p className="text-sm font-medium text-red-800 dark:text-red-200">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 min-h-[38px] rounded-full bg-[#FF0000] px-5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !feed ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="space-y-3 animate-pulse">
              <div className="aspect-video rounded-xl bg-neutral-200 dark:bg-[#272727]" />
              <div className="flex gap-3">
                <div className="h-9 w-9 rounded-full bg-neutral-200 dark:bg-[#272727] shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-full rounded bg-neutral-200 dark:bg-[#272727]" />
                  <div className="h-3 w-2/3 rounded bg-neutral-200 dark:bg-[#272727]" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : feed ? (
        <div className="space-y-10">
          {/* Continue Watching */}
          {feed.continueWatching.length > 0 && (
            <section className="space-y-4 pb-8 border-b border-black/10 dark:border-white/10">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                  Continue watching
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-7">
                {feed.continueWatching.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    onWatch={onWatch}
                    onToggleSave={onToggleSave}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Recommended Educational Videos (Primary YouTube Home Grid) */}
          <section className="space-y-4 pb-8 border-b border-black/10 dark:border-white/10">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                {selectedCategory === 'All'
                  ? 'Recommended for you'
                  : selectedCategory}
              </h2>
              <button
                type="button"
                onClick={onNavigateExplore}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#065FD4] dark:text-[#3EA6FF] hover:underline whitespace-nowrap shrink-0"
              >
                <span>Explore all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {feed.recommended.length === 0 ? (
              <div className="rounded-xl bg-[#F2F2F2] dark:bg-[#212121] p-8 text-center">
                <p className="text-sm text-[#606060] dark:text-[#AAAAAA]">
                  No AI-approved videos found in this category yet.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8">
                {feed.recommended.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    onWatch={onWatch}
                    onToggleSave={onToggleSave}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Daily Learning Picks Shelf */}
          {feed.dailyPicks.length > 0 && (
            <section className="space-y-4 pb-8 border-b border-black/10 dark:border-white/10">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#FF0000]" />
                <h2 className="font-display text-lg font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                  Daily learning picks
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-7">
                {feed.dailyPicks.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    onWatch={onWatch}
                    onToggleSave={onToggleSave}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Trending Educational Videos */}
          <section className="space-y-4 pb-8 border-b border-black/10 dark:border-white/10">
            <div className="flex items-center gap-2">
              <Flame className="w-5 h-5 text-[#FF0000]" />
              <h2 className="font-display text-lg font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                Trending in education
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-8">
              {feed.trending.map((video) => (
                <VideoCard
                  key={video.id}
                  video={video}
                  onWatch={onWatch}
                  onToggleSave={onToggleSave}
                />
              ))}
            </div>
          </section>

          {/* Recently Added */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                Recently added
              </h2>
              <button
                type="button"
                onClick={onNavigateExplore}
                className="min-h-[36px] rounded-full border border-black/15 dark:border-white/20 px-4 py-1.5 text-xs font-semibold text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-black/5 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                Browse full library
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-8">
              {feed.recentlyAdded.map((video) => (
                <VideoCard
                  key={video.id}
                  video={video}
                  onWatch={onWatch}
                  onToggleSave={onToggleSave}
                />
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
};
