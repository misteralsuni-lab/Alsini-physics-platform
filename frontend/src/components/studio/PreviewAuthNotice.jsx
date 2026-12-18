import React from 'react';
import { Link } from 'react-router-dom';
import { Lock, LogIn } from 'lucide-react';

/**
 * Calm, accessible sign-in prompt shown on protected interactive surfaces
 * (AI Tutor, Graded Quiz, Hybrid Search) when browsing in Open Preview Mode.
 */
export default function PreviewAuthNotice({
  title = 'Sign in to unlock this feature',
  description = 'Open Preview Mode includes lessons, worksheets, and the Spec 1.5 Ramp Lab. Sign in to use AI tutoring, graded quizzes, and saved progress.',
  compact = false,
}) {
  if (compact) {
    return (
      <div
        role="status"
        className="p-3 border-t border-white/[0.08] bg-[#080808] shrink-0 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2 min-w-0 text-[12px] text-[#9CA3AF]">
          <Lock className="w-3.5 h-3.5 text-[#00D4AA] shrink-0" aria-hidden="true" />
          <span className="truncate">{title}</span>
        </div>
        <Link
          to="/auth"
          className="h-7 px-2.5 rounded-md bg-[#00D4AA] hover:bg-[#00B894] text-[#050505] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]"
        >
          <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign in</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="h-full flex items-center justify-center p-6">
      <div
        role="status"
        className="max-w-md w-full bg-[#0D0D0D] border border-white/[0.08] rounded-lg p-6 text-center space-y-4"
      >
        <div className="w-10 h-10 mx-auto rounded-lg bg-[#00D4AA]/10 border border-[#00D4AA]/25 flex items-center justify-center text-[#00D4AA]">
          <Lock className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h3 className="font-studio-display text-base font-semibold text-[#F5F5F5]">
            {title}
          </h3>
          <p className="text-[13.5px] text-[#9CA3AF] leading-relaxed">
            {description}
          </p>
        </div>
        <div className="pt-1">
          <Link
            to="/auth"
            className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-md bg-[#00D4AA] hover:bg-[#00B894] text-[#050505] text-xs font-semibold tracking-wide transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D4AA]/60"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign in to EDUVLE</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
