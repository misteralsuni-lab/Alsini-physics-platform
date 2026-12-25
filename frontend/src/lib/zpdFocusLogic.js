/**
 * Pure ZPD (Zone of Proximal Development) Focus-First recommendation helpers
 * for the calm dashboard & active study shell (`/dev/dashboard-calm`).
 *
 * Node-test safe (no DOM/React dependencies). Strictly aligned with:
 * - ADR-0003 (Calm XP, soft-gated completion, no timers or streaks)
 * - ADR-0005 (Strict Edexcel Chapter 1 specification boundary: Specs 1.3-1.10)
 * - ADR-0006 (Crisp scannable student copy, zero Unicode em dashes)
 */

import { cleanStudentHeading } from './studentModeText.js';

export const CHAPTER_1_UNIT_ID = '2cf312d3-0f4b-4339-84f3-97b10b2907ea';
export const CHAPTER_1_ID = 'b95f8fac-355e-4037-bc1f-2d3b2bf77140';
export const CALM_TUTOR_WIDTH_STORAGE_KEY = 'eduvle.studio.tutorDockWidth';

const BLOCK_FOCUS_HINTS = {
  1: 'Read steady speed from straight-line distance-time gradients and calculate average speed from distance and time.',
  2: 'Investigate ramp motion with light gates and calculate acceleration from velocity change and time.',
  3: 'Find acceleration from velocity-time slopes and distance from shaded areas under the graph.',
  4: 'Solve constant-acceleration questions step by step using u, v, a, and s.',
};

const BLOCK_FORMULAS = {
  1: {
    lhs: 'v =',
    num: 's',
    den: 't',
    ariaLabel: 'speed v equals distance moved s divided by time taken t',
  },
  2: {
    lhs: 'a =',
    num: 'v - u',
    den: 't',
    ariaLabel: 'acceleration a equals v minus u divided by time taken t',
  },
  3: {
    text: 'gradient = a · area = s',
    ariaLabel: 'gradient equals acceleration a and area equals distance s',
  },
  4: {
    text: 'v² = u² + 2as',
    ariaLabel: 'v squared equals u squared plus 2 a s',
  },
};

/**
 * Fallback Chapter 1 skeleton used ONLY if Supabase returns zero blocks
 * (for example, offline local preview). Live Supabase rows always take priority.
 */
export function buildFallbackChapter1Blocks() {
  return [
    {
      id: 'fallback-ch1-block-1',
      chapter_id: CHAPTER_1_ID,
      block_index: 1,
      title: 'Distance-Time Graphs & Average Speed (1.3, 1.4)',
      spec_refs: ['1.3', '1.4'],
      xp_value: 25,
      content_markdown:
        '- **Average speed:** Calculate steady speed using $v = \\dfrac{s}{t}$.\n- **Gradient:** A steeper straight line on a distance-time graph shows faster speed; a flat line shows the object is stationary.',
      self_check_questions: [],
      examiner_alerts: [],
    },
    {
      id: 'fallback-ch1-block-2',
      chapter_id: CHAPTER_1_ID,
      block_index: 2,
      title: 'Practical Motion & Acceleration (1.5, 1.6)',
      spec_refs: ['1.5', '1.6'],
      xp_value: 25,
      content_markdown:
        '- **Motion investigation:** Measure distance with a metre ruler at eye level and time with a stopwatch or light gates.\n- **Acceleration:** Calculate rate of change of velocity using $a = \\dfrac{v - u}{t}$.',
      self_check_questions: [],
      examiner_alerts: [],
    },
    {
      id: 'fallback-ch1-block-3',
      chapter_id: CHAPTER_1_ID,
      block_index: 3,
      title: 'Velocity-Time Graphs: Gradient & Area (1.7, 1.8, 1.9)',
      spec_refs: ['1.7', '1.8', '1.9'],
      xp_value: 25,
      content_markdown:
        '- **Slope:** The gradient of a velocity-time graph gives acceleration.\n- **Shaded area:** The area under a velocity-time graph gives total distance travelled.',
      self_check_questions: [],
      examiner_alerts: [],
    },
    {
      id: 'fallback-ch1-block-4',
      chapter_id: CHAPTER_1_ID,
      block_index: 4,
      title: 'Uniform Acceleration Equation (1.10)',
      spec_refs: ['1.10'],
      xp_value: 25,
      content_markdown:
        '- **Constant acceleration:** Use $v^2 = u^2 + (2 \\times a \\times s)$ when time is not given.\n- **Method:** List known values for $u$, $v$, $a$, and $s$ before substituting.',
      self_check_questions: [],
      examiner_alerts: [],
    },
  ];
}

function formatBlockTitle(block, isTeacherMode) {
  const raw = typeof block?.title === 'string' && block.title.trim()
    ? block.title.trim()
    : `Part ${block?.block_index || 1}`;
  return isTeacherMode ? raw : cleanStudentHeading(raw);
}

function isNeedsReview(row) {
  if (!row || row.is_completed) return false;
  if (row.remediation_triggered === true) return true;
  if (
    typeof row.self_check_score === 'number' &&
    row.self_check_score < 80 &&
    (Number(row.self_check_attempts) || 0) > 0
  ) {
    return true;
  }
  return false;
}

function isInProgress(row) {
  if (!row || row.is_completed) return false;
  return row.status === 'in_progress' || (Number(row.self_check_attempts) || 0) > 0;
}

/**
 * Compute the calm ZPD Focus-First recommendation and chapter block cards
 * from real learning blocks and student progress rows.
 */
export function computeZpdFocusState({
  blocks = [],
  progressByBlockId = {},
  isTeacherMode = false,
  chapterTitle = 'Movement and Position',
} = {}) {
  const sortedBlocks = (Array.isArray(blocks) ? blocks : []).toSorted(
    (a, b) => (Number(a?.block_index) || 0) - (Number(b?.block_index) || 0)
  );

  const progressMap =
    progressByBlockId && typeof progressByBlockId === 'object' ? progressByBlockId : {};

  let completedCount = 0;
  let totalXp = 0;

  const enriched = sortedBlocks.map((block, idx) => {
    const row = progressMap[block.id] || null;
    const completed = Boolean(row?.is_completed);
    const review = isNeedsReview(row);
    const inProgress = !review && isInProgress(row);
    const blockIndex = Number(block.block_index) || idx + 1;
    const xpValue = Number(block.xp_value) || 25;
    const xpAwarded = Number(row?.xp_awarded) || 0;

    if (completed) completedCount += 1;
    totalXp += xpAwarded;

    return {
      block,
      blockId: block.id,
      blockIndex,
      title: formatBlockTitle(block, isTeacherMode),
      specBadge:
        isTeacherMode && Array.isArray(block.spec_refs) && block.spec_refs.length > 0
          ? `Spec ${block.spec_refs.join(', ')}`
          : null,
      hint: BLOCK_FOCUS_HINTS[blockIndex] || 'Explore the concept visual, worked steps, and untimed self-check.',
      formula: BLOCK_FORMULAS[blockIndex] || null,
      completed,
      review,
      inProgress,
      xpValue,
      xpAwarded,
      estimatedMinutes: 5,
      hasRampLab: blockIndex === 2,
    };
  });

  const totalBlocks = enriched.length;
  const percentComplete =
    totalBlocks > 0 ? Math.min(100, Math.round((completedCount / totalBlocks) * 100)) : 0;

  const reviewItem = enriched.find((item) => item.review) || null;
  const inProgressItem = enriched.find((item) => item.inProgress) || null;
  const nextUncompletedItem = enriched.find((item) => !item.completed) || null;

  let focusKind = 'start';
  let statusLabel = 'Start Here';
  let targetSection = 'lessons';
  let primaryItem = nextUncompletedItem || enriched[0] || null;
  let headline = primaryItem ? `Start: ${primaryItem.title}` : `Explore ${chapterTitle}`;
  let rationale = primaryItem
    ? `${primaryItem.hint} Begin with the visual demo first, then check your method at your own pace.`
    : 'Open Chapter 1 to explore interactive motion graphs, worked steps, and your calm AI Physics Tutor.';
  let ctaLabel = primaryItem ? `Start Part ${primaryItem.blockIndex}` : 'Open Chapter 1';
  let secondaryAction = {
    label: 'Explore Interactive Ramp Lab',
    section: 'practicals',
  };

  if (totalBlocks > 0 && completedCount === totalBlocks) {
    focusKind = 'retrieval';
    statusLabel = 'Chapter Complete';
    targetSection = 'quiz';
    primaryItem = enriched[enriched.length - 1];
    headline = `Check your mastery: ${chapterTitle}`;
    rationale =
      'You have completed all four learning blocks. Try the untimed retrieval quiz to consolidate your exam method, or revisit the Ramp Lab investigation.';
    ctaLabel = 'Open Retrieval Quiz';
    secondaryAction = {
      label: 'Revisit Interactive Ramp Lab',
      section: 'practicals',
    };
  } else if (reviewItem) {
    focusKind = 'review';
    statusLabel = 'Gentle Review';
    targetSection = 'lessons';
    primaryItem = reviewItem;
    headline = `Revisit: ${reviewItem.title}`;
    rationale =
      'Your last self-check showed a small gap right inside your learning zone. Re-check the interactive graph and worked steps, then try again with no timer.';
    ctaLabel = `Review Part ${reviewItem.blockIndex}`;
    secondaryAction = reviewItem.hasRampLab
      ? { label: 'Open Interactive Ramp Lab', section: 'practicals' }
      : { label: 'Ask AI Tutor for a Hint', section: 'tutor' };
  } else if (inProgressItem) {
    focusKind = 'continue';
    statusLabel = 'Continue';
    targetSection = 'lessons';
    primaryItem = inProgressItem;
    headline = `Continue: ${inProgressItem.title}`;
    rationale = `${inProgressItem.hint} Pick up where you left off with guided examples and an untimed self-check.`;
    ctaLabel = `Continue Part ${inProgressItem.blockIndex}`;
    secondaryAction = inProgressItem.hasRampLab
      ? { label: 'Launch Interactive Ramp Lab', section: 'practicals' }
      : { label: 'Open Ramp Lab Practical', section: 'practicals' };
  } else if (nextUncompletedItem && completedCount > 0) {
    focusKind = 'next';
    statusLabel = 'Recommended Next';
    targetSection = 'lessons';
    primaryItem = nextUncompletedItem;
    headline = `Next up: ${nextUncompletedItem.title}`;
    rationale = `${nextUncompletedItem.hint} Builds directly on the ${completedCount} ${
      completedCount === 1 ? 'part' : 'parts'
    } you have already completed.`;
    ctaLabel = `Continue to Part ${nextUncompletedItem.blockIndex}`;
    secondaryAction = nextUncompletedItem.hasRampLab
      ? { label: 'Launch Interactive Ramp Lab', section: 'practicals' }
      : { label: 'Open Ramp Lab Practical', section: 'practicals' };
  }

  const blockCards = enriched.map((item) => {
    let state = 'upcoming';
    let stateLabel = 'Up next';
    if (item.completed) {
      state = 'completed';
      stateLabel = 'Completed';
    } else if (item.review) {
      state = 'review';
      stateLabel = 'Gentle review';
    } else if (primaryItem && primaryItem.blockId === item.blockId && targetSection === 'lessons') {
      state = 'recommended';
      stateLabel = completedCount === 0 ? 'Start here' : 'Recommended next';
    }
    return {
      ...item,
      state,
      stateLabel,
      isRecommended:
        primaryItem !== null &&
        primaryItem.blockId === item.blockId &&
        targetSection === 'lessons',
    };
  });

  return {
    focusKind,
    statusLabel,
    targetSection,
    primaryBlock: primaryItem ? primaryItem.block : null,
    primaryBlockId: primaryItem ? primaryItem.blockId : null,
    headline,
    rationale,
    ctaLabel,
    secondaryAction,
    completedCount,
    totalBlocks,
    totalXp,
    percentComplete,
    estimatedMinutes: targetSection === 'quiz' ? 8 : 5,
    blockCards,
  };
}

export function buildCalmSyllabusGroups({
  units = [],
  chapters = [],
  isTripleScience = true,
  fallbackUnitTitle = 'Unit 1 · Forces and Motion',
  fallbackChapterTitle = 'Movement and Position',
} = {}) {
  if (!Array.isArray(units) || units.length === 0) {
    return [
      {
        id: 'fallback-unit-1',
        label: fallbackUnitTitle,
        items: [{ id: CHAPTER_1_ID, label: fallbackChapterTitle }],
      },
    ];
  }
  return units.map((u) => {
    const unitChapters = (Array.isArray(chapters) ? chapters : [])
      .filter((c) => c.unit_id === u.id)
      .filter((c) => {
        if (isTripleScience) return true;
        const sps = c.specification_points || [];
        return sps.length === 0 || sps.some((sp) => !sp.is_physics_only);
      });
    return {
      id: u.id,
      label: u.title,
      items: unitChapters.map((ch) => ({ id: ch.id, label: ch.title })),
    };
  });
}

export function getCalmDashboardTitle({
  viewMode = 'focus',
  activeSection = 'lessons',
  chapterTitle = 'Movement and Position',
} = {}) {
  if (viewMode === 'focus') {
    return "Today's Focus | EDUVLE";
  }
  const sectionLabels = {
    lessons: 'Active Study',
    practicals: 'Ramp Lab Practical',
    worksheets: 'Worksheet Viewer',
    quiz: 'Retrieval Quiz',
  };
  const label = sectionLabels[activeSection] || 'Active Study';
  return `${label}: ${chapterTitle} | EDUVLE`;
}
