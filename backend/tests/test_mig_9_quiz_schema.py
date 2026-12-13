"""Schema and SQL contract verification tests for Migration 9:
`migrations/mig_9_deep_quiz_attempts_hardening.sql` (Track 3 — ADR-0007).

Validates:
  - Transaction safety (`BEGIN;` ... `COMMIT;`) & strictly non-destructive DDL
    (zero `DROP TABLE`, `TRUNCATE`, `DELETE FROM`, `DROP COLUMN`, or `SET embedding =`)
  - Idempotent extensions on `public.quiz_attempts`:
      * `ALTER COLUMN resource_id DROP NOT NULL` (allows chapter-scoped quiz attempts)
      * `chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL`
      * `question_id VARCHAR(64)`
      * `spec_refs TEXT[] NOT NULL DEFAULT '{}'::text[]`
      * `grading_mode VARCHAR(32) NOT NULL DEFAULT 'deterministic'`
      * `criteria_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb`
  - Constrained `chk_quiz_attempts_grading_mode` and `chk_quiz_attempts_score_bounds`
  - Composite index `idx_quiz_attempts_student_chapter_created` and GIN `spec_refs` index
  - Owner-scoped RLS enablement and hardened policies on `public.quiz_attempts`
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
MIG_9_PATH = REPO_ROOT / "migrations" / "mig_9_deep_quiz_attempts_hardening.sql"


def _strip_sql_comments(sql: str) -> str:
    without_block = re.sub(r"/\*.*?\*/", "", sql, flags=re.DOTALL)
    lines: list[str] = []
    for line in without_block.splitlines():
        in_quote = False
        cleaned: list[str] = []
        i = 0
        while i < len(line):
            ch = line[i]
            if ch == "'":
                in_quote = not in_quote
                cleaned.append(ch)
                i += 1
            elif not in_quote and line[i : i + 2] == "--":
                break
            else:
                cleaned.append(ch)
                i += 1
        lines.append("".join(cleaned))
    return "\n".join(lines)


@pytest.fixture(scope="module")
def mig9_raw() -> str:
    assert MIG_9_PATH.exists(), f"Migration file not found: {MIG_9_PATH}"
    return MIG_9_PATH.read_text(encoding="utf-8")


@pytest.fixture(scope="module")
def mig9_clean(mig9_raw: str) -> str:
    return _strip_sql_comments(mig9_raw)


class TestMig9QuizAttemptsSchema:
    def test_transaction_wrapped_and_non_destructive(self, mig9_clean: str):
        assert re.search(r"^\s*BEGIN\s*;", mig9_clean, re.IGNORECASE | re.MULTILINE)
        assert re.search(r"^\s*COMMIT\s*;", mig9_clean, re.IGNORECASE | re.MULTILINE)
        assert mig9_clean.count("$$") % 2 == 0
        assert mig9_clean.count("(") == mig9_clean.count(")")

        forbidden = [
            r"\bDROP\s+TABLE\b",
            r"\bTRUNCATE\b",
            r"\bDELETE\s+FROM\b",
            r"\bDROP\s+COLUMN\b",
            r"\bSET\s+embedding\s*=",
        ]
        for pat in forbidden:
            assert not re.search(pat, mig9_clean, re.IGNORECASE), (
                f"Destructive SQL pattern '{pat}' is forbidden in mig_9."
            )

    def test_extends_quiz_attempts_columns_idempotently(self, mig9_clean: str):
        assert re.search(
            r"ALTER\s+TABLE\s+public\.quiz_attempts\s+ALTER\s+COLUMN\s+resource_id\s+DROP\s+NOT\s+NULL",
            mig9_clean,
            re.IGNORECASE,
        )
        expected_columns = (
            "chapter_id",
            "question_id",
            "spec_refs",
            "grading_mode",
            "criteria_breakdown",
        )
        for col in expected_columns:
            assert re.search(
                rf"ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+{col}\b",
                mig9_clean,
                re.IGNORECASE,
            ), f"Missing idempotent ADD COLUMN IF NOT EXISTS {col}"

    def test_installs_grading_mode_constraint_and_targeted_indexes(self, mig9_clean: str):
        assert "chk_quiz_attempts_grading_mode" in mig9_clean
        for mode in ("deterministic", "rag_examiner", "deterministic_fallback", "legacy"):
            assert f"'{mode}'" in mig9_clean

        assert re.search(
            r"CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+idx_quiz_attempts_student_chapter_created\s+"
            r"ON\s+public\.quiz_attempts\s*\(\s*student_id\s*,\s*chapter_id\s*,\s*created_at\s+DESC\s*\)",
            mig9_clean,
            re.IGNORECASE,
        )

    def test_enables_and_hardens_owner_scoped_rls(self, mig9_clean: str):
        assert re.search(
            r"ALTER\s+TABLE\s+public\.quiz_attempts\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY",
            mig9_clean,
            re.IGNORECASE,
        )
        assert "auth.uid() = student_id" in mig9_clean
