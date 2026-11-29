import React, { useState } from 'react';
import { Bookmark, Compass } from 'lucide-react';
import type { VideoItem } from '../types/focustube';
import { VideoCard } from './VideoCard';

interface SavedViewProps {
  videos: VideoItem[];
  loading: boolean;
  onWatch: (video: VideoItem) => void;
  onToggleSave: (video: VideoItem) => void;
  onNavigateExplore: () => void;
}

export const SavedView: React.FC<SavedViewProps> = ({
  videos,
  loading,
  onWatch,
  onToggleSave,
  onNavigateExplore,
}) => {
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');

  const filtered = videos.filter((v) => {
    if (filter === 'pending') return !v.completed;
    if (filter === 'completed') return Boolean(v.completed);
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-xl md:text-2xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
            Watch later
          </h1>
          <p className="mt-0.5 text-xs text-[#606060] dark:text-[#AAAAAA]">
            Saved educational lessons queued for distraction-free study
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start">
          {(
            [
              { id: 'all', label: `All (${videos.length})` },
              { id: 'pending', label: 'To watch' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-[#0F0F0F] text-white dark:bg-[#F1F1F1] dark:text-[#0F0F0F]'
                  : 'bg-[#F2F2F2] text-[#0F0F0F] dark:bg-[#272727] dark:text-[#F1F1F1] hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-3 animate-pulse">
              <div className="aspect-video rounded-xl bg-neutral-200 dark:bg-[#272727]" />
              <div className="h-4 w-3/4 rounded bg-neutral-200 dark:bg-[#272727]" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl bg-[#F2F2F2] dark:bg-[#212121] p-10 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-black/5 dark:bg-white/10 text-[#606060] dark:text-[#AAAAAA]">
            <Bookmark className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
            {videos.length === 0 ? 'No videos in Watch later' : 'No videos match this filter'}
          </h2>
          <p className="text-sm text-[#606060] dark:text-[#AAAAAA] max-w-md mx-auto">
            Click the bookmark icon on any video card to save it here for later viewing.
          </p>
          <button
            type="button"
            onClick={onNavigateExplore}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-full bg-[#065FD4] dark:bg-[#3EA6FF] px-5 py-2 text-xs font-semibold text-white dark:text-[#0F0F0F]"
          >
            <Compass className="w-4 h-4" />
            <span>Explore videos</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8">
          {filtered.map((video) => (
            <VideoCard
              key={video.id}
              video={video}
              onWatch={onWatch}
              onToggleSave={onToggleSave}
            />
          ))}
        </div>
      )}
    </div>
  );
};
