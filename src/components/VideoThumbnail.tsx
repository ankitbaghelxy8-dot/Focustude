import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { FocusTubeCategory } from '../types/focustube';

const CATEGORY_COVER_MAP: Record<FocusTubeCategory, string> = {
  'Technology & AI': '/src/assets/images/cover_neural_networks_1795962263489.jpg',
  'Programming & Coding': '/src/assets/images/cover_computer_science_1795962264633.jpg',
  'Computer Science': '/src/assets/images/cover_computer_science_1795962264633.jpg',
  'Science & Mathematics': '/src/assets/images/cover_physics_math_1795962264985.jpg',
  'Education & Career': '/src/assets/images/cover_productivity_focus_1795962266625.jpg',
  'Business & Finance': '/src/assets/images/cover_economics_history_1795962266487.jpg',
  'Personal Development': '/src/assets/images/cover_productivity_focus_1795962266625.jpg',
  'English Learning': '/src/assets/images/cover_economics_history_1795962266487.jpg',
  'History & Geography': '/src/assets/images/cover_economics_history_1795962266487.jpg',
  'Practical Skills': '/src/assets/images/cover_physics_math_1795962264985.jpg',
  'Government Exam Preparation': '/src/assets/images/cover_economics_history_1795962266487.jpg',
  Productivity: '/src/assets/images/cover_productivity_focus_1795962266625.jpg',
};

interface VideoThumbnailProps {
  src: string;
  alt: string;
  category: FocusTubeCategory;
  durationFormatted: string;
  progressPercent?: number;
  className?: string;
  compactBadge?: boolean;
}

export const VideoThumbnail: React.FC<VideoThumbnailProps> = ({
  src,
  alt,
  category,
  durationFormatted,
  progressPercent = 0,
  className = '',
  compactBadge = false,
}) => {
  const [ytLoaded, setYtLoaded] = useState(false);
  const [ytFailed, setYtFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);

  const fallbackCover = CATEGORY_COVER_MAP[category] || CATEGORY_COVER_MAP['Technology & AI'];

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-xl bg-neutral-900 ${className}`}
    >
      {!coverFailed ? (
        <img
          src={fallbackCover}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setCoverFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-neutral-900 p-4 text-center">
          <BookOpen className="h-7 w-7 text-neutral-400 mb-2" />
          <span className="text-xs font-medium text-neutral-300 line-clamp-2 max-w-[24ch]">
            {alt}
          </span>
        </div>
      )}

      {!ytFailed && src && (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={() => setYtLoaded(true)}
          onError={() => setYtFailed(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-all duration-300 group-hover:scale-[1.02] ${
            ytLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      <span
        className={`font-mono tabular-nums absolute bottom-1.5 right-1.5 rounded bg-black/85 px-1.5 py-0.5 font-medium text-white tracking-tight ${
          compactBadge ? 'text-[10px]' : 'text-xs'
        }`}
      >
        {durationFormatted}
      </span>

      {progressPercent > 0 && (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/30">
          <div
            className="h-full bg-[#FF0000] transition-all"
            style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
          />
        </div>
      )}
    </div>
  );
};
