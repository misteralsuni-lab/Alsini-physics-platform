# EDUVLE Reusable Architecture Spec: Interactive Graph Plotting & Master Plotting Equation

- **Target System:** Alsini Physics Platform (EDUVLE)
- **Scope:** Reusable across Edexcel IGCSE Physics (4XPH1) practicals and lesson blocks that involve plotting graphs (`d-t`, `v-t`, and chapter-specific practical graphs across Units 1-8)
- **Boundary Compliance:** Strictly adheres to **ADR-0005 (Strict Specification-Boundary Fidelity)** and **ADR-0006 (Student Scannability Standard)**: zero out-of-spec terms, units, or formulas per chapter, stacked `\dfrac` LaTeX, and zero em dashes in student-facing copy.

---

## 1. The Master Plotting Equation (Any Axis, Any Edexcel Grid)

Every Edexcel exam graph paper grid is a uniform orthogonal grid divided into **major blocks** (each containing $k$ minor/small squares, typically $k = 5$ or $k = 10$).

For **any physical quantity** $q$ on either the horizontal ($x$) or vertical ($y$) axis:

$$n_{\text{small}} = \dfrac{q - q_{\min}}{\Delta q_{\text{small}}}$$

where:
- $q$ is the physical data value from the Results Table (for example, $t = 1.33\text{ s}$ or $s = 0.80\text{ m}$).
- $q_{\min}$ is the axis origin value (usually $0$).
- $\Delta q_{\text{small}} = \dfrac{\Delta q_{\text{major}}}{k}$ is the physical value of **one small square** (where $\Delta q_{\text{major}}$ is one major grid step and $k$ is the number of small squares per major block).
- $n_{\text{small}}$ is the exact grid position in small squares from the origin.

### Inverse Small-Square to Physical Value Conversion

$$q = q_{\min} + n_{\text{small}} \cdot \Delta q_{\text{small}}$$

### Screen / SVG Pixel Mapping (Deterministic)
Given plot box origin $(X_0, Y_0)$, dimensions $(W, H)$, and total small squares $(N_x, N_y)$:

$$p_x(x) = X_0 + \left(\dfrac{n_{\text{small}, x}}{N_x}\right) W = X_0 + \left(\dfrac{x - x_{\min}}{x_{\max} - x_{\min}}\right) W$$

$$p_y(y) = Y_0 + H - \left(\dfrac{n_{\text{small}, y}}{N_y}\right) H = Y_0 + H - \left(\dfrac{y - y_{\min}}{y_{\max} - y_{\min}}\right) H$$

### Inverse Cursor Readout (Hover / Click-to-Plot)

$$x = x_{\min} + \left(\dfrac{p_x - X_0}{W}\right)(x_{\max} - x_{\min}), \qquad y = y_{\min} + \left(\dfrac{Y_0 + H - p_y}{H}\right)(y_{\max} - y_{\min})$$

---

## 2. Automatic Edexcel Scale Selection Rule ($\ge 50\%$ Grid Coverage)

To satisfy Edexcel AO3 mark-scheme scale rules automatically for any dataset:
1. Restrict $\Delta q_{\text{major}}$ to clean exam-friendly intervals: $\{1, 2, 5\} \times 10^m$ (never awkward $3, 7, 9$ scales).
2. Choose the smallest clean $\Delta q_{\text{major}}$ such that:
   - $q_{\max,\text{axis}} \ge q_{\max,\text{data}}$ (all data points and anomalies fit inside the grid), AND
   - $\dfrac{q_{\max,\text{data}} - q_{\min}}{q_{\max,\text{axis}} - q_{\min}} \ge 0.50$ (plotted points span at least **half** of both axes).

---

## 3. Edexcel AO3 Tolerance & Grading Contract

- **Point Plotting Mark:** A student-plotted `x` cross is marked correct if it falls within **$\pm 0.5$ small squares** on both axes (configurable to $\pm 1.0$ small square for touch/tablet accessibility):
  $$|n_{\text{small}, x}^{\text{student}} - n_{\text{small}, x}^{\text{target}}| \le \tau \quad \text{and} \quad |n_{\text{small}, y}^{\text{student}} - n_{\text{small}, y}^{\text{target}}| \le \tau$$
- **Anomaly Handling Mark:** Off-curve outliers are plotted in `#FF6B35` strictly inside SVG coordinate space `(ax, ay)`. Activating an anomaly draws a solid `#FF6B35` **Edexcel Exam Circle Ring**, omits it from the row mean, and triggers instant recalculation of mean, derived columns, and best-fit trend.
- **Best-Fit Line / Curve:** Computed strictly from non-excluded, non-anomalous points (linear regression $y = mx + c$ for linear relationships or kinematic/model curve for non-linear relationships such as $d\text{-}t$).

---

## 4. Integration Pattern Across EDUVLE Lessons & Practicals

1. **Shared Utility (`frontend/src/lib/eduvleGraphMath.js`):** Exports `selectExamScale()`, `valueToSmallSquares()`, `smallSquaresToValue()`, `smallSquaresToPixel()`, `valueToPixel()`, `pixelToValue()`, `isPointWithinSmallSquareTolerance()`, and `evaluateStudentPlot()`.
2. **Reusable Component (`frontend/src/components/practical/ExamGridPlotter.jsx`):** Accepts chapter-agnostic `{ xAxis, yAxis, dataPoints, anomalyPoints, bestFitPoints, toleranceSmallSquares }` props and renders the EDUVLE dark-studio exam grid (`#050505` canvas, `#00D4AA` major `5x5` gridlines, `#A79BFF` best-fit curve, `#FF6B35` SVG-locked anomalies).
3. **Interactive Learning Cue:** Displays the live **Master Plotting Equation** in stacked KaTeX `\dfrac` form as students hover or tap the grid so students internalize how to convert any table reading into exact small-square counts on paper exams.
4. **Two-Stage Practical Audit Rule:** Apparatus setup errors gate `Release Car` (Stage 1); data-analysis checks (plotting points, circling anomalies, best-fit trend) always occur **post-run** after data is collected (Stage 2).
