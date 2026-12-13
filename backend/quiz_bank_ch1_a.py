"""Curated Edexcel 4PH1/4XPH1 Chapter 1 Quiz Bank slice (ADR-0005 / ADR-0006)."""
from __future__ import annotations
try:
    from backend.quiz_models import CHAPTER_1_ID, CalculationTarget, MarkSchemePoint, QuizOption, QuizQuestion
except ImportError:
    from quiz_models import CHAPTER_1_ID, CalculationTarget, MarkSchemePoint, QuizOption, QuizQuestion  # type: ignore[no-redef]

CHAPTER1_QUIZ_BANK_BLOCKS_1_2: tuple[QuizQuestion, ...] = (
    # --- BLOCK 1 (Specs 1.3, 1.4): d-t Graphs & Average Speed ---
    QuizQuestion(
        question_id="ch1-q01",
        question_index=1,
        chapter_id=CHAPTER_1_ID,
        block_index=1,
        block_title="Distance-Time Graphs and Average Speed",
        spec_refs=("1.3",),
        ao_tag="AO1",
        command_word="Identify",
        question_type="mcq",
        max_score=1,
        title="Curved Distance-Time Graph Gradient",
        question_text=(
            "On a distance-time graph, the plotted line curves upwards so its gradient "
            "becomes steeper over time. What does this tell you about the object's motion?"
        ),
        formula_ref="ch1.dt_gradient",
        examiner_hint=(
            "- **Examiner focus:** Link the **gradient** of a distance-time graph directly "
            "to **speed** ($\\text{speed} = \\dfrac{\\Delta d}{\\Delta t}$)."
        ),
        nudges=(
            "- **Step 1:** Recall what physical quantity the gradient of a distance-time graph represents.",
            "- **Step 2:** Ask how speed changes when the gradient $\\dfrac{\\Delta d}{\\Delta t}$ becomes steeper.",
        ),
        options=(
            QuizOption(
                id="a",
                label="The object is stationary (at rest)",
                feedback="- **Not quite:** A stationary object has a flat horizontal distance-time line with zero gradient.",
            ),
            QuizOption(
                id="b",
                label="The object moves at constant speed",
                feedback="- **Trap:** Constant speed produces a straight sloped line with unchanging gradient, not a curve.",
            ),
            QuizOption(
                id="c",
                label="The object's speed is increasing (accelerating)",
                feedback="- **Correct:** On a distance-time graph, gradient equals speed, so an increasing gradient shows acceleration.",
            ),
            QuizOption(
                id="d",
                label="The object is returning to its starting point",
                feedback="- **Check axes:** Returning toward the start requires distance to decrease (a downward slope).",
            ),
        ),
        correct_option_id="c",
        model_solution=(
            "- **Gradient link:** Distance-time gradient equals speed ($\\text{speed} = \\dfrac{\\Delta d}{\\Delta t}$).\n"
            "- **Conclusion:** Because the gradient increases, speed increases (the object accelerates)."
        ),
    ),
    QuizQuestion(
        question_id="ch1-q02",
        question_index=2,
        chapter_id=CHAPTER_1_ID,
        block_index=1,
        block_title="Distance-Time Graphs and Average Speed",
        spec_refs=("1.4",),
        ao_tag="AO2",
        command_word="Calculate",
        question_type="calculation",
        max_score=3,
        title="Average Speed with SI Unit Conversion",
        question_text=(
            "A cyclist travels a distance of $1.8\\text{ km}$ in a time of $2.5\\text{ minutes}$. "
            "Calculate the cyclist's average speed in $\\text{m/s}$, showing your working."
        ),
        formula_ref="ch1.average_speed",
        examiner_hint=(
            "- **Examiner trap:** Convert kilometres to metres ($\\times 1000$) and minutes to "
            "seconds ($\\times 60$) before substituting into $v = \\dfrac{s}{t}$."
        ),
        nudges=(
            "- **Step 1:** Convert $s = 1.8\\text{ km}$ into metres and $t = 2.5\\text{ minutes}$ into seconds.",
            "- **Step 2:** State $v = \\dfrac{s}{t}$, substitute your SI values, and include $\\text{m/s}$.",
        ),
        calculation=CalculationTarget(
            expected_value=12.0,
            abs_tolerance=0.05,
            unit_kind="mps",
            unit_display="m/s",
        ),
        mark_scheme_points=(
            MarkSchemePoint(
                criterion_id="M1",
                marks=1,
                kind="formula",
                description="- **M1 (Formula):** State or imply $v = \\dfrac{s}{t}$ (average speed equals distance moved divided by time taken).",
                match_groups=(
                    (r"v\s*=", r"speed\s*=", r"1800\s*[/÷]\s*150", r"\\d?frac\s*\{\s*s\s*\}\s*\{\s*t\s*\}", r"\\d?frac\s*\{\s*1800\s*\}\s*\{\s*150\s*\}", r"\bs\s*[/÷]\s*t\b"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="M2",
                marks=1,
                kind="substitution",
                description="- **M2 (SI Conversion & Substitution):** Convert to $s = 1800\\text{ m}$ and $t = 150\\text{ s}$ and substitute.",
                match_groups=(
                    (r"\b1800\b",),
                    (r"\b150\b",),
                ),
            ),
            MarkSchemePoint(
                criterion_id="A1",
                marks=1,
                kind="accuracy",
                description="- **A1 (Accuracy & Unit):** Evaluate $v = 12\\text{ m/s}$ with correct SI unit.",
            ),
        ),
        model_solution=(
            "1. Convert to SI units: $s = 1.8 \\times 1000 = 1800\\text{ m}$ and $t = 2.5 \\times 60 = 150\\text{ s}$.\n"
            "2. State formula: $v = \\dfrac{s}{t}$.\n"
            "3. Substitute and solve: $v = \\dfrac{1800}{150} = 12\\text{ m/s}$."
        ),
    ),
    QuizQuestion(
        question_id="ch1-q03",
        question_index=3,
        chapter_id=CHAPTER_1_ID,
        block_index=1,
        block_title="Distance-Time Graphs and Average Speed",
        spec_refs=("1.3",),
        ao_tag="AO1",
        command_word="Explain",
        question_type="structured",
        max_score=2,
        title="Interpreting Straight vs. Flat d-t Segments",
        question_text=(
            "A student's distance-time graph shows a straight upward-sloping line from $0\\text{ s}$ "
            "to $10\\text{ s}$, followed by a flat horizontal line from $10\\text{ s}$ to $18\\text{ s}$. "
            "Explain what the graph shows about the student's motion in each section."
        ),
        formula_ref="ch1.dt_gradient",
        examiner_hint=(
            "- **Mark-scheme rule:** Mention the **gradient** in both sections: constant gradient "
            "means **constant speed**, and zero gradient means **stationary**."
        ),
        nudges=(
            "- **Step 1:** Describe $0\\text{ s}$ to $10\\text{ s}$ by linking constant gradient to constant speed.",
            "- **Step 2:** Describe $10\\text{ s}$ to $18\\text{ s}$ by stating distance stays unchanged so the student is stationary.",
        ),
        mark_scheme_points=(
            MarkSchemePoint(
                criterion_id="M1",
                marks=1,
                kind="concept",
                description="- **M1 (0 s to 10 s):** Constant gradient shows the student moves at **constant speed**.",
                match_groups=(
                    (r"constant\s+speed", r"steady\s+speed", r"uniform\s+speed"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="M2",
                marks=1,
                kind="concept",
                description="- **M2 (10 s to 18 s):** Zero gradient (unchanged distance) shows the student is **stationary** (at rest).",
                match_groups=(
                    (r"\bstationary\b", r"\bat\s+rest\b", r"\bstopped\b", r"\bzero\s+speed\b", r"not\s+moving"),
                ),
            ),
        ),
        model_solution=(
            "- **0 s to 10 s:** The straight slope has a constant gradient, so the student moves at **constant speed**.\n"
            "- **10 s to 18 s:** The horizontal line has zero gradient (distance unchanged), so the student is **stationary**."
        ),
    ),
    # --- BLOCK 2 (Specs 1.5, 1.6): Practical Investigation & Acceleration ---
    QuizQuestion(
        question_id="ch1-q04",
        question_index=4,
        chapter_id=CHAPTER_1_ID,
        block_index=2,
        block_title="Practical Motion Investigation and Acceleration",
        spec_refs=("1.5",),
        ao_tag="AO3",
        command_word="Identify",
        question_type="mcq",
        max_score=1,
        title="Light Gates vs. Handheld Stopwatch on a Ramp",
        question_text=(
            "In a ramp investigation measuring the speed of a toy car, why does replacing a "
            "handheld stopwatch with electronic light gates and a measured card strip improve accuracy?"
        ),
        formula_ref="ch1.average_speed",
        examiner_hint=(
            "- **Examiner trap:** Avoid vague phrases like 'more accurate' alone; name the specific "
            "timing error removed by automatic electronic triggering."
        ),
        nudges=(
            "- **Step 1:** Think about what delay occurs when a person presses start and stop on a stopwatch.",
            "- **Step 2:** Electronic light gates trigger automatically as the card interrupts the infrared beam.",
        ),
        options=(
            QuizOption(
                id="a",
                label="It removes human reaction-time error when starting and stopping the timer",
                feedback="- **Correct:** Light gates trigger electronically as the card breaks the beam, removing human reaction-time error.",
            ),
            QuizOption(
                id="b",
                label="It removes the need to measure any distance with a metre ruler",
                feedback="- **Incorrect:** You still measure the card strip length or gate separation $s$ with a ruler for $v = \\dfrac{s}{t}$.",
            ),
            QuizOption(
                id="c",
                label="It allows the ramp angle to be changed randomly between repeat trials",
                feedback="- **Fair-test rule:** Ramp angle and release mark must stay constant across repeat trials.",
            ),
            QuizOption(
                id="d",
                label="It prevents parallax error when reading the metre ruler",
                feedback="- **Check apparatus:** Parallax error on a ruler is prevented by reading the scale at eye level.",
            ),
        ),
        correct_option_id="a",
        model_solution=(
            "- **Accuracy upgrade:** Electronic light gates start and stop automatically, removing **human reaction-time error**."
        ),
    ),
    QuizQuestion(
        question_id="ch1-q05",
        question_index=5,
        chapter_id=CHAPTER_1_ID,
        block_index=2,
        block_title="Practical Motion Investigation and Acceleration",
        spec_refs=("1.6",),
        ao_tag="AO2",
        command_word="Calculate",
        question_type="calculation",
        max_score=3,
        title="Uniform Acceleration from Rest",
        question_text=(
            "A sports car accelerates uniformly from rest to a velocity of $18\\text{ m/s}$ in $4.5\\text{ s}$. "
            "Calculate the acceleration of the car, showing your working and unit."
        ),
        formula_ref="ch1.acceleration",
        examiner_hint=(
            "- **Examiner highlight:** 'From rest' means $u = 0\\text{ m/s}$. State $a = \\dfrac{v - u}{t}$ "
            "and carry $\\text{m/s}^2$ on your final answer."
        ),
        nudges=(
            "- **Step 1:** List knowns: $u = 0\\text{ m/s}$, $v = 18\\text{ m/s}$, $t = 4.5\\text{ s}$.",
            "- **Step 2:** Substitute into $a = \\dfrac{v - u}{t}$ and include the unit $\\text{m/s}^2$.",
        ),
        calculation=CalculationTarget(
            expected_value=4.0,
            abs_tolerance=0.05,
            unit_kind="mps2",
            unit_display="m/s^2",
        ),
        mark_scheme_points=(
            MarkSchemePoint(
                criterion_id="M1",
                marks=1,
                kind="formula",
                description="- **M1 (Formula):** State $a = \\dfrac{v - u}{t}$ (or $a = \\dfrac{\\Delta v}{t}$).",
                match_groups=(
                    (
                        r"a\s*=",
                        r"acceleration\s*=",
                        r"v\s*-\s*u",
                        r"18\s*(?:-\s*0\s*)?\s*[/÷]\s*4\.5",
                        r"\\d?frac\s*\{\s*(?:v\s*-\s*u|18(?:\s*-\s*0)?)\s*\}",
                    ),
                ),
            ),
            MarkSchemePoint(
                criterion_id="M2",
                marks=1,
                kind="substitution",
                description="- **M2 (Substitution):** Substitute $v = 18\\text{ m/s}$, $u = 0\\text{ m/s}$, and $t = 4.5\\text{ s}$.",
                match_groups=(
                    (r"\b18\b",),
                    (r"\b4\.5\b",),
                ),
            ),
            MarkSchemePoint(
                criterion_id="A1",
                marks=1,
                kind="accuracy",
                description="- **A1 (Accuracy & Unit):** Evaluate $a = 4.0\\text{ m/s}^2$ with correct SI unit.",
            ),
        ),
        model_solution=(
            "1. Identify knowns: $u = 0\\text{ m/s}$ (from rest), $v = 18\\text{ m/s}$, $t = 4.5\\text{ s}$.\n"
            "2. State formula: $a = \\dfrac{v - u}{t}$.\n"
            "3. Substitute and solve: $a = \\dfrac{18 - 0}{4.5} = 4.0\\text{ m/s}^2$."
        ),
    ),
    QuizQuestion(
        question_id="ch1-q06",
        question_index=6,
        chapter_id=CHAPTER_1_ID,
        block_index=2,
        block_title="Practical Motion Investigation and Acceleration",
        spec_refs=("1.5",),
        ao_tag="AO3",
        command_word="Describe",
        question_type="practical_method",
        max_score=4,
        title="Spec 1.5 Ramp Investigation Method (4 Marks)",
        question_text=(
            "Describe an experimental method to determine the average speed of a toy car rolling "
            "down a ramp between two marked lines. Include named measuring apparatus, fair-test "
            "controls, and how you ensure reliable results."
        ),
        formula_ref="ch1.average_speed",
        examiner_hint=(
            "- **4-mark checklist:** Name the instrument for distance and time, state one fair-test "
            "control, explain repeat-and-mean reliability, and write $v = \\dfrac{s}{t}$."
        ),
        nudges=(
            "- **Step 1:** Name the apparatus for distance $s$ (read at eye level) and time $t$ (stopwatch or light gates).",
            "- **Step 2:** State how you release the car fairly, repeat at least 3 times excluding anomalies, and apply $v = \\dfrac{s}{t}$.",
        ),
        mark_scheme_points=(
            MarkSchemePoint(
                criterion_id="M1",
                marks=1,
                kind="concept",
                description="- **M1 (Distance Apparatus):** Measure distance $s$ between marks with a **metre ruler** (read at eye level).",
                match_groups=(
                    (r"metre\s+ruler", r"meter\s+ruler", r"\bruler\b", r"tape\s+measure"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="M2",
                marks=1,
                kind="concept",
                description="- **M2 (Timing Apparatus):** Measure time $t$ using **light gates** or a **stopwatch**.",
                match_groups=(
                    (r"light\s+gates?", r"stopwatch", r"stopclock", r"electronic\s+timer"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="M3",
                marks=1,
                kind="concept",
                description="- **M3 (Fair-Test Control):** Release **from rest** at the same fiducial mark and keep **ramp angle** constant.",
                match_groups=(
                    (r"from\s+rest", r"same\s+(?:start|starting|release|mark|line|height)", r"ramp\s+angle\s+constant", r"constant\s+(?:angle|slope|height)"),
                ),
            ),
            MarkSchemePoint(
                criterion_id="M4",
                marks=1,
                kind="concept",
                description="- **M4 (Reliability & Calculation):** Repeat at least **3 times**, discard anomalies, find **mean** time, and use $v = \\dfrac{s}{t}$.",
                match_groups=(
                    (r"\brepeat", r"three\s+times", r"3\s+times"),
                    (r"\bmean\b", r"\baverage\b"),
                ),
            ),
        ),
        model_solution=(
            "1. Measure distance $s$ between two fiducial marks using a **metre ruler** read at eye level.\n"
            "2. Release the toy car **from rest** at the same starting mark with constant **ramp angle**.\n"
            "3. Time the car between the marks using **light gates** (or a **stopwatch**).\n"
            "4. **Repeat** timings at least 3 times, discard anomalies, calculate the **mean** time, and use $v = \\dfrac{s}{t}$."
        ),
    ),
)
