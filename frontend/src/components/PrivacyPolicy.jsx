import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  Database,
  ExternalLink,
  Lock,
  MessageSquareText,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

const SUMMARY_PILLARS = [
  {
    id: 'minimal-data',
    icon: Database,
    eyebrow: 'Only what helps you learn',
    title: 'Minimal Student Data',
    points: [
      'Your sign-in email (or Google account email) to open your studio.',
      'Your chapter block completion, calm XP totals, self-checks, and quiz attempts.',
      'Physics questions you choose to ask the AI Physics Tutor.',
    ],
  },
  {
    id: 'no-ads',
    icon: Ban,
    eyebrow: 'Classroom-safe promise',
    title: 'Zero Ads or Trackers',
    points: [
      'No banner ads, pop-ups, or sponsored content anywhere in EDUVLE.',
      'No third-party tracking pixels, advertising cookies, or cross-site trackers.',
      'We never sell, rent, or share student or parent information.',
    ],
  },
  {
    id: 'controls',
    icon: UserCheck,
    eyebrow: 'Parent & student control',
    title: 'Private & Deletable',
    points: [
      'Every student account is private, with no public profiles or leaderboards.',
      'Database Row-Level Security keeps your progress visible only to you.',
      'Students or parents can request data export or full account deletion anytime.',
    ],
  },
];

const DATA_MAP_ROWS = [
  {
    category: 'Sign-In & Account',
    what: 'Email address (for 6-digit code, password, or Google Sign-In) and a private account ID.',
    why: 'Verify who you are and restore your physics studio across devices.',
    where: 'Supabase Authentication (encrypted in transit via TLS and at rest).',
  },
  {
    category: 'Learning Progress',
    what: 'Completed learning blocks, self-check results, quiz attempts, and calm XP totals.',
    why: 'Show what you have mastered and pick up right where you left off.',
    where: 'Supabase Postgres protected by per-student Row-Level Security (RLS).',
  },
  {
    category: 'AI Physics Tutor',
    what: 'The physics question you type plus the active lesson, graph, or practical context.',
    why: 'Generate step-by-step Edexcel IGCSE Physics hints tailored to your screen.',
    where: 'Sent over HTTPS to our backend Tutor API and never used for advertising.',
  },
  {
    category: 'Browser Storage',
    what: 'Sign-in session token and quiet UI preferences (Slide or Page view, Tutor dock width).',
    why: 'Keep you signed in cleanly and remember how you like your workspace arranged.',
    where: 'Stored locally in your browser and cleared when you sign out or clear site data.',
  },
];

const PARENT_STUDENT_FAQS = [
  {
    id: 'faq-ads',
    question: 'Do you show ads or track students across other websites?',
    answer:
      'No. EDUVLE is built solely for focused Edexcel IGCSE Physics revision. We do not run ads, do not load third-party tracking pixels, and do not follow students across other websites.',
  },
  {
    id: 'faq-tutor',
    question: 'How does the AI Physics Tutor handle student questions?',
    answer:
      'When you ask a question in the Tutor dock, EDUVLE sends your question together with the current chapter or interactive graph context so the tutor can give an accurate physics hint. Please do not type personal details (such as your phone number, home address, or passwords) into the tutor chat.',
  },
  {
    id: 'faq-security',
    question: 'How is student learning progress protected?',
    answer:
      'Connections use HTTPS (TLS) encryption and PKCE authentication. Student progress tables enforce database Row-Level Security (RLS), meaning each signed-in student can only read and update their own records. Student accounts also stay in clean Student Mode with no public profile pages.',
  },
  {
    id: 'faq-google',
    question: 'What happens if a student signs in with Google?',
    answer:
      'Choosing "Continue with Google" uses standard OAuth PKCE to confirm the student email address and create or open their EDUVLE account. We never see the student Google password and do not request access to Google Drive, Gmail, or contacts.',
  },
  {
    id: 'faq-delete',
    question: 'How can a student or parent export data or delete an account?',
    answer:
      'Students or parents and guardians can ask their physics teacher or message the EDUVLE support channel at any time to request a copy of stored learning progress or permanent deletion of the student account and all associated records.',
  },
];

const LAST_UPDATED = 'December 2026';

export default function PrivacyPolicy({ session }) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <main className="min-h-screen bg-[#050505] text-[#F5F5F5] px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <article className="max-w-4xl mx-auto space-y-10">
        {/* Top return navigation strip */}
        <nav
          aria-label="Privacy page navigation"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <Link
            to={session ? '/dashboard' : '/'}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-md bg-[#0D0D0D] border border-[#1F1F1F] hover:border-[#00D4AA]/45 text-xs font-medium text-[#C8CDD5] hover:text-[#F5F5F5] transition-colors duration-150"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
            <span>{session ? 'Back to EDUVLE Studio' : 'Back to EDUVLE'}</span>
          </Link>

          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#C8CDD5] px-2.5 py-1 rounded bg-[#0D0D0D] border border-[#1F1F1F]">
            Updated {LAST_UPDATED}
          </span>
        </nav>

        {/* Hero / Header */}
        <header className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden">
          <div className="h-[2px] w-full bg-[#1A1A1A]" aria-hidden="true">
            <div className="h-full w-1/2 bg-[#00D4AA]" />
          </div>

          <div className="p-6 sm:p-8 space-y-4">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#00D4AA]/10 border border-[#00D4AA]/25 text-[#00D4AA] font-mono text-[11px] uppercase tracking-[0.08em]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Privacy &amp; Student Safety</span>
            </div>

            <h1
              id="main-content"
              tabIndex={-1}
              className="font-display font-bold tracking-tight text-[#F5F5F5] text-balance focus:outline-none"
              style={{ fontSize: 'clamp(1.75rem, 1.25rem + 2.2vw, 2.75rem)', lineHeight: 1.15 }}
            >
              Plain-English Privacy for Students &amp; Parents
            </h1>

            <p className="text-[1rem] text-[#C8CDD5] leading-relaxed max-w-[66ch] text-pretty">
              EDUVLE is a calm, classroom-ready Edexcel IGCSE Physics studio. We collect only the
              minimum information needed to save your revision progress and run the interactive AI
              Physics Tutor, and never to sell data or show ads.
            </p>
          </div>
        </header>

        {/* At-a-Glance Summary Pillars */}
        <section className="space-y-4">
          <div className="space-y-1">
            <h2
              id="privacy-pillars-heading"
              className="font-display text-xl sm:text-2xl font-semibold text-[#F5F5F5] text-balance"
            >
              At a Glance
            </h2>
            <p className="text-sm text-[#C8CDD5] max-w-[66ch] text-pretty">
              Three simple rules that guide how EDUVLE handles student accounts and classroom data.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SUMMARY_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.id}
                  className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-5 flex flex-col gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-md bg-[#00D4AA]/10 border border-[#00D4AA]/25 text-[#00D4AA] inline-flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-mono text-[10.5px] uppercase tracking-[0.07em] text-[#C8CDD5]">
                        {pillar.eyebrow}
                      </p>
                      <h3 className="font-display text-base font-semibold text-[#F5F5F5]">
                        {pillar.title}
                      </h3>
                    </div>
                  </div>

                  <ul role="list" className="space-y-2 text-sm text-[#C8CDD5] list-none p-0 m-0">
                    {pillar.points.map((point) => (
                      <li key={point} className="flex items-start gap-2 leading-relaxed">
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-[#00D4AA] shrink-0 mt-1"
                          aria-hidden="true"
                        />
                        <span className="text-pretty">{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>

        {/* Semantic Data Handling Table */}
        <section className="space-y-4">
          <div className="space-y-1">
            <h2
              id="data-map-heading"
              className="font-display text-xl sm:text-2xl font-semibold text-[#F5F5F5] text-balance"
            >
              What Data We Store &amp; Why
            </h2>
            <p className="text-sm text-[#C8CDD5] max-w-[66ch] text-pretty">
              Every piece of data stored in EDUVLE has a direct educational purpose.
            </p>
          </div>

          <div
            role="region"
            aria-labelledby="data-map-heading"
            tabIndex={0}
            className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-x-auto scrollbar-thin"
          >
            <table className="w-full min-w-[600px] text-left border-collapse text-sm">
              <caption className="sr-only">
                Summary of data collected by EDUVLE, why it is needed, and where it is stored.
              </caption>
              <thead>
                <tr className="bg-[#0D0D0D] text-[#F5F5F5] font-mono text-xs uppercase tracking-[0.06em]">
                  <th scope="col" className="py-3.5 px-4 border-b border-[#00D4AA] text-balance">
                    Category
                  </th>
                  <th scope="col" className="py-3.5 px-4 border-b border-[#00D4AA] text-balance">
                    What Is Used
                  </th>
                  <th scope="col" className="py-3.5 px-4 border-b border-[#00D4AA] text-balance">
                    Why It Is Needed
                  </th>
                  <th scope="col" className="py-3.5 px-4 border-b border-[#00D4AA] text-balance">
                    How It Is Protected
                  </th>
                </tr>
              </thead>
              <tbody>
                {DATA_MAP_ROWS.map((row, idx) => (
                  <tr
                    key={row.category}
                    className={
                      idx % 2 === 0
                        ? 'bg-[#050505] hover:bg-[#141414] transition-colors'
                        : 'bg-[#0D0D0D] hover:bg-[#141414] transition-colors'
                    }
                  >
                    <th
                      scope="row"
                      className="py-3.5 px-4 font-display font-medium text-[#F5F5F5] align-top border-b border-[#1F1F1F] whitespace-nowrap"
                    >
                      {row.category}
                    </th>
                    <td className="py-3.5 px-4 text-[#C8CDD5] align-top border-b border-[#1F1F1F] leading-relaxed">
                      {row.what}
                    </td>
                    <td className="py-3.5 px-4 text-[#C8CDD5] align-top border-b border-[#1F1F1F] leading-relaxed">
                      {row.why}
                    </td>
                    <td className="py-3.5 px-4 text-[#C8CDD5] align-top border-b border-[#1F1F1F] leading-relaxed">
                      {row.where}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Classroom Smart-Habits Callout */}
        <section className="bg-[#0D0D0D] border border-[#FF6B35]/30 border-l-2 border-l-[#FF6B35] rounded-lg p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#FF6B35]">
            <MessageSquareText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <h2
              id="tutor-safety-heading"
              className="font-display text-base font-semibold text-[#F5F5F5]"
            >
              Safe Habits When Using the AI Physics Tutor
            </h2>
          </div>
          <ul
            role="list"
            className="space-y-2 text-sm text-[#C8CDD5] list-none p-0 m-0 max-w-[66ch]"
          >
            <li className="flex items-start gap-2 leading-relaxed">
              <span className="text-[#FF6B35] font-mono font-bold" aria-hidden="true">
                •
              </span>
              <span className="text-pretty">
                <strong className="text-[#F5F5F5] font-medium">
                  Keep chats focused on physics:
                </strong>{' '}
                ask about equations, motion graphs, practical methods, and worked examples.
              </span>
            </li>
            <li className="flex items-start gap-2 leading-relaxed">
              <span className="text-[#FF6B35] font-mono font-bold" aria-hidden="true">
                •
              </span>
              <span className="text-pretty">
                <strong className="text-[#F5F5F5] font-medium">
                  Never share personal details:
                </strong>{' '}
                do not type your full home address, phone number, school ID number, or passwords
                into the tutor box.
              </span>
            </li>
          </ul>
        </section>

        {/* Native <details>/<summary> FAQ for Parents & Students (Modern Web Guidance: Accordion) */}
        <section aria-labelledby="privacy-faq-heading" className="space-y-4">
          <div className="space-y-1">
            <h2
              id="privacy-faq-heading"
              className="font-display text-xl sm:text-2xl font-semibold text-[#F5F5F5] text-balance"
            >
              Questions from Parents &amp; Students
            </h2>
            <p className="text-sm text-[#C8CDD5] max-w-[66ch] text-pretty">
              Select any question below to read the full answer. Multiple items can stay open at
              once for easy reading.
            </p>
          </div>

          <div className="space-y-2.5">
            {PARENT_STUDENT_FAQS.map((item, idx) => (
              <details
                key={item.id}
                open={idx === 0 || undefined}
                className="studio-disclosure bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden"
              >
                <summary className="min-h-[48px] px-4 py-3 text-sm sm:text-[0.9375rem] font-display font-medium text-[#F5F5F5] hover:bg-[#141414] transition-colors">
                  <span>{item.question}</span>
                </summary>
                <div className="px-4 pb-4 pt-3 border-t border-[#1F1F1F] bg-[#080808]">
                  <p className="text-sm text-[#C8CDD5] leading-relaxed max-w-[66ch] text-pretty">
                    {item.answer}
                  </p>
                </div>
              </details>
            ))}
          </div>
        </section>

        {/* Parent & Student Deletion Request + Quick Actions */}
        <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="space-y-2 max-w-[54ch]">
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#00D4AA]">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Account &amp; Data Deletion</span>
            </div>
            <h2
              id="privacy-contact-heading"
              className="font-display text-lg font-semibold text-[#F5F5F5]"
            >
              Request Data Export or Account Deletion
            </h2>
            <p className="text-sm text-[#C8CDD5] leading-relaxed text-pretty">
              Students or parents can contact their physics teacher or message the official EDUVLE
              classroom channel to export stored progress or delete an account permanently.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href="https://t.me/+K6arhuYMZss2YzE0"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-md bg-[#141414] border border-[#24262B] hover:border-[#00D4AA]/50 text-xs font-medium text-[#F5F5F5] transition-colors"
            >
              <span>EDUVLE Support Channel</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
            </a>

            <Link
              to={session ? '/dashboard' : '/auth'}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-md bg-[#00D4AA] hover:bg-[#00E5B8] text-[#050505] font-display text-xs font-semibold transition-colors"
            >
              <span>{session ? 'Open Studio' : 'Continue to Sign In'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </article>
    </main>
  );
}
