import React, { useState } from 'react';
import { Check, Compass, Target } from 'lucide-react';
import type { FocusTubeCategory } from '../types/focustube';
import { FOCUSTUBE_CATEGORIES } from '../types/focustube';

interface OnboardingModalProps {
  initialCategories: FocusTubeCategory[];
  initialGoal: number;
  onComplete: (categories: FocusTubeCategory[], dailyGoalMinutes: number) => Promise<void>;
  onSkip: () => void;
}

const GOAL_OPTIONS = [
  { minutes: 30, label: '30 min / day', subtitle: 'Steady daily focus' },
  { minutes: 60, label: '60 min / day', subtitle: 'Deep skill builder' },
  { minutes: 120, label: '120 min / day', subtitle: 'Intensive study track' },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  initialCategories,
  initialGoal,
  onComplete,
  onSkip,
}) => {
  const [selected, setSelected] = useState<FocusTubeCategory[]>(
    initialCategories.length > 0 ? initialCategories : ['Technology & AI', 'Programming & Coding']
  );
  const [goal, setGoal] = useState<number>(initialGoal || 30);
  const [saving, setSaving] = useState(false);

  const toggleCategory = (cat: FocusTubeCategory) => {
    setSelected((prev) =>
      prev.includes(cat) ? (prev.length > 1 ? prev.filter((c) => c !== cat) : prev) : [...prev, cat]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onComplete(selected, goal);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-heading"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#212121] p-6 md:p-8 shadow-2xl my-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <svg viewBox="0 0 28 20" className="h-4 w-6 shrink-0" aria-hidden="true">
                <rect width="28" height="20" rx="5" fill="#FF0000" />
                <path d="M11 5.5L19 10L11 14.5V5.5Z" fill="#FFFFFF" />
              </svg>
              <span className="text-xs font-semibold text-[#606060] dark:text-[#AAAAAA]">
                Welcome to FocusTube
              </span>
            </div>
            <h2
              id="onboarding-heading"
              className="mt-1.5 font-display text-2xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1] text-balance"
            >
              Choose your learning topics
            </h2>
            <p className="mt-1 text-sm text-[#606060] dark:text-[#AAAAAA]">
              Personalize your educational feed and daily study goal.
            </p>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="min-h-[38px] rounded-full px-3 text-xs font-medium text-[#606060] hover:bg-black/5 dark:text-[#AAAAAA] dark:hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            Skip
          </button>
        </div>

        <div className="mt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
            <Compass className="w-4 h-4 text-[#FF0000]" />
            <span>Preferred Categories ({selected.length} selected)</span>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {FOCUSTUBE_CATEGORIES.map((category) => {
              const active = selected.includes(category);
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => toggleCategory(category)}
                  className={`min-h-[42px] flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-sm font-medium transition-colors ${
                    active
                      ? 'border-[#0F0F0F] bg-[#0F0F0F] text-white dark:border-[#F1F1F1] dark:bg-[#F1F1F1] dark:text-[#0F0F0F]'
                      : 'border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <span className="truncate">{category}</span>
                  {active && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
            <Target className="w-4 h-4 text-[#FF0000]" />
            <span>Daily Learning Goal</span>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {GOAL_OPTIONS.map((opt) => {
              const active = goal === opt.minutes;
              return (
                <button
                  key={opt.minutes}
                  type="button"
                  onClick={() => setGoal(opt.minutes)}
                  className={`min-h-[54px] rounded-xl border px-4 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-[#065FD4] bg-[#065FD4]/10 dark:border-[#3EA6FF] dark:bg-[#3EA6FF]/15'
                      : 'border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <div className="font-mono tabular-nums text-sm font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
                    {opt.label}
                  </div>
                  <div className="text-xs text-[#606060] dark:text-[#AAAAAA]">{opt.subtitle}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-7 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="min-h-[42px] rounded-full bg-[#065FD4] dark:bg-[#3EA6FF] px-6 py-2 text-sm font-semibold text-white dark:text-[#0F0F0F] hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            {saving ? 'Saving...' : 'Start Learning'}
          </button>
        </div>
      </div>
    </div>
  );
};
