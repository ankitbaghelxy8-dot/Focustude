import React, { useState } from 'react';
import { Download, MonitorDown, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  alwaysShowFallback?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  alwaysShowFallback = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 text-white font-medium transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-sky-500 whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'w-full px-4 py-2.5 text-sm min-h-[44px]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS || alwaysShowFallback) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 font-medium transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-500 whitespace-nowrap shrink-0 ${
            compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'w-full px-4 py-2.5 text-sm min-h-[44px]'
          }`}
        >
          <MonitorDown className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400" />
          <span>{isIOS ? 'Install on iOS' : 'Install FocusTube'}</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
          >
            <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3
                    id="pwa-install-title"
                    className="font-display text-lg font-semibold text-slate-900 dark:text-white"
                  >
                    Install FocusTube App
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Launch FocusTube distraction-free from your home screen or desktop dock.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install guide"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                {isIOS ? (
                  <>
                    <div className="flex items-start gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                      <Share className="w-4 h-4 mt-0.5 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span>
                        1. Tap the <strong>Share</strong> button in Safari’s toolbar.
                      </span>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                      2. Scroll down and select <strong>Add to Home Screen</strong>.
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                      <strong>Desktop (Chrome / Edge):</strong> Click the install icon in the right side of the address bar, or open browser menu → <em>Install FocusTube</em>.
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                      <strong>Android (Chrome):</strong> Open browser menu (⋮) → tap <em>Add to Home screen</em> or <em>Install app</em>.
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-lg bg-slate-900 dark:bg-sky-600 py-2.5 text-sm font-medium text-white hover:bg-slate-800 dark:hover:bg-sky-700 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-950/95 px-3.5 py-2 text-xs font-medium text-amber-100 shadow-lg backdrop-blur-md"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Offline Mode — Showing cached FocusTube pages and library</span>
    </div>
  );
};
