import React, { useEffect, useState, Component, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { supabase } from './lib/supabaseClient';
import {
  canAccessRampLabRoute,
  canAccessStudio,
  getSafeRedirectPath,
  isOpenPreviewMode,
} from './lib/authHelpers';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Features from './components/Features';
import Philosophy from './components/Philosophy';
import Protocol from './components/Protocol';
import CTA from './components/CTA';
import Footer from './components/Footer';

// Route-level code splitting so public landing route `/` stays lean
const Auth = lazy(() => import('./components/Auth'));
const UpdatePassword = lazy(() => import('./components/UpdatePassword'));
const PrivacyPolicy = lazy(() => import('./components/PrivacyPolicy'));
const VLEDashboard = lazy(() => import('./components/VLEDashboard'));
const RampLabPrototype = lazy(() => import('./components/practical/RampLabPrototype'));
const StudioShellPreview = import.meta.env.DEV
  ? lazy(() => import('./pages/dev/StudioShellPreview'))
  : null;
const HeroCalmPreview = import.meta.env.DEV
  ? lazy(() => import('./pages/dev/HeroCalmPreview'))
  : null;
const DashboardCalmPreview = import.meta.env.DEV
  ? lazy(() => import('./pages/dev/DashboardCalmPreview'))
  : null;
const MotionCasesDemo = import.meta.env.DEV
  ? lazy(() => import('./pages/dev/MotionCasesDemo'))
  : null;

// Error Boundary — catches render crashes so the page doesn't go blank.
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary] Caught:', error, errorInfo);
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#050505] flex items-center justify-center p-8">
          <div className="max-w-md w-full bg-[#0D0D0D] border border-[#EF4444]/30 rounded-lg p-8 text-center">
            <h1 className="font-display text-xl font-semibold text-[#EF4444] mb-3">
              Something went wrong
            </h1>
            <p className="text-[#9CA3AF] text-sm mb-6">
              The page encountered an unexpected error. Reloading usually restores the session.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[40px] px-6 py-2.5 rounded-md bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/40 hover:bg-[#EF4444]/25 transition-colors font-display text-sm font-medium"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const Home = ({ isOpenPreview = false }) => (
  <main>
    <Hero isOpenPreview={isOpenPreview} />
    <Features />
    <Philosophy />
    <Protocol />
    <CTA isOpenPreview={isOpenPreview} />
  </main>
);

const RouteFallback = () => (
  <div
    className="min-h-screen bg-[#050505] flex items-center justify-center"
    role="status"
    aria-label="Loading EDUVLE view"
  >
    <div className="w-48 h-[2px] bg-[#1F1F1F] overflow-hidden rounded-sm">
      <div className="h-full w-1/2 bg-[#00D4AA]" />
    </div>
  </div>
);

const AppContent = ({ session }) => {
  const location = useLocation();
  const isOpenPreview = isOpenPreviewMode(import.meta.env);
  const isAuthPage = location.pathname === '/auth' || location.pathname === '/update-password';
  const isDashboard = location.pathname.startsWith('/dashboard');
  const isRampLabRoute = location.pathname === '/dev/ramp-lab';
  const isDevStudioRoute = import.meta.env.DEV && location.pathname === '/dev/studio-shell';
  const isDevHeroCalmRoute = import.meta.env.DEV && location.pathname === '/dev/hero-calm';
  const isDevDashboardCalmRoute =
    import.meta.env.DEV &&
    (location.pathname === '/dev/dashboard-calm' ||
      location.pathname.startsWith('/dev/dashboard-calm/'));
  const isDevMotionCasesRoute =
    import.meta.env.DEV && location.pathname === '/dev/motion-cases-demo';
  const isStudioViewport = isDashboard || isDevStudioRoute || isRampLabRoute || isDevDashboardCalmRoute;
  const hideGlobalNavAndFooter =
    isAuthPage || isStudioViewport || isDevHeroCalmRoute || isDevMotionCasesRoute;
  const canOpenStudio = canAccessStudio(session, isOpenPreview);
  const canAccessRampLab = canAccessRampLabRoute(session, import.meta.env.DEV, isOpenPreview);

  // Keep document title synchronized on SPA route changes (WCAG 2.4.2)
  useEffect(() => {
    if (location.pathname.startsWith('/dashboard')) {
      document.title = 'Physics Studio | EDUVLE';
    } else if (location.pathname === '/dev/ramp-lab') {
      document.title = 'Spec 1.5 Ramp Lab (QA) | EDUVLE';
    } else if (import.meta.env.DEV && location.pathname === '/dev/hero-calm') {
      document.title = 'EDUVLE | Edexcel IGCSE Physics Learning Studio';
    } else if (
      import.meta.env.DEV &&
      (location.pathname === '/dev/dashboard-calm' ||
        location.pathname.startsWith('/dev/dashboard-calm/'))
    ) {
      document.title = "Today's Focus | EDUVLE";
    } else if (import.meta.env.DEV && location.pathname === '/dev/motion-cases-demo') {
      document.title = 'Motion Cases Pedagogy Demo | EDUVLE';
    } else if (location.pathname === '/auth') {
      document.title = 'Sign In | EDUVLE';
    } else if (location.pathname === '/update-password') {
      document.title = 'Update Password | EDUVLE';
    } else if (location.pathname === '/privacy') {
      document.title = 'Privacy & Student Safety | EDUVLE';
    } else {
      document.title = 'EDUVLE | Edexcel IGCSE Physics Learning Studio';
    }
  }, [location.pathname]);

  return (
    <div
      className={
        isStudioViewport
          ? 'relative h-dvh w-screen overflow-hidden bg-[#050505]'
          : 'relative min-h-screen bg-[#050505] text-[#F5F5F5] selection:bg-[#00D4AA]/25 selection:text-[#F5F5F5]'
      }
    >
      {!hideGlobalNavAndFooter && <Navbar session={session} isOpenPreview={isOpenPreview} />}
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route
            path="/"
            element={session ? <Navigate to="/dashboard" replace /> : <Home isOpenPreview={isOpenPreview} />}
          />
          <Route
            path="/auth"
            element={
              session ? (
                <Navigate to={getSafeRedirectPath(location.state?.from, '/dashboard')} replace />
              ) : (
                <Auth />
              )
            }
          />
          <Route path="/update-password" element={<UpdatePassword />} />
          <Route path="/privacy" element={<PrivacyPolicy session={session} />} />
          <Route
            path="/dashboard"
            element={
              canOpenStudio ? (
                <VLEDashboard session={session} isOpenPreview={isOpenPreview} />
              ) : (
                <Navigate to="/auth" state={{ from: location.pathname }} replace />
              )
            }
          >
            <Route index element={null} />
            <Route path="unit/:unitId/chapter/:chapterId" element={null} />
          </Route>
          <Route
            path="/dev/ramp-lab"
            element={
              canAccessRampLab ? (
                <RampLabPrototype session={session} isOpenPreview={isOpenPreview} />
              ) : session ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <Navigate
                  to="/auth"
                  state={{ from: `${location.pathname}${location.search}` }}
                  replace
                />
              )
            }
          />
          {import.meta.env.DEV && StudioShellPreview && (
            <Route
              path="/dev/studio-shell"
              element={<StudioShellPreview />}
            />
          )}
          {import.meta.env.DEV && HeroCalmPreview && (
            <Route
              path="/dev/hero-calm"
              element={<HeroCalmPreview session={session} isOpenPreview={isOpenPreview} />}
            />
          )}
          {import.meta.env.DEV && DashboardCalmPreview && (
            <Route
              path="/dev/dashboard-calm/*"
              element={<DashboardCalmPreview session={session} isOpenPreview={isOpenPreview} />}
            />
          )}
          {import.meta.env.DEV && MotionCasesDemo && (
            <Route
              path="/dev/motion-cases-demo"
              element={<MotionCasesDemo />}
            />
          )}
        </Routes>
      </Suspense>
      {!hideGlobalNavAndFooter && <Footer />}
    </div>
  );
};

function App() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const isDevRouteDirect =
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    window.location.pathname.startsWith('/dev/');

  if (loading && !isDevRouteDirect) {
    // Avoid the initial null-session redirect-to-/auth that would drop a
    // deep link (e.g. /dashboard/unit/.../chapter/...). Wait until the
    // persisted session has been restored before routing.
    return <div className="min-h-screen bg-[#050505]" />;
  }

  return (
    <ErrorBoundary>
      <Router>
        <AppContent session={session} />
      </Router>
    </ErrorBoundary>
  );
}

export default App;
