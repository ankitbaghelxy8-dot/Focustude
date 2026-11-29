import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { FocusTubeCategory, SystemStatus, VideoItem } from '../types/focustube';
import { FOCUSTUBE_CATEGORIES } from '../types/focustube';
import { api } from '../lib/api';
import { VideoCard } from './VideoCard';

interface ExploreViewProps {
  initialQuery: string;
  initialCategory: FocusTubeCategory | 'All';
  systemStatus: SystemStatus | null;
  onWatch: (video: VideoItem) => void;
  onToggleSave: (video: VideoItem) => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  initialQuery,
  initialCategory,
  systemStatus,
  onWatch,
  onToggleSave,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<FocusTubeCategory | 'All'>(initialCategory);
  const [duration, setDuration] = useState<'all' | 'short' | 'medium' | 'long'>('all');
  const [sort, setSort] = useState<'score' | 'views' | 'recent'>('score');
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [liveSearching, setLiveSearching] = useState(false);
  const [liveStats, setLiveStats] = useState<{
    fetched: number;
    approved: number;
    held: number;
    rejected: number;
    skippedDuplicates: number;
  } | null>(null);
  const [liveNextToken, setLiveNextToken] = useState<string | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);

  const [showEvaluator, setShowEvaluator] = useState(false);
  const [evalUrl, setEvalUrl] = useState('');
  const [evalTitle, setEvalTitle] = useState('');
  const [evalDesc, setEvalDesc] = useState('');
  const [evalChannel, setEvalChannel] = useState('');
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [evalResult, setEvalResult] = useState<{
    score: number;
    status: 'approved' | 'review' | 'rejected';
    matchedCategory: FocusTubeCategory;
    educationalValue: number;
    practicalUsefulness: number;
    clickbaitRisk: number;
    entertainmentBias: number;
    reasoning: string;
    keyTakeaways: string[];
  } | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const loadCatalog = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await api.getVideos({
          category,
          q: query.trim(),
          duration,
          sort,
          page: targetPage,
          limit: 12,
        });
        setVideos((prev) => (append ? [...prev, ...res.videos] : res.videos));
        setTotal(res.total);
        setPage(res.page);
        setHasMore(res.hasMore);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load videos.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [category, duration, query, sort]
  );

  useEffect(() => {
    void loadCatalog(1, false);
  }, [loadCatalog]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadCatalog(1, false);
  };

  const handleLiveYouTubeFetch = async (pageToken?: string) => {
    const q = query.trim() || (category !== 'All' ? category : 'computer science lecture');
    setLiveSearching(true);
    setLiveNotice(null);
    setError(null);
    try {
      const res = await api.searchYouTubeLive({
        query: q,
        category,
        pageToken,
      });
      setLiveStats(res.stats);
      setLiveNextToken(res.nextPageToken);
      await loadCatalog(1, false);
    } catch (err) {
      setLiveNotice(err instanceof Error ? err.message : 'Unable to query live YouTube API.');
    } finally {
      setLiveSearching(false);
    }
  };

  const handleRunEvaluator = async (e: React.FormEvent) => {
    e.preventDefault();
    setEvalLoading(true);
    setEvalError(null);
    setEvalResult(null);
    try {
      const res = await api.evaluateVideoAI({
        videoUrlOrId: evalUrl.trim() || undefined,
        title: evalTitle.trim() || undefined,
        description: evalDesc.trim() || undefined,
        channelTitle: evalChannel.trim() || undefined,
        categoryHint: category !== 'All' ? category : undefined,
      });
      setEvalResult(res.evaluation);
      if (res.savedToLibrary && res.evaluation.status === 'approved') {
        void loadCatalog(1, false);
      }
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'AI evaluation failed.');
    } finally {
      setEvalLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl md:text-2xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
            Explore
          </h1>
          <p className="text-xs text-[#606060] dark:text-[#AAAAAA]">
            Filter AI-approved videos or run live YouTube + Gemini verification
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowEvaluator((v) => !v)}
          className="min-h-[38px] inline-flex items-center gap-2 rounded-full bg-[#F2F2F2] dark:bg-[#272727] px-4 py-1.5 text-xs font-semibold text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F] transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <FlaskConical className="w-4 h-4 text-[#FF0000]" />
          <span>{showEvaluator ? 'Close AI Filter Lab' : 'AI Filter Inspector'}</span>
        </button>
      </div>

      {showEvaluator && (
        <section className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                Gemini AI Video Filter Inspector
              </h2>
              <p className="text-xs text-[#606060] dark:text-[#AAAAAA]">
                80–100 Approved · 60–79 Hold/Review · Below 60 Rejected
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEvalUrl('');
                  setEvalTitle('Stanford CS229: Linear Regression, Gradient Descent & Optimization');
                  setEvalChannel('Stanford Online');
                  setEvalDesc(
                    'Full university lecture deriving batch gradient descent, normal equations, and probabilistic interpretation of least squares regression.'
                  );
                }}
                className="min-h-[34px] rounded-full bg-white dark:bg-[#272727] border border-black/10 dark:border-white/10 px-3 py-1 text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1]"
              >
                Sample Lecture
              </button>
              <button
                type="button"
                onClick={() => {
                  setEvalUrl('');
                  setEvalTitle('INSANE PRANK ON MY ROOMMATE!! (GONE WRONG)');
                  setEvalChannel('DailyHypeReactions');
                  setEvalDesc('Subscribe for crazy pranks, celebrity drama reactions, and meme compilations!');
                }}
                className="min-h-[34px] rounded-full bg-white dark:bg-[#272727] border border-black/10 dark:border-white/10 px-3 py-1 text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1]"
              >
                Sample Clickbait
              </button>
            </div>
          </div>

          <form onSubmit={handleRunEvaluator} className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={evalUrl}
              onChange={(e) => setEvalUrl(e.target.value)}
              placeholder="YouTube URL or Video ID (optional)"
              className="md:col-span-2 min-h-[40px] rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#121212] px-3.5 text-sm text-[#0F0F0F] dark:text-[#F1F1F1]"
            />
            <input
              type="text"
              value={evalTitle}
              onChange={(e) => setEvalTitle(e.target.value)}
              placeholder="Video title"
              className="min-h-[40px] rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#121212] px-3.5 text-sm text-[#0F0F0F] dark:text-[#F1F1F1]"
            />
            <input
              type="text"
              value={evalChannel}
              onChange={(e) => setEvalChannel(e.target.value)}
              placeholder="Channel name"
              className="min-h-[40px] rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#121212] px-3.5 text-sm text-[#0F0F0F] dark:text-[#F1F1F1]"
            />
            <textarea
              value={evalDesc}
              onChange={(e) => setEvalDesc(e.target.value)}
              rows={2}
              placeholder="Video description metadata..."
              className="md:col-span-2 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#121212] px-3.5 py-2 text-sm text-[#0F0F0F] dark:text-[#F1F1F1]"
            />
            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={evalLoading}
                className="min-h-[38px] inline-flex items-center gap-2 rounded-full bg-[#065FD4] dark:bg-[#3EA6FF] px-5 py-1.5 text-xs font-semibold text-white dark:text-[#0F0F0F] disabled:opacity-60"
              >
                {evalLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Run Gemini Evaluation</span>
              </button>
            </div>
          </form>

          {evalError && (
            <div className="flex items-start gap-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{evalError}</span>
            </div>
          )}

          {evalResult && (
            <div className="rounded-xl bg-white dark:bg-[#242424] p-4 space-y-2.5 border border-black/10 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {evalResult.status === 'approved' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  )}
                  <span className="text-sm font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                    {evalResult.status.toUpperCase()} ({evalResult.score}/100)
                  </span>
                </div>
                <span className="text-xs text-[#606060] dark:text-[#AAAAAA]">
                  {evalResult.matchedCategory}
                </span>
              </div>
              <p className="text-xs text-[#0F0F0F] dark:text-[#E5E5E5]">{evalResult.reasoning}</p>
            </div>
          )}
        </section>
      )}

      {/* Filter Bar */}
      <div className="space-y-3 pb-4 border-b border-black/10 dark:border-white/10">
        <form onSubmit={handleSearchSubmit} className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 flex items-center">
            <Search className="pointer-events-none absolute left-3.5 w-4 h-4 text-[#606060] dark:text-[#AAAAAA]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter results by keyword..."
              aria-label="Filter library"
              className="w-full min-h-[40px] rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#121212] pl-10 pr-4 text-sm text-[#0F0F0F] dark:text-[#F1F1F1] focus:border-[#065FD4] dark:focus:border-[#3EA6FF] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FocusTubeCategory | 'All')}
              aria-label="Category filter"
              className="min-h-[40px] rounded-full border border-black/15 dark:border-white/15 bg-[#F2F2F2] dark:bg-[#272727] px-3.5 text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1]"
            >
              <option value="All">All Categories</option>
              {FOCUSTUBE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={duration}
              onChange={(e) => setDuration(e.target.value as typeof duration)}
              aria-label="Duration filter"
              className="min-h-[40px] rounded-full border border-black/15 dark:border-white/15 bg-[#F2F2F2] dark:bg-[#272727] px-3.5 text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1]"
            >
              <option value="all">Any duration</option>
              <option value="short">Under 15 min</option>
              <option value="medium">15 – 45 min</option>
              <option value="long">Over 45 min</option>
            </select>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              aria-label="Sort filter"
              className="min-h-[40px] rounded-full border border-black/15 dark:border-white/15 bg-[#F2F2F2] dark:bg-[#272727] px-3.5 text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1]"
            >
              <option value="score">AI Score</option>
              <option value="views">View count</option>
              <option value="recent">Upload date</option>
            </select>

            <button
              type="button"
              disabled={liveSearching}
              onClick={() => void handleLiveYouTubeFetch()}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-full bg-[#FF0000] px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              title={
                systemStatus?.mode === 'live'
                  ? 'Fetch live YouTube videos & score with Gemini AI'
                  : 'Requires YOUTUBE_API_KEY and GEMINI_API_KEY'
              }
            >
              {liveSearching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Fetch Live YouTube</span>
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#606060] dark:text-[#AAAAAA]">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {videos.length} of {total} verified videos
            </span>
          </div>
          {liveStats && (
            <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              Fetched {liveStats.fetched} · Approved {liveStats.approved} · Held {liveStats.held} · Rejected {liveStats.rejected}
            </span>
          )}
        </div>

        {liveNotice && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 p-3 text-xs text-amber-900 dark:text-amber-200">
            {liveNotice}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/30 p-6 text-center text-sm text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="space-y-3 animate-pulse">
              <div className="aspect-video rounded-xl bg-neutral-200 dark:bg-[#272727]" />
              <div className="h-4 w-full rounded bg-neutral-200 dark:bg-[#272727]" />
              <div className="h-3 w-2/3 rounded bg-neutral-200 dark:bg-[#272727]" />
            </div>
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-xl bg-[#F2F2F2] dark:bg-[#212121] p-10 text-center space-y-3">
          <p className="font-display text-base font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
            No matching approved videos
          </p>
          <p className="text-sm text-[#606060] dark:text-[#AAAAAA]">
            Reset your filters or search YouTube live when API keys are configured.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('All');
              setDuration('all');
            }}
            className="min-h-[38px] rounded-full bg-[#0F0F0F] text-white dark:bg-[#F1F1F1] dark:text-[#0F0F0F] px-5 py-1.5 text-xs font-semibold"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8">
            {videos.map((video) => (
              <VideoCard
                key={video.id}
                video={video}
                onWatch={onWatch}
                onToggleSave={onToggleSave}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {hasMore && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadCatalog(page + 1, true)}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-full border border-black/15 dark:border-white/20 px-6 py-2 text-sm font-medium text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Show more</span>
              </button>
            )}
            {liveNextToken && (
              <button
                type="button"
                disabled={liveSearching}
                onClick={() => void handleLiveYouTubeFetch(liveNextToken)}
                className="min-h-[40px] rounded-full bg-[#065FD4] dark:bg-[#3EA6FF] px-5 py-2 text-sm font-semibold text-white dark:text-[#0F0F0F]"
              >
                Next YouTube Page
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
