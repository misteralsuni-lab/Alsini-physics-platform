# ADR-0005: Strict Specification-Boundary Fidelity

- **Status:** Accepted
- **Date:** 2026-12-01

## Decision

Enforce strict specification-boundary fidelity across every student-facing Learning Block, Practical, Simulation, Self-Check, and extracted Topic Question: never introduce any physics concept, formula, unit, apparatus, or term unless it is explicitly required by that specific Edexcel specification point or an already-taught prerequisite spec point in the Scheme of Work (for example, never mention `50 Hz` or frequency in Ch. 1 Spec 1.5 because frequency is taught in Unit 3 Waves). This guarantees 100% spec precision, clean automated extraction of spec-bounded topic questions, faster comprehension, and zero extraneous cognitive load.

## Considered Options

- **Textbook enrichment (including future-unit apparatus or terminology for real-world flavor):** Rejected because introducing untaught concepts like `50 Hz` frequency in Unit 1 creates extraneous cognitive load and contaminates automated topic-question extraction with out-of-spec requirements.
- **Strict specification boundary (deferring optional teacher/bench enrichment strictly to Teacher / Dev Mode):** Accepted because students learn only what the specification and SOW prerequisites require, keeping every practice surface and extracted question 100% exam-aligned.
