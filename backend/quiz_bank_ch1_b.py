"""Curated Edexcel 4PH1/4XPH1 Chapter 1 Quiz Bank slice (ADR-0005 / ADR-0006)."""
from __future__ import annotations
try:
    from backend.quiz_models import CHAPTER_1_ID, CalculationTarget, MarkSchemePoint, QuizOption, QuizQuestion
except ImportError:
    from quiz_models import CHAPTER_1_ID, CalculationTarget, MarkSchemePoint, QuizOption, QuizQuestion  # type: ignore[no-redef]

CHAPTER1_QUIZ_BANK_BLOCKS_3_4: tuple[QuizQuestion, ...] = (
    # --- BLOCK 3 (Specs 1.7, 1.8, 1.9): v-t Graphs, Gradient & Area ---
    QuizQuestion(
        question_id="ch1-q07",
        question_index=7,
        chapter_id=CHAPTER_1_ID,
        block_index=3,
        block_title="Velocity-Time Graphs, Gradient and Area",
        spec_refs=("1.7",),
        ao_tag="AO1",
        command_word="Identify",
        question_type="mcq",
        max_score=1,
        title="Horizontal Line Above Zero on a v-t Graph",
        question_text=(
            "On a velocity-time graph, a plotted segment is flat and horizontal at "
            "$v = 12\\text{ m/s}$ from $t = 2.0\\text{ s}$ to $t = 6.0\\text{ s}$. "
            "Which statement accurately describes the motion during these $4.0\\text{ s}$?"
        ),
        formula_ref="ch1.vt_gradient",
        examiner_hint=(
            "- **Classic trap:** Check the vertical axis label carefully: $v = 12\\text{ m/s}$ "
            "is velocity, not distance."
        ),
        nudges=(
            "- **Step 1:** Read the velocity value at $2.0\\text{ s}$ and at $6.0\\text{ s}$: both equal $12\\text{ m/s}$.",
            "- **Step 2:** Since $\\Delta v = 0\\text{ m/s}$, acceleration is zero while velocity stays at $12\\text{ m/s}$.",
        ),
        options=(
            QuizOption(
                id="a",
                label="The object is at rest with zero speed",
                feedback="- **Axis trap:** Velocity stays at $12\\text{ m/s}$ (not $0\\text{ m/s}$), so the object keeps moving.",
            ),
            QuizOption(
                id="b",
                label="The object moves at constant velocity of $12\\text{ m/s}$ with zero acceleration",
                feedback="- **Correct:** Zero gradient on a $v$-$t$ line above the axis means constant velocity and zero acceleration.",
            ),
            QuizOption(
                id="c",
                label="The object accelerates uniformly at $12\\text{ m/s}^2$",
                feedback="- **Check slope:** Uniform acceleration requires a non-zero sloped line on a $v$-$t$ graph.",
            ),
            QuizOption(
                id="d",
                label="The object travels a total distance of $12\\text{ m}$",
                feedback="- **Check area:** Distance is area $= 12 \\times (6.0 - 2.0) = 48\\text{ m}$, not $12\\text{ m}$.",
            ),
        ),
        correct_option_id="b",
        model_solution=(
            "- **Reading $v$-$t$:** Velocity remains $12\\text{ m/s}$ and gradient $\\dfrac{\\Delta v}{\\Delta t} = 0$, showing **constant velocity** (zero acceleration)."
        ),
    ),
    QuizQuestion(
        question_id="ch1-q08",
        question_index=8,
        chapter_id=CHAPTER_1_ID,
        block_index=3,
        block_title="Velocity-Time Graphs, Gradient and Area",
        spec_refs=("1.8",),
        ao_tag="AO2",
        command_word="Determine",
        question_type="calculation",
        max_score=3,
        title="Acceleration from Velocity-Time Graph Gradient",
        question_text=(
            "A straight downward-sloping segment on a velocity-time graph passes through "
            "$(10\\text{ s},\\ 24\\text{ m/s})$ and $(16\\text{ s},\\ 6.0\\text{ m/s})$. "
            "Determine the acceleration during this $6.0\\text{ s}$ interval, including the sign and unit."
        ),
        formula_ref="ch1.vt_gradient",
        examiner_hint=(
            "- **Sign convention:** Acceleration equals the $v$-$t$ gradient "
            "$a = \\dfrac{v - u}{t_2 - t_1}$; slowing down gives a negative acceleration."
        ),
        nudges=(
            "- **Step 1:** Compute $\\Delta v = 6.0 - 24 = -18\\text{ m/s}$ and $\\Delta t = 16 - 10 = 6.0\\text{ s}$.",
            "- **Step 2:** Divide $\\Delta v$ by $\\Delta t$ using $a = \\dfrac{\\Delta v}{\\Delta t}$ and include $\\text{m/s}^2$.",
        ),
        calculation=CalculationTarget(
            expected_value=-3.0,
            abs_tolerance=0.05,
            unit_kind="mps2",
            unit_display="m/s^2",
            accept_positive_with_deceleration=True,
        ),
        mark_scheme_points=(
            MarkSchemePoint(
                criterion_id="M1",
                marks=1,
                kind="formula",
                description="- **M1 (Gradient Method):** Use $a = \\text{gradient} = \\dfrac{\\Delta v}{\\Delta t}$ (or $\\dfrac{v - u}{t}$).",
                match_groups=(
                    (
                        r"gradient",
                        r"a\s*=",
                        r"6(?:\.0)?\s*-\s*24",
                        r"24\s*-\s*6(?:\.0)?",
                        r"-?18\s*[/÷]\s*6",
                        r"\\d?frac\s*\{\s*-?18\s*\}\s*\{\s*6(?:\.0)?\s*\}",
                    ),
                ),
            ),
            MarkSchemePoint(
                criterion_id="M2",
                marks=1,
                kind="substitution",
                description="- **M2 (Reads & Substitution):** Substitute $\\Delta v = -18\\text{ m/s}$ and $\\Delta t = 6.0\\text{ s}$.",
                match_groups=(
                    (r"18", r"6(?:\.0)?\s*-\s*24", r"24\s*-\s*6"),
                    (r"\b6(?:\.0)?\b", r"16\s*-\s*10"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="A1",
                marks=1,
                kind="accuracy",
                description="- **A1 (Accuracy, Sign & Unit):** Obtain $a = -3.0\\text{ m/s}^2$ (or deceleration of $3.0\\text{ m/s}^2$).",
            ),
        ),
        model_solution=(
            "1. Read graph change: $\\Delta v = 6.0 - 24 = -18\\text{ m/s}$ over $\\Delta t = 16 - 10 = 6.0\\text{ s}$.\n"
            "2. Apply gradient formula: $a = \\dfrac{\\Delta v}{\\Delta t}$.\n"
            "3. Solve: $a = \\dfrac{-18}{6.0} = -3.0\\text{ m/s}^2$."
        ),
    ),
    QuizQuestion(
        question_id="ch1-q09",
        question_index=9,
        chapter_id=CHAPTER_1_ID,
        block_index=3,
        block_title="Velocity-Time Graphs, Gradient and Area",
        spec_refs=("1.9",),
        ao_tag="AO2",
        command_word="Determine",
        question_type="calculation",
        max_score=4,
        title="Composite Area Under a Velocity-Time Graph",
        question_text=(
            "A runner accelerates uniformly from rest ($0\\text{ m/s}$) to $10\\text{ m/s}$ between "
            "$0\\text{ s}$ and $4.0\\text{ s}$, then runs at a constant velocity of $10\\text{ m/s}$ "
            "from $4.0\\text{ s}$ to $9.0\\text{ s}$. Determine the total distance travelled in $9.0\\text{ s}$."
        ),
        formula_ref="ch1.vt_area",
        examiner_hint=(
            "- **Examiner trap (May 2020 1P Q2b):** Split the area under the $v$-$t$ graph into a "
            "**triangle** ($\\dfrac{1}{2}bh$) plus a **rectangle** ($b \\times h$), and do not omit $\\dfrac{1}{2}$."
        ),
        nudges=(
            "- **Step 1:** Calculate the triangle area from $0\\text{ s}$ to $4.0\\text{ s}$: $\\dfrac{1}{2} \\times 4.0 \\times 10$.",
            "- **Step 2:** Add the rectangle area from $4.0\\text{ s}$ to $9.0\\text{ s}$: $(9.0 - 4.0) \\times 10$, with unit $\\text{m}$.",
        ),
        calculation=CalculationTarget(
            expected_value=70.0,
            abs_tolerance=0.1,
            unit_kind="m",
            unit_display="m",
        ),
        mark_scheme_points=(
            MarkSchemePoint(
                criterion_id="M1",
                marks=1,
                kind="formula",
                description="- **M1 (Area Principle):** Use distance $=$ area between the $v$-$t$ graph and the time axis.",
                match_groups=(
                    (r"\barea\b", r"0\.5", r"1/2", r"\\d?frac\s*\{\s*1\s*\}\s*\{\s*2\s*\}", r"\b20\b"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="M2",
                marks=1,
                kind="substitution",
                description="- **M2 (Triangle Area):** Compute triangle area $= \\dfrac{1}{2} \\times 4.0 \\times 10 = 20\\text{ m}$.",
                match_groups=(
                    (r"\b20\b", r"(?:0\.5|1/2|\\d?frac\{1\}\{2\})\s*[*×x]\s*4(?:\.0)?\s*[*×x]\s*10"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="M3",
                marks=1,
                kind="substitution",
                description="- **M3 (Rectangle Area):** Compute rectangle area $= (9.0 - 4.0) \\times 10 = 50\\text{ m}$.",
                match_groups=(
                    (r"\b50\b", r"5(?:\.0)?\s*[*×x]\s*10", r"10\s*[*×x]\s*5(?:\.0)?"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="A1",
                marks=1,
                kind="accuracy",
                description="- **A1 (Total Distance & Unit):** Sum $20 + 50 = 70\\text{ m}$ with SI unit.",
            ),
        ),
        model_solution=(
            "1. Triangle area ($0\\text{ s}$ to $4.0\\text{ s}$): $s_1 = \\dfrac{1}{2} \\times 4.0 \\times 10 = 20\\text{ m}$.\n"
            "2. Rectangle area ($4.0\\text{ s}$ to $9.0\\text{ s}$): $s_2 = (9.0 - 4.0) \\times 10 = 50\\text{ m}$.\n"
            "3. Total distance: $s = 20 + 50 = 70\\text{ m}$."
        ),
    ),
    # --- BLOCK 4 (Spec 1.10): Uniform Acceleration v^2 = u^2 + 2as ---
    QuizQuestion(
        question_id="ch1-q10",
        question_index=10,
        chapter_id=CHAPTER_1_ID,
        block_index=4,
        block_title="Uniform Acceleration Equation",
        spec_refs=("1.10",),
        ao_tag="AO1",
        command_word="Identify",
        question_type="mcq",
        max_score=1,
        title="Rearranging v^2 = u^2 + 2as for Distance s",
        question_text=(
            "Which expression correctly rearranges the uniform acceleration equation "
            "$v^2 = u^2 + (2 \\times a \\times s)$ to make distance moved $s$ the subject?"
        ),
        formula_ref="ch1.uniform_acceleration",
        examiner_hint=(
            "- **Algebra check:** Subtract $u^2$ from both sides first, then divide the entire "
            "difference $(v^2 - u^2)$ by $2a$."
        ),
        nudges=(
            "- **Step 1:** Isolate the $2as$ term: $v^2 - u^2 = 2as$.",
            "- **Step 2:** Divide both sides by $2a$ using a stacked fraction.",
        ),
        options=(
            QuizOption(
                id="a",
                label="$s = \\dfrac{v^2 + u^2}{2a}$",
                feedback="- **Sign slip:** Subtract $u^2$ from $v^2$ when moving $u^2$ across the equals sign.",
            ),
            QuizOption(
                id="b",
                label="$s = \\dfrac{v^2 - u^2}{2a}$",
                feedback="- **Correct:** $v^2 - u^2 = 2as \\Rightarrow s = \\dfrac{v^2 - u^2}{2a}$.",
            ),
            QuizOption(
                id="c",
                label="$s = \\dfrac{v - u}{2a}$",
                feedback="- **Missing squares:** Both $v$ and $u$ must remain squared in $v^2 - u^2$.",
            ),
            QuizOption(
                id="d",
                label="$s = 2a(v^2 - u^2)$",
                feedback="- **Inverse operation:** Divide by $2a$ rather than multiplying by $2a$.",
            ),
        ),
        correct_option_id="b",
        model_solution=(
            "- **Rearrangement:** Subtract $u^2$ to get $v^2 - u^2 = 2as$, then divide by $2a$: $s = \\dfrac{v^2 - u^2}{2a}$."
        ),
    ),
    QuizQuestion(
        question_id="ch1-q11",
        question_index=11,
        chapter_id=CHAPTER_1_ID,
        block_index=4,
        block_title="Uniform Acceleration Equation",
        spec_refs=("1.10",),
        ao_tag="AO2",
        command_word="Calculate",
        question_type="calculation",
        max_score=3,
        title="Braking Distance with Deceleration (v^2 = u^2 + 2as)",
        question_text=(
            "A train travelling at $30\\text{ m/s}$ brakes with a uniform deceleration of "
            "$a = -1.5\\text{ m/s}^2$ until it comes to a complete stop. "
            "Calculate the braking distance moved by the train."
        ),
        formula_ref="ch1.uniform_acceleration",
        examiner_hint=(
            "- **Sign trap:** 'Comes to a complete stop' means $v = 0\\text{ m/s}$, and deceleration "
            "means $a = -1.5\\text{ m/s}^2$ in $v^2 = u^2 + 2as$."
        ),
        nudges=(
            "- **Step 1:** List knowns: $u = 30\\text{ m/s}$, $v = 0\\text{ m/s}$, $a = -1.5\\text{ m/s}^2$.",
            "- **Step 2:** Substitute into $s = \\dfrac{v^2 - u^2}{2a} = \\dfrac{0 - 900}{-3.0}$ and include $\\text{m}$.",
        ),
        calculation=CalculationTarget(
            expected_value=300.0,
            abs_tolerance=0.5,
            unit_kind="m",
            unit_display="m",
        ),
        mark_scheme_points=(
            MarkSchemePoint(
                criterion_id="M1",
                marks=1,
                kind="formula",
                description="- **M1 (Formula / Rearrangement):** State $v^2 = u^2 + 2as$ or $s = \\dfrac{v^2 - u^2}{2a}$.",
                match_groups=(
                    (
                        r"v\^?2\s*=",
                        r"s\s*=",
                        r"900\s*[/÷]\s*3",
                        r"\\d?frac\s*\{\s*-?900\s*\}\s*\{\s*-?3(?:\.0)?\s*\}",
                    ),
                ),
            ),
            MarkSchemePoint(
                criterion_id="M2",
                marks=1,
                kind="substitution",
                description="- **M2 (Substitution):** Substitute $u = 30\\text{ m/s}$ ($u^2 = 900$), $v = 0\\text{ m/s}$, and $a = -1.5\\text{ m/s}^2$.",
                match_groups=(
                    (r"\b30\b", r"\b900\b"),
                    (r"1\.5", r"\b3(?:\.0)?\b"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="A1",
                marks=1,
                kind="accuracy",
                description="- **A1 (Accuracy & Unit):** Evaluate $s = 300\\text{ m}$ with SI unit.",
            ),
        ),
        model_solution=(
            "1. List knowns: $u = 30\\text{ m/s}$, $v = 0\\text{ m/s}$, $a = -1.5\\text{ m/s}^2$.\n"
            "2. Rearrange $v^2 = u^2 + 2as$: $s = \\dfrac{v^2 - u^2}{2a}$.\n"
            "3. Substitute and solve: $s = \\dfrac{0 - 900}{2 \\times (-1.5)} = \\dfrac{-900}{-3.0} = 300\\text{ m}$."
        ),
    ),
    QuizQuestion(
        question_id="ch1-q12",
        question_index=12,
        chapter_id=CHAPTER_1_ID,
        block_index=4,
        block_title="Uniform Acceleration Equation",
        spec_refs=("1.10",),
        ao_tag="AO2",
        command_word="Calculate",
        question_type="calculation",
        max_score=3,
        title="Final Speed Using Square Root (v^2 = u^2 + 2as)",
        question_text=(
            "A trolley moving at an initial speed of $3.0\\text{ m/s}$ accelerates uniformly "
            "at $2.0\\text{ m/s}^2$ over a distance of $10\\text{ m}$. "
            "Calculate the final speed of the trolley."
        ),
        formula_ref="ch1.uniform_acceleration",
        examiner_hint=(
            "- **Final-step alert:** $u^2 + 2as$ gives $v^2$, so remember to take the "
            "**square root** ($v = \\sqrt{u^2 + 2as}$) before writing $\\text{m/s}$."
        ),
        nudges=(
            "- **Step 1:** Compute $v^2 = 3.0^2 + (2 \\times 2.0 \\times 10) = 9 + 40$.",
            "- **Step 2:** Take the square root of $v^2 = 49$ and state the unit $\\text{m/s}$.",
        ),
        calculation=CalculationTarget(
            expected_value=7.0,
            abs_tolerance=0.05,
            unit_kind="mps",
            unit_display="m/s",
        ),
        mark_scheme_points=(
            MarkSchemePoint(
                criterion_id="M1",
                marks=1,
                kind="formula",
                description="- **M1 (Formula):** State $v^2 = u^2 + 2as$ (or $v = \\sqrt{u^2 + 2as}$).",
                match_groups=(
                    (r"v\^?2\s*=", r"sqrt", r"√", r"\b49\b", r"9\s*\+\s*40"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="M2",
                marks=1,
                kind="substitution",
                description="- **M2 (Substitution to $v^2$):** Substitute $3.0^2 + (2 \\times 2.0 \\times 10) = 49$.",
                match_groups=(
                    (r"\b49\b", r"3(?:\.0)?\s*\^?\s*2", r"\b9\b"),
                    (r"\b10\b", r"\b40\b"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="A1",
                marks=1,
                kind="accuracy",
                description="- **A1 (Square Root & Unit):** Evaluate $v = 7.0\\text{ m/s}$ with correct SI unit.",
            ),
        ),
        model_solution=(
            "1. List knowns: $u = 3.0\\text{ m/s}$, $a = 2.0\\text{ m/s}^2$, $s = 10\\text{ m}$.\n"
            "2. Substitute into $v^2 = u^2 + 2as$: $v^2 = 3.0^2 + (2 \\times 2.0 \\times 10) = 9 + 40 = 49$.\n"
            "3. Take the root: $v = \\sqrt{49} = 7.0\\text{ m/s}$."
        ),
    ),
)
