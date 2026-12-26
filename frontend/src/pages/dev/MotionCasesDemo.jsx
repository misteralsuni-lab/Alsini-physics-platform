import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import {
  applyTheme,
  resolveInitialTheme,
  restoreLegacyDarkTheme,
  subscribeToThemeChanges,
  toggleCalmTheme,
} from '../../lib/theme';
import AccelerationFadeCard from '../../components/dev/AccelerationFadeCard';
import DtHybridCard from '../../components/dev/DtHybridCard';
import VtHybridCard from '../../components/dev/VtHybridCard';
import './motionCasesDemo.css';

export default function MotionCasesDemo() {
  const [theme, setTheme] = useState(() => resolveInitialTheme());

  useEffect(() => {
    applyTheme(theme, { persist: false, syncMeta: true });
  }, [theme]);

  useEffect(() => {
    const unsubscribe = subscribeToThemeChanges((next) => setTheme(next));
    return () => {
      unsubscribe();
      restoreLegacyDarkTheme();
    };
  }, []);

  return (
    <div className="calm-themed mcd-page" data-calm-theme={theme}>
      <header className="mcd-topbar">
        <div className="mcd-topbar-inner">
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/dev/dashboard-calm" className="mcd-btn">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Calm Studio</span>
            </Link>
            <span className="mcd-badge">DEV ONLY /dev/motion-cases-demo</span>
          </div>

          <button
            type="button"
            onClick={() => setTheme((prev) => toggleCalmTheme(prev))}
            className="mcd-btn"
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? (
              <Moon className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Sun className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{theme === 'light' ? 'Dark OLED' : 'Light Mode'}</span>
          </button>
        </div>
      </header>

      <main className="mcd-main">
        <div className="mcd-intro">
          <h1 className="mcd-title">Motion Graph Pedagogy Prototype</h1>
          <p className="mcd-subtitle">
            Test EDUVLE&apos;s isolated-then-combined sequence for Edexcel IGCSE Physics Chapter 1
            (Specs 1.3 to 1.4 and 1.6 to 1.9) before editing lesson content or Supabase.
          </p>
        </div>

        <AccelerationFadeCard />
        <DtHybridCard />
        <VtHybridCard />
      </main>
    </div>
  );
}
