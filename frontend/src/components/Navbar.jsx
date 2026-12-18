import React, { useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, LogOut, ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import {
  supportsNativePopover,
  usePopoverFallback,
} from '../lib/usePopoverFallback';
import Button from './Button';

const NAV_LINKS = [
  { label: 'Chapter 1', href: '#chapter-1' },
  { label: 'Protocol', href: '#protocol' },
  { label: 'Philosophy', href: '#philosophy' },
  { label: 'Roadmap', href: '#start' },
];

export function EduvleBrandMark({ className = 'w-6 h-6' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`text-[#00D4AA] shrink-0 ${className}`}
    >
      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        rx="4"
        stroke="currentColor"
        strokeOpacity="0.4"
        strokeWidth="1.5"
      />
      <path
        d="M5.5 14.5C7.5 14.5 8.2 8.5 10.2 8.5C12.2 8.5 12.8 15.5 14.8 15.5C16.8 15.5 17.3 10.5 18.5 10.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Navbar({ session, isOpenPreview = false }) {
  const headerRef = useRef(null);
  const innerRef = useRef(null);
  const menuRef = useRef(null);
  const menuBtnRef = useRef(null);
  const lastHeaderWidthRef = useRef(0);
  const isWideRef = useRef(false);

  const [isWide, setIsWide] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const { isNative, fallbackOpen, toggleFallback, closeFallback } =
    usePopoverFallback(menuBtnRef, menuRef);

  // Measure whether the inline navigation row fits; avoid hard-coded breakpoints
  // (Modern Web Guidance: Responsive Site Navigation).
  useLayoutEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    if (!header || !inner || !menu) return undefined;

    let rafId = null;

    const syncLayout = (forceMeasure = false) => {
      const headerWidth = header.clientWidth;
      if (
        !forceMeasure &&
        !isWideRef.current &&
        headerWidth <= lastHeaderWidthRef.current
      ) {
        return;
      }
      lastHeaderWidthRef.current = headerWidth;

      const wasOpen = isNative
        ? menu.matches(':popover-open')
        : menu.classList.contains(':popover-open');

      header.classList.add('is-measuring');
      menu.removeAttribute('popover');
      header.classList.add('is-wide');

      const fits = inner.scrollWidth <= inner.clientWidth + 1;

      if (fits) {
        isWideRef.current = true;
        setIsWide(true);
      } else {
        isWideRef.current = false;
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        setIsWide(false);
        if (wasOpen && isNative && typeof menu.showPopover === 'function') {
          try {
            menu.showPopover();
          } catch {
            // Ignore if already open or detached
          }
        }
      }

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        header.classList.remove('is-measuring');
      });
    };

    syncLayout(true);

    const ro = new ResizeObserver(() => {
      syncLayout(false);
    });
    ro.observe(header);
    ro.observe(menu);

    return () => {
      ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isNative]);

  const handleCloseMenu = () => {
    if (isWideRef.current) return;
    closeFallback();
  };

  const handleLogout = async () => {
    handleCloseMenu();
    await supabase.auth.signOut();
    navigate('/');
  };

  return (
    <header
      ref={headerRef}
      className={`site-header w-full ${isWide ? 'is-wide' : ''}`}
    >
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div
          ref={innerRef}
          className="header-inner flex items-center justify-between gap-4 min-h-[3.75rem] py-2"
        >
          {/* Left: Uppercase EDUVLE brand mark */}
          <Link
            to="/"
            aria-current={location.pathname === '/' ? 'page' : undefined}
            className="inline-flex items-center gap-2.5 min-h-[40px] pr-2 rounded-md text-[#F5F5F5] hover:text-[#00D4AA] transition-colors duration-150"
          >
            <EduvleBrandMark className="w-6 h-6" />
            <span className="font-display font-bold text-lg tracking-[0.08em] uppercase">
              EDUVLE
            </span>
            <span className="hidden sm:inline-flex items-center font-mono text-[11px] uppercase tracking-[0.08em] text-[#9CA3AF] bg-[#0D0D0D] border border-[#1F1F1F] px-2 py-0.5 rounded">
              Physics Studio
            </span>
          </Link>

          {/* Single semantic navigation landmark across wide & narrow viewports */}
          <nav
            aria-label="Primary"
            className="site-nav flex items-center gap-3"
          >
            <button
              ref={menuBtnRef}
              type="button"
              className="menu-button inline-flex items-center justify-center gap-2 min-h-[40px] min-w-[40px] px-3 rounded-md bg-[#0D0D0D] border border-[#1F1F1F] text-[#F5F5F5] hover:border-[#00D4AA]/45 text-sm font-display font-medium transition-colors duration-150"
              aria-controls="eduvle-site-menu"
              aria-expanded={!isWide && !isNative ? fallbackOpen : undefined}
              onClick={!isNative ? toggleFallback : undefined}
              {...(supportsNativePopover()
                ? {
                    popoverTarget: 'eduvle-site-menu',
                    popoverTargetAction: 'toggle',
                  }
                : {})}
            >
              <Menu className="w-4 h-4 text-[#00D4AA]" aria-hidden="true" />
              <span>Menu</span>
            </button>

            <ul
              ref={menuRef}
              id="eduvle-site-menu"
              className="site-menu list-none"
            >
              {NAV_LINKS.map((item) => {
                const isActiveHash = location.pathname === '/' && location.hash === item.href;
                const resolvedHref = location.pathname === '/' ? item.href : `/${item.href}`;
                return (
                  <li key={item.href}>
                    <a
                      href={resolvedHref}
                      onClick={handleCloseMenu}
                      aria-current={isActiveHash ? 'location' : undefined}
                      className={`flex items-center min-h-[40px] px-3 py-2 rounded-md text-sm font-medium transition-colors duration-150 ${
                        isActiveHash
                          ? 'text-[#00D4AA] bg-[#00D4AA]/10 border border-[#00D4AA]/30'
                          : 'text-[#9CA3AF] hover:text-[#F5F5F5] hover:bg-[#141414]'
                      }`}
                    >
                      {item.label}
                    </a>
                  </li>
                );
              })}

              <li className={isWide ? 'pl-2 ml-1 border-l border-[#1F1F1F]' : 'pt-2 mt-2 border-t border-[#1F1F1F]'}>
                {session ? (
                  <div className="flex items-center gap-2">
                    <Button
                      to="/dashboard"
                      variant="primary"
                      onClick={handleCloseMenu}
                      className="text-xs px-3.5 py-2"
                    >
                      <span>Open Studio</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      aria-label="Sign out"
                      className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-md bg-[#0D0D0D] border border-[#1F1F1F] text-[#9CA3AF] hover:text-[#EF4444] hover:border-[#EF4444]/40 transition-colors"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : isOpenPreview ? (
                  <div className="flex items-center gap-2">
                    <Button
                      to="/dashboard"
                      variant="primary"
                      onClick={handleCloseMenu}
                      className={isWide ? 'text-xs px-3.5 py-2' : 'w-full text-sm'}
                    >
                      <span>Open Studio</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Button>
                    <Link
                      to="/auth"
                      onClick={handleCloseMenu}
                      className="inline-flex items-center justify-center min-h-[40px] px-3 rounded-md bg-[#0D0D0D] border border-[#1F1F1F] text-[#9CA3AF] hover:text-[#F5F5F5] hover:border-[#00D4AA]/40 text-xs font-medium transition-colors"
                    >
                      Sign In
                    </Link>
                  </div>
                ) : (
                  <Button
                    to="/auth"
                    variant="primary"
                    onClick={handleCloseMenu}
                    className={isWide ? 'text-xs px-4 py-2' : 'w-full text-sm'}
                  >
                    <span>Sign In</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Button>
                )}
              </li>
            </ul>
          </nav>
        </div>
      </div>
    </header>
  );
}
