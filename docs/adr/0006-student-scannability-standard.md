# ADR-0006: Student Scannability Standard

- **Status:** Accepted
- **Date:** 2026-12-02

## Decision

Codify and enforce the **Student Scannability Standard** across all student-facing Learning Blocks, Practical Guides, Worked Examples, Self-Checks, and AI Tutor (`/api/tutor`) responses so Grade 9 students scan, retain, and act on Edexcel physics guidance with minimal extraneous cognitive load:

1. **Paragraph Cap:** Standalone prose paragraphs MUST be **$\le 35$ words** and **$\le 2$ sentences**. Multi-sentence walls of prose are rejected. (Headings, list items, Markdown tables, display math `$$...$$`, and verbatim Edexcel Examiner Report blockquotes `> ...` are exempt.)
2. **Atomic Bold-Anchor Bullets:** Conceptual explanations, graph interpretations, and accuracy tips MUST use crisp bullet points with **$\le 28$ prose words per bullet**, leading with a **bold anchor phrase** (for example, `- **Horizontal line:** The object is stationary (at rest).`). Inline LaTeX blocks (`$...$`, `$$...$$`) count as a single token so stacked fractions never penalize math clarity.
3. **List Density Cap:** Keep unbroken bullet lists to **$\le 6$ consecutive items**; split larger groups under clear subheadings (`### ...`).
4. **Ordered Steps for Procedures & Worked Calculations:** Experimental procedures (Spec `1.5`) and step-by-step worked calculations (`I Do / We Do / You Do`) MUST use numbered ordered steps (`1.`, `2.`, `3.`), with one operation per step.
5. **Stacked LaTeX Fractions Only:** Always write physics formula and worked calculation divisions as stacked LaTeX fractions (`\dfrac{numerator}{denominator}` inline or `\frac{...}{...}` inside `$$...$$`), never inline slash algebra such as `s/t` or `(v - u)/t`. Keep standard Edexcel SI unit notation (`m/s`, `m/s^2`, `m/s²`).
6. **Scannable AI Tutor Replies (`/api/tutor`):** Tutor responses MUST use:
   - A 1-sentence opener ($\le 20$ words).
   - Scannable bullets (max 4 bullets, $\le 25$ words each) for conceptual/graph explanations, OR numbered ordered steps (`1.`, `2.`, `3.`) for calculations, rearrangements, and VMR practical coaching.
   - One concise Socratic check question at the end.
7. **Fail-Closed Automated Enforcement:** `backend/pipeline/content_gate.py` enforces this standard alongside Strict Specification-Boundary Fidelity ([ADR-0005](./0005-strict-specification-boundary.md)) and Edexcel Mark-Scheme Precision ([chapter1_markscheme_phrases.md](../research/chapter1_markscheme_phrases.md)) before any Chapter 1 lesson payload is persisted or embedded into Unified RAG.
8. **Zero Em Dashes (`—`):** Never use Unicode em dashes (`—`) in student-facing UI copy, Learning Blocks, Practicals, Self-Checks, or AI Tutor replies; use colons, commas, periods, or crisp bullet anchors (enforced fail-closed by `content_gate.py` rule `L3-EM-DASH` and ESLint rule `eduvle/no-student-em-dash`).

## Considered Options

- **Unstructured textbook prose paragraphs in Learning Blocks and Tutor replies:** Rejected because long paragraphs increase extraneous cognitive load, bury Edexcel mark-scheme command phrases, and slow mobile/split-pane scanning alongside interactive graphs and simulations.
- **Advisory style guide without automated gate:** Rejected because future Marp edits or parser changes could silently reintroduce prose walls, inline slash equations, or out-of-spec concepts like `50 Hz`; a fail-closed 4-layer gate in `backend/pipeline/content_gate.py` prevents regressions at build and ingestion time.
