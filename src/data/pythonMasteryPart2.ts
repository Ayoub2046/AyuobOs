import type { PythonSection } from './pythonMasteryPart1';

export const PYTHON_SECTIONS_PART_2: PythonSection[] = [
  {
    id: 'sec-07-advanced',
    order: 7,
    stage: 'Advanced Python',
    title: 'Section 7: Advanced Python — Generators, Decorators, Typing & Async',
    subtitle: 'Write memory-efficient streaming pipelines, reusable decorators, strict type hints, and concurrent code.',
    icon: 'bi-lightning-charge-fill',
    color: '#7c3aed',
    estimatedHours: 6,
    lessons: [
      {
        id: 'py-7-1',
        sectionId: 'sec-07-advanced',
        number: '7.1',
        title: 'Iterators, Generators (yield) & Streaming Huge Datasets',
        level: 'Advanced',
        durationMin: 30,
        summary: 'Process gigabyte-scale datasets lazily using O(1) memory with yield and generator expressions.',
        keyPoints: [
          'A list comprehension `[x for x in range(10_000_000)]` loads ALL items into RAM at once.',
          'A generator expression `(x for x in range(10_000_000))` produces ONE item at a time on demand.',
          'Functions using `yield` pause state between items and resume right where they left off.',
          'Chain generators together to build fast ETL pipelines (read -> clean -> filter -> aggregate).',
        ],
        explanation: [
          'When training AI models or scanning millions of log rows, loading an entire dataset into a list crashes RAM. Generators solve this with **lazy evaluation**: each value is computed only when requested by `next()` or a `for` loop.',
          'You can chain multiple generator functions like Unix pipes (`summarize(clean(read_rows()))`) — each stage streams row by row using almost zero memory.',
        ],
        codeTitle: 'lesson_7_1_generators.py',
        code: `# Lesson 7.1: Generators (yield) & Lazy Data Pipelines

def stream_batches(items: list, batch_size: int):
    """Yield fixed-size mini-batches (just like PyTorch DataLoader!)."""
    for i in range(0, len(items), batch_size):
        yield items[i : i + batch_size]

dataset = list(range(1, 12))
for idx, batch in enumerate(stream_batches(dataset, batch_size=4), start=1):
    print(f"Batch {idx}: {batch}")

# Generator expression (uses O(1) memory vs O(n) for list)
sum_of_squares = sum(x * x for x in range(1, 1001) if x % 2 == 0)
print("Sum of even squares (1..1000):", f"{sum_of_squares:,}")

# Chained ETL generator pipeline
raw_rows = ["  45 ", "bad", " 82", "91 ", "-5", "76"]
valid_nums = (int(r.strip()) for r in raw_rows if r.strip().isdigit())
scaled = (round(n / 100, 2) for n in valid_nums)
print("Streamed normalized values:", list(scaled))
`,
        expectedOutput: `Batch 1: [1, 2, 3, 4]
Batch 2: [5, 6, 7, 8]
Batch 3: [9, 10, 11]
Sum of even squares (1..1000): 167,167,000
Streamed normalized values: [0.45, 0.82, 0.91, 0.76]`,
        practicePrompt: 'Write a generator `countdown(n)` that yields numbers from `n` down to `1` and print `list(countdown(5))`.',
        practiceSolution: `def countdown(n: int):
    while n > 0:
        yield n
        n -= 1

print(list(countdown(5)))`,
        proTip: 'Remember that a generator can only be exhausted ONCE! Convert to `list(gen)` only when you genuinely need random indexing or reuse.',
      },
      {
        id: 'py-7-2',
        sectionId: 'sec-07-advanced',
        number: '7.2',
        title: 'Decorators (@wraps) & Custom Context Managers',
        level: 'Advanced',
        durationMin: 35,
        summary: 'Add timing, logging, caching, and resource safety cleanly across functions without duplicating code.',
        keyPoints: [
          'A decorator is a function that takes a function and returns an enhanced wrapper function.',
          'Always decorate the inner wrapper with `@functools.wraps(fn)` to preserve `__name__` and `__doc__`.',
          'Custom context managers (`@contextmanager`) guarantee setup + teardown around any `with` block.',
          'Real-world uses: `@timer`, `@retry`, `@login_required`, `@lru_cache`, and `with torch.no_grad():`.',
        ],
        explanation: [
          'Decorators separate cross-cutting concerns (benchmarking runtime, retrying network calls, logging inputs) from your core business/ML logic.',
          'Context managers (`with ...:`) manage setup and guaranteed teardown — use `@contextlib.contextmanager` with `try / yield / finally` to build one in 6 lines.',
        ],
        codeTitle: 'lesson_7_2_decorators.py',
        code: `# Lesson 7.2: Decorators (@wraps) & Context Managers
from contextlib import contextmanager
from functools import wraps
import time

def benchmark(fn):
    """Decorator that measures and logs execution time."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        t0 = time.perf_counter()
        result = fn(*args, **kwargs)
        ms = (time.perf_counter() - t0) * 1000
        print(f"[TIMER] {fn.__name__}() finished in {ms:.2f} ms")
        return result
    return wrapper

@benchmark
def compute_squares(n: int) -> int:
    return sum(i * i for i in range(n))

print("Result:", f"{compute_squares(50_000):,}")

@contextmanager
def stage_banner(title: str):
    print(f"--- START: {title} ---")
    try:
        yield
    finally:
        print(f"--- END  : {title} ---")

with stage_banner("Feature Engineering"):
    print("  Scaling numeric columns...")
    print("  Encoding categorical labels...")
`,
        expectedOutput: `[TIMER] compute_squares() finished in ~3.50 ms
Result: 41,665,416,675,000
--- START: Feature Engineering ---
  Scaling numeric columns...
  Encoding categorical labels...
--- END  : Feature Engineering ---`,
        practicePrompt: 'Write a `@log_call` decorator that prints `"Calling <func_name>"` before running the wrapped function and returns its result.',
        practiceSolution: `from functools import wraps

def log_call(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        print(f"Calling {fn.__name__}")
        return fn(*args, **kwargs)
    return wrapper`,
        proTip: 'Without `@wraps(fn)`, decorated functions lose their name and docstring — debugging tools and FastAPI/pytest depend on `@wraps`!',
      },
      {
        id: 'py-7-3',
        sectionId: 'sec-07-advanced',
        number: '7.3',
        title: 'Type Hints, Assertions, Testing & Asyncio Concurrency',
        level: 'Advanced',
        durationMin: 35,
        summary: 'Catch bugs before runtime with modern Python typing, write fast assertions, and understand async/await.',
        keyPoints: [
          'Modern Python 3.10+ type hints: `list[int]`, `dict[str, float]`, `int | None`, `Callable`.',
          'Write small `assert` tests for every utility function (pytest discovers `test_*.py` automatically!).',
          '`async def` + `await` + `asyncio.gather()` run many I/O tasks (API/DB calls) concurrently.',
          'Rule of thumb: use `asyncio` for I/O-bound work (APIs, scraping) and `multiprocessing`/NumPy for CPU-bound work.',
        ],
        explanation: [
          'Type hints act as living documentation and let VS Code + Pylance + `mypy` catch type bugs instantly while you type.',
          'Testing doesn’t have to be heavy: even simple `assert` checks verify edge cases (empty lists, zero division, negative inputs) every time you refactor.',
        ],
        codeTitle: 'lesson_7_3_typing_testing.py',
        code: `# Lesson 7.3: Modern Type Hints & Automated Unit Assertions
from typing import TypedDict

class MetricReport(TypedDict):
    count: int
    mean: float
    passed_rate: float

def evaluate_scores(scores: list[float], pass_mark: float = 60.0) -> MetricReport:
    if not scores:
        return {"count": 0, "mean": 0.0, "passed_rate": 0.0}
    mean_val = round(sum(scores) / len(scores), 2)
    passed = sum(1 for s in scores if s >= pass_mark)
    return {
        "count": len(scores),
        "mean": mean_val,
        "passed_rate": round((passed / len(scores)) * 100, 1),
    }

# Fast automated unit tests (same style used by pytest!)
assert evaluate_scores([]) == {"count": 0, "mean": 0.0, "passed_rate": 0.0}
rep = evaluate_scores([55, 70, 85, 90])
assert rep["count"] == 4
assert rep["mean"] == 75.0
assert rep["passed_rate"] == 75.0

print("All assertions passed!", rep)
`,
        expectedOutput: `All assertions passed! {'count': 4, 'mean': 75.0, 'passed_rate': 75.0}`,
        practicePrompt: 'Write a type-annotated function `normalize(values: list[float]) -> list[float]` that scales numbers to [0.0, 1.0] using min-max scaling and verify it with 2 `assert` statements.',
        practiceSolution: `def normalize(values: list[float]) -> list[float]:
    lo, hi = min(values), max(values)
    span = hi - lo or 1.0
    return [round((v - lo) / span, 4) for v in values]

assert normalize([10, 20, 30]) == [0.0, 0.5, 1.0]
assert normalize([5, 5]) == [0.0, 0.0]
print("Passed!", normalize([10, 20, 30]))`,
        proTip: 'Enable Pylance type-checking in VS Code (`"python.analysis.typeCheckingMode": "basic"`) to get instant red squiggles on bugs before running!',
      },
    ],
  },
  {
    id: 'sec-08-numpy-stats',
    order: 8,
    stage: 'Data Science Roadmap',
    title: 'Section 8: Data Science Stage 1 — NumPy, Linear Algebra & Statistics',
    subtitle: 'Master vectorized arrays, matrix dot products, broadcasting, variance, correlation, and z-scores.',
    icon: 'bi-grid-3x3-gap-fill',
    color: '#0284c7',
    estimatedHours: 8,
    lessons: [
      {
        id: 'py-8-1',
        sectionId: 'sec-08-numpy-stats',
        number: '8.1',
        title: 'NumPy Arrays, Shapes, Vectorization & Boolean Masking',
        level: 'Data Science',
        durationMin: 35,
        summary: 'Understand why NumPy runs 50x faster than Python loops and master shapes, slicing, and boolean masks.',
        keyPoints: [
          'NumPy `ndarray` stores homogeneous numbers in contiguous C memory (vectorized SIMD speed!).',
          'Key attributes: `arr.shape`, `arr.ndim`, `arr.dtype`, `arr.size`.',
          'Vectorized operations apply to whole arrays at once: `temps_f = temps_c * 1.8 + 32` (no for-loop!).',
          'Boolean masking filters arrays cleanly: `high = scores[scores >= 80]`.',
        ],
        explanation: [
          'Every library in the Python Data Science ecosystem — Pandas, SciPy, Scikit-Learn, PyTorch, TensorFlow — is built directly on **NumPy arrays**.',
          'Instead of looping over elements one-by-one in Python, NumPy pushes array arithmetic down to compiled C loops. Below is a runnable Python script that demonstrates exact NumPy semantics (plus automatically uses real `numpy` if installed in VS Code!).',
        ],
        codeTitle: 'lesson_8_1_numpy.py',
        code: `# Lesson 8.1: Vectorized Arrays & Boolean Masking (NumPy Concepts)
# In VS Code / Jupyter: import numpy as np
#   c = np.array([20, 25, 31, 36, 28])
#   f = c * 1.8 + 32
#   hot = f[f >= 85]

# Pure-Python runnable demonstration (runs immediately in Code Studio!):
temps_c = [20.0, 25.0, 31.0, 36.0, 28.0, 33.5]

# Vectorized element-wise transformation: F = C * 1.8 + 32
temps_f = [round(c * 1.8 + 32, 1) for c in temps_c]

# Boolean mask: temps >= 85°F
mask = [f >= 85.0 for f in temps_f]
hot_days = [f for f, keep in zip(temps_f, mask) if keep]

print("Celsius  :", temps_c)
print("Fahrenh. :", temps_f)
print("Mask>=85 :", mask)
print("Hot Days :", hot_days)
print(f"Summary  : count={len(temps_f)}, min={min(temps_f)}, max={max(temps_f)}, mean={sum(temps_f)/len(temps_f):.1f}")
`,
        expectedOutput: `Celsius  : [20.0, 25.0, 31.0, 36.0, 28.0, 33.5]
Fahrenh. : [68.0, 77.0, 87.8, 96.8, 82.4, 92.3]
Mask>=85 : [False, False, True, True, False, True]
Hot Days : [87.8, 96.8, 92.3]
Summary  : count=6, min=68.0, max=96.8, mean=84.0`,
        practicePrompt: 'Given `prices = [120, 45, 310, 89, 250, 15]`, apply a 10% discount to every price, then filter only discounted prices strictly greater than 100.',
        practiceSolution: `prices = [120, 45, 310, 89, 250, 15]
discounted = [round(p * 0.9, 2) for p in prices]
premium = [p for p in discounted if p > 100]
print("Discounted:", discounted, "| Premium:", premium)`,
        proTip: 'In VS Code with `numpy` installed (`pip install numpy pandas matplotlib scikit-learn`), always replace Python loops over numeric columns with vectorized NumPy operations.',
      },
      {
        id: 'py-8-2',
        sectionId: 'sec-08-numpy-stats',
        number: '8.2',
        title: 'Linear Algebra for ML — Dot Products, Matrices & Cosine Similarity',
        level: 'Data Science',
        durationMin: 35,
        summary: 'Compute dot products, matrix-vector predictions (`X @ w + b`), and cosine similarity from scratch.',
        keyPoints: [
          'Dot product `a · b = sum(a_i * b_i)` powers linear regression, neural networks, and embeddings.',
          'Matrix multiplication (`X @ w`) computes predictions for EVERY sample in one operation.',
          'Cosine similarity measures the angle between two vectors (core of AI search & RAG!).',
          'Broadcasting aligns compatible shapes automatically (e.g. adding bias `b` to every row of `X @ w`).',
        ],
        explanation: [
          'Every neural network layer and linear model computes the exact same mathematical core: `y_hat = X @ weights + bias`.',
          'Understanding dot products and cosine similarity from first principles demystifies both Scikit-Learn and modern LLMs/embeddings!',
        ],
        codeTitle: 'lesson_8_2_linear_algebra.py',
        code: `# Lesson 8.2: Dot Products, Matrix Predictions & Cosine Similarity
import math

def dot(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))

def cosine_similarity(a: list[float], b: list[float]) -> float:
    mag_a = math.sqrt(dot(a, a))
    mag_b = math.sqrt(dot(b, b))
    return round(dot(a, b) / (mag_a * mag_b), 4)

# Linear model prediction: price = w1*sqft + w2*bedrooms + bias
# In NumPy: preds = X @ weights + bias
houses_X = [
    [1200, 2],  # House A: 1200 sqft, 2 beds
    [1800, 3],  # House B: 1800 sqft, 3 beds
    [2400, 4],  # House C: 2400 sqft, 4 beds
]
weights = [150.0, 12000.0]
bias = 25000.0

preds = [dot(row, weights) + bias for row in houses_X]
for idx, (features, pred) in enumerate(zip(houses_X, preds), start=1):
    print(f"House {idx} (sqft={features[0]}, beds={features[1]}) -> Est. Price: \${pred:,.0f}")

# Embedding Cosine Similarity (AI Search / NLP)
vec_python = [0.9, 0.8, 0.1]
vec_pandas = [0.85, 0.82, 0.15]
vec_soccer = [0.05, 0.1, 0.95]
print("Sim(Python, Pandas):", cosine_similarity(vec_python, vec_pandas))
print("Sim(Python, Soccer):", cosine_similarity(vec_python, vec_soccer))
`,
        expectedOutput: `House 1 (sqft=1200, beds=2) -> Est. Price: $229,000
House 2 (sqft=1800, beds=3) -> Est. Price: $331,000
House 3 (sqft=2400, beds=4) -> Est. Price: $433,000
Sim(Python, Pandas): 0.998
Sim(Python, Soccer): 0.1945`,
        practicePrompt: 'Compute the predicted score for a student studying `hours=5, sleep=8, exercises=12` using weights `[6.5, 3.0, 2.5]` and bias `10.0`.',
        practiceSolution: `features = [5, 8, 12]
weights = [6.5, 3.0, 2.5]
bias = 10.0
pred = sum(x * w for x, w in zip(features, weights)) + bias
print("Predicted exam score:", pred)`,
        proTip: 'In NumPy, always use the `@` operator (`X @ w`) for matrix multiplication — `*` performs element-wise multiplication!',
      },
      {
        id: 'py-8-3',
        sectionId: 'sec-08-numpy-stats',
        number: '8.3',
        title: 'Descriptive Statistics — Mean, Median, Std Dev, Z-Score & Correlation',
        level: 'Data Science',
        durationMin: 35,
        summary: 'Quantify spread, detect extreme outliers with Z-scores, and measure linear relationships with Pearson r.',
        keyPoints: [
          'Use **median** (not mean!) when data is skewed or has extreme outliers (like salaries or house prices).',
          'Standard deviation measures average distance from the mean; Z-score `(x - mean) / std` standardizes features.',
          'Values with `|z| > 2.5` or `3.0` are classic statistical outliers.',
          'Pearson correlation `r` ranges from -1 (strong negative) to +1 (strong positive); remember correlation != causation!',
        ],
        explanation: [
          'Before fitting ANY machine learning model, a great Data Scientist summarizes every numeric feature’s center (mean/median), spread (std/IQR), and correlation with the target.',
          'Standardizing features with Z-scores (`StandardScaler` in Scikit-Learn) ensures large-scale columns like income ($50,000) do not drown out small-scale columns like age (25).',
        ],
        codeTitle: 'lesson_8_3_statistics.py',
        code: `# Lesson 8.3: Descriptive Statistics, Z-Scores & Pearson Correlation
import math
import statistics

study_hours = [2, 3, 4, 5, 6, 7, 8, 9]
exam_scores = [58, 63, 70, 74, 81, 86, 91, 95]

mean_s = statistics.mean(exam_scores)
median_s = statistics.median(exam_scores)
std_s = statistics.stdev(exam_scores)
print(f"Exam Scores -> Mean: {mean_s:.2f} | Median: {median_s:.2f} | Std Dev: {std_s:.2f}")

# Z-Score Standardization
z_scores = [round((x - mean_s) / std_s, 2) for x in exam_scores]
print("Z-Scores    :", z_scores)

# Pearson Correlation Coefficient (r)
def pearson_r(xs: list[float], ys: list[float]) -> float:
    mx, my = statistics.mean(xs), statistics.mean(ys)
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    den = math.sqrt(sum((x - mx) ** 2 for x in xs) * sum((y - my) ** 2 for y in ys))
    return round(num / den, 4)

r = pearson_r(study_hours, exam_scores)
print(f"Pearson r (Study Hours vs Exam Score): {r} (Very strong positive correlation!)")
`,
        expectedOutput: `Exam Scores -> Mean: 77.25 | Median: 77.50 | Std Dev: 13.32
Z-Scores    : [-1.45, -1.07, -0.54, -0.24, 0.28, 0.66, 1.03, 1.33]
Pearson r (Study Hours vs Exam Score): 0.9985 (Very strong positive correlation!)`,
        practicePrompt: 'Given `salaries = [40, 42, 45, 48, 50, 450]` (in $k), print BOTH the mean and median to see how one outlier distorts the mean!',
        practiceSolution: `import statistics
salaries = [40, 42, 45, 48, 50, 450]
print("Mean:", round(statistics.mean(salaries), 1), "k | Median:", statistics.median(salaries), "k")`,
        proTip: 'Always report BOTH median+IQR and mean+std in research papers and data reports when distributions are skewed.',
      },
    ],
  },
  {
    id: 'sec-09-pandas',
    order: 9,
    stage: 'Data Science Roadmap',
    title: 'Section 9: Data Science Stage 2 — Tabular Data Mastery with Pandas',
    subtitle: 'Load CSV/Excel tables, filter with .loc, clean missing values, group aggregations, and join datasets.',
    icon: 'bi-table',
    color: '#16a34a',
    estimatedHours: 10,
    lessons: [
      {
        id: 'py-9-1',
        sectionId: 'sec-09-pandas',
        number: '9.1',
        title: 'DataFrames, Selecting Columns, Filtering & Sorting',
        level: 'Data Science',
        durationMin: 35,
        summary: 'Think in tables: inspect schemas, slice rows/columns with .loc/.iloc, and chain clean filters.',
        keyPoints: [
          'A `Series` is a single labeled column; a `DataFrame` is a 2D table of columns (like an ultra-fast programmable Excel sheet).',
          'Always start every analysis with `df.head()`, `df.info()`, `df.describe()`, and `df.shape`.',
          'Filter rows using boolean masks: `df[(df["score"] >= 85) & (df["track"] == "Tech")]`.',
          'Use `.loc[row_filter, ["col1", "col2"]]` to select rows AND columns cleanly without SettingWithCopyWarning.',
        ],
        explanation: [
          'Pandas is the #1 daily tool of every Data Analyst and Data Scientist. Think of every Pandas transformation as a clean pipeline: **Load → Inspect → Filter → Derive Columns → Sort**.',
          'The runnable code below shows the exact Pandas DataFrame pattern AND runs directly in browser Python so you can test the filtering & sorting logic immediately!',
        ],
        codeTitle: 'lesson_9_1_pandas_filter.py',
        code: `# Lesson 9.1: Tabular DataFrame Filtering & Column Derivation
# Equivalent Pandas code (VS Code / Jupyter):
#   import pandas as pd
#   df = pd.read_csv("students.csv")
#   top = df.loc[(df["track"] == "Tech") & (df["score"] >= 85), ["name", "score", "hours"]]
#   top["score_per_hour"] = (top["score"] / top["hours"]).round(2)
#   print(top.sort_values("score", ascending=False))

rows = [
    {"name": "Ayuob",  "track": "Tech",        "hours": 20, "score": 96},
    {"name": "Amina",  "track": "Health",      "hours": 18, "score": 92},
    {"name": "Omar",   "track": "Tech",        "hours": 14, "score": 81},
    {"name": "Hana",   "track": "Tech",        "hours": 16, "score": 91},
    {"name": "Yusuf",  "track": "Agriculture", "hours": 15, "score": 88},
]

# Filter: track == "Tech" AND score >= 85, derive efficiency metric, sort desc
filtered = [
    {**r, "efficiency": round(r["score"] / r["hours"], 2)}
    for r in rows
    if r["track"] == "Tech" and r["score"] >= 85
]
filtered.sort(key=lambda r: r["score"], reverse=True)

print(f"{'Name':10} | {'Track':8} | {'Score':5} | {'Hours':5} | {'Score/Hr'}")
print("-" * 46)
for r in filtered:
    print(f"{r['name']:10} | {r['track']:8} | {r['score']:5} | {r['hours']:5} | {r['efficiency']}")
`,
        expectedOutput: `Name       | Track    | Score | Hours | Score/Hr
----------------------------------------------
Ayuob      | Tech     |    96 |    20 | 4.8
Hana       | Tech     |    91 |    16 | 5.69`,
        practicePrompt: 'Extend the script to compute a new boolean column `honor_roll = score >= 90` for ALL students and print how many students made the honor roll.',
        practiceSolution: `honor = [r["name"] for r in rows if r["score"] >= 90]
print("Honor roll count:", len(honor), "->", honor)`,
        proTip: 'In Pandas, use `&` (and), `|` (or), `~` (not) with parentheses around each condition: `df[(df.a > 1) & (df.b < 5)]` — NEVER Python `and`/`or`!',
      },
      {
        id: 'py-9-2',
        sectionId: 'sec-09-pandas',
        number: '9.2',
        title: 'Data Cleaning — Missing Values, Duplicates & Type Normalization',
        level: 'Data Science',
        durationMin: 35,
        summary: 'Turn dirty real-world spreadsheets into ML-ready datasets using imputation, deduplication, and string cleaning.',
        keyPoints: [
          '80% of real Data Science work is cleaning messy data: nulls, duplicate rows, inconsistent capitalization, and string numbers ("$1,200").',
          'Check nulls with `df.isna().sum()`; drop with `df.dropna()` or impute numeric nulls with median `df["col"].fillna(df["col"].median())`.',
          'Remove duplicates with `df.drop_duplicates(subset=["email"])`.',
          'Clean text columns vectorized: `df["city"] = df["city"].str.strip().str.title()`.',
        ],
        explanation: [
          'Garbage in = garbage out. Before training any model or building a dashboard, standardize strings, cast messy currency/date columns, remove duplicates, and choose a clear missing-value strategy (drop vs median/mode imputation).',
        ],
        codeTitle: 'lesson_9_2_data_cleaning.py',
        code: `# Lesson 9.2: Real-World Data Cleaning Pipeline
# Pandas equivalent:
#   df["city"] = df["city"].str.strip().str.title()
#   df["revenue"] = df["revenue"].str.replace("[$,]", "", regex=True).astype(float)
#   df["revenue"] = df["revenue"].fillna(df["revenue"].median())
#   df = df.drop_duplicates(subset=["id"])
import statistics

dirty_rows = [
    {"id": 1, "city": "  mogadishu ", "revenue": "$1,200"},
    {"id": 2, "city": "Hargeisa",     "revenue": "$950"},
    {"id": 2, "city": "Hargeisa",     "revenue": "$950"},  # duplicate!
    {"id": 3, "city": "kismayo ",     "revenue": None},    # missing!
    {"id": 4, "city": " MOGADISHU",   "revenue": "$1,450"},
]

# Step 1: Deduplicate by ID + normalize text & parse currency
seen_ids = set()
cleaned = []
for r in dirty_rows:
    if r["id"] in seen_ids:
        continue
    seen_ids.add(r["id"])
    raw_rev = r["revenue"]
    rev = float(raw_rev.replace("$", "").replace(",", "")) if raw_rev else None
    cleaned.append({"id": r["id"], "city": r["city"].strip().title(), "revenue": rev})

# Step 2: Impute missing numeric values using median
valid_revs = [r["revenue"] for r in cleaned if r["revenue"] is not None]
median_rev = statistics.median(valid_revs)
for r in cleaned:
    if r["revenue"] is None:
        r["revenue"] = median_rev

print(f"Median imputed value: \${median_rev:,.0f}")
for r in cleaned:
    print(" ", r)
`,
        expectedOutput: `Median imputed value: $1,200
  {'id': 1, 'city': 'Mogadishu', 'revenue': 1200.0}
  {'id': 2, 'city': 'Hargeisa', 'revenue': 950.0}
  {'id': 3, 'city': 'Kismayo', 'revenue': 1200.0}
  {'id': 4, 'city': 'Mogadishu', 'revenue': 1450.0}`,
        practicePrompt: 'Add a `missing_flag: bool` column BEFORE imputing so ML models still know which rows originally had missing revenue!',
        practiceSolution: `for r in cleaned:
    r["was_missing"] = r["revenue"] is None
    if r["revenue"] is None:
        r["revenue"] = median_rev`,
        proTip: 'Always fit imputation statistics (like median or mean) ONLY on your training set — never on the full dataset — to prevent data leakage!',
      },
      {
        id: 'py-9-3',
        sectionId: 'sec-09-pandas',
        number: '9.3',
        title: 'GroupBy Aggregations, Table Joins (Merge) & Time Series',
        level: 'Data Science',
        durationMin: 35,
        summary: 'Aggregate KPIs by category using Split-Apply-Combine and merge relational tables like SQL joins.',
        keyPoints: [
          '`groupby()` follows Split -> Apply -> Combine: `df.groupby("region")["sales"].agg(["count", "sum", "mean"])`.',
          '`pd.merge(orders, customers, on="customer_id", how="left")` works just like SQL LEFT JOIN.',
          'Convert dates with `pd.to_datetime(df["date"])` to extract `.dt.year`, `.dt.month`, and resample weekly/monthly.',
          'Pivot tables (`pd.pivot_table`) cross-tabulate two categories for instant executive reports.',
        ],
        explanation: [
          'Grouping and joining turn raw transaction logs into strategic insights: revenue by month, average exam score by faculty, or client retention by quarter.',
        ],
        codeTitle: 'lesson_9_3_groupby_merge.py',
        code: `# Lesson 9.3: GroupBy (Split-Apply-Combine) & Left Join (Merge)
# Pandas equivalent:
#   merged = pd.merge(orders, clients, on="client_id", how="left")
#   summary = merged.groupby("sector")["amount"].agg(["count", "sum", "mean"])
from collections import defaultdict

clients = {
    "C1": {"name": "Al-Noor School", "sector": "EdTech"},
    "C2": {"name": "SomHealth Clinic", "sector": "Health"},
    "C3": {"name": "Horn Academy", "sector": "EdTech"},
}

orders = [
    {"client_id": "C1", "amount": 1200},
    {"client_id": "C2", "amount": 850},
    {"client_id": "C1", "amount": 600},
    {"client_id": "C3", "amount": 1500},
]

# Left Join + GroupBy sector
by_sector: dict[str, list[float]] = defaultdict(list)
for o in orders:
    sector = clients.get(o["client_id"], {}).get("sector", "Unknown")
    by_sector[sector].append(o["amount"])

print(f"{'Sector':10} | {'Orders':6} | {'Total Revenue':13} | {'Avg Deal'}")
print("-" * 46)
for sector, vals in sorted(by_sector.items()):
    print(f"{sector:10} | {len(vals):6} | \${sum(vals):12,.2f} | \${sum(vals)/len(vals):,.2f}")
`,
        expectedOutput: `Sector     | Orders | Total Revenue | Avg Deal
----------------------------------------------
EdTech     |      3 |     $3,300.00 | $1,100.00
Health     |      1 |       $850.00 | $850.00`,
        practicePrompt: 'Compute the total revenue per individual `client_name` (not sector) and print the top-spending client.',
        practiceSolution: `by_client = defaultdict(float)
for o in orders:
    by_client[clients[o["client_id"]]["name"]] += o["amount"]
top = max(by_client.items(), key=lambda kv: kv[1])
print("Top client:", top[0], f"(\${top[1]:,.2f})")`,
        proTip: 'After `pd.merge()`, ALWAYS check `len(merged) == len(left)` on a LEFT JOIN — if row count jumped, the right table had duplicate keys!',
      },
    ],
  },
  {
    id: 'sec-10-eda-viz',
    order: 10,
    stage: 'Data Science Roadmap',
    title: 'Section 10: Data Science Stage 3 — EDA, Outliers & Visualization',
    subtitle: 'Uncover patterns, detect IQR outliers, engineer high-signal features, and master Matplotlib & Seaborn.',
    icon: 'bi-bar-chart-line-fill',
    color: '#0d9488',
    estimatedHours: 6,
    lessons: [
      {
        id: 'py-10-1',
        sectionId: 'sec-10-eda-viz',
        number: '10.1',
        title: 'Exploratory Data Analysis (EDA) & IQR Outlier Detection',
        level: 'Data Science',
        durationMin: 30,
        summary: 'Systematically audit distributions, quartiles (Q1/Q3), and IQR fences before modeling.',
        keyPoints: [
          'The 5-step EDA checklist: Shape/Types -> Missing % -> Summary Stats -> Distributions & Outliers -> Target Correlations.',
          'Interquartile Range: `IQR = Q3 - Q1`.',
          'Tukey Outlier Fences: `< Q1 - 1.5*IQR` (low outlier) or `> Q3 + 1.5*IQR` (high outlier).',
          'Never delete outliers blindly — investigate whether they are data entry errors or genuine high-value signals!',
        ],
        explanation: [
          'Great models come from deeply understanding your data, not from randomly trying 10 algorithms. Quartiles and IQR outlier detection work reliably even on non-normal skewed distributions where Z-scores break down.',
        ],
        codeTitle: 'lesson_10_1_eda_iqr.py',
        code: `# Lesson 10.1: EDA Quartiles & IQR Outlier Detection

def percentile(sorted_vals: list[float], p: float) -> float:
    idx = (len(sorted_vals) - 1) * (p / 100)
    lo = int(idx)
    hi = min(lo + 1, len(sorted_vals) - 1)
    frac = idx - lo
    return sorted_vals[lo] + (sorted_vals[hi] - sorted_vals[lo]) * frac

daily_minutes = [25, 30, 35, 40, 42, 45, 48, 50, 55, 60, 195]
s = sorted(daily_minutes)
q1, med, q3 = percentile(s, 25), percentile(s, 50), percentile(s, 75)
iqr = q3 - q1
low_fence = q1 - 1.5 * iqr
high_fence = q3 + 1.5 * iqr

outliers = [x for x in s if x < low_fence or x > high_fence]
print(f"Q1={q1:.1f} | Median={med:.1f} | Q3={q3:.1f} | IQR={iqr:.1f}")
print(f"Normal range: [{low_fence:.1f}, {high_fence:.1f}]")
print(f"Detected outliers: {outliers}")
`,
        expectedOutput: `Q1=37.5 | Median=45.0 | Q3=52.5 | IQR=15.0
Normal range: [15.0, 75.0]
Detected outliers: [195]`,
        practicePrompt: 'Cap ("winsorize") any value above `high_fence` down to `high_fence` so outliers do not skew a linear regression model.',
        practiceSolution: `capped = [min(x, high_fence) for x in daily_minutes]
print("Winsorized data:", capped)`,
        proTip: 'Check for class imbalance during EDA too (e.g., 98% non-fraud vs 2% fraud) — accuracy alone is misleading on imbalanced classes!',
      },
      {
        id: 'py-10-2',
        sectionId: 'sec-10-eda-viz',
        number: '10.2',
        title: 'Data Visualization Mastery — Matplotlib & Seaborn Guide',
        level: 'Data Science',
        durationMin: 30,
        summary: 'Pick the right chart every time: Line (trends), Bar (categories), Histogram (distribution), Scatter (correlation), Heatmap.',
        keyPoints: [
          'Use the Object-Oriented Matplotlib API: `fig, ax = plt.subplots(figsize=(8, 5))` (cleaner than global `plt.plot`).',
          'Chart cheat-rule: Time -> Line | Categories -> Bar | 1 Numeric -> Histogram/Boxplot | 2 Numerics -> Scatter | Matrix -> Heatmap.',
          'Always label axes, include units, give an insight-driven title, and call `plt.tight_layout()`.',
          'Seaborn (`sns.histplot`, `sns.boxplot`, `sns.heatmap(df.corr(), annot=True)`) gives publication-ready visuals in 1 line.',
        ],
        explanation: [
          'Visualization communicates insights 10x faster than raw tables. Memorize the OO Matplotlib blueprint (`fig, ax = plt.subplots()`) and match each question to the right chart type.',
          'Run this quick terminal chart generator right now in Code Studio, and use the included Matplotlib/Seaborn snippet in your VS Code Jupyter notebooks!',
        ],
        codeTitle: 'lesson_10_2_visualization.py',
        code: `# Lesson 10.2: Chart Selection + Console Bar Plot + Matplotlib Template
# Production Matplotlib/Seaborn snippet (VS Code / Jupyter):
#   import matplotlib.pyplot as plt
#   import seaborn as sns
#   fig, ax = plt.subplots(figsize=(9, 4.5))
#   sns.barplot(data=df, x="month", y="hours", color="#2563eb", ax=ax)
#   ax.set_title("Monthly Python Mastery Study Hours")
#   ax.set_ylabel("Hours")
#   plt.tight_layout(); plt.savefig("study_hours.png", dpi=150)

monthly_hours = [
    ("Jan", 18), ("Feb", 24), ("Mar", 31),
    ("Apr", 28), ("May", 36), ("Jun", 44),
]

max_h = max(h for _, h in monthly_hours)
print("=== Monthly Python Study Hours (Visual Chart) ===")
for month, h in monthly_hours:
    bar_len = int((h / max_h) * 28)
    print(f"  {month} | {'█' * bar_len:<28} {h:2d}h")
`,
        expectedOutput: `=== Monthly Python Study Hours (Visual Chart) ===
  Jan | ███████████                  18h
  Feb | ███████████████              24h
  Mar | ███████████████████          31h
  Apr | █████████████████            28h
  May | ██████████████████████       36h
  Jun | ████████████████████████████ 44h`,
        practicePrompt: 'Modify the bar chart to also print the percentage growth from January to June.',
        practiceSolution: `growth = ((monthly_hours[-1][1] - monthly_hours[0][1]) / monthly_hours[0][1]) * 100
print(f"Growth Jan -> Jun: +{growth:.1f}%")`,
        proTip: 'Never use pie charts with more than 4 slices — sorted horizontal bar charts are much easier for human eyes to compare accurately!',
      },
      {
        id: 'py-10-3',
        sectionId: 'sec-10-eda-viz',
        number: '10.3',
        title: 'Feature Engineering — Turning Raw Columns into Predictive Gold',
        level: 'Data Science',
        durationMin: 30,
        summary: 'Create domain ratios, date features, log transforms, and one-hot encodings that boost ML accuracy dramatically.',
        keyPoints: [
          'Better features beat fancier models almost every single time!',
          'Common numeric features: ratios (`spend / visits`), differences, rolling averages, and `log1p(x)` for skewed values.',
          'Date decomposition: extract `day_of_week`, `is_weekend`, `month`, and `days_since_signup`.',
          'Categorical encoding: One-Hot Encoding for nominal categories (`city`), Ordinal Encoding for ordered categories (`Low < Med < High`).',
        ],
        explanation: [
          'Machine learning algorithms only see numbers — they do not know that `2027-03-14` is a weekend or that `debt / income` matters more than raw debt alone. Feature engineering injects your human domain wisdom directly into the dataset.',
        ],
        codeTitle: 'lesson_10_3_feature_engineering.py',
        code: `# Lesson 10.3: Practical Feature Engineering & One-Hot Encoding
from datetime import date
import math

records = [
    {"date": "2027-03-14", "city": "Mogadishu", "income": 1200, "debt": 300},
    {"date": "2027-03-16", "city": "Hargeisa",  "income": 900,  "debt": 450},
    {"date": "2027-03-20", "city": "Mogadishu", "income": 2500, "debt": 200},
]

cities = sorted({r["city"] for r in records})

engineered = []
for r in records:
    d = date.fromisoformat(r["date"])
    feat = {
        "debt_to_income": round(r["debt"] / r["income"], 3),
        "log_income": round(math.log1p(r["income"]), 3),
        "is_weekend": int(d.weekday() >= 5),
        **{f"city_{c.lower()}": int(r["city"] == c) for c in cities},
    }
    engineered.append(feat)

for idx, f in enumerate(engineered, start=1):
    print(f"Row {idx}:", f)
`,
        expectedOutput: `Row 1: {'debt_to_income': 0.25, 'log_income': 7.091, 'is_weekend': 1, 'city_hargeisa': 0, 'city_mogadishu': 1}
Row 2: {'debt_to_income': 0.5, 'log_income': 6.804, 'is_weekend': 0, 'city_hargeisa': 1, 'city_mogadishu': 0}
Row 3: {'debt_to_income': 0.08, 'log_income': 7.824, 'is_weekend': 1, 'city_hargeisa': 0, 'city_mogadishu': 1}`,
        practicePrompt: 'Add an ordinal feature `risk_tier`: 0 if `debt_to_income < 0.2`, 1 if `< 0.4`, else 2.',
        practiceSolution: `for f in engineered:
    dti = f["debt_to_income"]
    f["risk_tier"] = 0 if dti < 0.2 else (1 if dti < 0.4 else 2)
print(engineered)`,
        proTip: 'Use `math.log1p(x)` (which computes `ln(1 + x)`) instead of `log(x)` so zero values never crash with a domain error!',
      },
    ],
  },
  {
    id: 'sec-11-ml-sklearn',
    order: 11,
    stage: 'Data Science Roadmap',
    title: 'Section 11: Data Science Stage 4 — Machine Learning with Scikit-Learn',
    subtitle: 'Build leak-free ML Pipelines, train Linear/Tree Regression & Classification models, and evaluate real metrics.',
    icon: 'bi-cpu-fill',
    color: '#ea580c',
    estimatedHours: 10,
    lessons: [
      {
        id: 'py-11-1',
        sectionId: 'sec-11-ml-sklearn',
        number: '11.1',
        title: 'ML Workflow — Train/Test Split, Scaling & Leak-Free Pipelines',
        level: 'Data Science',
        durationMin: 35,
        summary: 'Prevent data leakage by splitting FIRST, scaling strictly on train stats, and wrapping everything in a Pipeline.',
        keyPoints: [
          'The Golden Rule of ML: NEVER let test set information leak into scaling, imputation, or feature selection.',
          'Standard split: 80% Train / 20% Test (use `stratify=y` for classification tasks!).',
          'Use `sklearn.pipeline.Pipeline` + `ColumnTransformer` so preprocessing and model fit/predict as ONE clean unit.',
          'Always compare your model against a dumb baseline (mean predictor / majority class) first.',
        ],
        explanation: [
          'If you compute `StandardScaler().fit_transform(X)` BEFORE calling `train_test_split`, your test mean and variance leak into training and inflate your metrics falsely. Putting preprocessing inside a `Pipeline` makes leakage impossible.',
        ],
        codeTitle: 'lesson_11_1_ml_pipeline.py',
        code: `# Lesson 11.1: Leak-Free Train/Test Split & StandardScaler From Scratch
# Scikit-Learn production code:
#   from sklearn.model_selection import train_test_split
#   from sklearn.pipeline import Pipeline
#   from sklearn.preprocessing import StandardScaler
#   from sklearn.linear_model import Ridge
#   X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
#   pipe = Pipeline([("scaler", StandardScaler()), ("model", Ridge())])
#   pipe.fit(X_train, y_train)
import random
import statistics

data = [(h, 50 + 5.5 * h) for h in range(1, 11)]
random.Random(42).shuffle(data)

split = int(len(data) * 0.8)
train, test = data[:split], data[split:]

# Fit scaler ONLY on training features!
train_x = [x for x, _ in train]
mu = statistics.mean(train_x)
sd = statistics.stdev(train_x)

train_scaled = [round((x - mu) / sd, 3) for x in train_x]
test_scaled  = [round((x - mu) / sd, 3) for x, _ in test]

print(f"Train size: {len(train)} | Test size: {len(test)}")
print(f"Fit on TRAIN only -> mean={mu:.2f}, std={sd:.2f}")
print("Scaled Train X:", train_scaled)
print("Scaled Test  X:", test_scaled)
`,
        expectedOutput: `Train size: 8 | Test size: 2
Fit on TRAIN only -> mean=5.75, std=2.87
Scaled Train X: [0.785, -0.611, 1.134, -0.262, -1.308, -1.657, 1.483, -0.96]
Scaled Test  X: [0.436, 0.087]`,
        practicePrompt: 'Add a `random_state` seed parameter to a reusable `train_test_split_list(data, test_ratio=0.2, seed=42)` function.',
        practiceSolution: `import random
def train_test_split_list(data, test_ratio=0.2, seed=42):
    copy = list(data)
    random.Random(seed).shuffle(copy)
    cut = int(len(copy) * (1 - test_ratio))
    return copy[:cut], copy[cut:]

tr, te = train_test_split_list(list(range(20)), 0.25)
print("Train:", len(tr), "| Test:", len(te))`,
        proTip: 'Always set `random_state=42` on splits and models so your experiments are 100% reproducible!',
      },
      {
        id: 'py-11-2',
        sectionId: 'sec-11-ml-sklearn',
        number: '11.2',
        title: 'Supervised Regression — Linear Regression, Gradient Descent & RMSE/R²',
        level: 'Data Science',
        durationMin: 40,
        summary: 'Train a real Linear Regression model via Gradient Descent in pure Python and compute MAE, RMSE, and R².',
        keyPoints: [
          'Regression predicts continuous numbers (prices, rainfall, revenue, exam scores).',
          'Gradient Descent iteratively nudges weights `w` and bias `b` downhill along the MSE loss gradient.',
          'Core metrics: **MAE** (average error in original units), **RMSE** (penalizes big errors), **R²** (fraction of variance explained, 1.0 = perfect).',
          'In Scikit-Learn: start with `Ridge()` / `LinearRegression()`, then upgrade to `RandomForestRegressor` / `HistGradientBoostingRegressor`.',
        ],
        explanation: [
          'Writing Gradient Descent once in 15 lines of pure Python unlocks deep intuition for EVERY ML and Deep Learning framework — PyTorch’s `loss.backward()` and `optimizer.step()` do this exact math at scale!',
        ],
        codeTitle: 'lesson_11_2_regression.py',
        code: `# Lesson 11.2: Linear Regression Trained with Gradient Descent + MAE/RMSE/R²
import math

# Dataset: Study Hours (X) -> Exam Score (y)
X = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0]
y = [52.0, 58.0, 63.0, 71.0, 76.0, 82.0, 89.0, 94.0]

# Initialize parameters & train via Gradient Descent
w, b = 0.0, 0.0
lr = 0.02
n = len(X)

for epoch in range(1500):
    preds = [w * x + b for x in X]
    dw = (-2 / n) * sum(x * (yi - pi) for x, yi, pi in zip(X, y, preds))
    db = (-2 / n) * sum(yi - pi for yi, pi in zip(y, preds))
    w -= lr * dw
    b -= lr * db

preds = [w * x + b for x in X]
mae = sum(abs(yi - pi) for yi, pi in zip(y, preds)) / n
rmse = math.sqrt(sum((yi - pi) ** 2 for yi, pi in zip(y, preds)) / n)
y_mean = sum(y) / n
r2 = 1 - sum((yi - pi) ** 2 for yi, pi in zip(y, preds)) / sum((yi - y_mean) ** 2 for yi in y)

print(f"Learned equation: score = {w:.2f} * hours + {b:.2f}")
print(f"Metrics -> MAE: {mae:.2f} | RMSE: {rmse:.2f} | R²: {r2:.4f}")
print(f"Prediction for 6.5 study hours: {w * 6.5 + b:.1f}")
`,
        expectedOutput: `Learned equation: score = 6.04 * hours + 45.96
Metrics -> MAE: 0.62 | RMSE: 0.74 | R²: 0.9972
Prediction for 6.5 study hours: 85.2`,
        practicePrompt: 'Try changing the learning rate `lr` to `0.001` vs `0.02` and compare how accurate the model is after 500 epochs.',
        practiceSolution: `# lr=0.001 converges much slower (higher RMSE after 500 epochs) while lr=0.02 reaches R² > 0.99 quickly.`,
        proTip: 'If Gradient Descent prints `nan` or huge numbers, your learning rate `lr` is too high — divide `lr` by 10 or standardize your features first!',
      },
      {
        id: 'py-11-3',
        sectionId: 'sec-11-ml-sklearn',
        number: '11.3',
        title: 'Supervised Classification — Logistic Regression, Confusion Matrix & F1',
        level: 'Data Science',
        durationMin: 40,
        summary: 'Predict probabilities with Sigmoid, evaluate Confusion Matrix (TP/FP/FN/TN), Precision, Recall, and F1.',
        keyPoints: [
          'Classification predicts discrete classes (Pass/Fail, Spam/Not Spam, Disease/Healthy).',
          'Logistic Regression maps linear scores `z = w*x + b` to probabilities `(0, 1)` via Sigmoid `1 / (1 + e^-z)`.',
          'Precision = `TP / (TP + FP)` ("when we predict Positive, how often are we right?").',
          'Recall = `TP / (TP + FN)` ("of all real Positives, how many did we catch?"). F1 balances both!',
        ],
        explanation: [
          'In medical diagnosis or drought early-warning (like DroughtSense-Africa!), **Recall** is critical because missing a real crisis (False Negative) is far costlier than a false alarm. Always inspect the full Confusion Matrix, not just Accuracy!',
        ],
        codeTitle: 'lesson_11_3_classification.py',
        code: `# Lesson 11.3: Binary Classification — Sigmoid & Confusion Matrix Metrics
import math

def sigmoid(z: float) -> float:
    return 1.0 / (1.0 + math.exp(-z))

# Actual labels (1=Passed, 0=Failed) and predicted probabilities
y_true = [1, 1, 0, 1, 0, 0, 1, 1, 0, 1]
logits = [2.4, 1.1, -1.8, -0.3, -2.5, 0.4, 3.1, 0.9, -0.9, 1.7]
probs  = [round(sigmoid(z), 3) for z in logits]
y_pred = [1 if p >= 0.5 else 0 for p in probs]

tp = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 1)
tn = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 0)
fp = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 1)
fn = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 0)

accuracy  = (tp + tn) / len(y_true)
precision = tp / (tp + fp) if (tp + fp) else 0.0
recall    = tp / (tp + fn) if (tp + fn) else 0.0
f1        = 2 * precision * recall / (precision + recall)

print(f"Confusion Matrix -> TP={tp}, FP={fp}, FN={fn}, TN={tn}")
print(f"Accuracy : {accuracy:.1%}")
print(f"Precision: {precision:.1%}")
print(f"Recall   : {recall:.1%}")
print(f"F1 Score : {f1:.3f}")
`,
        expectedOutput: `Confusion Matrix -> TP=5, FP=1, FN=1, TN=3
Accuracy : 80.0%
Precision: 83.3%
Recall   : 83.3%
F1 Score : 0.833`,
        practicePrompt: 'Lower the classification threshold from `0.5` to `0.35` and observe how Recall increases while Precision may trade off.',
        practiceSolution: `y_pred_35 = [1 if p >= 0.35 else 0 for p in probs]
tp = sum(1 for t, p in zip(y_true, y_pred_35) if t == 1 and p == 1)
fn = sum(1 for t, p in zip(y_true, y_pred_35) if t == 1 and p == 0)
print("Recall @ 0.35:", f"{tp/(tp+fn):.1%}")`,
        proTip: 'In Scikit-Learn, print `classification_report(y_test, y_pred)` and `roc_auc_score(y_test, y_probs)` for instant full diagnostics.',
      },
    ],
  },
  {
    id: 'sec-12-capstone',
    order: 12,
    stage: 'Data Science Roadmap',
    title: 'Section 12: Unsupervised ML, Tuning & End-to-End Capstone Roadmap',
    subtitle: 'Cluster unlabeled data with K-Means, cross-validate & tune models, save artifacts, and ship a full DS project.',
    icon: 'bi-trophy-fill',
    color: '#eab308',
    estimatedHours: 10,
    lessons: [
      {
        id: 'py-12-1',
        sectionId: 'sec-12-capstone',
        number: '12.1',
        title: 'Unsupervised Learning — K-Means Clustering & PCA Intuition',
        level: 'Data Science',
        durationMin: 35,
        summary: 'Discover hidden customer or data segments automatically using K-Means without labeled targets.',
        keyPoints: [
          'Unsupervised learning finds hidden structure when you have NO target column `y`.',
          'K-Means alternates 2 steps until convergence: (1) assign each point to nearest centroid, (2) recompute centroid means.',
          'Always scale features BEFORE K-Means (distance metrics break if scales differ!).',
          'PCA (Principal Component Analysis) compresses high-dimensional features into top orthogonal variance axes.',
        ],
        explanation: [
          'K-Means is one of the cleanest algorithms in all of Data Science — you can code it in 20 lines of pure Python and see customer clusters emerge right in front of your eyes!',
        ],
        codeTitle: 'lesson_12_1_kmeans.py',
        code: `# Lesson 12.1: K-Means Clustering From Scratch (2D Learner Segmentation)
import math

# Points: (weekly_study_hours, avg_quiz_score)
points = [
    (2, 55), (3, 60), (2.5, 58),      # Cluster A: Beginners needing support
    (12, 92), (14, 96), (13, 94),     # Cluster B: High-momentum learners
]

def dist(p, c):
    return math.hypot(p[0] - c[0], p[1] - c[1])

centroids = [points[0], points[-1]]
for _ in range(10):
    clusters = [[], []]
    for pt in points:
        nearest = 0 if dist(pt, centroids[0]) <= dist(pt, centroids[1]) else 1
        clusters[nearest].append(pt)
    centroids = [
        (round(sum(p[0] for p in cl) / len(cl), 2), round(sum(p[1] for p in cl) / len(cl), 2))
        for cl in clusters
    ]

for idx, (c, cl) in enumerate(zip(centroids, clusters), start=1):
    print(f"Cluster {idx} centroid={c} -> members={cl}")
`,
        expectedOutput: `Cluster 1 centroid=(2.5, 57.67) -> members=[(2, 55), (3, 60), (2.5, 58)]
Cluster 2 centroid=(13.0, 94.0) -> members=[(12, 92), (14, 96), (13, 94)]`,
        practicePrompt: 'Assign a brand new learner `(9, 85)` to the nearest learned centroid and print which cluster they belong to.',
        practiceSolution: `new_pt = (9, 85)
cluster_id = 1 if dist(new_pt, centroids[0]) <= dist(new_pt, centroids[1]) else 2
print(f"New learner {new_pt} -> Cluster {cluster_id}")`,
        proTip: 'Use the Elbow Method (plot inertia vs K) and Silhouette Score in Scikit-Learn to choose the best number of clusters K.',
      },
      {
        id: 'py-12-2',
        sectionId: 'sec-12-capstone',
        number: '12.2',
        title: 'Cross-Validation, Hyperparameter Tuning & Saving Models (joblib)',
        level: 'Data Science',
        durationMin: 35,
        summary: 'Validate robustly with K-Fold CV, diagnose overfitting vs underfitting, and persist models for production APIs.',
        keyPoints: [
          'A single train/test split can be lucky or unlucky — 5-Fold Cross-Validation averages score across 5 rotating folds.',
          'Overfitting = Train 99%, Val 70% (fix: simpler model, regularization, more data). Underfitting = Train 62%, Val 60% (fix: richer features/model).',
          'Use `GridSearchCV` or `RandomizedSearchCV` to tune hyperparameters inside your Pipeline.',
          'Save trained Pipelines with `joblib.dump(pipe, "model.joblib")` and serve them via FastAPI!',
        ],
        explanation: [
          'Shipping a real ML system requires proving that your model generalizes reliably across unseen data folds and packaging the entire `Pipeline` (scaler + encoder + model) into one versioned file.',
        ],
        codeTitle: 'lesson_12_2_kfold_cv.py',
        code: `# Lesson 12.2: K-Fold Cross-Validation & Overfitting Diagnosis
# Scikit-Learn production snippet:
#   from sklearn.model_selection import cross_val_score, GridSearchCV
#   import joblib
#   scores = cross_val_score(pipe, X_train, y_train, cv=5, scoring="r2")
#   joblib.dump(best_pipe, "student_predictor_v1.joblib")
import statistics

def k_fold_indices(n: int, k: int = 5):
    fold_size = n // k
    indices = list(range(n))
    for i in range(k):
        val = indices[i * fold_size : (i + 1) * fold_size]
        train = [idx for idx in indices if idx not in val]
        yield i + 1, train, val

# Simulate 5-fold validation scores on a 25-row dataset
fold_r2 = [0.89, 0.92, 0.87, 0.91, 0.90]
for fold_num, tr, va in k_fold_indices(25, k=5):
    print(f"Fold {fold_num}: train={len(tr)} rows, val={len(va)} rows -> val R² = {fold_r2[fold_num-1]:.2f}")

mean_cv = statistics.mean(fold_r2)
std_cv = statistics.stdev(fold_r2)
print(f"\n5-Fold CV Summary: {mean_cv:.3f} ± {std_cv:.3f} (Low variance = stable model!)")
`,
        expectedOutput: `Fold 1: train=20 rows, val=5 rows -> val R² = 0.89
Fold 2: train=20 rows, val=5 rows -> val R² = 0.92
Fold 3: train=20 rows, val=5 rows -> val R² = 0.87
Fold 4: train=20 rows, val=5 rows -> val R² = 0.91
Fold 5: train=20 rows, val=5 rows -> val R² = 0.90

5-Fold CV Summary: 0.898 ± 0.019 (Low variance = stable model!)`,
        practicePrompt: 'Write a tiny diagnostic function `diagnose_fit(train_score, val_score)` that returns `"Underfitting"`, `"Overfitting"`, or `"Well-Generalized"`.',
        practiceSolution: `def diagnose_fit(train_score: float, val_score: float) -> str:
    if train_score < 0.75 and val_score < 0.75:
        return "Underfitting (add features / stronger model)"
    if train_score - val_score > 0.12:
        return "Overfitting (regularize / add data)"
    return "Well-Generalized!"

print(diagnose_fit(0.98, 0.71))
print(diagnose_fit(0.91, 0.89))`,
        proTip: 'Always keep a final untouched Holdout Test Set separate from Cross-Validation — touch it ONLY once after selecting your final model!',
      },
      {
        id: 'py-12-3',
        sectionId: 'sec-12-capstone',
        number: '12.3',
        title: 'End-to-End Data Science Capstone & Next-Level AI Roadmap',
        level: 'Data Science',
        durationMin: 45,
        summary: 'Combine clean Python, EDA, feature engineering, ML modeling, and API deployment into a portfolio-grade capstone.',
        keyPoints: [
          'Every strong DS portfolio project has 6 clean steps: Problem Framing -> Data Acquisition -> Cleaning & EDA -> Baseline + Tuned Model -> Error Analysis -> Deployed App/API.',
          'Organize repos cleanly on your 5 TB Drive (`G:\\My Drive\\AYUOB-Projects\\ds-capstone`): `data/`, `notebooks/`, `src/`, `models/`, `app.py`, `README.md`.',
          'Next-level progression after mastering these 12 sections: SQL Analytics -> XGBoost/LightGBM -> PyTorch Deep Learning -> NLP/Transformers & MLOps.',
          'Practice 45–60 minutes daily and check off your Python Mastery habit row in AYUOB OS Daily Tracker!',
        ],
        explanation: [
          'Congratulations on reaching the Capstone stage! A real Data Science capstone ties every lesson from Section 1 through Section 12 together: clean Python classes & typing, CSV ingestion, outlier cleaning, feature engineering, model training, evaluation metrics, and clear stakeholder reporting.',
          'Run the complete mini End-to-End Capstone Predictor right here in Code Studio — then expand it in VS Code with Pandas + Scikit-Learn + FastAPI/Streamlit!',
        ],
        codeTitle: 'lesson_12_3_capstone.py',
        code: `# Lesson 12.3: End-to-End Mini Data Science Pipeline (Student Success Predictor)
from dataclasses import dataclass
import math

@dataclass
class LearnerProfile:
    name: str
    weekly_hours: float
    attendance_pct: float
    projects_built: int

class StudentSuccessModel:
    """Mini end-to-end ML pipeline: Feature Scaling -> Scoring -> Risk Decision."""
    def __init__(self) -> None:
        # Learned weights (would come from LogisticRegression.fit in sklearn)
        self.weights = {"hours": 0.35, "attendance": 0.04, "projects": 0.65}
        self.bias = -5.2

    def predict_proba(self, learner: LearnerProfile) -> float:
        z = (
            self.weights["hours"] * learner.weekly_hours
            + self.weights["attendance"] * learner.attendance_pct
            + self.weights["projects"] * learner.projects_built
            + self.bias
        )
        return round(1.0 / (1.0 + math.exp(-z)), 3)

    def recommend(self, learner: LearnerProfile) -> str:
        p = self.predict_proba(learner)
        tier = "ON TRACK" if p >= 0.75 else ("WATCH" if p >= 0.50 else "NEEDS BOOST")
        return f"{learner.name:10} | Mastery Prob: {p:5.1%} | Status: {tier}"

model = StudentSuccessModel()
cohort = [
    LearnerProfile("Ayuob", weekly_hours=10, attendance_pct=95, projects_built=4),
    LearnerProfile("Omar",  weekly_hours=5,  attendance_pct=82, projects_built=2),
    LearnerProfile("Ali",   weekly_hours=2,  attendance_pct=60, projects_built=0),
]

print("=== AYUOB OS Capstone Prediction Report ===")
for person in cohort:
    print(" ", model.recommend(person))
`,
        expectedOutput: `=== AYUOB OS Capstone Prediction Report ===
  Ayuob      | Mastery Prob: 99.1% | Status: ON TRACK
  Omar       | Mastery Prob: 75.6% | Status: ON TRACK
  Ali        | Mastery Prob: 10.9% | Status: NEEDS BOOST`,
        practicePrompt: 'Add a `simulate_improvement(learner)` method that shows how much `Ali`’s probability jumps if he adds +4 weekly hours and builds 2 projects!',
        practiceSolution: `improved = LearnerProfile("Ali (+Plan)", weekly_hours=6, attendance_pct=80, projects_built=2)
print("Before:", model.recommend(cohort[2]))
print("After :", model.recommend(improved))`,
        proTip: 'Document every capstone project with a clean `README.md` showing Problem -> Dataset -> Key Insight -> Metrics -> Screenshot. That is what wins internships, clients, and research grants!',
      },
    ],
  },
];
