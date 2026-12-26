import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { EduvleBrandMark } from './Navbar';

export default function Footer() {
  const location = useLocation();
  const sectionHref = (hash) => (location.pathname === '/' ? hash : `/${hash}`);

  return (
    <footer className="w-full bg-[#050505] pt-16 pb-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-[#1F1F1F]">
          {/* Brand Column */}
          <div className="md:col-span-6 space-y-4">
            <Link
              to="/"
              className="inline-flex items-center gap-2.5 text-[#F5F5F5] hover:text-[#00D4AA] transition-colors"
            >
              <EduvleBrandMark className="w-6 h-6" />
              <span className="font-display font-bold text-xl tracking-[0.08em] uppercase">
                EDUVLE
              </span>
            </Link>

            <p className="text-sm text-[#9CA3AF] max-w-[46ch] leading-relaxed text-pretty">
              A precision-engineered virtual learning studio for Edexcel IGCSE Physics. Built around live interactive simulations, structured modelling, and calm mastery.
            </p>

            {/* Operational status using icon + text (WCAG 1.4.1 non-color-only) */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#0D0D0D] border border-[#1F1F1F]">
              <CheckCircle2
                className="w-3.5 h-3.5 text-[#22C55E] shrink-0"
                aria-hidden="true"
              />
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#D1D5DB]">
                Studio Operational · Chapter 1 Live
              </span>
            </div>
          </div>

          {/* Navigation Column */}
          <div className="md:col-span-3 space-y-4">
            <h2 className="font-mono text-xs uppercase tracking-[0.1em] text-[#9CA3AF]">
              Studio Sections
            </h2>
            <ul className="space-y-2.5 text-sm text-[#D1D5DB] list-none p-0 m-0">
              <li>
                <a
                  href={sectionHref('#chapter-1')}
                  className="inline-flex items-center min-h-[32px] hover:text-[#00D4AA] transition-colors"
                >
                  Chapter 1 Experience
                </a>
              </li>
              <li>
                <a
                  href="/guides/chapter-1-movement-and-position/"
                  className="inline-flex items-center min-h-[32px] hover:text-[#00D4AA] transition-colors"
                >
                  Chapter 1 Study Guide (Static)
                </a>
              </li>
              <li>
                <a
                  href={sectionHref('#philosophy')}
                  className="inline-flex items-center min-h-[32px] hover:text-[#00D4AA] transition-colors"
                >
                  Design Philosophy
                </a>
              </li>
              <li>
                <a
                  href={sectionHref('#protocol')}
                  className="inline-flex items-center min-h-[32px] hover:text-[#00D4AA] transition-colors"
                >
                  4-Stage Learning Protocol
                </a>
              </li>
              <li>
                <Link
                  to="/auth"
                  className="inline-flex items-center min-h-[32px] hover:text-[#00D4AA] transition-colors"
                >
                  Student Sign In (IGCSE Studio)
                </Link>
              </li>
            </ul>
          </div>

          {/* Community & Privacy Column */}
          <div className="md:col-span-3 space-y-4">
            <h2 className="font-mono text-xs uppercase tracking-[0.1em] text-[#9CA3AF]">
              Trust &amp; Community
            </h2>
            <ul role="list" className="space-y-2.5 text-sm text-[#D1D5DB] list-none p-0 m-0">
              <li>
                <Link
                  to="/privacy"
                  aria-current={location.pathname === '/privacy' ? 'page' : undefined}
                  className={`inline-flex items-center min-h-[32px] transition-colors ${
                    location.pathname === '/privacy'
                      ? 'text-[#00D4AA] font-medium'
                      : 'hover:text-[#00D4AA]'
                  }`}
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <a
                  href="https://t.me/+K6arhuYMZss2YzE0"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[32px] hover:text-[#00D4AA] transition-colors"
                >
                  <span>EDUVLE Telegram</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#9CA3AF]" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={sectionHref('#start')}
                  className="inline-flex items-center min-h-[32px] hover:text-[#FF6B35] transition-colors"
                >
                  A-Level Physics (Coming Soon)
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <p className="text-xs text-[#9CA3AF]">
            © {new Date().getFullYear()} EDUVLE. Edexcel IGCSE Physics Learning Studio.
          </p>
          <p className="font-mono text-[11px] text-[#6B7280]">
            4XPH1 · Unit 1 Movement &amp; Position
          </p>
        </div>
      </div>
    </footer>
  );
}
