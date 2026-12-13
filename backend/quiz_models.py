"""Domain dataclasses for the Chapter 1 Deep Quiz Subsystem (ADR-0007)."""
from __future__ import annotations
from dataclasses import dataclass, field
from typing import Any, Literal, Optional
CHAPTER_1_ID = "b95f8fac-355e-4037-bc1f-2d3b2bf77140"

QuestionArchetype = Literal["mcq", "calculation", "structured", "practical_method"]
GradingMode = Literal["deterministic", "rag_examiner", "deterministic_fallback", "legacy"]
UnitKind = Literal["mps", "mps2", "m", "s"]


# ---------------------------------------------------------------------------
# Internal Domain Models (Encapsulated inside Deep Module)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class QuizOption:
    id: str
    label: str
    feedback: str


@dataclass(frozen=True)
class MarkSchemePoint:
    criterion_id: str
    marks: int
    kind: Literal["formula", "substitution", "concept", "accuracy"]
    description: str
    # AND-of-OR pattern groups: every tuple in `match_groups` must have >=1 regex match
    match_groups: tuple[tuple[str, ...], ...] = ()


@dataclass(frozen=True)
class CalculationTarget:
    expected_value: float
    abs_tolerance: float
    unit_kind: UnitKind
    unit_display: str
    accept_positive_with_deceleration: bool = False


@dataclass(frozen=True)
class QuizQuestion:
    question_id: str
    question_index: int
    chapter_id: str
    block_index: int
    block_title: str
    spec_refs: tuple[str, ...]
    ao_tag: Literal["AO1", "AO2", "AO3"]
    command_word: str
    question_type: QuestionArchetype
    max_score: int
    title: str
    question_text: str
    formula_ref: str
    examiner_hint: str
    nudges: tuple[str, ...]
    model_solution: str
    options: tuple[QuizOption, ...] = ()
    correct_option_id: Optional[str] = None
    calculation: Optional[CalculationTarget] = None
    mark_scheme_points: tuple[MarkSchemePoint, ...] = ()


@dataclass(frozen=True)
class QuizGradeSubmission:
    student_id: str
    student_answer: str
    question_id: Optional[str] = None
    question_index: int = 1
    chapter_id: Optional[str] = None
    resource_id: Optional[str] = None
    client_max_score: int = 1
    client_question_text: str = ""


@dataclass
class QuizGradeOutcome:
    question_id: Optional[str]
    question_index: int
    marks_awarded: int
    total_marks: int
    explanation: str
    grading_mode: GradingMode
    model_used: str
    criteria_breakdown: list[dict[str, Any]] = field(default_factory=list)
    model_solution: Optional[str] = None
    sources: list[dict[str, Any]] = field(default_factory=list)
    attempt_saved: bool = False


