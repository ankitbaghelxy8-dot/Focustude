import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import type { VideoItem } from '../types/focustube';
import { api, formatViews } from '../lib/api';
import { getChannelColor, getChannelInitials, VideoCard } from './VideoCard';

interface WatchViewProps {
  videoId: string;
  onBack: () => void;
  onWatch: (video: VideoItem) => void;
  onToggleSave: (video: VideoItem) => Promise<void>;
  onProgressUpdated: () => void;
}

export const WatchView: React.FC<WatchViewProps> = ({
  videoId,
  onBack,
  onWatch,
  onToggleSave,
  onProgressUpdated,
}) => {
  const [video, setVideo] = useState<VideoItem | null>(null);
  const [related, setRelated] = useState<VideoItem[]>([]);
  const [nextVideo, setNextVideo] = useState<VideoItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showDescription, setShowDescription] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [trackingPaused, setTrackingPaused] = useState(false);
  const [savingAction, setSavingAction] = useState(false);

  const accumulatedUnsentRef = useRef(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSessionSeconds(0);
    accumulatedUnsentRef.current = 0;

    api
      .getVideoDetail(videoId)
      .then((res) => {
        if (!active) return;
        setVideo(res.video);
        setRelated(res.related);
        setNextVideo(res.nextVideo);
        return api.trackProgress({ videoId: res.video.id, addSeconds: 10 }).then(() => {
          onProgressUpdated();
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Could not load video.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [videoId]);

  useEffect(() => {
    if (!video || trackingPaused) return;
    const tick = setInterval(() => {
      setSessionSeconds((s) => s + 1);
      accumulatedUnsentRef.current += 1;
      if (accumulatedUnsentRef.current >= 30) {
        const delta = accumulatedUnsentRef.current;
        accumulatedUnsentRef.current = 0;
        void api
          .trackProgress({ videoId: video.id, addSeconds: delta })
          .then((res) => {
            setVideo((prev) =>
              prev
                ? {
                    ...prev,
                    watchedSeconds: res.watchedSeconds,
                    completed: res.completed,
                  }
                : prev
            );
            onProgressUpdated();
          })
          .catch(() => {});
      }
    }, 1000);

    return () => clearInterval(tick);
  }, [video?.id, trackingPaused]);

  const handleMarkCompleted = async () => {
    if (!video) return;
    setSavingAction(true);
    try {
      const nextState = !video.completed;
      const res = await api.trackProgress({
        videoId: video.id,
        markCompleted: nextState,
      });
      setVideo((prev) =>
        prev ? { ...prev, completed: res.completed, watchedSeconds: res.watchedSeconds } : prev
      );
      onProgressUpdated();
    } finally {
      setSavingAction(false);
    }
  };

  const handleLogFiveMinutes = async () => {
    if (!video) return;
    setSavingAction(true);
    try {
      const res = await api.trackProgress({
        videoId: video.id,
        addSeconds: 300,
      });
      setSessionSeconds((s) => s + 300);
      setVideo((prev) =>
        prev ? { ...prev, watchedSeconds: res.watchedSeconds, completed: res.completed } : prev
      );
      onProgressUpdated();
    } finally {
      setSavingAction(false);
    }
  };

  const handleSaveToggle = async () => {
    if (!video) return;
    await onToggleSave(video);
    setVideo((prev) => (prev ? { ...prev, saved: !prev.saved } : prev));
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
        <div className="lg:col-span-8 space-y-4">
          <div className="aspect-video w-full rounded-xl bg-neutral-200 dark:bg-[#272727]" />
          <div className="h-7 w-2/3 rounded bg-neutral-200 dark:bg-[#272727]" />
        </div>
        <div className="lg:col-span-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-neutral-200 dark:bg-[#272727]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !video) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#606060] dark:text-[#AAAAAA] hover:text-[#0F0F0F] dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 p-8 text-center">
          <p className="text-sm text-red-800 dark:text-red-200">{error || 'Video unavailable.'}</p>
        </div>
      </div>
    );
  }

  const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
    video.id
  )}?rel=0&modestbranding=1&iv_load_policy=3&playsinline=1&enablejsapi=1`;
  const youtubeWatchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`;
  const sessionMins = Math.floor(sessionSeconds / 60);
  const sessionSecs = sessionSeconds % 60;
  const avatarBg = getChannelColor(video.channelTitle);
  const initials = getChannelInitials(video.channelTitle);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Primary Player Column (Classic YouTube Watch Layout) */}
      <div className="lg:col-span-8 space-y-3.5">
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
          <iframe
            src={embedUrl}
            title={video.title}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>

        {/* Video Title */}
        <h1 className="font-display text-lg md:text-xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1] leading-snug text-balance">
          {video.title}
        </h1>

        {/* Channel Row + YouTube Action Pill Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-10 w-10 shrink-0 rounded-full ${avatarBg} flex items-center justify-center text-xs font-bold text-white`}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-sm text-[#0F0F0F] dark:text-[#F1F1F1] truncate">
                  {video.channelTitle}
                </span>
                <CheckCircle2 className="w-3.5 h-3.5 text-[#606060] dark:text-[#AAAAAA] shrink-0" />
              </div>
              <div className="flex items-center gap-2 text-xs text-[#606060] dark:text-[#AAAAAA]">
                <span>{video.category}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Clock className="w-3 h-3" />
                  <span>
                    {sessionMins}:{String(sessionSecs).padStart(2, '0')} studied
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setTrackingPaused((p) => !p)}
                  className="underline hover:text-[#0F0F0F] dark:hover:text-white"
                >
                  {trackingPaused ? 'Resume' : 'Pause'}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savingAction}
              onClick={handleMarkCompleted}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                video.completed
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-[#0F0F0F] text-white dark:bg-[#F1F1F1] dark:text-[#0F0F0F] hover:opacity-90'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{video.completed ? 'Completed' : 'Mark Completed'}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveToggle}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                video.saved
                  ? 'bg-[#065FD4] text-white dark:bg-[#3EA6FF] dark:text-[#0F0F0F]'
                  : 'bg-[#F2F2F2] text-[#0F0F0F] dark:bg-[#272727] dark:text-[#F1F1F1] hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F]'
              }`}
            >
              {video.saved ? (
                <BookmarkCheck className="w-4 h-4" />
              ) : (
                <Bookmark className="w-4 h-4" />
              )}
              <span>{video.saved ? 'Saved' : 'Save'}</span>
            </button>

            <button
              type="button"
              disabled={savingAction}
              onClick={handleLogFiveMinutes}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-full bg-[#F2F2F2] text-[#0F0F0F] dark:bg-[#272727] dark:text-[#F1F1F1] hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F] px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+5m</span>
            </button>

            <a
              href={youtubeWatchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-full bg-[#F2F2F2] text-[#0F0F0F] dark:bg-[#272727] dark:text-[#F1F1F1] hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F] px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <span>Watch on YouTube</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* YouTube Expandable Description Box */}
        <div
          onClick={() => !showDescription && setShowDescription(true)}
          className={`rounded-xl bg-[#F2F2F2] dark:bg-[#272727] p-3.5 text-sm transition-colors ${
            !showDescription
              ? 'cursor-pointer hover:bg-[#E5E5E5] dark:hover:bg-[#333333]'
              : ''
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
            <span className="tabular-nums">{formatViews(video.viewCount)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{video.durationFormatted}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>AI Usefulness Score {video.aiScore}/100 · Approved</span>
            </span>
          </div>

          <p className="mt-2 text-xs text-[#0F0F0F] dark:text-[#F1F1F1] font-medium">
            {video.aiReasoning}
          </p>

          <p
            className={`mt-2 text-sm text-[#0F0F0F] dark:text-[#F1F1F1] whitespace-pre-line leading-relaxed ${
              showDescription ? '' : 'line-clamp-2'
            }`}
          >
            {video.description || 'No additional description metadata provided.'}
          </p>

          {showDescription && video.educationalHighlights.length > 0 && (
            <div className="mt-3 pt-3 border-t border-black/10 dark:border-white/10">
              <div className="text-xs font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
                Key Learning Takeaways
              </div>
              <ul className="mt-1.5 space-y-1 text-xs text-[#606060] dark:text-[#CCCCCC]">
                {video.educationalHighlights.map((item, idx) => (
                  <li key={idx}>
                    {idx + 1}. {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowDescription((s) => !s);
            }}
            className="mt-2 text-xs font-semibold text-[#0F0F0F] dark:text-[#F1F1F1] hover:underline"
          >
            {showDescription ? 'Show less' : '...more'}
          </button>
        </div>
      </div>

      {/* Right Sidebar: AI Quality Breakdown + Up Next Related Educational Videos */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-sm font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                AI Verification
              </span>
            </div>
            <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {video.aiScore}/100
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-white dark:bg-[#242424] px-2.5 py-2">
              <span className="text-[#606060] dark:text-[#AAAAAA]">Educational</span>
              <div className="font-mono tabular-nums font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                {video.educationalValue}/100
              </div>
            </div>
            <div className="rounded-lg bg-white dark:bg-[#242424] px-2.5 py-2">
              <span className="text-[#606060] dark:text-[#AAAAAA]">Practical</span>
              <div className="font-mono tabular-nums font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                {video.practicalUsefulness}/100
              </div>
            </div>
            <div className="rounded-lg bg-white dark:bg-[#242424] px-2.5 py-2">
              <span className="text-[#606060] dark:text-[#AAAAAA]">Clickbait Risk</span>
              <div className="font-mono tabular-nums font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                {video.clickbaitRisk}/100
              </div>
            </div>
            <div className="rounded-lg bg-white dark:bg-[#242424] px-2.5 py-2">
              <span className="text-[#606060] dark:text-[#AAAAAA]">Entertainment Bias</span>
              <div className="font-mono tabular-nums font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                {video.entertainmentBias}/100
              </div>
            </div>
          </div>

          {nextVideo && (
            <button
              type="button"
              onClick={() => onWatch(nextVideo)}
              className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F0F0F] text-white dark:bg-[#F1F1F1] dark:text-[#0F0F0F] px-3 py-2 text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <span>Next Learning Video</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
              Related educational videos
            </h2>
            <button
              type="button"
              onClick={onBack}
              className="text-xs font-medium text-[#065FD4] dark:text-[#3EA6FF] hover:underline"
            >
              Back to feed
            </button>
          </div>

          <div className="space-y-3">
            {related.map((item) => (
              <VideoCard
                key={item.id}
                video={item}
                onWatch={onWatch}
                onToggleSave={onToggleSave}
                layout="horizontal"
              />
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
