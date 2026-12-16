import { PYTHON_SECTIONS_PART_1, type PythonLesson, type PythonLevel, type PythonSection } from './pythonMasteryPart1';
import { PYTHON_SECTIONS_PART_2 } from './pythonMasteryPart2';

export type { PythonLesson, PythonLevel, PythonSection };

export const PYTHON_SECTIONS: PythonSection[] = [
  ...PYTHON_SECTIONS_PART_1,
  ...PYTHON_SECTIONS_PART_2,
];

export const ALL_PYTHON_LESSONS: PythonLesson[] = PYTHON_SECTIONS.flatMap((s) => s.lessons);

export function findPythonLesson(lessonId: string | null | undefined): PythonLesson | null {
  if (!lessonId) return null;
  return ALL_PYTHON_LESSONS.find((l) => l.id === lessonId) ?? null;
}

export interface CheatsheetCard {
  id: string;
  category: 'Core Python' | 'Structures & OOP' | 'Advanced Python' | 'Data Science & ML';
  title: string;
  icon: string;
  color: string;
  snippet: string;
  notes: string;
}

export const PYTHON_CHEATSHEET: CheatsheetCard[] = [
  {
    id: 'cs-types',
    category: 'Core Python',
    title: 'Variables, Types & Casting',
    icon: 'bi-type',
    color: '#2563eb',
    notes: 'Dynamic typing; check types with isinstance(x, int); compare None with `is None`.',
    snippet: `x: int = 42          # int
y: float = 3.14      # float
s: str = "Python"    # str
ok: bool = True      # bool
empty = None         # NoneType

int("25")            # 25
float("9.5")         # 9.5
str(100)             # "100"
isinstance(x, int)   # True
x is None            # False`,
  },
  {
    id: 'cs-strings',
    category: 'Core Python',
    title: 'Strings, Slicing & f-Strings',
    icon: 'bi-quote',
    color: '#0ea5e9',
    notes: 'Strings are immutable — reassign after .strip() / .lower() / .replace().',
    snippet: `s = "  Hello Python  "
s.strip().lower()          # "hello python"
s.replace("Python", "AI")  # "  Hello AI  "
"a,b,c".split(",")         # ['a', 'b', 'c']
"-".join(["2027","03"])    # "2027-03"

text = "DataScience"
text[:4]                   # "Data"
text[-7:]                  # "Science"
text[::-1]                 # reverse

f"{12345.678:,.2f}"        # "12,345.68"
f"{0.874:.1%}"             # "87.4%"`,
  },
  {
    id: 'cs-control',
    category: 'Core Python',
    title: 'Control Flow, Loops & Unpacking',
    icon: 'bi-signpost-split-fill',
    color: '#10b981',
    notes: 'Prefer enumerate() and zip() over manual index counters.',
    snippet: `status = "Pass" if score >= 60 else "Retry"

if 90 <= score <= 100:
    grade = "A"
elif score >= 80:
    grade = "B"
else:
    grade = "C"

for i, val in enumerate(items, start=1):
    print(i, val)

for name, pts in zip(names, scores):
    print(name, pts)

first, *mid, last = [1, 2, 3, 4, 5]`,
  },
  {
    id: 'cs-lists-sets',
    category: 'Structures & OOP',
    title: 'Lists, Tuples & Sets',
    icon: 'bi-list-ul',
    color: '#16a34a',
    notes: 'Lists = ordered mutable; Tuples = immutable records; Sets = unique O(1) lookup.',
    snippet: `nums = [3, 1, 4, 1, 5]
nums.append(9)
nums.pop()                  # remove & return last
sorted(nums, reverse=True)  # new list (non-mutating)
[x**2 for x in nums if x > 2]

pt = (2.04, 45.31)          # tuple
single = (42,)              # 1-element tuple!

a, b = {1, 2, 3}, {3, 4, 5}
a | b   # union:        {1, 2, 3, 4, 5}
a & b   # intersection: {3}
a - b   # difference:   {1, 2}`,
  },
  {
    id: 'cs-dicts',
    category: 'Structures & OOP',
    title: 'Dictionaries & Collections',
    icon: 'bi-braces-asterisk',
    color: '#8b5cf6',
    notes: 'Use .get(k, default) for safe access; Counter & defaultdict simplify grouping.',
    snippet: `user = {"name": "Ayuob", "role": "Dev"}
user.get("city", "Mogadishu")    # safe default
for k, v in user.items(): ...
merged = user | {"track": "AI"}  # Python 3.9+

# Dict comprehension
squares = {n: n**2 for n in range(1, 6)}

from collections import Counter, defaultdict
Counter(["a", "b", "a"]).most_common(1)
groups = defaultdict(list)`,
  },
  {
    id: 'cs-functions',
    category: 'Core Python',
    title: 'Functions, *args, **kwargs & Lambdas',
    icon: 'bi-braces',
    color: '#6366f1',
    notes: 'Never use mutable defaults like `items=[]` — always default to `None`!',
    snippet: `def stats(*nums: float, scale: float = 1.0) -> tuple[float, float]:
    avg = (sum(nums) / len(nums)) * scale
    return min(nums), round(avg, 2)

def add_item(x: str, bag: list[str] | None = None):
    bag = [] if bag is None else bag
    bag.append(x)
    return bag

# Sorting records with lambda key
ranked = sorted(rows, key=lambda r: (-r["score"], r["name"]))`,
  },
  {
    id: 'cs-files-errors',
    category: 'Core Python',
    title: 'Files, JSON, CSV & Exceptions',
    icon: 'bi-file-earmark-code',
    color: '#f59e0b',
    notes: 'Always use `with open(..., encoding="utf-8")` and catch specific exception classes.',
    snippet: `from pathlib import Path
import json, csv

text = Path("notes.txt").read_text(encoding="utf-8")
data = json.loads('{"ok": true}')
json.dumps(data, indent=2)

with open("data.csv", encoding="utf-8") as f:
    rows = list(csv.DictReader(f))

try:
    val = float(raw)
except ValueError as err:
    print("Bad number:", err)
finally:
    print("Cleanup always runs")`,
  },
  {
    id: 'cs-oop',
    category: 'Structures & OOP',
    title: 'Classes, @property & @dataclass',
    icon: 'bi-diagram-3-fill',
    color: '#ec4899',
    notes: 'Use @dataclass for clean data containers; @property for validated attributes.',
    snippet: `from dataclasses import dataclass, field

@dataclass(order=True)
class ModelRun:
    score: float
    name: str
    tags: list[str] = field(default_factory=list, compare=False)

class Tracker:
    def __init__(self, target: int):
        self._progress = 0
        self.target = target
    @property
    def progress(self) -> int:
        return self._progress
    @progress.setter
    def progress(self, v: int):
        if not 0 <= v <= 100: raise ValueError("0..100")
        self._progress = v`,
  },
  {
    id: 'cs-generators-decorators',
    category: 'Advanced Python',
    title: 'Generators, Decorators & Context Managers',
    icon: 'bi-lightning-charge-fill',
    color: '#7c3aed',
    notes: 'Generators stream huge data in O(1) memory; always use @wraps(fn) in decorators.',
    snippet: `from functools import wraps, lru_cache

def batches(seq, size=32):
    for i in range(0, len(seq), size):
        yield seq[i:i + size]

gen = (x * x for x in range(1_000_000))  # lazy!

def timer(fn):
    @wraps(fn)
    def wrap(*a, **kw):
        return fn(*a, **kw)
    return wrap

@lru_cache(maxsize=None)
def fib(n: int) -> int:
    return n if n <= 1 else fib(n-1) + fib(n-2)`,
  },
  {
    id: 'cs-typing-async',
    category: 'Advanced Python',
    title: 'Type Hints, Testing & Async/Await',
    icon: 'bi-shield-check',
    color: '#0f766e',
    notes: 'Run pytest on `test_*.py`; use asyncio.gather() for concurrent I/O.',
    snippet: `from typing import Callable, TypedDict
import asyncio

def apply(xs: list[float], fn: Callable[[float], float]) -> list[float]:
    return [fn(x) for x in xs]

assert apply([1, 2], lambda n: n * 10) == [10, 20]

async def fetch_all(urls: list[str]):
    return await asyncio.gather(*(fetch(u) for u in urls))`,
  },
  {
    id: 'cs-numpy',
    category: 'Data Science & ML',
    title: 'NumPy Essentials (Vectorized Math)',
    icon: 'bi-grid-3x3-gap-fill',
    color: '#0284c7',
    notes: 'Use `@` for matrix multiplication, `axis=0` for columns, `axis=1` for rows.',
    snippet: `import numpy as np

a = np.array([10, 20, 30, 40])
np.zeros((3, 4))             # 3x4 zeros
np.arange(0, 10, 2)          # [0, 2, 4, 6, 8]
np.linspace(0, 1, 5)         # 5 evenly spaced points

a[a > 15]                    # boolean mask: [20, 30, 40]
a.mean(), a.std(), a.sum()   # fast C aggregations
X @ weights + bias           # matrix-vector prediction
M.reshape(-1, 1)             # convert to column vector`,
  },
  {
    id: 'cs-pandas-core',
    category: 'Data Science & ML',
    title: 'Pandas — Load, Inspect, Filter & Clean',
    icon: 'bi-table',
    color: '#16a34a',
    notes: 'Use `&`, `|`, `~` with parentheses for multi-condition DataFrame filters.',
    snippet: `import pandas as pd

df = pd.read_csv("dataset.csv")
df.head(); df.info(); df.describe(); df.isna().sum()

# Select & filter
sub = df.loc[(df["score"] >= 80) & (df["track"] == "Tech"), ["name", "score"]]

# Clean
df["city"] = df["city"].str.strip().str.title()
df["age"] = df["age"].fillna(df["age"].median())
df = df.drop_duplicates(subset=["email"])
df["date"] = pd.to_datetime(df["date"])`,
  },
  {
    id: 'cs-pandas-agg',
    category: 'Data Science & ML',
    title: 'Pandas — GroupBy, Merge & Pivot Tables',
    icon: 'bi-funnel-fill',
    color: '#15803d',
    notes: 'Always verify row counts after pd.merge() to detect unexpected duplicate keys.',
    snippet: `# GroupBy Split-Apply-Combine
summary = (
    df.groupby("category", as_index=False)
      .agg(orders=("id", "count"), revenue=("amount", "sum"), avg=("amount", "mean"))
      .sort_values("revenue", ascending=False)
)

# SQL-style joins
joined = pd.merge(orders, clients, on="client_id", how="left")

# Pivot table & monthly resample
pd.pivot_table(df, values="sales", index="region", columns="year", aggfunc="sum")
df.set_index("date").resample("ME")["sales"].sum()`,
  },
  {
    id: 'cs-viz',
    category: 'Data Science & ML',
    title: 'Matplotlib & Seaborn Visualization',
    icon: 'bi-bar-chart-line-fill',
    color: '#0d9488',
    notes: 'Time->Line | Category->Bar | Distribution->Hist/Box | 2 Numerics->Scatter | Matrix->Heatmap.',
    snippet: `import matplotlib.pyplot as plt
import seaborn as sns

fig, ax = plt.subplots(figsize=(8, 4.5))
sns.histplot(df["score"], kde=True, color="#2563eb", ax=ax)
ax.set_title("Score Distribution")
ax.set_xlabel("Score"); ax.set_ylabel("Count")
plt.tight_layout(); plt.savefig("chart.png", dpi=150)

# Correlation heatmap
sns.heatmap(df.corr(numeric_only=True), annot=True, cmap="coolwarm")`,
  },
  {
    id: 'cs-sklearn',
    category: 'Data Science & ML',
    title: 'Scikit-Learn Leak-Free ML Pipeline',
    icon: 'bi-cpu-fill',
    color: '#ea580c',
    notes: 'Split FIRST, fit preprocessors inside Pipeline ONLY on X_train, evaluate on X_test.',
    snippet: `from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.ensemble import RandomForestClassifier
import joblib

X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)
pre = ColumnTransformer([
    ("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), num_cols),
    ("cat", Pipeline([("imp", SimpleImputer(strategy="most_frequent")), ("oh", OneHotEncoder(handle_unknown="ignore"))]), cat_cols),
])
pipe = Pipeline([("pre", pre), ("clf", RandomForestClassifier(n_estimators=200, random_state=42))])
pipe.fit(X_tr, y_tr)
print("5-Fold CV:", cross_val_score(pipe, X_tr, y_tr, cv=5).mean())
joblib.dump(pipe, "model_v1.joblib")`,
  },
  {
    id: 'cs-metrics',
    category: 'Data Science & ML',
    title: 'ML Evaluation Metrics & Big-O Quick Guide',
    icon: 'bi-speedometer2',
    color: '#eab308',
    notes: 'Pick metrics matching business cost (Recall for risk/medical, RMSE/R² for regression).',
    snippet: `# Regression:    MAE, RMSE, R² (1.0 = perfect)
# Classification: Accuracy, Precision, Recall, F1, ROC-AUC
# Clustering:     Inertia (Elbow), Silhouette Score (-1..+1)

# Python Container Big-O Speed:
#   list[i] / list.append()     -> O(1)
#   x in list                   -> O(n)  (slow on big lists!)
#   x in set / dict[k]          -> O(1)  (hash lookup — super fast!)
#   sorted(items)               -> O(n log n) Timsort`,
  },
];

/** Builds the complete, structured Python Mastery Language Notebook in clean Markdown (for /notes or .md download). */
export function buildPythonFullNotebookMarkdown(): string {
  const lines: string[] = [
    '# Python Mastery Complete Language Notebook (From Scratch to Data Science Roadmap)',
    '',
    `> **12 Sections · ${ALL_PYTHON_LESSONS.length} Practical Lessons · Runnable Python 3 Examples · Exercises & Solutions**`,
    '> Open any lesson inside **AYUOB OS → Learning → Python Mastery** and click **Practice in Code Studio** to run code interactively.',
    '',
    '## Roadmap Overview',
    ...PYTHON_SECTIONS.map(
      (s) => `- **Section ${s.order}** (${s.stage}, ~${s.estimatedHours}h): ${s.title.replace(/^Section \d+:\s*/, '')}`,
    ),
    '',
    '---',
    '',
  ];

  for (const sec of PYTHON_SECTIONS) {
    lines.push(`## ${sec.title}`);
    lines.push(`*${sec.subtitle}* (~${sec.estimatedHours} hours · Stage: **${sec.stage}**)`);
    lines.push('');

    for (const lesson of sec.lessons) {
      lines.push(`### Lesson ${lesson.number}: ${lesson.title} \`[${lesson.level} · ${lesson.durationMin} min]\``);
      lines.push(lesson.summary);
      lines.push('');
      for (const para of lesson.explanation) {
        lines.push(para);
        lines.push('');
      }
      lines.push('**Key Takeaways:**');
      for (const pt of lesson.keyPoints) {
        lines.push(`- ${pt}`);
      }
      lines.push('');
      lines.push(`**Practical Example (\`${lesson.codeTitle}\`):**`);
      lines.push('```python');
      lines.push(lesson.code.trimEnd());
      lines.push('```');
      lines.push('');
      lines.push('**Expected Output:**');
      lines.push('```text');
      lines.push(lesson.expectedOutput.trimEnd());
      lines.push('```');
      lines.push('');
      lines.push(`**Practice Challenge:** ${lesson.practicePrompt}`);
      lines.push('');
      lines.push(`> **Pro Tip:** ${lesson.proTip}`);
      lines.push('');
    }
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}

/** Builds the dense Python & Data Science Master Cheatsheet in clean Markdown. */
export function buildPythonCheatsheetMarkdown(): string {
  const lines: string[] = [
    '# Python & Data Science Master Cheatsheet',
    '',
    '> Complete quick-reference covering **Core Python**, **Data Structures & OOP**, **Advanced Python**, **NumPy**, **Pandas**, **Matplotlib/Seaborn**, and **Scikit-Learn ML Pipelines**.',
    '',
  ];

  const groups: Array<CheatsheetCard['category']> = [
    'Core Python',
    'Structures & OOP',
    'Advanced Python',
    'Data Science & ML',
  ];

  for (const cat of groups) {
    lines.push(`## ${cat}`);
    lines.push('');
    for (const card of PYTHON_CHEATSHEET.filter((c) => c.category === cat)) {
      lines.push(`### ${card.title}`);
      lines.push(`*${card.notes}*`);
      lines.push('```python');
      lines.push(card.snippet.trimEnd());
      lines.push('```');
      lines.push('');
    }
  }

  return lines.join('\n');
}

/** Exports the entire 12-Section Python Curriculum as a real Jupyter Notebook (.ipynb) ready for VS Code & 5 TB Google Drive! */
export function buildPythonJupyterNotebookJson(): string {
  const cells: Array<Record<string, unknown>> = [
    {
      cell_type: 'markdown',
      metadata: {},
      source: [
        '# AYUOB OS — Python Mastery: Scratch to Data Science Notebook\n',
        '\n',
        `**12 Sections · ${ALL_PYTHON_LESSONS.length} Practical Lessons** — Open in VS Code (` + '`G:\\My Drive\\AYUOB-Projects`' + `) or JupyterLab and run every cell top-to-bottom!\n`,
      ],
    },
  ];

  for (const sec of PYTHON_SECTIONS) {
    cells.push({
      cell_type: 'markdown',
      metadata: {},
      source: [`---\n`, `## ${sec.title}\n`, `*${sec.subtitle}*\n`],
    });
    for (const lesson of sec.lessons) {
      cells.push({
        cell_type: 'markdown',
        metadata: {},
        source: [
          `### Lesson ${lesson.number}: ${lesson.title} (${lesson.level})\n\n`,
          `${lesson.explanation.join('\n\n')}\n\n`,
          `**Key Takeaways:**\n`,
          ...lesson.keyPoints.map((k) => `- ${k}\n`),
          `\n**Practice Challenge:** ${lesson.practicePrompt}\n`,
        ],
      });
      cells.push({
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: lesson.code.split('\n').map((line, i, arr) => (i < arr.length - 1 ? `${line}\n` : line)),
      });
    }
  }

  return JSON.stringify(
    {
      cells,
      metadata: {
        kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
        language_info: { name: 'python', version: '3.12.0' },
      },
      nbformat: 4,
      nbformat_minor: 5,
    },
    null,
    2,
  );
}
