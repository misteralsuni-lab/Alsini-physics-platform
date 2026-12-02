# AI System Architecture

---

## AI Ecosystem

The platform contains multiple specialised AI personas. Each has a defined responsibility. Personas share infrastructure (RAG pipeline, embedding service, LLM routing) but have distinct system prompts, behaviours, and output formats.

---

## AI Tutor

**Purpose:** Teach concepts, explain, guide, question, adapt explanations.

**Behaviour:**
- Always Socratic — asks guiding questions rather than giving direct answers
- Uses retrieved curriculum context (RAG) to ground all responses
- Adapts explanation complexity based on student responses
- Cites sources with compact labels (SRC-A12, EQ-03, FIG-04, BLK-01, PRC-01, EXM-01, etc.)
- Detects and addresses misconceptions
- Receives structured live context (tapped graph points/calipers, Guided Practice items, and Simulation trials) via `LearningContext.interactive_state` ([ADR-0002](../adr/0002-direct-context-and-model-tagged-rag.md))
- Coaches practical debriefs using the Edexcel AO3 **VMR (Vary, Measure, Repeat)** framework ([ADR-0004](../adr/0004-client-side-physics-sim-and-vmr-debrief.md))
- Enforces **Strict Specification-Boundary Fidelity** ([ADR-0005](../adr/0005-strict-specification-boundary.md)) and Edexcel 4XPH1 mark-scheme phrasing ([chapter1_markscheme_phrases.md](../research/chapter1_markscheme_phrases.md)) — never introducing out-of-spec future-unit concepts (e.g., never `50 Hz`, frequency, or ticker-timer strips in Ch. 1)
- Replies strictly under the **Student Scannability Standard** ([ADR-0006](../adr/0006-student-scannability-standard.md)): 1-sentence opener ($\le 20$ words), scannable bold-anchor bullets or numbered ordered steps with stacked `\dfrac` fractions, and one Socratic check question — zero walls of prose

---

## AI Examiner

**Purpose:** Mark work, generate feedback, identify misconceptions, recommend improvement.

**Behaviour:**
- Follows Edexcel IGCSE/A-Level mark scheme conventions
- Returns structured feedback: strengths, misconceptions, next steps
- References specification points in feedback
- Calibrates leniency based on question type and student level

---

## AI Learning Coach

**Purpose:** Monitor progress, increase motivation, recommend next learning block, encourage reflection.

**Behaviour:**
- Tracks completion data across blocks and lessons
- Recommends optimal next steps based on mastery and gaps
- Celebrates achievements to maintain motivation
- Prompts metacognitive reflection at natural breakpoints
- Adapts recommendations based on learning pace

---

## AI Teacher Assistant

**Purpose:** Generate reports, analyse misconceptions, suggest interventions, support teachers.

**Behaviour:**
- Aggregates class-level misconception patterns
- Generates human-readable progress reports
- Suggests targeted interventions for common errors
- Identifies students who need additional support
- Provides curriculum-aligned teaching recommendations

---

## Retrieval Rules

- Every AI persona must use RAG
- No persona should answer from memory when curriculum data exists
- Retrieval always precedes generation
- If retrieval returns no relevant context, the persona should express uncertainty rather than fabricate

---

## Citation Policy

Every response must include compact citations.

**Compact format examples:**
- `SRC-A12` — Source chunk A12
- `FIG-04` — Figure/asset 04
- `EQ-03` — Equation 03
- `TAB-01` — Table 01
- `BLK-01` — Learning Block chunk 01
- `PRC-01` — Practical method chunk 01
- `EXM-01` — Examiner Alert chunk 01
- `WE-02` — Worked Example chunk 02

**Display rules:**
- Students see compact references as clickable chips
- Developers can expand citations into full provenance:
  - Original resource
  - Chunk ID and type
  - Similarity score
  - Specification point
  - Page number
  - Asset URL

---

## Guardrails

- Never hallucinate curriculum
- Prefer uncertainty over fabrication
- Always cite retrieved evidence
- Never invent equations
- Never invent specification points
- Never provide answers without explanation
- Never bypass the RAG pipeline for curriculum queries

---

## Future Expansion

**Tool use:**
- Calculator integration for quantitative problems
- Graph plotting and interpretation
- Equation rearrangement assistance

**Memory:**
- Persistent student models that track misconceptions over time
- Long-term knowledge state across sessions

**Planning:**
- Personalised learning pathways
- Adaptive lesson sequencing

**Analytics:**
- Real-time engagement monitoring
- Misconception heatmaps at class level

**Adaptive tutoring:**
- Zone of Proximal Development detection
- Dynamic difficulty adjustment
- Personalised analogy selection

**Personalisation:**
- Student interest profiles for analogy and example selection
- Language complexity adjustment
- Cultural context adaptation
