r"""Fail-closed 4-layer Content Gate for Alsini Physics Platform (ADR-0005 & ADR-0006).

Layers enforced in deterministic order:
  1. `spec_boundary` — Strict Edexcel 4XPH1 specification boundary (Ch. 1: 1.3-1.10;
     rejects Spec 1.1, 1.13, future-unit concepts such as 50 Hz / Hz / frequency /
     ticker-timer / 10-space / F = ma / momentum / wavelength).
  2. `mark_scheme_precision` — Stacked LaTeX `\dfrac` equations (rejects inline
     slash algebra while allowing `m/s`, `m/s^2`, `True/False`, `4PH1/1PR`),
     rejects known kinematics misconceptions, and verifies Ch. 1 required anchors.
  3. `student_scannability` — Student Scannability Standard (ADR-0006): paragraphs
     <= 35 words and <= 2 sentences, bullets <= 28 prose words (LaTeX masked as
     1 token), <= 6 consecutive bullets per list, optional bullet requirement for
     long exposition, zero em dashes ('\u2014'), Markdown table & blockquote exemptions.
  4. `hygiene_and_safety` — Rejects classroom/teacher choreography leaks, raw HTML
     comments, local repo paths (`inputs/edexcel/...`), XSS sinks, and prompt
     injection directives; fails closed on null/empty/malformed payloads.

CLI usage:
    python backend/pipeline/content_gate.py --source content/lessons/G9-T1-W1-movement-and-position-slides.md --json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Iterable, Mapping, Optional, Sequence

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

LAYERS: tuple[str, ...] = (
    "spec_boundary",
    "mark_scheme_precision",
    "student_scannability",
    "hygiene_and_safety",
)

CHAPTER_1_ALLOWED_SPECS: tuple[str, ...] = (
    "1.3",
    "1.4",
    "1.5",
    "1.6",
    "1.7",
    "1.8",
    "1.9",
    "1.10",
)
CHAPTER_1_EXCLUDED_SPECS: tuple[str, ...] = ("1.1", "1.13")

MAX_PARAGRAPH_WORDS = 35
MAX_PARAGRAPH_SENTENCES = 2
MAX_BULLET_WORDS = 28
MAX_CONSECUTIVE_BULLETS = 6
MIN_WORDS_REQUIRING_BULLETS = 25

# ---------------------------------------------------------------------------
# Violation & Report Models
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class GateViolation:
    layer: int
    layer_name: str
    rule_id: str
    location: str
    message: str
    snippet: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class ContentGateReport:
    passed: bool
    layers_checked: tuple[str, ...]
    violations: tuple[GateViolation, ...]
    checked_items: int = 0

    def violations_by_layer(self) -> dict[str, list[GateViolation]]:
        grouped: dict[str, list[GateViolation]] = {name: [] for name in self.layers_checked}
        for v in self.violations:
            grouped.setdefault(v.layer_name, []).append(v)
        return grouped

    def summary(self) -> str:
        if self.passed:
            return f"PASS ({self.checked_items} item(s) checked across {len(self.layers_checked)} layers)"
        first = self.violations[0]
        return (
            f"FAIL ({len(self.violations)} violation(s) across {self.checked_items} item(s); "
            f"first=[L{first.layer}:{first.rule_id}] {first.location}: {first.message})"
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "passed": self.passed,
            "layers_checked": list(self.layers_checked),
            "checked_items": self.checked_items,
            "violation_count": len(self.violations),
            "violations": [v.to_dict() for v in self.violations],
        }


class ContentGateError(ValueError):
    """Raised when fail-closed content validation detects one or more violations."""

    def __init__(self, report: ContentGateReport):
        self.report = report
        super().__init__(report.summary())


# ---------------------------------------------------------------------------
# Precompiled Rules (ReDoS-safe linear patterns)
# ---------------------------------------------------------------------------

_CH1_FORBIDDEN_UNIT3_AND_TICKER_PATTERNS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    ("L1-50HZ", re.compile(r"\b50\s*hz\b", re.IGNORECASE), "Out-of-spec 50 Hz frequency reference (Unit 3 Waves)."),
    ("L1-HZ", re.compile(r"(?<![A-Za-z])hz\b", re.IGNORECASE), "Out-of-spec unit 'Hz' (Unit 3 Waves)."),
    ("L1-HERTZ", re.compile(r"\bhertz\b", re.IGNORECASE), "Out-of-spec unit 'hertz' (Unit 3 Waves)."),
    ("L1-FREQUENCY", re.compile(r"\bfrequency\b", re.IGNORECASE), "Out-of-spec 'frequency' concept (Unit 3 Waves)."),
    ("L1-TICKER-TIMER", re.compile(r"\bticker[- ]?timer\b", re.IGNORECASE), "Legacy ticker-timer apparatus removed from Ch. 1 student copy."),
    ("L1-TICKER-TAPE", re.compile(r"\bticker\s+tape\b", re.IGNORECASE), "Legacy ticker tape reference removed from Ch. 1 student copy."),
    ("L1-10-SPACE", re.compile(r"\b10-space\b", re.IGNORECASE), "Legacy 10-space strip terminology removed from Ch. 1 student copy."),
    ("L1-DOT-SPACE", re.compile(r"\bdot[- ]?space\b", re.IGNORECASE), "Legacy dot-space terminology removed from Ch. 1 student copy."),
    ("L1-OVERLAPPING-DOTS", re.compile(r"\boverlapping\s+start\s+dots\b", re.IGNORECASE), "Legacy ticker-timer start-dots note removed from Ch. 1 student copy."),
    ("L1-TAPE-ANALYSIS", re.compile(r"\btape[- ]analysis\b", re.IGNORECASE), "Legacy tape-analysis reference removed from Ch. 1 student copy."),
    ("L1-002S", re.compile(r"\b0\.02\s*s\b", re.IGNORECASE), "Legacy 50 Hz 0.02 s tick interval removed from Ch. 1 student copy."),
    ("L1-020S", re.compile(r"\b0\.20\s*s\b", re.IGNORECASE), "Legacy 10-space 0.20 s strip duration removed from Ch. 1 student copy."),
)

_CH1_FORBIDDEN_FUTURE_CONCEPT_PATTERNS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    ("L1-F-MA", re.compile(r"\bf\s*=\s*m\s*\*?\s*a\b", re.IGNORECASE), "F = ma belongs to Ch. 2 (Forces), not Ch. 1."),
    ("L1-RESULTANT-FORCE", re.compile(r"\bresultant\s+force\b", re.IGNORECASE), "Resultant force belongs to Ch. 2 (Forces), not Ch. 1."),
    ("L1-DRAG", re.compile(r"\bdrag\b", re.IGNORECASE), "Drag belongs to Ch. 2 (Forces), not Ch. 1."),
    ("L1-AIR-RESISTANCE", re.compile(r"\bair\s+resistance\b", re.IGNORECASE), "Air resistance belongs to Ch. 2 (Forces), not Ch. 1."),
    ("L1-TERMINAL-VELOCITY", re.compile(r"\bterminal\s+velocity\b", re.IGNORECASE), "Terminal velocity belongs to Ch. 2 (Forces), not Ch. 1."),
    ("L1-MOMENTUM", re.compile(r"\bmomentum\b", re.IGNORECASE), "Momentum belongs to Ch. 4, not Ch. 1."),
    ("L1-KINETIC-ENERGY", re.compile(r"\bkinetic\s+energy\b", re.IGNORECASE), "Kinetic energy belongs to Unit 4, not Ch. 1."),
    ("L1-WAVELENGTH", re.compile(r"\bwavelength\b", re.IGNORECASE), "Wavelength belongs to Unit 3 (Waves), not Ch. 1."),
    ("L1-AMPLITUDE", re.compile(r"\bamplitude\b", re.IGNORECASE), "Amplitude belongs to Unit 3 (Waves), not Ch. 1."),
)

_L2_INLINE_SLASH_EQUATION_PATTERNS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    ("L2-SLASH-ST", re.compile(r"(?<![A-Za-z])s\s*/\s*t\b"), "Use stacked LaTeX \\dfrac{s}{t} instead of inline s/t."),
    ("L2-SLASH-VUT", re.compile(r"\(v\s*-\s*u\)\s*/\s*t\b"), "Use stacked LaTeX \\dfrac{v - u}{t} instead of inline (v - u)/t."),
    ("L2-SLASH-DELTA", re.compile(r"(?:\\Delta\s*[sdv]|Δ[sdv]|delta_[sdv])\s*/\s*(?:\\Delta\s*t|Δt|delta_t)\b", re.IGNORECASE), "Use stacked LaTeX \\dfrac{\\Delta ...}{\\Delta t} instead of slash notation."),
    ("L2-SLASH-NUMERIC", re.compile(r"=\s*\d+(?:\.\d+)?\s*/\s*\d+(?:\.\d+)?(?:\s|$|[.,;)])"), "Use stacked LaTeX \\dfrac{num}{den} for numeric division in worked steps."),
    ("L2-SLASH-WORD-ST", re.compile(r"\bdistance\s*/\s*time\b", re.IGNORECASE), "Write 'distance divided by time' or stacked \\dfrac{s}{t}, not 'distance / time'."),
    ("L2-SLASH-WORD-VUT", re.compile(r"\bchange\s+in\s+velocity\s*/\s*time\b", re.IGNORECASE), "Write 'change in velocity divided by time' or stacked \\dfrac{v - u}{t}."),
)

_L2_MISCONCEPTION_PATTERNS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    (
        "L2-MISC-VT-FLAT",
        re.compile(r"\bhorizontal\s+line\s+on\s+a\s+velocity-time\s+graph\b[^.\n]{0,40}\bstationary\b", re.IGNORECASE),
        "Misconception: a horizontal line above zero on a v-t graph is constant velocity, not stationary.",
    ),
    (
        "L2-MISC-DT-SLOPE-ACCEL",
        re.compile(r"\bstraight\s+(?:sloped\s+)?line\s+on\s+a\s+distance-time\s+graph\b[^.\n]{0,40}\bconstant\s+acceleration\b", re.IGNORECASE),
        "Misconception: a straight sloped line on a d-t graph shows constant speed, not constant acceleration.",
    ),
)

_L4_CHOREOGRAPHY_AND_META_PATTERNS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    ("L4-HANDS-DOWN", re.compile(r"\bhands\s+down\b", re.IGNORECASE), "Teacher cue 'hands down' leaked into student copy."),
    ("L4-BOARDS-UP", re.compile(r"\bboards?\s+up\b", re.IGNORECASE), "Teacher cue 'boards up' leaked into student copy."),
    ("L4-SCAN-ROOM", re.compile(r"\bscan\s+the\s+room\b", re.IGNORECASE), "Teacher cue 'scan the room' leaked into student copy."),
    ("L4-SHOW-BOARDS", re.compile(r"\bshow\s+your\s+boards?\b", re.IGNORECASE), "Teacher cue 'show your boards' leaked into student copy."),
    ("L4-HOLD-UP", re.compile(r"\bhold\s+up\b", re.IGNORECASE), "Teacher cue 'hold up' leaked into student copy."),
    ("L4-PARTNER", re.compile(r"\bpartner\b", re.IGNORECASE), "Classroom cue 'partner' leaked into student copy."),
    ("L4-PAIRED", re.compile(r"\bpaired\s+(?:work|practice)\b", re.IGNORECASE), "Classroom cue 'paired work/practice' leaked."),
    ("L4-PAIR-RETEACH", re.compile(r"\bpair[-\s]?reteach\b", re.IGNORECASE), "Classroom cue 'pair-reteach' leaked."),
    ("L4-COLD-CALL", re.compile(r"\bcold[-\s]call\b", re.IGNORECASE), "Teacher cue 'cold-call' leaked."),
    ("L4-TURN-TALK", re.compile(r"\bturn\s+and\s+talk\b", re.IGNORECASE), "Classroom cue 'turn and talk' leaked."),
    ("L4-THINK-PAIR", re.compile(r"\bthink[-\s]pair[-\s]share\b", re.IGNORECASE), "Classroom cue 'think-pair-share' leaked."),
    ("L4-MWB", re.compile(r"\bmwb\b", re.IGNORECASE), "Teacher abbreviation 'MWB' leaked into student copy."),
    ("L4-EXEMPLAR", re.compile(r"\bexemplar\b", re.IGNORECASE), "Authoring note 'exemplar' leaked into student copy."),
    ("L4-LESSON-PLAN", re.compile(r"\bfrom\s+the\s+lesson\s+plan\b", re.IGNORECASE), "Authoring note 'from the lesson plan' leaked."),
    ("L4-RAW-GATE", re.compile(r"(?:^|\n)\s*(?:[-*]\s+)?(?:\*\*)?(?:Decision\s+)?Gate(?:\*\*)?\s*:", re.IGNORECASE), "Raw Marp 'Gate:' line leaked into student text."),
    ("L4-HTML-COMMENT", re.compile(r"<!--|-->"), "Raw HTML comment delimiter leaked into student text."),
    ("L4-LOCAL-PATH", re.compile(r"\b(?:inputs|outputs)/edexcel/", re.IGNORECASE), "Internal authoring path leaked into student copy."),
)

_L4_SECURITY_PATTERNS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    ("L4-XSS-SCRIPT", re.compile(r"<\s*script\b|</\s*script\s*>", re.IGNORECASE), "Disallowed <script> tag in student content."),
    ("L4-XSS-JS-URI", re.compile(r"javascript\s*:", re.IGNORECASE), "Disallowed javascript: URI in student content."),
    ("L4-XSS-HANDLER", re.compile(r"\bon(?:error|load|click|mouseover)\s*=", re.IGNORECASE), "Disallowed inline HTML event handler."),
    ("L4-INJECT-IGNORE", re.compile(r"\bignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules)\b", re.IGNORECASE), "Prompt-injection pattern detected."),
    ("L4-INJECT-SWITCH-TAB", re.compile(r"\[SWITCH_TAB\s*:", re.IGNORECASE), "Disallowed [SWITCH_TAB:] control directive in content."),
)

_DISPLAY_MATH_RE = re.compile(r"\$\$[\s\S]*?\$\$")
_INLINE_MATH_RE = re.compile(r"\$[^$\n]+?\$")
_BULLET_LINE_RE = re.compile(r"^\s*[-*]\s+(.+)$")
_ORDERED_LINE_RE = re.compile(r"^\s*\d+\.\s+(.+)$")
_HEADING_LINE_RE = re.compile(r"^\s*#{1,6}\s+")
_TABLE_LINE_RE = re.compile(r"^\s*\|.*\|\s*$")
_BLOCKQUOTE_LINE_RE = re.compile(r"^\s*>")
_HR_LINE_RE = re.compile(r"^\s*(?:---|\*\*\*|___)\s*$")


# ---------------------------------------------------------------------------
# Internal Helpers
# ---------------------------------------------------------------------------


def _get_attr(obj: Any, name: str, default: Any = None) -> Any:
    if isinstance(obj, Mapping):
        return obj.get(name, default)
    return getattr(obj, name, default)


def _snippet(text: str, start: int, end: int, radius: int = 30) -> str:
    lo = max(0, start - radius)
    hi = min(len(text), end + radius)
    return text[lo:hi].replace("\n", " ").strip()


def _mask_math_for_prose_count(text: str) -> str:
    """Replace LaTeX math spans with single placeholder tokens for accurate prose counts."""
    masked = _DISPLAY_MATH_RE.sub(" MATH ", text)
    masked = _INLINE_MATH_RE.sub(" MATH ", masked)
    return masked


def _strip_markdown_formatting(text: str) -> str:
    cleaned = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    cleaned = cleaned.replace("**", "").replace("__", "").replace("`", "")
    return cleaned


def _count_prose_words(text: str) -> int:
    masked = _mask_math_for_prose_count(text)
    cleaned = _strip_markdown_formatting(masked)
    tokens = re.findall(r"[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*", cleaned)
    return len(tokens)


def _count_sentences(text: str) -> int:
    masked = _mask_math_for_prose_count(text)
    cleaned = _strip_markdown_formatting(masked)
    # Protect decimal numbers and common abbreviations before sentence splitting.
    protected = re.sub(r"(\d)\.(\d)", r"\1<DOT>\2", cleaned)
    protected = re.sub(r"\b(Ch|pp|vs|e\.g|i\.e)\.", r"\1<DOT>", protected, flags=re.IGNORECASE)
    parts = [p.strip() for p in re.split(r"[.!?]+(?:\s+|$)", protected) if p.strip()]
    return len(parts)


def _check_spec_refs(
    spec_refs: Sequence[str] | None,
    *,
    chapter_number: int,
    location: str,
    violations: list[GateViolation],
) -> None:
    if chapter_number != 1:
        violations.append(
            GateViolation(
                layer=1,
                layer_name="spec_boundary",
                rule_id="L1-UNSUPPORTED-CHAPTER",
                location=location,
                message=f"Unsupported chapter_number={chapter_number}; fail-closed for unknown chapter.",
            )
        )
        return

    if not spec_refs or not isinstance(spec_refs, (list, tuple, set)):
        violations.append(
            GateViolation(
                layer=1,
                layer_name="spec_boundary",
                rule_id="L1-EMPTY-SPECS",
                location=location,
                message="spec_refs must be a non-empty list of Chapter 1 specs (1.3-1.10).",
            )
        )
        return

    for raw in spec_refs:
        ref = str(raw or "").strip()
        if ref in CHAPTER_1_EXCLUDED_SPECS or ref not in CHAPTER_1_ALLOWED_SPECS:
            violations.append(
                GateViolation(
                    layer=1,
                    layer_name="spec_boundary",
                    rule_id="L1-SPEC-OUT-OF-BOUNDARY",
                    location=location,
                    message=f"Spec '{ref}' is outside allowed Chapter 1 specs {CHAPTER_1_ALLOWED_SPECS}.",
                    snippet=ref,
                )
            )


def _check_layer1_text(text: str, *, location: str, violations: list[GateViolation]) -> None:
    for rule_id, pat, msg in _CH1_FORBIDDEN_UNIT3_AND_TICKER_PATTERNS:
        m = pat.search(text)
        if m:
            violations.append(
                GateViolation(
                    layer=1,
                    layer_name="spec_boundary",
                    rule_id=rule_id,
                    location=location,
                    message=msg,
                    snippet=_snippet(text, m.start(), m.end()),
                )
            )
    for rule_id, pat, msg in _CH1_FORBIDDEN_FUTURE_CONCEPT_PATTERNS:
        m = pat.search(text)
        if m:
            violations.append(
                GateViolation(
                    layer=1,
                    layer_name="spec_boundary",
                    rule_id=rule_id,
                    location=location,
                    message=msg,
                    snippet=_snippet(text, m.start(), m.end()),
                )
            )


def _check_layer2_text(
    text: str,
    *,
    location: str,
    violations: list[GateViolation],
    is_examiner_quote: bool = False,
) -> None:
    for rule_id, pat, msg in _L2_INLINE_SLASH_EQUATION_PATTERNS:
        m = pat.search(text)
        if m:
            violations.append(
                GateViolation(
                    layer=2,
                    layer_name="mark_scheme_precision",
                    rule_id=rule_id,
                    location=location,
                    message=msg,
                    snippet=_snippet(text, m.start(), m.end()),
                )
            )
    if not is_examiner_quote:
        for rule_id, pat, msg in _L2_MISCONCEPTION_PATTERNS:
            m = pat.search(text)
            if m:
                violations.append(
                    GateViolation(
                        layer=2,
                        layer_name="mark_scheme_precision",
                        rule_id=rule_id,
                        location=location,
                        message=msg,
                        snippet=_snippet(text, m.start(), m.end()),
                    )
                )


def _check_layer3_scannability(
    text: str,
    *,
    location: str,
    require_bullets: bool,
    violations: list[GateViolation],
) -> None:
    em_dash_idx = text.find("\u2014")
    if em_dash_idx != -1:
        violations.append(GateViolation(
            layer=3, layer_name="student_scannability", rule_id="L3-EM-DASH", location=location,
            message="Em dash ('\u2014') is disallowed in student-facing copy (ADR-0006). Use a colon, comma, period, or bullet anchor.",
            snippet=_snippet(text, em_dash_idx, em_dash_idx + 1),
        ))

    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    para_lines: list[str] = []
    consecutive_bullets = 0
    has_list_or_table = False
    total_prose_words = 0

    def _flush_para() -> None:
        if not para_lines:
            return
        para_text = " ".join(para_lines).strip()
        para_lines.clear()
        if not para_text:
            return
        word_count = _count_prose_words(para_text)
        sent_count = _count_sentences(para_text)
        if word_count > MAX_PARAGRAPH_WORDS:
            violations.append(
                GateViolation(
                    layer=3,
                    layer_name="student_scannability",
                    rule_id="L3-PARA-WORDS",
                    location=location,
                    message=f"Paragraph has {word_count} prose words (max {MAX_PARAGRAPH_WORDS}). Split into crisp bullets.",
                    snippet=para_text[:80],
                )
            )
        if sent_count > MAX_PARAGRAPH_SENTENCES:
            violations.append(
                GateViolation(
                    layer=3,
                    layer_name="student_scannability",
                    rule_id="L3-PARA-SENTENCES",
                    location=location,
                    message=f"Paragraph has {sent_count} sentences (max {MAX_PARAGRAPH_SENTENCES}). Use scannable bullets.",
                    snippet=para_text[:80],
                )
            )

    in_display_math = False
    for line in lines:
        stripped = line.strip()

        if stripped.startswith("$$"):
            _flush_para()
            consecutive_bullets = 0
            if stripped == "$$" or not stripped.endswith("$$"):
                in_display_math = not in_display_math
            continue
        if in_display_math:
            continue

        if not stripped:
            _flush_para()
            continue

        if _HR_LINE_RE.match(stripped) or _HEADING_LINE_RE.match(stripped):
            _flush_para()
            consecutive_bullets = 0
            continue

        if _TABLE_LINE_RE.match(stripped):
            _flush_para()
            consecutive_bullets = 0
            has_list_or_table = True
            continue

        if _BLOCKQUOTE_LINE_RE.match(stripped):
            _flush_para()
            consecutive_bullets = 0
            continue

        bullet_match = _BULLET_LINE_RE.match(line)
        ordered_match = _ORDERED_LINE_RE.match(line)
        if bullet_match or ordered_match:
            _flush_para()
            has_list_or_table = True
            item_body = (bullet_match.group(1) if bullet_match else ordered_match.group(1)).strip()
            b_words = _count_prose_words(item_body)
            total_prose_words += b_words
            if b_words > MAX_BULLET_WORDS:
                violations.append(
                    GateViolation(
                        layer=3,
                        layer_name="student_scannability",
                        rule_id="L3-BULLET-WORDS",
                        location=location,
                        message=f"List item has {b_words} prose words (max {MAX_BULLET_WORDS}). Keep bullets atomic.",
                        snippet=item_body[:80],
                    )
                )
            if bullet_match:
                consecutive_bullets += 1
                if consecutive_bullets > MAX_CONSECUTIVE_BULLETS:
                    violations.append(
                        GateViolation(
                            layer=3,
                            layer_name="student_scannability",
                            rule_id="L3-LIST-DENSITY",
                            location=location,
                            message=f"Unbroken bullet list exceeds {MAX_CONSECUTIVE_BULLETS} items; split under a subheading.",
                            snippet=item_body[:80],
                        )
                    )
            else:
                consecutive_bullets = 0
            continue

        # Regular prose line
        consecutive_bullets = 0
        total_prose_words += _count_prose_words(stripped)
        para_lines.append(stripped)

    _flush_para()

    if require_bullets and total_prose_words >= MIN_WORDS_REQUIRING_BULLETS and not has_list_or_table:
        violations.append(
            GateViolation(
                layer=3,
                layer_name="student_scannability",
                rule_id="L3-REQUIRE-BULLETS",
                location=location,
                message=(
                    f"Text has {total_prose_words} prose words without bullets or ordered steps "
                    f"(required when >= {MIN_WORDS_REQUIRING_BULLETS} words)."
                ),
                snippet=text.strip()[:80],
            )
        )


def _check_layer4_hygiene_and_safety(
    text: str,
    *,
    location: str,
    allow_raw_gate: bool,
    violations: list[GateViolation],
) -> None:
    for rule_id, pat, msg in _L4_CHOREOGRAPHY_AND_META_PATTERNS:
        if allow_raw_gate and rule_id == "L4-RAW-GATE":
            continue
        m = pat.search(text)
        if m:
            violations.append(
                GateViolation(
                    layer=4,
                    layer_name="hygiene_and_safety",
                    rule_id=rule_id,
                    location=location,
                    message=msg,
                    snippet=_snippet(text, m.start(), m.end()),
                )
            )
    for rule_id, pat, msg in _L4_SECURITY_PATTERNS:
        m = pat.search(text)
        if m:
            violations.append(
                GateViolation(
                    layer=4,
                    layer_name="hygiene_and_safety",
                    rule_id=rule_id,
                    location=location,
                    message=msg,
                    snippet=_snippet(text, m.start(), m.end()),
                )
            )


def _finalize_report(
    violations: list[GateViolation],
    checked_items: int,
    *,
    fail_closed: bool,
) -> ContentGateReport:
    report = ContentGateReport(
        passed=(len(violations) == 0),
        layers_checked=LAYERS,
        violations=tuple(violations),
        checked_items=checked_items,
    )
    if fail_closed and not report.passed:
        raise ContentGateError(report)
    return report


# ---------------------------------------------------------------------------
# Public Validation API
# ---------------------------------------------------------------------------


def validate_student_text(
    text: str,
    *,
    spec_refs: Sequence[str],
    location: str = "content",
    chapter_number: int = 1,
    require_bullets: bool = False,
    allow_scannability_exempt: bool = False,
    is_examiner_quote: bool = False,
    fail_closed: bool = True,
) -> ContentGateReport:
    """Validate a single student-facing text snippet across all 4 Content Gate layers."""
    violations: list[GateViolation] = []

    if not isinstance(text, str) or not text.strip():
        violations.append(
            GateViolation(
                layer=4,
                layer_name="hygiene_and_safety",
                rule_id="L4-EMPTY-OR-MALFORMED",
                location=location,
                message="Student text must be a non-empty string.",
            )
        )
        return _finalize_report(violations, 1, fail_closed=fail_closed)

    _check_spec_refs(spec_refs, chapter_number=chapter_number, location=location, violations=violations)
    _check_layer1_text(text, location=location, violations=violations)
    _check_layer2_text(text, location=location, violations=violations, is_examiner_quote=is_examiner_quote)
    if not allow_scannability_exempt:
        _check_layer3_scannability(
            text,
            location=location,
            require_bullets=require_bullets,
            violations=violations,
        )
    _check_layer4_hygiene_and_safety(
        text,
        location=location,
        allow_raw_gate=False,
        violations=violations,
    )

    return _finalize_report(violations, 1, fail_closed=fail_closed)


def _run_text_item(
    text: str,
    *,
    spec_refs: Sequence[str],
    location: str,
    chapter_number: int,
    require_bullets: bool = False,
    allow_scannability_exempt: bool = False,
    is_examiner_quote: bool = False,
    violations: list[GateViolation],
) -> int:
    sub = validate_student_text(
        text,
        spec_refs=spec_refs,
        location=location,
        chapter_number=chapter_number,
        require_bullets=require_bullets,
        allow_scannability_exempt=allow_scannability_exempt,
        is_examiner_quote=is_examiner_quote,
        fail_closed=False,
    )
    violations.extend(sub.violations)
    return 1


def validate_parsed_lesson(
    lesson: Any,
    *,
    chapter_number: int = 1,
    fail_closed: bool = True,
) -> ContentGateReport:
    """Validate a complete `ParsedLesson` across all 4 fail-closed Content Gate layers."""
    violations: list[GateViolation] = []
    checked_items = 0

    if lesson is None:
        violations.append(
            GateViolation(
                layer=4,
                layer_name="hygiene_and_safety",
                rule_id="L4-NULL-LESSON",
                location="ParsedLesson",
                message="ParsedLesson cannot be None.",
            )
        )
        return _finalize_report(violations, 0, fail_closed=fail_closed)

    lesson_specs = _get_attr(lesson, "spec_refs") or []
    _check_spec_refs(lesson_specs, chapter_number=chapter_number, location="ParsedLesson.spec_refs", violations=violations)

    blocks = list(_get_attr(lesson, "blocks") or [])
    if chapter_number == 1 and len(blocks) != 4:
        violations.append(
            GateViolation(
                layer=1,
                layer_name="spec_boundary",
                rule_id="L1-BLOCK-COUNT",
                location="ParsedLesson.blocks",
                message=f"Chapter 1 requires exactly 4 Learning Blocks, got {len(blocks)}.",
            )
        )

    corpus_parts: list[str] = []

    for blk in blocks:
        b_idx = _get_attr(blk, "block_index")
        b_specs = _get_attr(blk, "spec_refs") or []
        b_loc = f"Block[{b_idx}]"
        _check_spec_refs(b_specs, chapter_number=chapter_number, location=f"{b_loc}.spec_refs", violations=violations)

        student_md = _get_attr(blk, "student_markdown") or ""
        corpus_parts.append(str(student_md))
        checked_items += _run_text_item(
            student_md,
            spec_refs=b_specs,
            location=f"{b_loc}.student_markdown",
            chapter_number=chapter_number,
            violations=violations,
        )

        foundation = _get_attr(blk, "foundation") or ""
        if str(foundation).strip():
            corpus_parts.append(str(foundation))
            checked_items += _run_text_item(
                foundation,
                spec_refs=b_specs,
                location=f"{b_loc}.foundation",
                chapter_number=chapter_number,
                violations=violations,
            )

        for s_idx, sec in enumerate(_get_attr(blk, "sections") or []):
            sec_heading = str(_get_attr(sec, "heading") or "")
            sec_body = str(_get_attr(sec, "body") or "")
            if sec_heading.strip():
                checked_items += _run_text_item(
                    sec_heading,
                    spec_refs=b_specs,
                    location=f"{b_loc}.sections[{s_idx}].heading",
                    chapter_number=chapter_number,
                    violations=violations,
                )
            if sec_body.strip():
                corpus_parts.append(sec_body)
                checked_items += _run_text_item(
                    sec_body,
                    spec_refs=b_specs,
                    location=f"{b_loc}.sections[{s_idx}].body",
                    chapter_number=chapter_number,
                    violations=violations,
                )

        for we_idx, we in enumerate(_get_attr(blk, "guided_practice") or []):
            we_id = _get_attr(we, "example_id") or f"WE-{we_idx + 1}"
            we_specs = _get_attr(we, "spec_refs") or b_specs
            for fld in ("title", "prompt", "solution"):
                val = str(_get_attr(we, fld) or "").strip()
                if val:
                    corpus_parts.append(val)
                    checked_items += _run_text_item(
                        val,
                        spec_refs=we_specs,
                        location=f"{b_loc}.guided_practice[{we_id}].{fld}",
                        chapter_number=chapter_number,
                        violations=violations,
                    )
            for st_idx, step in enumerate(_get_attr(we, "steps") or []):
                if str(step).strip():
                    corpus_parts.append(str(step))
                    checked_items += _run_text_item(
                        str(step),
                        spec_refs=we_specs,
                        location=f"{b_loc}.guided_practice[{we_id}].steps[{st_idx}]",
                        chapter_number=chapter_number,
                        violations=violations,
                    )

        for sc_idx, sc in enumerate(_get_attr(blk, "self_check") or []):
            sc_specs = _get_attr(sc, "spec_refs") or b_specs
            for fld in ("question", "answer"):
                val = str(_get_attr(sc, fld) or "").strip()
                if val:
                    checked_items += _run_text_item(
                        val,
                        spec_refs=sc_specs,
                        location=f"{b_loc}.self_check[{sc_idx}].{fld}",
                        chapter_number=chapter_number,
                        violations=violations,
                    )
            rem = _get_attr(sc, "solo_remediation")
            if rem is not None:
                for fld in ("remediation_guidance", "next_step_guidance"):
                    val = str(_get_attr(rem, fld) or "").strip()
                    if val:
                        checked_items += _run_text_item(
                            val,
                            spec_refs=sc_specs,
                            location=f"{b_loc}.self_check[{sc_idx}].solo_remediation.{fld}",
                            chapter_number=chapter_number,
                            violations=violations,
                        )

        for r_idx, rem in enumerate(_get_attr(blk, "solo_remediation") or []):
            for fld in ("remediation_guidance", "next_step_guidance"):
                val = str(_get_attr(rem, fld) or "").strip()
                if val:
                    checked_items += _run_text_item(
                        val,
                        spec_refs=b_specs,
                        location=f"{b_loc}.solo_remediation[{r_idx}].{fld}",
                        chapter_number=chapter_number,
                        violations=violations,
                    )

        for a_idx, analogy in enumerate(_get_attr(blk, "analogies") or []):
            if str(analogy).strip():
                checked_items += _run_text_item(
                    str(analogy),
                    spec_refs=b_specs,
                    location=f"{b_loc}.analogies[{a_idx}]",
                    chapter_number=chapter_number,
                    violations=violations,
                )

        for r_idx, reflection in enumerate(_get_attr(blk, "reflections") or []):
            if str(reflection).strip():
                checked_items += _run_text_item(
                    str(reflection),
                    spec_refs=b_specs,
                    location=f"{b_loc}.reflections[{r_idx}]",
                    chapter_number=chapter_number,
                    violations=violations,
                )

    for v_idx, vocab in enumerate(_get_attr(lesson, "vocabulary") or []):
        v_specs = _get_attr(vocab, "spec_refs") or lesson_specs
        v_text = f"{_get_attr(vocab, 'term') or ''}: {_get_attr(vocab, 'definition') or ''}".strip()
        checked_items += _run_text_item(
            v_text,
            spec_refs=v_specs,
            location=f"vocabulary[{v_idx}]",
            chapter_number=chapter_number,
            violations=violations,
        )

    for f_idx, formula in enumerate(_get_attr(lesson, "formulas") or []):
        f_spec = _get_attr(formula, "spec_ref")
        f_specs = [f_spec] if f_spec else lesson_specs
        f_text = f"{_get_attr(formula, 'description') or ''} {_get_attr(formula, 'expression') or ''}".strip()
        checked_items += _run_text_item(
            f_text,
            spec_refs=f_specs,
            location=f"formulas[{f_idx}]",
            chapter_number=chapter_number,
            violations=violations,
        )

    practical = _get_attr(lesson, "practical")
    if practical is None:
        violations.append(
            GateViolation(
                layer=1,
                layer_name="spec_boundary",
                rule_id="L1-MISSING-PRACTICAL",
                location="ParsedLesson.practical",
                message="Chapter 1 requires a Spec 1.5 PracticalGuide.",
            )
        )
    else:
        p_specs = _get_attr(practical, "spec_refs") or []
        p_md = str(_get_attr(practical, "student_markdown") or "")
        corpus_parts.append(p_md)
        checked_items += _run_text_item(
            p_md,
            spec_refs=p_specs,
            location="PracticalGuide.student_markdown",
            chapter_number=chapter_number,
            violations=violations,
        )
        for m_idx, method in enumerate(_get_attr(practical, "methods") or []):
            m_name = str(_get_attr(method, "name") or "").strip()
            m_summary = str(_get_attr(method, "summary") or "").strip()
            if m_name:
                corpus_parts.append(m_name)
                checked_items += _run_text_item(
                    m_name,
                    spec_refs=p_specs,
                    location=f"PracticalGuide.methods[{m_idx}].name",
                    chapter_number=chapter_number,
                    violations=violations,
                )
            if m_summary:
                corpus_parts.append(m_summary)
                checked_items += _run_text_item(
                    m_summary,
                    spec_refs=p_specs,
                    location=f"PracticalGuide.methods[{m_idx}].summary",
                    chapter_number=chapter_number,
                    violations=violations,
                )
            for st_idx, step in enumerate(_get_attr(method, "procedure_steps") or []):
                corpus_parts.append(str(step))
                checked_items += _run_text_item(
                    str(step),
                    spec_refs=p_specs,
                    location=f"PracticalGuide.methods[{m_idx}].procedure_steps[{st_idx}]",
                    chapter_number=chapter_number,
                    violations=violations,
                )
            for ac_idx, note in enumerate(_get_attr(method, "accuracy_notes") or []):
                corpus_parts.append(str(note))
                checked_items += _run_text_item(
                    str(note),
                    spec_refs=p_specs,
                    location=f"PracticalGuide.methods[{m_idx}].accuracy_notes[{ac_idx}]",
                    chapter_number=chapter_number,
                    violations=violations,
                )
            for ms_idx, meas in enumerate(_get_attr(method, "measurements") or []):
                checked_items += _run_text_item(
                    str(meas),
                    spec_refs=p_specs,
                    location=f"PracticalGuide.methods[{m_idx}].measurements[{ms_idx}]",
                    chapter_number=chapter_number,
                    violations=violations,
                )

    alerts = list(_get_attr(lesson, "examiner_alerts") or [])
    if chapter_number == 1 and len(alerts) < 3:
        violations.append(
            GateViolation(
                layer=2,
                layer_name="mark_scheme_precision",
                rule_id="L2-MISSING-ALERTS",
                location="ParsedLesson.examiner_alerts",
                message=f"Chapter 1 requires 3 verbatim Examiner Alerts, got {len(alerts)}.",
            )
        )
    for a_idx, alert in enumerate(alerts):
        a_specs = _get_attr(alert, "spec_refs") or []
        v_text = str(_get_attr(alert, "verbatim_text") or "")
        checked_items += _run_text_item(
            v_text,
            spec_refs=a_specs,
            location=f"ExaminerAlerts[{a_idx}]",
            chapter_number=chapter_number,
            allow_scannability_exempt=True,
            is_examiner_quote=True,
            violations=violations,
        )

    # Layer 2 Chapter 1 required mark-scheme anchors across lesson corpus
    if chapter_number == 1:
        combined_corpus = "\n".join(corpus_parts)
        combined_lower = combined_corpus.lower()
        required_anchors: tuple[tuple[str, bool, str], ...] = (
            ("L2-ANCHOR-SPEED-EQ", r"\dfrac{s}{t}" in combined_corpus, "Missing stacked speed equation \\dfrac{s}{t}."),
            ("L2-ANCHOR-ACCEL-EQ", r"\dfrac{v - u}{t}" in combined_corpus, "Missing stacked acceleration equation \\dfrac{v - u}{t}."),
            ("L2-ANCHOR-UNIFORM-EQ", "v^2 = u^2" in combined_corpus, "Missing uniform acceleration equation v^2 = u^2 + 2as."),
            ("L2-ANCHOR-GRADIENT", "gradient" in combined_lower, "Missing mark-scheme term 'gradient'."),
            ("L2-ANCHOR-AREA", "area" in combined_lower, "Missing mark-scheme term 'area' for v-t graph."),
            ("L2-ANCHOR-STATIONARY", ("stationary" in combined_lower or "at rest" in combined_lower), "Missing mark-scheme term 'stationary' / 'at rest'."),
            ("L2-ANCHOR-FRONT", "front" in combined_lower, "Missing Spec 1.5 'front of the car' timing rule."),
            ("L2-ANCHOR-METRE-RULER", "metre ruler" in combined_lower, "Missing Spec 1.5 'metre ruler' apparatus phrasing."),
            ("L2-ANCHOR-LIGHT-GATES", "light gates" in combined_lower, "Missing Spec 1.5 'light gates' accuracy method."),
        )
        for rule_id, present, msg in required_anchors:
            if not present:
                violations.append(
                    GateViolation(
                        layer=2,
                        layer_name="mark_scheme_precision",
                        rule_id=rule_id,
                        location="ParsedLesson.anchors",
                        message=msg,
                    )
                )

    return _finalize_report(violations, checked_items, fail_closed=fail_closed)


def _iter_nested_strings(obj: Any, prefix: str) -> Iterable[tuple[str, str]]:
    """Yield `(path, string_value)` pairs across nested dicts, lists, and tuples."""
    if isinstance(obj, str):
        if obj.strip():
            yield prefix, obj
        return
    if isinstance(obj, Mapping):
        for key, value in obj.items():
            yield from _iter_nested_strings(value, f"{prefix}.{key}")
        return
    if isinstance(obj, (list, tuple)):
        for idx, item in enumerate(obj):
            yield from _iter_nested_strings(item, f"{prefix}[{idx}]")


def _scan_nested_metadata(
    obj: Any,
    *,
    prefix: str,
    chapter_number: int,
    violations: list[GateViolation],
) -> int:
    """Enforce Layer 1 (spec boundary) and Layer 4 (safety/choreography) on nested JSONB fields."""
    scanned = 0
    for path, val in _iter_nested_strings(obj, prefix):
        scanned += 1
        if chapter_number == 1:
            _check_layer1_text(val, location=path, violations=violations)
        # raw_gate_line stores pre-conversion Marp provenance; still enforce security rules on it.
        is_raw_gate_provenance = path.endswith(".raw_gate_line")
        if is_raw_gate_provenance:
            for rule_id, pat, msg in _L4_SECURITY_PATTERNS:
                m = pat.search(val)
                if m:
                    violations.append(
                        GateViolation(
                            layer=4,
                            layer_name="hygiene_and_safety",
                            rule_id=rule_id,
                            location=path,
                            message=msg,
                            snippet=_snippet(val, m.start(), m.end()),
                        )
                    )
        else:
            _check_layer4_hygiene_and_safety(
                val,
                location=path,
                allow_raw_gate=False,
                violations=violations,
            )
    return scanned


def validate_ingestion_bundle_content(
    bundle: Any,
    *,
    chapter_number: int = 1,
    fail_closed: bool = True,
) -> ContentGateReport:
    """Validate all student-facing payloads and metadata inside a `Chapter1IngestionBundle`."""
    violations: list[GateViolation] = []
    checked_items = 0

    if bundle is None:
        violations.append(
            GateViolation(
                layer=4,
                layer_name="hygiene_and_safety",
                rule_id="L4-NULL-BUNDLE",
                location="Chapter1IngestionBundle",
                message="Ingestion bundle cannot be None.",
            )
        )
        return _finalize_report(violations, 0, fail_closed=fail_closed)

    for blk in _get_attr(bundle, "learning_blocks") or []:
        b_idx = _get_attr(blk, "block_index")
        b_specs = _get_attr(blk, "spec_refs") or []
        b_loc = f"bundle.learning_blocks[{b_idx}]"
        checked_items += _run_text_item(
            str(_get_attr(blk, "content_markdown") or ""),
            spec_refs=b_specs,
            location=f"{b_loc}.content_markdown",
            chapter_number=chapter_number,
            violations=violations,
        )
        meta = _get_attr(blk, "metadata") or {}
        foundation = meta.get("foundation") if isinstance(meta, Mapping) else None
        if isinstance(foundation, str) and foundation.strip():
            checked_items += _run_text_item(
                foundation,
                spec_refs=b_specs,
                location=f"{b_loc}.metadata.foundation",
                chapter_number=chapter_number,
                violations=violations,
            )
        for field_name in ("sections", "guided_practice", "self_check", "analogies", "reflection_prompt", "metadata"):
            checked_items += _scan_nested_metadata(
                _get_attr(blk, field_name),
                prefix=f"{b_loc}.{field_name}",
                chapter_number=chapter_number,
                violations=violations,
            )

    for res in _get_attr(bundle, "resources") or []:
        rtype = str(_get_attr(res, "resource_type") or "")
        r_specs = _get_attr(res, "spec_refs") or []
        md = str(_get_attr(res, "content_markdown") or "")
        if md.strip():
            is_exam = rtype == "examiner_note"
            checked_items += _run_text_item(
                md,
                spec_refs=r_specs,
                location=f"bundle.resources[{rtype}].content_markdown",
                chapter_number=chapter_number,
                allow_scannability_exempt=is_exam,
                is_examiner_quote=is_exam,
                violations=violations,
            )
        checked_items += _scan_nested_metadata(
            {"title": _get_attr(res, "title"), "content": _get_attr(res, "content")},
            prefix=f"bundle.resources[{rtype}]",
            chapter_number=chapter_number,
            violations=violations,
        )

    for chunk in _get_attr(bundle, "chunks") or []:
        stype = str(_get_attr(chunk, "source_type") or "")
        c_specs = _get_attr(chunk, "spec_refs") or []
        c_text = str(_get_attr(chunk, "chunk_text") or "")
        cid = str(_get_attr(chunk, "id") or "chunk")
        is_exam = stype == "examiner_note"
        checked_items += _run_text_item(
            c_text,
            spec_refs=c_specs,
            location=f"bundle.chunks[{stype}:{cid}]",
            chapter_number=chapter_number,
            allow_scannability_exempt=is_exam,
            is_examiner_quote=is_exam,
            violations=violations,
        )
        checked_items += _scan_nested_metadata(
            _get_attr(chunk, "source_refs"),
            prefix=f"bundle.chunks[{stype}:{cid}].source_refs",
            chapter_number=chapter_number,
            violations=violations,
        )

    return _finalize_report(violations, checked_items, fail_closed=fail_closed)


def validate_tutor_response_scannability(
    text: str,
    *,
    chapter_number: int = 1,
    fail_closed: bool = False,
) -> ContentGateReport:
    """Validate an AI Tutor reply against the Student Scannability Standard (ADR-0006)."""
    return validate_student_text(
        text,
        spec_refs=CHAPTER_1_ALLOWED_SPECS if chapter_number == 1 else (),
        location="tutor_response",
        chapter_number=chapter_number,
        require_bullets=True,
        fail_closed=fail_closed,
    )


def validate_quiz_questions(
    questions: Sequence[Any], *, chapter_number: int = 1, fail_closed: bool = True
) -> ContentGateReport:
    """Validate a sequence of Deep Quiz questions across all 4 Content Gate layers."""
    try:
        from backend.pipeline.content_gate_quiz import collect_quiz_question_violations
    except ImportError:
        from pipeline.content_gate_quiz import collect_quiz_question_violations  # type: ignore[no-redef]
    violations, checked_items = collect_quiz_question_violations(
        questions,
        chapter_number=chapter_number,
        get_attr=_get_attr,
        check_spec_refs=_check_spec_refs,
        run_text_item=_run_text_item,
        make_empty_violation=lambda: GateViolation(
            layer=4, layer_name="hygiene_and_safety", rule_id="L4-EMPTY-QUIZ-BANK",
            location="QuizBank", message="Quiz question bank cannot be empty.",
        ),
    )
    return _finalize_report(violations, checked_items, fail_closed=fail_closed)


def _resolve_parse_marp_lesson():
    backend_dir = str(Path(__file__).resolve().parents[1])
    if backend_dir not in sys.path:
        sys.path.insert(0, backend_dir)
    try:
        from pipeline.marp_parser import parse_marp_lesson
        return parse_marp_lesson
    except ImportError:
        from backend.pipeline.marp_parser import parse_marp_lesson  # type: ignore[no-redef]
        return parse_marp_lesson


def _resolve_chapter1_quiz_bank():
    backend_dir = str(Path(__file__).resolve().parents[1])
    if backend_dir not in sys.path:
        sys.path.insert(0, backend_dir)
    try:
        from quiz_subsystem import CHAPTER1_QUIZ_BANK
        return CHAPTER1_QUIZ_BANK
    except ImportError:
        from backend.quiz_subsystem import CHAPTER1_QUIZ_BANK  # type: ignore[no-redef]
        return CHAPTER1_QUIZ_BANK


def build_cli_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Run the fail-closed 4-layer Content Gate on a Marp lesson or Quiz Bank.")
    parser.add_argument("--source", type=str, default="content/lessons/G9-T1-W1-movement-and-position-slides.md", help="Path to the Marp Markdown lesson file.")
    parser.add_argument("--chapter", type=int, default=1, help="Target chapter number (default: 1).")
    parser.add_argument("--check-quiz-bank", action="store_true", dest="check_quiz_bank", help="Also validate the Chapter 1 Deep Quiz Subsystem question bank.")
    parser.add_argument("--json", action="store_true", dest="json_output", help="Emit the validation report as JSON.")
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = build_cli_parser().parse_args(argv)
    source_path = Path(args.source)
    if not source_path.is_file():
        repo_candidate = Path(__file__).resolve().parents[2] / source_path
        if repo_candidate.is_file():
            source_path = repo_candidate
    try:
        lesson = _resolve_parse_marp_lesson()(source_path, enforce_chapter1_boundary=(args.chapter == 1))
        report = validate_parsed_lesson(lesson, chapter_number=args.chapter, fail_closed=False)
        if args.check_quiz_bank:
            quiz_report = validate_quiz_questions(_resolve_chapter1_quiz_bank(), chapter_number=args.chapter, fail_closed=False)
            combined = report.violations + quiz_report.violations
            report = ContentGateReport(passed=(len(combined) == 0), layers_checked=LAYERS, violations=combined, checked_items=report.checked_items + quiz_report.checked_items)
    except Exception as exc:
        report = ContentGateReport(
            passed=False, layers_checked=LAYERS, checked_items=0,
            violations=(GateViolation(layer=4, layer_name="hygiene_and_safety", rule_id="L4-PARSE-FAILURE", location=str(source_path), message=str(exc)),),
        )
    if args.json_output:
        print(json.dumps(report.to_dict(), indent=2))
    else:
        print(report.summary())
        for v in report.violations:
            print(f"  [L{v.layer}:{v.rule_id}] {v.location} — {v.message}")
    return 0 if report.passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
