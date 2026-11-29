import React from 'react';
import { Bookmark, BookmarkCheck, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { VideoItem } from '../types/focustube';
import { formatViews } from '../lib/api';
import { VideoThumbnail } from './VideoThumbnail';

const AVATAR_PALETTE = [
  'bg-red-600',
  'bg-sky-600',
  'bg-emerald-600',
  'bg-amber-600',
  'bg-indigo-600',
  'bg-teal-600',
];

export function getChannelColor(channelTitle: string): string {
  let hash = 0;
  for (let i = 0; i < channelTitle.length; i++) {
    hash = channelTitle.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function getChannelInitials(channelTitle: string): string {
  const words = channelTitle.trim().split(/\s+/);
  if (words.length >= 2) {
    return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
  }
  return channelTitle.slice(0, 2).toUpperCase();
}

interface VideoCardProps {
  video: VideoItem;
  onWatch: (video: VideoItem) => void;
  onToggleSave: (video: VideoItem) => void;
  compact?: boolean;
  layout?: 'grid' | 'horizontal';
}

export const VideoCard: React.FC<VideoCardProps> = ({
  video,
  onWatch,
  onToggleSave,
  compact = false,
  layout = 'grid',
}) => {
  const progressPercent =
    video.watchedSeconds && video.durationSeconds > 0
      ? Math.round((video.watchedSeconds / video.durationSeconds) * 100)
      : 0;

  const avatarBg = getChannelColor(video.channelTitle);
  const initials = getChannelInitials(video.channelTitle);

  if (layout === 'horizontal') {
    return (
      <article className="group flex gap-2.5 items-start">
        <button
          type="button"
          onClick={() => onWatch(video)}
          className="w-[168px] shrink-0 text-left focus-visible:outline-2 focus-visible:outline-[#3EA6FF] rounded-xl"
        >
          <VideoThumbnail
            src={video.thumbnailUrl}
            alt={video.title}
            category={video.category}
            durationFormatted={video.durationFormatted}
            progressPercent={video.completed ? 100 : progressPercent}
            compactBadge
          />
        </button>

        <div className="min-w-0 flex-1 pr-1">
          <button
            type="button"
            onClick={() => onWatch(video)}
            className="w-full text-left focus-visible:outline-2 focus-visible:outline-[#3EA6FF]"
          >
            <h3 className="text-sm font-semibold text-[#0F0F0F] dark:text-[#F1F1F1] leading-snug line-clamp-2 group-hover:text-[#065FD4] dark:group-hover:text-[#3EA6FF] transition-colors">
              {video.title}
            </h3>
          </button>

          <div className="mt-1 flex items-center gap-1 text-xs text-[#606060] dark:text-[#AAAAAA]">
            <span className="truncate">{video.channelTitle}</span>
            <CheckCircle2 className="w-3 h-3 text-[#606060] dark:text-[#AAAAAA] shrink-0" />
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-[#606060] dark:text-[#AAAAAA]">
            <span className="tabular-nums">{formatViews(video.viewCount)}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-3 h-3 shrink-0" />
              <span>{video.aiScore}/100</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(video);
          }}
          aria-label={video.saved ? 'Remove from Watch Later' : 'Save to Watch Later'}
          className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full transition-colors shrink-0 ${
            video.saved
              ? 'text-[#065FD4] dark:text-[#3EA6FF]'
              : 'text-[#606060] dark:text-[#AAAAAA] opacity-100 md:opacity-0 md:group-hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10'
          }`}
        >
          {video.saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
        </button>
      </article>
    );
  }

  return (
    <article className="group flex flex-col">
      <button
        type="button"
        onClick={() => onWatch(video)}
        className="w-full text-left focus-visible:outline-2 focus-visible:outline-[#3EA6FF] rounded-xl"
      >
        <VideoThumbnail
          src={video.thumbnailUrl}
          alt={video.title}
          category={video.category}
          durationFormatted={video.durationFormatted}
          progressPercent={video.completed ? 100 : progressPercent}
        />
      </button>

      <div className="mt-3 flex items-start gap-3">
        <button
          type="button"
          onClick={() => onWatch(video)}
          aria-label={video.channelTitle}
          className={`mt-0.5 h-9 w-9 shrink-0 rounded-full ${avatarBg} flex items-center justify-center text-xs font-bold text-white`}
        >
          {initials}
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onWatch(video)}
            className="w-full text-left focus-visible:outline-2 focus-visible:outline-[#3EA6FF]"
          >
            <h3
              className={`font-semibold text-[#0F0F0F] dark:text-[#F1F1F1] leading-snug line-clamp-2 ${
                compact ? 'text-sm' : 'text-[15px]'
              }`}
            >
              {video.title}
            </h3>
          </button>

          <div className="mt-1 flex items-center gap-1.5 text-[13px] text-[#606060] dark:text-[#AAAAAA]">
            <span className="truncate">{video.channelTitle}</span>
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#606060] dark:text-[#AAAAAA]" />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#606060] dark:text-[#AAAAAA]">
            <span className="tabular-nums">{formatViews(video.viewCount)}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{video.category}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
              <ShieldCheck className="w-3 h-3 shrink-0" />
              <span>AI {video.aiScore}/100</span>
            </span>
            {video.completed && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Completed</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(video);
          }}
          aria-label={video.saved ? 'Remove from Watch Later' : 'Save to Watch Later'}
          title={video.saved ? 'Saved to Watch Later' : 'Save to Watch Later'}
          className={`min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-full transition-colors shrink-0 ${
            video.saved
              ? 'text-[#065FD4] dark:text-[#3EA6FF]'
              : 'text-[#606060] dark:text-[#AAAAAA] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10'
          }`}
        >
          {video.saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
        </button>
      </div>
    </article>
  );
};
