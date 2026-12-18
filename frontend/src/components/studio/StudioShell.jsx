import React, { useEffect } from 'react';

export default function StudioShell({
  topBar,
  centerSlot = null,
  iconRail,
  sideMenu,
  topStepper,
  tutorDock,
  overlaySlot,
  onOpenCommandPalette,
  onToggleTutor,
  children,
}) {
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenCommandPalette?.();
      } else if ((e.ctrlKey || e.metaKey) && e.key === '.') {
        e.preventDefault();
        onToggleTutor?.();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [onOpenCommandPalette, onToggleTutor]);

  const resolvedTopBar =
    centerSlot && React.isValidElement(topBar)
      ? React.cloneElement(topBar, { centerSlot })
      : topBar;

  return (
    <div className="h-dvh w-screen overflow-hidden bg-[#050505] text-[#F5F5F5] antialiased flex flex-col font-studio-sans">
      {resolvedTopBar}

      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {iconRail}
        {sideMenu}

        <main className="flex-1 min-w-0 h-full flex flex-col overflow-hidden bg-[#050505]">
          {topStepper}
          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin">
            {children}
          </div>
        </main>

        {tutorDock}
      </div>

      {overlaySlot}
    </div>
  );
}
