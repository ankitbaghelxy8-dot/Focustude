import React, { useEffect, useState } from 'react';
import {
  Check,
  Loader2,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  Server,
  Sun,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type {
  DiscoveryRun,
  FocusTubeCategory,
  SystemStatus,
  UserProfile,
} from '../types/focustube';
import { FOCUSTUBE_CATEGORIES } from '../types/focustube';
import { api } from '../lib/api';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileViewProps {
  user: UserProfile;
  systemStatus: SystemStatus | null;
  onUpdatePreferences: (prefs: Partial<UserProfile>) => Promise<void>;
  onAuthSuccess: (token: string, user: UserProfile) => void;
  onLogout: () => void;
  onStatusRefresh: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  systemStatus,
  onUpdatePreferences,
  onAuthSuccess,
  onLogout,
  onStatusRefresh,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [savingCats, setSavingCats] = useState(false);
  const [runs, setRuns] = useState<DiscoveryRun[]>([]);
  const [triggeringDiscovery, setTriggeringDiscovery] = useState(false);
  const [discoveryMsg, setDiscoveryMsg] = useState<string | null>(null);

  useEffect(() => {
    void api
      .getDiscoveryRuns()
      .then((res) => setRuns(res.runs))
      .catch(() => {});
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res =
        authMode === 'login'
          ? await api.login(email, password)
          : await api.register(name, email, password);
      onAuthSuccess(res.token, res.user);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const toggleCategory = async (cat: FocusTubeCategory) => {
    const exists = user.selectedCategories.includes(cat);
    const next = exists
      ? user.selectedCategories.length > 1
        ? user.selectedCategories.filter((c) => c !== cat)
        : user.selectedCategories
      : [...user.selectedCategories, cat];
    setSavingCats(true);
    try {
      await onUpdatePreferences({ selectedCategories: next });
    } finally {
      setSavingCats(false);
    }
  };

  const handleTriggerDiscovery = async () => {
    setTriggeringDiscovery(true);
    setDiscoveryMsg(null);
    try {
      const res = await api.triggerDiscovery();
      setRuns(res.runs);
      onStatusRefresh();
      const resultObj = res.result as { status?: string; message?: string; category?: string };
      setDiscoveryMsg(
        resultObj?.message ||
          `Discovery cycle completed for ${resultObj?.category || 'curriculum'}.`
      );
    } catch (err) {
      setDiscoveryMsg(err instanceof Error ? err.message : 'Failed to run discovery.');
    } finally {
      setTriggeringDiscovery(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl md:text-2xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
          Account & settings
        </h1>
        <p className="mt-0.5 text-xs text-[#606060] dark:text-[#AAAAAA]">
          Manage sign-in, preferred subjects, appearance, PWA installation, and AI discovery
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-5 h-5 text-[#FF0000]" />
                <div>
                  <h2 className="font-display text-base font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                    {user.name}
                  </h2>
                  <p className="text-xs text-[#606060] dark:text-[#AAAAAA]">
                    {user.isGuest ? 'Guest Learner Profile' : user.email}
                  </p>
                </div>
              </div>
              {!user.isGuest && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full border border-black/15 dark:border-white/15 px-3 py-1.5 text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              )}
            </div>

            {user.isGuest && (
              <div className="pt-3 border-t border-black/10 dark:border-white/10 space-y-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`min-h-[36px] flex-1 rounded-full text-xs font-semibold transition-colors ${
                      authMode === 'login'
                        ? 'bg-[#0F0F0F] text-white dark:bg-[#F1F1F1] dark:text-[#0F0F0F]'
                        : 'bg-[#E5E5E5] text-[#0F0F0F] dark:bg-[#272727] dark:text-[#F1F1F1]'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('register')}
                    className={`min-h-[36px] flex-1 rounded-full text-xs font-semibold transition-colors ${
                      authMode === 'register'
                        ? 'bg-[#0F0F0F] text-white dark:bg-[#F1F1F1] dark:text-[#0F0F0F]'
                        : 'bg-[#E5E5E5] text-[#0F0F0F] dark:bg-[#272727] dark:text-[#F1F1F1]'
                    }`}
                  >
                    Create account
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} className="space-y-2.5">
                  {authMode === 'register' && (
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full name"
                      className="w-full min-h-[40px] rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#121212] px-3.5 text-sm text-[#0F0F0F] dark:text-[#F1F1F1]"
                    />
                  )}
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full min-h-[40px] rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#121212] px-3.5 text-sm text-[#0F0F0F] dark:text-[#F1F1F1]"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password (min 6 chars)"
                    className="w-full min-h-[40px] rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#121212] px-3.5 text-sm text-[#0F0F0F] dark:text-[#F1F1F1]"
                  />
                  {authError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{authError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-full bg-[#065FD4] dark:bg-[#3EA6FF] py-2 text-sm font-semibold text-white dark:text-[#0F0F0F] disabled:opacity-60"
                  >
                    {authLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : authMode === 'login' ? (
                      <LogIn className="w-4 h-4" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    <span>{authMode === 'login' ? 'Sign in' : 'Create account'}</span>
                  </button>
                </form>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
              Appearance & app install
            </h2>

            <div className="flex items-center justify-between">
              <span className="text-sm text-[#0F0F0F] dark:text-[#F1F1F1]">Theme</span>
              <div className="inline-flex rounded-full bg-[#E5E5E5] dark:bg-[#272727] p-1">
                <button
                  type="button"
                  onClick={() => void onUpdatePreferences({ theme: 'light' })}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    user.theme === 'light'
                      ? 'bg-white text-[#0F0F0F] shadow-xs'
                      : 'text-[#606060] dark:text-[#AAAAAA]'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onUpdatePreferences({ theme: 'dark' })}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    user.theme === 'dark'
                      ? 'bg-[#0F0F0F] text-white shadow-xs'
                      : 'text-[#606060] dark:text-[#AAAAAA]'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-black/10 dark:border-white/10 space-y-2.5">
              <p className="text-xs text-[#606060] dark:text-[#AAAAAA]">
                Install FocusTube as a standalone app on Android, iOS, or Desktop.
              </p>
              <PWAInstallButton alwaysShowFallback />
            </div>
          </section>
        </div>

        <div className="lg:col-span-7 space-y-5">
          <section className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                  Preferred topics
                </h2>
                <p className="text-xs text-[#606060] dark:text-[#AAAAAA]">
                  Prioritized on your Home feed and sidebar
                </p>
              </div>
              {savingCats && <Loader2 className="w-4 h-4 animate-spin text-[#065FD4]" />}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {FOCUSTUBE_CATEGORIES.map((cat) => {
                const active = user.selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => void toggleCategory(cat)}
                    className={`min-h-[40px] flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#0F0F0F] bg-[#0F0F0F] text-white dark:border-[#F1F1F1] dark:bg-[#F1F1F1] dark:text-[#0F0F0F]'
                        : 'border-black/10 dark:border-white/10 bg-white dark:bg-[#242424] text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate">{cat}</span>
                    {active && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-black/10 dark:border-white/10 bg-[#F9F9F9] dark:bg-[#181818] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#FF0000]" />
                <h2 className="font-display text-base font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                  Automatic discovery & API status
                </h2>
              </div>
              <button
                type="button"
                disabled={triggeringDiscovery}
                onClick={() => void handleTriggerDiscovery()}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-[#E5E5E5] dark:bg-[#272727] px-3.5 py-1.5 text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1] hover:opacity-90"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${triggeringDiscovery ? 'animate-spin' : ''}`} />
                <span>Run discovery</span>
              </button>
            </div>

            {systemStatus && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg bg-white dark:bg-[#242424] p-3">
                  <div className="text-[#606060] dark:text-[#AAAAAA]">YouTube API</div>
                  <div className="mt-1 font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
                    {systemStatus.youtubeConfigured ? 'Connected' : 'Demo Mode'}
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#242424] p-3">
                  <div className="text-[#606060] dark:text-[#AAAAAA]">Gemini AI</div>
                  <div className="mt-1 font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
                    {systemStatus.geminiConfigured ? 'Connected' : 'Demo Mode'}
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#242424] p-3">
                  <div className="text-[#606060] dark:text-[#AAAAAA]">Approved</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {systemStatus.approvedVideoCount}
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#242424] p-3">
                  <div className="text-[#606060] dark:text-[#AAAAAA]">Held / Rejected</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
                    {systemStatus.heldVideoCount} / {systemStatus.rejectedVideoCount}
                  </div>
                </div>
              </div>
            )}

            {discoveryMsg && (
              <div className="rounded-lg bg-white dark:bg-[#242424] p-3 text-xs text-[#0F0F0F] dark:text-[#F1F1F1]">
                {discoveryMsg}
              </div>
            )}

            {runs.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-black/10 dark:border-white/10 text-[#606060] dark:text-[#AAAAAA]">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Category</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium text-right">Fetched</th>
                      <th className="py-2 font-medium text-right">Approved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/10 dark:divide-white/10">
                    {runs.slice(0, 5).map((run) => (
                      <tr key={run.id} className="text-[#0F0F0F] dark:text-[#F1F1F1]">
                        <td className="py-2 pr-3 truncate max-w-[180px]">{run.category}</td>
                        <td className="py-2 pr-3">{run.status}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {run.videosFetched}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {run.videosApproved}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
