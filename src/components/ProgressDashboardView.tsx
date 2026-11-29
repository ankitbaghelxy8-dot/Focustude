import React from 'react';
import { Award, BookmarkCheck, CheckCircle2, Clock, Flame, PlayCircle, Target } from 'lucide-react';
import type { LearningDashboardData } from '../types/focustube';
import { formatMinutesHuman } from '../lib/api';

interface ProgressDashboardViewProps {
  dashboard: LearningDashboardData | null;
  loading: boolean;
  onUpdateGoal: (minutes: number) => Promise<void>;
  onOpenVideoById: (videoId: string) => void;
  onNavigateExplore: () => void;
}

const PRESET_GOALS = [30, 60, 120];

export const ProgressDashboardView: React.FC<ProgressDashboardViewProps> = ({
  dashboard,
  loading,
  onUpdateGoal,
  onOpenVideoById,
  onNavigateExplore,
}) => {
  if (loading && !dashboard) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-7 w-56 rounded bg-neutral-200 dark:bg-[#272727]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-xl bg-neutral-200 dark:bg-[#272727]" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-neutral-200 dark:bg-[#272727]" />
      </div>
    );
  }

  if (!dashboard) return null;

  const goalProgressPct = Math.min(
    100,
    Math.round((dashboard.todayMinutes / Math.max(1, dashboard.dailyGoalMinutes)) * 100)
  );
  const ringCircumference = 2 * Math.PI * 44;
  const ringOffset = ringCircumference * (1 - goalProgressPct / 100);

  const maxChartMinutes = Math.max(
    dashboard.dailyGoalMinutes,
    ...dashboard.weeklyStats.map((d) => d.minutesLearned),
    30
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl md:text-2xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
          Learning analytics
        </h1>
        <p className="mt-0.5 text-xs text-[#606060] dark:text-[#AAAAAA]">
          Your daily study goal, weekly minutes, streak, and watch history
        </p>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-4">
          <div className="flex items-center justify-between text-xs text-[#606060] dark:text-[#AAAAAA]">
            <span>Total learning time</span>
            <Clock className="w-4 h-4 text-[#FF0000]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
            {formatMinutesHuman(dashboard.totalLearningMinutes)}
          </div>
        </div>

        <div className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-4">
          <div className="flex items-center justify-between text-xs text-[#606060] dark:text-[#AAAAAA]">
            <span>Videos watched</span>
            <PlayCircle className="w-4 h-4 text-[#065FD4] dark:text-[#3EA6FF]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
            {dashboard.totalVideosWatched}
          </div>
        </div>

        <div className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-4">
          <div className="flex items-center justify-between text-xs text-[#606060] dark:text-[#AAAAAA]">
            <span>Completed videos</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
            {dashboard.completedVideosCount}
          </div>
        </div>

        <div className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-4">
          <div className="flex items-center justify-between text-xs text-[#606060] dark:text-[#AAAAAA]">
            <span>Saved videos</span>
            <BookmarkCheck className="w-4 h-4 text-[#065FD4] dark:text-[#3EA6FF]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
            {dashboard.savedVideosCount}
          </div>
        </div>
      </div>

      {/* Daily Goal + Weekly Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-5 flex flex-col justify-between space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#FF0000]" />
              <h2 className="font-display text-base font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                Daily learning goal
              </h2>
            </div>
            <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <Flame className="w-4 h-4" />
              <span className="font-mono tabular-nums">
                {dashboard.learningStreakDays} day streak
              </span>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="relative h-28 w-28 shrink-0 flex items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-black/10 dark:text-white/10"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className={
                    goalProgressPct >= 100
                      ? 'text-emerald-500 transition-all duration-500'
                      : 'text-[#FF0000] transition-all duration-500'
                  }
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="font-mono tabular-nums text-lg font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                  {goalProgressPct}%
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="font-mono tabular-nums text-xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                {dashboard.todayMinutes} / {dashboard.dailyGoalMinutes} min
              </div>
              <p className="text-xs text-[#606060] dark:text-[#AAAAAA]">
                {dashboard.todayMinutes >= dashboard.dailyGoalMinutes
                  ? 'Goal achieved for today.'
                  : `${dashboard.dailyGoalMinutes - dashboard.todayMinutes} minutes left today.`}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-black/10 dark:border-white/10">
            <div className="text-xs font-medium text-[#606060] dark:text-[#AAAAAA] mb-2">
              Daily goal target
            </div>
            <div className="grid grid-cols-3 gap-2">
              {PRESET_GOALS.map((mins) => {
                const active = dashboard.dailyGoalMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => void onUpdateGoal(mins)}
                    className={`min-h-[38px] rounded-full font-mono tabular-nums text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#0F0F0F] text-white dark:bg-[#F1F1F1] dark:text-[#0F0F0F]'
                        : 'bg-[#E5E5E5] text-[#0F0F0F] dark:bg-[#272727] dark:text-[#F1F1F1] hover:opacity-90'
                    }`}
                  >
                    {mins} min
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                Weekly statistics
              </h2>
              <p className="text-xs text-[#606060] dark:text-[#AAAAAA]">
                Daily minutes studied vs {dashboard.dailyGoalMinutes}m goal
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#606060] dark:text-[#AAAAAA]">
              <Award className="w-4 h-4 text-[#065FD4] dark:text-[#3EA6FF]" />
              <span className="font-mono tabular-nums">
                {dashboard.weeklyStats.reduce((s, d) => s + d.minutesLearned, 0)}m this week
              </span>
            </span>
          </div>

          <div className="relative h-48 pt-4">
            <div
              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#065FD4]/60 dark:border-[#3EA6FF]/60 flex justify-end"
              style={{
                bottom: `${Math.min(
                  92,
                  Math.max(12, (dashboard.dailyGoalMinutes / maxChartMinutes) * 85)
                )}%`,
              }}
            >
              <span className="font-mono tabular-nums -mt-4 text-[10px] font-medium text-[#065FD4] dark:text-[#3EA6FF] bg-[#F9F9F9] dark:bg-[#181818] px-1">
                Goal {dashboard.dailyGoalMinutes}m
              </span>
            </div>

            <div className="grid h-full grid-cols-7 gap-2 items-end">
              {dashboard.weeklyStats.map((day) => {
                const heightPct = Math.max(
                  6,
                  Math.round((day.minutesLearned / maxChartMinutes) * 88)
                );
                const metGoal = day.minutesLearned >= dashboard.dailyGoalMinutes;
                return (
                  <div
                    key={day.date}
                    className="flex h-full flex-col items-center justify-end gap-1.5"
                  >
                    <span className="font-mono tabular-nums text-[11px] text-[#606060] dark:text-[#AAAAAA]">
                      {day.minutesLearned}m
                    </span>
                    <div className="w-full max-w-[34px] flex-1 flex items-end justify-center">
                      <div
                        className={`w-full rounded-t-md transition-all duration-300 ${
                          metGoal
                            ? 'bg-emerald-500'
                            : 'bg-[#065FD4] dark:bg-[#3EA6FF]'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-xs font-medium text-[#606060] dark:text-[#AAAAAA]">
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Watch History */}
      <section className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
            History
          </h2>
          <span className="text-xs text-[#606060] dark:text-[#AAAAAA] tabular-nums">
            {dashboard.recentHistory.length} videos
          </span>
        </div>

        {dashboard.recentHistory.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-[#606060] dark:text-[#AAAAAA]">
              Watch any educational video to start logging your study history.
            </p>
            <button
              type="button"
              onClick={onNavigateExplore}
              className="min-h-[40px] rounded-full bg-[#065FD4] dark:bg-[#3EA6FF] px-5 py-2 text-xs font-semibold text-white dark:text-[#0F0F0F]"
            >
              Explore videos
            </button>
          </div>
        ) : (
          <div className="divide-y divide-black/10 dark:divide-white/10">
            {dashboard.recentHistory.map((item) => {
              const pct =
                item.durationSeconds > 0
                  ? Math.min(100, Math.round((item.watchedSeconds / item.durationSeconds) * 100))
                  : 0;
              return (
                <button
                  key={item.videoId}
                  type="button"
                  onClick={() => onOpenVideoById(item.videoId)}
                  className="flex w-full items-center justify-between gap-4 py-3 text-left hover:bg-black/5 dark:hover:bg-white/5 px-2 -mx-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-[#606060] dark:text-[#AAAAAA] truncate">
                      {item.channelTitle} · {item.category}
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-[#0F0F0F] dark:text-[#F1F1F1] truncate">
                      {item.title}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="font-mono tabular-nums text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1]">
                        {item.completed ? 'Completed' : `${pct}%`}
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-[#606060] dark:text-[#AAAAAA]">
                        {item.durationFormatted}
                      </div>
                    </div>
                    {item.completed && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
