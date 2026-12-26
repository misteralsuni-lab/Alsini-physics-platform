import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalmSyllabusGroups,
  buildFallbackChapter1Blocks,
  computeZpdFocusState,
  getCalmDashboardTitle,
} from './zpdFocusLogic.js';

describe('ZPD Focus-First recommendation logic (src/lib/zpdFocusLogic.js)', () => {
  const sampleBlocks = buildFallbackChapter1Blocks();

  it('recommends Part 1 with clean student headings for a fresh learner', () => {
    const state = computeZpdFocusState({
      blocks: sampleBlocks,
      progressByBlockId: {},
      isTeacherMode: false,
      chapterTitle: 'Movement and Position',
    });

    assert.equal(state.focusKind, 'start');
    assert.equal(state.statusLabel, 'Start Here');
    assert.equal(state.targetSection, 'lessons');
    assert.equal(state.primaryBlockId, sampleBlocks[0].id);
    assert.equal(state.ctaLabel, 'Start Part 1');
    assert.equal(state.completedCount, 0);
    assert.equal(state.totalBlocks, 4);
    assert.equal(state.percentComplete, 0);
    assert.equal(state.totalXp, 0);

    // Student Mode strips raw parenthetical spec codes like (1.3, 1.4) and avoids redundant "Start:" prefix
    assert.equal(state.headline.startsWith('Start:'), false);
    assert.equal(state.headline, 'Distance-Time Graphs & Average Speed');
    assert.equal(state.headline.includes('1.3'), false);
    assert.equal(state.blockCards[0].title.includes('1.3'), false);
    assert.equal(state.blockCards[0].specBadge, null);
    assert.equal(state.blockCards[0].isRecommended, true);
  });

  it('preserves spec badges and raw titles in Teacher/Dev Mode', () => {
    const state = computeZpdFocusState({
      blocks: sampleBlocks,
      progressByBlockId: {},
      isTeacherMode: true,
    });

    assert.equal(state.blockCards[0].specBadge, 'Spec 1.3, 1.4');
    assert.equal(state.blockCards[0].title.includes('(1.3, 1.4)'), true);
  });

  it('prioritizes gentle ZPD review when remediation was triggered or score < 80%', () => {
    const progress = {
      [sampleBlocks[0].id]: {
        block_id: sampleBlocks[0].id,
        is_completed: true,
        xp_awarded: 25,
        self_check_score: 100,
      },
      [sampleBlocks[1].id]: {
        block_id: sampleBlocks[1].id,
        is_completed: false,
        status: 'in_progress',
        self_check_score: 50,
        self_check_attempts: 1,
        remediation_triggered: true,
        xp_awarded: 0,
      },
    };

    const state = computeZpdFocusState({
      blocks: sampleBlocks,
      progressByBlockId: progress,
      isTeacherMode: false,
    });

    assert.equal(state.focusKind, 'review');
    assert.equal(state.statusLabel, 'Gentle Review');
    assert.equal(state.primaryBlockId, sampleBlocks[1].id);
    assert.equal(state.ctaLabel, 'Review Part 2');
    assert.equal(state.secondaryAction.section, 'practicals');
    assert.equal(state.completedCount, 1);
    assert.equal(state.totalXp, 25);
    assert.equal(state.percentComplete, 25);
    assert.equal(state.blockCards[1].state, 'review');
  });

  it('advances smoothly to the next uncompleted part after clean completion', () => {
    const progress = {
      [sampleBlocks[0].id]: {
        block_id: sampleBlocks[0].id,
        is_completed: true,
        xp_awarded: 25,
      },
      [sampleBlocks[1].id]: {
        block_id: sampleBlocks[1].id,
        is_completed: true,
        xp_awarded: 25,
      },
    };

    const state = computeZpdFocusState({
      blocks: sampleBlocks,
      progressByBlockId: progress,
      isTeacherMode: false,
    });

    assert.equal(state.focusKind, 'next');
    assert.equal(state.statusLabel, 'Recommended Next');
    assert.equal(state.primaryBlockId, sampleBlocks[2].id);
    assert.equal(state.ctaLabel, 'Continue to Part 3');
    assert.equal(state.completedCount, 2);
    assert.equal(state.totalXp, 50);
    assert.equal(state.percentComplete, 50);
  });

  it('recommends the untimed retrieval quiz once all blocks are complete', () => {
    const progress = Object.fromEntries(
      sampleBlocks.map((b) => [
        b.id,
        { block_id: b.id, is_completed: true, xp_awarded: 25 },
      ])
    );

    const state = computeZpdFocusState({
      blocks: sampleBlocks,
      progressByBlockId: progress,
      isTeacherMode: false,
      chapterTitle: 'Movement and Position',
    });

    assert.equal(state.focusKind, 'retrieval');
    assert.equal(state.targetSection, 'quiz');
    assert.equal(state.ctaLabel, 'Open Retrieval Quiz');
    assert.equal(state.completedCount, 4);
    assert.equal(state.totalXp, 100);
    assert.equal(state.percentComplete, 100);
  });

  it('formats distinct SPA titles for focus and study modes without dev labels', () => {
    assert.equal(
      getCalmDashboardTitle({ viewMode: 'focus' }),
      "Today's Focus | EDUVLE"
    );
    assert.equal(
      getCalmDashboardTitle({
        viewMode: 'study',
        activeSection: 'practicals',
        chapterTitle: 'Movement and Position',
      }),
      'Ramp Lab Practical: Movement and Position | EDUVLE'
    );
  });

  it('provides stacked-fraction formula metadata and zero inline slash formulas in hints', () => {
    const state = computeZpdFocusState({
      blocks: sampleBlocks,
      progressByBlockId: {},
      isTeacherMode: false,
    });
    assert.equal(state.rationale.includes('/'), false);
    for (const card of state.blockCards) {
      assert.equal(card.hint.includes('/'), false);
    }
    assert.equal(state.blockCards[0].formula.num, 's');
    assert.equal(state.blockCards[0].formula.den, 't');
    assert.equal(state.blockCards[1].formula.num, 'v - u');
    assert.equal(state.blockCards[1].formula.den, 't');
  });

  it('builds syllabus groups and respects Triple Science filtering', () => {
    const fallbackGroups = buildCalmSyllabusGroups({ units: [], chapters: [] });
    assert.equal(fallbackGroups.length, 1);
    assert.equal(fallbackGroups[0].items.length, 1);

    const units = [{ id: 'u1', title: 'Unit 1' }];
    const chapters = [
      { id: 'c1', unit_id: 'u1', title: 'Movement', specification_points: [{ id: 's1', is_physics_only: false }] },
      { id: 'c2', unit_id: 'u1', title: 'Triple Only', specification_points: [{ id: 's2', is_physics_only: true }] },
    ];
    const triple = buildCalmSyllabusGroups({ units, chapters, isTripleScience: true });
    assert.equal(triple[0].items.length, 2);

    const doubleAward = buildCalmSyllabusGroups({ units, chapters, isTripleScience: false });
    assert.equal(doubleAward[0].items.length, 1);
    assert.equal(doubleAward[0].items[0].id, 'c1');
  });

  it('never recommends Block 3 Revisit for a fresh guest even when blocks are passed unsorted', () => {
    const shuffled = [sampleBlocks[2], sampleBlocks[3], sampleBlocks[1], sampleBlocks[0]];
    const state = computeZpdFocusState({
      blocks: shuffled,
      progressByBlockId: {},
      isTeacherMode: false,
      chapterTitle: 'Movement and Position',
    });

    assert.equal(state.focusKind, 'start');
    assert.equal(state.primaryBlockId, sampleBlocks[0].id);
    assert.equal(state.headline, 'Distance-Time Graphs & Average Speed');
    assert.equal(state.headline.includes('Revisit'), false);
    assert.equal(state.ctaLabel, 'Start Part 1');
  });

  it('surfaces Block 3 Revisit when a returning learner has saved remediation progress while keeping Block 1 first in blockCards', () => {
    const progress = {
      [sampleBlocks[2].id]: {
        block_id: sampleBlocks[2].id,
        is_completed: false,
        status: 'in_progress',
        self_check_score: 40,
        self_check_attempts: 1,
        remediation_triggered: true,
      },
    };
    const state = computeZpdFocusState({
      blocks: sampleBlocks,
      progressByBlockId: progress,
      isTeacherMode: false,
    });

    assert.equal(state.focusKind, 'review');
    assert.equal(state.primaryBlockId, sampleBlocks[2].id);
    assert.equal(state.headline, 'Revisit: Velocity-Time Graphs: Gradient & Area');
    assert.equal(state.ctaLabel, 'Review Part 3');
    // Quiet "Start from Part 1" link relies on blockCards[0] being Block 1
    assert.equal(state.blockCards[0].blockId, sampleBlocks[0].id);
    assert.equal(state.blockCards[0].blockIndex, 1);
  });
});
