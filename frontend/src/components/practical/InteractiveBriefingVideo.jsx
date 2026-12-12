import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Play, Subtitles } from 'lucide-react';
import {
  MEDIA_CONFIG,
  STEP1_BRIEFING_MANIFEST,
  parseVttCues,
} from '../../lib/practicalMediaConfig';

/**
 * Step 1 ("Watch & Predict") standalone PGCEi briefing component.
 * Zero simulation clutter: 103-word intro, 3 "Watch for" prompts, native <video>
 * with explicit width/height and English .vtt captions + CC toggle, automatic 12.0s
 * pause-check MCQ, and WebVTT storyboard transcript fallback when MP4 streaming is
 * not configured (zero broken media requests or 404 console errors).
 */
export default function InteractiveBriefingVideo({
  onCompleteStep,
  onContinueToLab,
}) {
  const videoRef = useRef(null);
  const [videoAvailable, setVideoAvailable] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [pausedOnce, setPausedOnce] = useState(false);
  const [selectedOption, setSelectedOption] = useState(null);
  const [videoError, setVideoError] = useState(false);
  const [currentTimeS, setCurrentTimeS] = useState(0);
  const [durationS, setDurationS] = useState(73);
  const [vttCues, setVttCues] = useState([]);

  useEffect(() => {
    let cancelled = false;
    if (MEDIA_CONFIG.step1Mp4) {
      fetch(MEDIA_CONFIG.step1Mp4, { method: 'HEAD' })
        .then((res) => {
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (!cancelled && res.ok && ct.startsWith('video/')) {
            setVideoAvailable(true);
          }
        })
        .catch(() => {});
    }
    fetch(MEDIA_CONFIG.step1Vtt)
      .then((res) => (res.ok ? res.text() : ''))
      .then((text) => {
        if (!cancelled && text) {
          setVttCues(parseVttCues(text));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const hasVideoSource = videoAvailable;

  const fmtTime = (sec) => {
    const safe = Number.isFinite(sec) && sec >= 0 ? sec : 0;
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const handleToggleCaptions = () => {
    const next = !captionsOn;
    setCaptionsOn(next);
    const vid = videoRef.current;
    if (vid?.textTracks?.[0]) {
      vid.textTracks[0].mode = next ? 'showing' : 'hidden';
    }
  };

  const handleLoadedMetadata = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (Number.isFinite(vid.duration) && vid.duration > 0) {
      setDurationS(vid.duration);
    }
    if (vid.textTracks?.[0]) {
      vid.textTracks[0].mode = captionsOn ? 'showing' : 'hidden';
    }
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    setCurrentTimeS(vid.currentTime || 0);
    if (!pausedOnce && vid.currentTime >= STEP1_BRIEFING_MANIFEST.pauseAtSeconds) {
      setPausedOnce(true);
      vid.pause();
    }
  };

  const handleSelectOption = (opt) => {
    setSelectedOption(opt);
    if (opt.correct) {
      onCompleteStep?.();
    }
  };

  const handleResumeVideo = () => {
    const vid = videoRef.current;
    if (vid) {
      vid.play().catch(() => {});
    }
  };

  return (
    <div className="w-full max-w-[880px] mx-auto px-4 py-5 space-y-4">
      <header className="space-y-2">
        <span className="inline-flex items-center font-studio-mono text-[11px] text-[#00D4AA] bg-[#00D4AA]/10 border border-[#00D4AA]/25 px-2.5 py-0.5 rounded-full">
          {STEP1_BRIEFING_MANIFEST.badge}
        </span>
        <h1 className="font-studio-display text-xl sm:text-2xl font-semibold text-white">
          {STEP1_BRIEFING_MANIFEST.title}
        </h1>
        <p className="text-sm text-[#D1D5DB] leading-relaxed">
          {STEP1_BRIEFING_MANIFEST.introText}
        </p>
      </header>

      <section
        aria-label="What to watch for"
        className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-3.5 space-y-2"
      >
        <div className="font-studio-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#A79BFF]">
          Watch for these three details
        </div>
        <ul className="list-disc pl-5 space-y-1.5 text-[13.5px] text-[#E5E7EB] leading-snug">
          {STEP1_BRIEFING_MANIFEST.watchFor.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      </section>

      <section
        aria-label="Practical walkthrough briefing"
        className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden"
      >
        <div className="px-3 py-2 bg-[#0A0A0A] border-b border-[#1F1F1F] flex items-center justify-between gap-2">
          <span className="font-studio-mono tabular-nums text-[11.5px] text-[#00D4AA]">
            {hasVideoSource && !videoError
              ? `${fmtTime(currentTimeS)} / ${fmtTime(durationS)}`
              : 'Briefing Script & Orthographic Blueprint · 1:13'}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleCaptions}
              aria-pressed={captionsOn}
              className={[
                'min-h-[36px] px-2.5 rounded-md border text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors',
                captionsOn
                  ? 'bg-[#00D4AA]/15 border-[#00D4AA]/45 text-[#00D4AA]'
                  : 'bg-[#0D0D0D] border-[#1F1F1F] text-[#9CA3AF] hover:text-white',
              ].join(' ')}
            >
              <Subtitles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{captionsOn ? 'CC: ON' : 'CC: OFF'}</span>
            </button>
          </div>
        </div>

        {hasVideoSource && !videoError ? (
          <div className="relative aspect-video bg-black">
            <video
              ref={videoRef}
              controls
              preload="metadata"
              playsInline
              width={1280}
              height={720}
              aria-describedby="step1-briefing-transcript"
              className="w-full h-full block"
              onLoadedMetadata={handleLoadedMetadata}
              onTimeUpdate={handleTimeUpdate}
              onError={() => setVideoError(true)}
            >
              <source
                src={MEDIA_CONFIG.step1Mp4}
                type="video/mp4"
                onError={() => setVideoError(true)}
              />
              <track
                kind="captions"
                src={MEDIA_CONFIG.step1Vtt}
                srcLang="en"
                label="English"
                default
              />
            </video>
          </div>
        ) : (
          <div className="bg-[#07090D] p-4 space-y-3">
            <div className="rounded-lg border border-[#1F1F1F] bg-[#050505] p-2.5 overflow-hidden">
              <img
                src={MEDIA_CONFIG.blueprintSvg}
                alt="Orthographic blueprint showing the 1.20 m ramp, wooden support blocks, vertical metre ruler with 90 degree set square, toy car with 0.10 m interrupt card, dual open-arch light gates, and end-stop bumper"
                width="1200"
                height="680"
                className="w-full h-auto block rounded"
              />
            </div>

            {captionsOn && vttCues.length > 0 && (
              <div
                aria-label="Timed walkthrough narration captions"
                className="rounded-md bg-[#0A0A0A] border border-[#1F1F1F] p-3 space-y-2 max-h-56 overflow-y-auto scrollbar-thin"
              >
                <div className="font-studio-mono text-[10.5px] uppercase tracking-wider text-[#00D4AA]">
                  Synced Briefing Captions (0:00 to 1:13)
                </div>
                <ol className="space-y-1.5 text-xs text-[#D1D5DB] leading-relaxed">
                  {vttCues.map((cue, idx) => {
                    const isPauseCue = cue.text.toLowerCase().includes('prediction pause');
                    return (
                      <li
                        key={`${cue.start}-${idx}`}
                        className={[
                          'flex items-start gap-2.5 px-2 py-1 rounded',
                          isPauseCue
                            ? 'bg-[#FF6B35]/12 border border-[#FF6B35]/40 text-[#FF6B35] font-medium'
                            : 'bg-transparent',
                        ].join(' ')}
                      >
                        <span className="font-studio-mono tabular-nums text-[10.5px] text-[#00D4AA] shrink-0 pt-0.5">
                          {cue.start}
                        </span>
                        <span>{cue.text}</span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}
          </div>
        )}

        {hasVideoSource && !videoError && vttCues.length > 0 && (
          <details
            id="step1-briefing-transcript"
            className="studio-disclosure border-t border-[#1F1F1F] bg-[#0A0A0A] px-3 py-2"
          >
            <summary className="text-xs font-medium text-[#C8CDD5] min-h-[36px]">
              Read Full Briefing Transcript
            </summary>
            <ol className="pt-2 pb-1 space-y-1.5 text-xs text-[#D1D5DB] leading-relaxed">
              {vttCues.map((cue, idx) => (
                <li key={`${cue.start}-${idx}`} className="flex items-start gap-2.5">
                  <span className="font-studio-mono tabular-nums text-[10.5px] text-[#00D4AA] shrink-0">
                    {cue.start}
                  </span>
                  <span>{cue.text}</span>
                </li>
              ))}
            </ol>
          </details>
        )}
      </section>

      <section
        aria-label="Prediction check"
        className={[
          'bg-[#0D0D0D] border rounded-lg p-4 space-y-3 transition-colors',
          pausedOnce ? 'border-[#00D4AA] ring-1 ring-[#00D4AA]/30' : 'border-[#1F1F1F]',
        ].join(' ')}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-studio-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#FF6B35]">
            Prediction Check (0:12 Pause)
          </span>
          <span className="font-studio-mono text-[11px] text-[#8A8F98]">
            {pausedOnce ? 'Auto-paused at 0:12' : 'Check at 0:12'}
          </span>
        </div>

        <h2 className="font-studio-display text-[15px] font-semibold text-white">
          {STEP1_BRIEFING_MANIFEST.question}
        </h2>

        <div className="space-y-2" role="radiogroup" aria-label="Prediction options">
          {STEP1_BRIEFING_MANIFEST.options.map((opt) => {
            const isSel = selectedOption?.id === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isSel}
                onClick={() => handleSelectOption(opt)}
                className={[
                  'w-full min-h-[44px] px-3 py-2.5 rounded-md border text-left text-[13px] transition-colors',
                  isSel
                    ? opt.correct
                      ? 'bg-[#00D4AA]/14 border-[#00D4AA] text-white'
                      : 'bg-[#FF6B35]/14 border-[#FF6B35] text-white'
                    : 'bg-[#0A0A0A] border-[#1F1F1F] text-[#E5E7EB] hover:border-[#00D4AA]/45 hover:bg-[#121212]',
                ].join(' ')}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {selectedOption && (
          <div
            role="status"
            aria-live="polite"
            className={[
              'p-3 rounded-md border text-xs leading-relaxed',
              selectedOption.correct
                ? 'bg-[#00D4AA]/10 border-[#00D4AA]/40 text-[#E5E7EB]'
                : 'bg-[#FF6B35]/10 border-[#FF6B35]/40 text-[#E5E7EB]',
            ].join(' ')}
          >
            {selectedOption.feedback}
          </div>
        )}

        <div className="pt-1 flex flex-wrap items-center justify-end gap-2">
          {pausedOnce && hasVideoSource && !videoError && (
            <button
              type="button"
              onClick={handleResumeVideo}
              className="min-h-[44px] px-3.5 rounded-md bg-[#141414] hover:bg-[#1C1C1C] border border-[#24262B] text-xs font-medium text-[#E5E7EB] inline-flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Resume Video</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onCompleteStep?.();
              onContinueToLab?.();
            }}
            className="min-h-[44px] px-4 rounded-md bg-[#00D4AA] hover:bg-[#00E5B8] text-[#050505] font-studio-display text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Continue to Guided Lab</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
