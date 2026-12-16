export type PythonLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Data Science';

export interface PythonLesson {
  id: string;
  sectionId: string;
  number: string;
  title: string;
  level: PythonLevel;
  durationMin: number;
  summary: string;
  keyPoints: string[];
  explanation: string[];
  codeTitle: string;
  code: string;
  expectedOutput: string;
  practicePrompt: string;
  practiceSolution: string;
  proTip: string;
}

export interface PythonSection {
  id: string;
  order: number;
  stage: 'Foundation' | 'Core Python' | 'Advanced Python' | 'Data Science Roadmap';
  title: string;
  subtitle: string;
  icon: string;
  color: string;
  estimatedHours: number;
  lessons: PythonLesson[];
}

export const PYTHON_SECTIONS_PART_1: PythonSection[] = [
  {
    id: 'sec-01-scratch',
    order: 1,
    stage: 'Foundation',
    title: 'Section 1: Python From Scratch — Setup, Variables & Strings',
    subtitle: 'Start from zero: syntax, data types, dynamic typing, string slicing, and modern f-strings.',
    icon: 'bi-rocket-takeoff-fill',
    color: '#2563eb',
    estimatedHours: 4,
    lessons: [
      {
        id: 'py-1-1',
        sectionId: 'sec-01-scratch',
        number: '1.1',
        title: 'Your First Program, print(), Comments & Indentation',
        level: 'Beginner',
        durationMin: 20,
        summary: 'Understand how Python executes top-to-bottom, formats output, and uses indentation instead of braces.',
        keyPoints: [
          'Python executes line-by-line without needing semicolons or curly braces.',
          'Comments start with # and explain WHY code exists (ignored at runtime).',
          'print() accepts multiple values, sep="..." for separators, and end="..." for line endings.',
          'Indentation (4 spaces) defines code blocks — consistent spacing is mandatory.',
        ],
        explanation: [
          'Python was designed to read almost like plain English. Every statement sits on its own line, and blocks of code are grouped by 4 spaces of indentation rather than `{ }` braces.',
          'The built-in `print()` function displays values to your terminal or Code Studio console. You can pass multiple items separated by commas, customize the separator with `sep`, and change the ending character with `end`.',
          'Use `#` for single-line comments and triple quotes `"""..."""` for docstrings that document modules, classes, and functions.',
        ],
        codeTitle: 'lesson_1_1_hello.py',
        code: `# Lesson 1.1: Your First Python Program & Output Formatting

# Single-line comment: Python ignores everything after #
print("Welcome to AYUOB OS — Python Mastery!")

# Printing multiple values with custom separators
name = "Ayuob"
track = "Data Science"
year = 2027
print("Learner:", name, "| Track:", track, "| Goal:", year)
print("2027", "03", "31", sep="-")

# Controlling line endings with end=
print("Loading Python", end="... ")
print("Ready!")

# Simple ASCII banner
print("=" * 38)
print("  Build. Track. Grow. Master Python!")
print("=" * 38)
`,
        expectedOutput: `Welcome to AYUOB OS — Python Mastery!
Learner: Ayuob | Track: Data Science | Goal: 2027
2027-03-31
Loading Python... Ready!
======================================
  Build. Track. Grow. Master Python!
======================================`,
        practicePrompt: 'Print your own profile card showing your name, university/company, daily study target in minutes, and a dashed border line using "-" * 32.',
        practiceSolution: `name = "Ayuob"
org = "JSOM TECH"
daily_minutes = 60
print("-" * 32)
print("Profile:", name, "| Org:", org)
print("Daily Goal:", daily_minutes, "minutes")
print("-" * 32)`,
        proTip: 'Press Ctrl+Enter in Code Studio to run real Python 3 immediately right in your browser.',
      },
      {
        id: 'py-1-2',
        sectionId: 'sec-01-scratch',
        number: '1.2',
        title: 'Variables, Dynamic Typing & Core Data Types',
        level: 'Beginner',
        durationMin: 25,
        summary: 'Master int, float, str, bool, None, type inspection, and safe type casting.',
        keyPoints: [
          'Variables use snake_case (e.g., total_score, is_active) and bind dynamically to objects.',
          'Core primitive types: int (whole numbers), float (decimals), str (text), bool (True/False), None (absence of value).',
          'Use type(x) or isinstance(x, int) to inspect types at runtime.',
          'Convert between types explicitly using int(), float(), str(), and bool().',
        ],
        explanation: [
          'In Python, a variable is a label pointing to an object in memory. You do not declare the type ahead of time; Python infers it automatically when you assign a value with `=`.',
          'Python integers have arbitrary precision (they never overflow!). Floating-point numbers (`float`) follow IEEE-754 decimal arithmetic — use `round(x, 2)` when formatting money or percentages.',
          'Type conversion (casting) is explicit: `"25" + 5` raises a `TypeError` because Python refuses to guess whether you meant string concatenation or addition. Always cast explicitly with `int("25") + 5`.',
        ],
        codeTitle: 'lesson_1_2_types.py',
        code: `# Lesson 1.2: Variables & Primitive Data Types

age = 22                    # int
gpa = 3.87                  # float
student = "Ayuob"           # str
is_enrolled = True          # bool
graduation_note = None      # NoneType

for label, val in [
    ("age", age),
    ("gpa", gpa),
    ("student", student),
    ("is_enrolled", is_enrolled),
    ("graduation_note", graduation_note),
]:
    print(f"{label:16} -> {val!r:10} ({type(val).__name__})")

# Explicit type casting
raw_hours = "42.5"
hours = float(raw_hours)
bonus_hours = int("8")
total_hours = hours + bonus_hours
print(f"Total study hours: {total_hours:.1f}h")

# Truthiness check
print("bool(0):", bool(0), "| bool(1):", bool(1), "| bool(''):", bool(""), "| bool('Py'):", bool("Py"))
`,
        expectedOutput: `age              -> 22         (int)
gpa              -> 3.87       (float)
student          -> 'Ayuob'    (str)
is_enrolled      -> True       (bool)
graduation_note  -> None       (NoneType)
Total study hours: 50.5h
bool(0): False | bool(1): True | bool(''): False | bool('Py'): True`,
        practicePrompt: 'Given price_str = "19.99" and qty_str = "3", convert both to numeric types, calculate the subtotal and 5% tax, and print the final total rounded to 2 decimal places.',
        practiceSolution: `price = float("19.99")
qty = int("3")
subtotal = price * qty
tax = subtotal * 0.05
total = subtotal + tax
print(f"Subtotal: \${subtotal:.2f} | Tax: \${tax:.2f} | Total: \${total:.2f}")`,
        proTip: 'Never name variables after built-in functions like `list`, `str`, `sum`, or `id` — doing so shadows the built-in!',
      },
      {
        id: 'py-1-3',
        sectionId: 'sec-01-scratch',
        number: '1.3',
        title: 'Strings Mastery — Indexing, Slicing, Methods & f-Strings',
        level: 'Beginner',
        durationMin: 30,
        summary: 'Clean, parse, slice, and format text like a data engineer using string methods and f-strings.',
        keyPoints: [
          'Strings are immutable sequences — methods return a NEW string without mutating the original.',
          'Indexing starts at 0 from the left and -1 from the right; slicing uses s[start:stop:step].',
          'Essential cleaning methods: .strip(), .lower(), .upper(), .title(), .replace(), .split(), .join().',
          'f-strings support expressions, padding, commas, and precision: f"{val:,.2f}".',
        ],
        explanation: [
          'Nearly every real-world dataset contains messy text: extra whitespace, inconsistent casing, or delimited fields. Mastering Python strings pays off immediately in Data Science and backend engineering.',
          'Slicing syntax `text[start:stop:step]` extracts substrings: `start` is inclusive, `stop` is exclusive, and `step=-1` reverses the string (`text[::-1]`).',
          'f-strings (`f"..."`) are the fastest, clearest way to format strings in modern Python. Format specifiers after `:` let you align columns, add thousand separators (`,`), format percentages (`.1%`), and control decimals (`.2f`).',
        ],
        codeTitle: 'lesson_1_3_strings.py',
        code: `# Lesson 1.3: Strings, Slicing & f-String Formatting

raw_record = "   ayuob adan abdi | python & data science | 94.567   "
cleaned = raw_record.strip()
parts = [p.strip() for p in cleaned.split("|")]

full_name = parts[0].title()
course = parts[1].title()
score = float(parts[2])

print("Cleaned Name :", full_name)
print("First 5 chars:", full_name[:5])
print("Last 4 chars :", full_name[-4:])
print("Reversed     :", full_name[::-1])

# Powerful f-string formatting
revenue = 128450.5
completion = 0.874
print(f"Report -> {full_name} | {course} | Score: {score:.1f}/100")
print(f"Revenue: \${revenue:,.2f} | Completion: {completion:.1%}")

# Splitting & joining words
tags = ["python", "numpy", "pandas", "ml"]
print("Hashtags:", " ".join(f"#{t}" for t in tags))
`,
        expectedOutput: `Cleaned Name : Ayuob Adan Abdi
First 5 chars: Ayuob
Last 4 chars : Abdi
Reversed     : idbA nadA bouyA
Report -> Ayuob Adan Abdi | Python & Data Science | Score: 94.6/100
Revenue: $128,450.50 | Completion: 87.4%
Hashtags: #python #numpy #pandas #ml`,
        practicePrompt: 'Clean the messy email "  AyUoB.Dev@JSOMTECH.COM  " by stripping spaces, lowercasing it, and extracting the username (before @) and domain (after @).',
        practiceSolution: `email = "  AyUoB.Dev@JSOMTECH.COM  ".strip().lower()
username, domain = email.split("@")
print(f"Email: {email} | User: {username} | Domain: {domain}")`,
        proTip: 'Strings are immutable: to modify text, reassign the result (`s = s.strip().lower()`).',
      },
    ],
  },
  {
    id: 'sec-02-control',
    order: 2,
    stage: 'Foundation',
    title: 'Section 2: Operators, Conditionals & Control Flow',
    subtitle: 'Build decision trees, loops, pattern matching, and clean iteration with enumerate() and zip().',
    icon: 'bi-signpost-split-fill',
    color: '#0ea5e9',
    estimatedHours: 4,
    lessons: [
      {
        id: 'py-2-1',
        sectionId: 'sec-02-control',
        number: '2.1',
        title: 'Arithmetic, Comparison, Logical & Membership Operators',
        level: 'Beginner',
        durationMin: 20,
        summary: 'Compute cleanly with //, %, **, chained comparisons, and short-circuit boolean logic.',
        keyPoints: [
          'Use / for float division, // for floor integer division, % for remainder (modulo), and ** for exponentiation.',
          'Python allows mathematical chained comparisons: 0 <= score <= 100.',
          'Logical operators: and, or, not (short-circuiting from left to right).',
          'Membership (in / not in) and Identity (is / is not — use `is None` for None checks!).',
        ],
        explanation: [
          'Understanding division operators prevents classic bugs: `7 / 2` gives `3.5`, `7 // 2` gives `3` (quotient), and `7 % 2` gives `1` (remainder — ideal for checking even/odd numbers or batching items).',
          'Python supports chained comparisons like `60 <= grade < 80`, which is cleaner and faster than writing `grade >= 60 and grade < 80`.',
          'Always compare against `None` using `x is None` or `x is not None` instead of `== None`.',
        ],
        codeTitle: 'lesson_2_1_operators.py',
        code: `# Lesson 2.1: Operators & Chained Comparisons

total_minutes = 145
hours = total_minutes // 60
remaining_mins = total_minutes % 60
print(f"{total_minutes} min = {hours}h {remaining_mins}m")

# Powers & Roots
print("2^10 =", 2 ** 10, "| sqrt(144) =", 144 ** 0.5)

# Chained comparisons & logical rules
score = 86
attendance = 92
passed = (70 <= score <= 100) and (attendance >= 80)
print("Eligible for distinction:", passed)

# Membership & identity checks
skills = ["python", "sql", "git"]
note = None
print("'python' in skills:", "python" in skills)
print("note is None:", note is None)
`,
        expectedOutput: `145 min = 2h 25m
2^10 = 1024 | sqrt(144) = 12.0
Eligible for distinction: True
'python' in skills: True
note is None: True`,
        practicePrompt: 'Write an expression that converts 3,725 seconds into hours, minutes, and remaining seconds using // and %.',
        practiceSolution: `secs = 3725
h = secs // 3600
m = (secs % 3600) // 60
s = secs % 60
print(f"{h:02d}:{m:02d}:{s:02d}")`,
        proTip: 'Use `is None` (identity) for None checks and `==` (equality) for values like numbers and strings.',
      },
      {
        id: 'py-2-2',
        sectionId: 'sec-02-control',
        number: '2.2',
        title: 'Conditionals: if / elif / else, Ternary & match-case',
        level: 'Beginner',
        durationMin: 25,
        summary: 'Structure clear branching logic with guard clauses, ternary expressions, and Python 3.10+ match-case.',
        keyPoints: [
          'Only the first matching branch in an if/elif/else chain executes.',
          'Inline ternary syntax: value_if_true if condition else value_if_false.',
          'Structural pattern matching (match / case) cleanly replaces long elif chains on commands or types.',
          'Order conditions from most specific to most general to prevent unreachable branches.',
        ],
        explanation: [
          'Conditional statements control which code path runs based on runtime data. Keep your branching shallow by handling edge cases early (guard clauses).',
          'For simple two-way assignments, Python’s ternary expression (`status = "Pass" if score >= 60 else "Retry"`) keeps code compact without sacrificing readability.',
          'Introduced in Python 3.10, `match-case` lets you cleanly dispatch on commands, HTTP statuses, or structured tuples.',
        ],
        codeTitle: 'lesson_2_2_conditionals.py',
        code: `# Lesson 2.2: Conditionals, Ternary & match-case

def grade_student(score: float) -> str:
    if score >= 90:
        return "A (Excellent)"
    elif score >= 80:
        return "B (Very Good)"
    elif score >= 70:
        return "C (Good)"
    elif score >= 60:
        return "D (Pass)"
    else:
        return "F (Needs Review)"

for s in [95, 82, 71, 54]:
    badge = "PASS" if s >= 60 else "RETRY"
    print(f"Score {s:2d} -> {grade_student(s):15} [{badge}]")

# Structural pattern matching (Python 3.10+)
def route_command(cmd: str) -> str:
    match cmd.lower():
        case "run" | "start":
            return "Launching Python script..."
        case "test":
            return "Running unit test suite..."
        case "deploy":
            return "Deploying to production..."
        case _:
            return f"Unknown command: {cmd}"

print(route_command("start"))
print(route_command("deploy"))
`,
        expectedOutput: `Score 95 -> A (Excellent)   [PASS]
Score 82 -> B (Very Good)   [PASS]
Score 71 -> C (Good)        [PASS]
Score 54 -> F (Needs Review) [RETRY]
Launching Python script...
Deploying to production...`,
        practicePrompt: 'Write a shipping fee calculator: orders >= $100 get free shipping ($0), orders >= $50 pay $5, otherwise $12. Print the shipping fee for orders of $30, $75, and $140.',
        practiceSolution: `for order in [30, 75, 140]:
    fee = 0 if order >= 100 else (5 if order >= 50 else 12)
    print(f"Order \${order} -> Shipping \${fee}")`,
        proTip: 'Avoid `if is_ready == True:` — write simply `if is_ready:`. It is idiomatic and cleaner.',
      },
      {
        id: 'py-2-3',
        sectionId: 'sec-02-control',
        number: '2.3',
        title: 'Loops Mastery — for, while, range(), enumerate() & zip()',
        level: 'Beginner',
        durationMin: 30,
        summary: 'Iterate Pythonically without manual index counters using enumerate(), zip(), break, and continue.',
        keyPoints: [
          'for loops iterate directly over any iterable (lists, strings, dicts, files, ranges).',
          'Use enumerate(items, start=1) instead of range(len(items)) whenever you need index + value.',
          'Use zip(list_a, list_b) to loop over paired sequences in lockstep.',
          'break exits the loop immediately; continue skips to the next iteration.',
        ],
        explanation: [
          'A classic beginner mistake coming from C or Java is writing `for i in range(len(items)):`. In Python, iterate directly over items (`for item in items:`), or pair index and value cleanly with `enumerate()`.',
          '`zip()` combines two or more sequences element-by-element — incredibly useful in Data Science when pairing feature names with weights or dates with metrics.',
          '`while` loops repeat as long as a condition remains true; always ensure the loop variable progresses toward termination so you never create an infinite loop.',
        ],
        codeTitle: 'lesson_2_3_loops.py',
        code: `# Lesson 2.3: Pythonic Loops (for, while, enumerate, zip)

topics = ["Variables", "Control Flow", "Data Structures", "Functions", "Data Science"]
hours = [4, 4, 6, 5, 18]

# 1. enumerate() for numbered lists
print("=== Python Mastery Plan ===")
for idx, topic in enumerate(topics, start=1):
    print(f"  {idx}. {topic}")

# 2. zip() to pair parallel sequences
print("\n=== Hours Allocation ===")
total = 0
for topic, h in zip(topics, hours):
    total += h
    bar = "#" * (h // 2)
    print(f"  {topic:16} | {h:2d}h {bar}")
print(f"Total planned hours: {total}h")

# 3. while loop with break & continue
countdown = 5
while countdown > 0:
    if countdown == 3:
        countdown -= 1
        continue  # skip 3
    print(f"T-minus {countdown}")
    countdown -= 1
print("Liftoff!")
`,
        expectedOutput: `=== Python Mastery Plan ===
  1. Variables
  2. Control Flow
  3. Data Structures
  4. Functions
  5. Data Science

=== Hours Allocation ===
  Variables        |  4h ##
  Control Flow     |  4h ##
  Data Structures  |  6h ###
  Functions        |  5h ##
  Data Science     | 18h #########
Total planned hours: 37h
T-minus 5
T-minus 4
T-minus 2
T-minus 1
Liftoff!`,
        practicePrompt: 'Use a for loop with range(1, 21) to print FizzBuzz: print "FizzBuzz" for multiples of 15, "Fizz" for 3, "Buzz" for 5, else the number.',
        practiceSolution: `for n in range(1, 21):
    if n % 15 == 0:
        print("FizzBuzz")
    elif n % 3 == 0:
        print("Fizz")
    elif n % 5 == 0:
        print("Buzz")
    else:
        print(n)`,
        proTip: 'Never mutate (add/remove elements from) a list while iterating over it directly — iterate over a copy (`items[:]`) or build a new list with a comprehension.',
      },
    ],
  },
  {
    id: 'sec-03-structures',
    order: 3,
    stage: 'Core Python',
    title: 'Section 3: Data Structures — Lists, Tuples, Sets & Dictionaries',
    subtitle: 'Choose the right container for O(1) lookups, clean deduplication, and expressive comprehensions.',
    icon: 'bi-boxes',
    color: '#10b981',
    estimatedHours: 6,
    lessons: [
      {
        id: 'py-3-1',
        sectionId: 'sec-03-structures',
        number: '3.1',
        title: 'Lists & List Comprehensions',
        level: 'Beginner',
        durationMin: 30,
        summary: 'Manipulate ordered collections, sort with keys, and transform datasets cleanly in one line.',
        keyPoints: [
          'Lists are mutable, ordered sequences supporting append(), extend(), insert(), pop(), and slicing.',
          'sorted(lst) returns a new sorted list; lst.sort() sorts in-place and returns None.',
          'List comprehension syntax: [expression for item in iterable if condition].',
          'Shallow copy with lst.copy() or lst[:] so edits do not unexpectedly alias the original.',
        ],
        explanation: [
          'Lists are Python’s workhorse container for ordered data. Appending to the end of a list is O(1) amortized, while inserting or deleting from the front is O(n).',
          'List comprehensions replace verbose 4-line `append()` loops with readable, faster expressions: `[x**2 for x in nums if x % 2 == 0]`.',
          'Remember that assigning `b = a` only copies the reference (both names point to the same list!). Always use `b = a.copy()` when you want an independent list.',
        ],
        codeTitle: 'lesson_3_1_lists.py',
        code: `# Lesson 3.1: Lists & List Comprehensions

scores = [72, 95, 61, 88, 91, 54, 83]
scores.append(97)

# Sorting without mutating original
ranked = sorted(scores, reverse=True)
print("Top 3 scores:", ranked[:3])
print("Min / Max / Avg:", min(scores), "/", max(scores), "/", round(sum(scores)/len(scores), 1))

# List comprehensions: filter + transform
passing = [s for s in scores if s >= 70]
curved = [min(100, s + 5) for s in passing]
print("Passing scores:", passing)
print("Curved (+5)   :", curved)

# Flattening a 2D matrix with a nested comprehension
matrix = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
flat = [val for row in matrix for val in row]
print("Flattened matrix:", flat)
`,
        expectedOutput: `Top 3 scores: [97, 95, 91]
Min / Max / Avg: 54 / 97 / 80.1
Passing scores: [72, 95, 88, 91, 83, 97]
Curved (+5)   : [77, 100, 93, 96, 88, 100]
Flattened matrix: [1, 2, 3, 4, 5, 6, 7, 8, 9]`,
        practicePrompt: 'Given words = ["python", "AI", "data", "ml", "analytics", "sql"], use a list comprehension to return uppercase words with length >= 4.',
        practiceSolution: `words = ["python", "AI", "data", "ml", "analytics", "sql"]
result = [w.upper() for w in words if len(w) >= 4]
print(result)`,
        proTip: 'If a comprehension needs more than 2 nested loops or complex conditions, write a normal `for` loop for readability.',
      },
      {
        id: 'py-3-2',
        sectionId: 'sec-03-structures',
        number: '3.2',
        title: 'Tuples, Unpacking & Sets',
        level: 'Beginner',
        durationMin: 25,
        summary: 'Protect fixed records with immutable tuples, unpack cleanly with *, and perform O(1) set algebra.',
        keyPoints: [
          'Tuples are immutable, memory-efficient, and hashable (can be used as dict keys or set items).',
          'Extended unpacking: first, *middle, last = sequence.',
          'Sets store unique elements only and provide O(1) membership tests (`x in my_set`).',
          'Set algebra: union (|), intersection (&), difference (-), symmetric difference (^).',
        ],
        explanation: [
          'Use a **tuple** when the position of each element carries meaning (like `(lat, lon)` coordinates or `(name, score)` records) and should not change accidentally. A single-element tuple requires a trailing comma: `(42,)`.',
          'Use a **set** whenever you need fast duplicate removal or membership testing. Checking `x in big_set` is O(1) hash lookup vs O(n) linear scan on a list!',
          'Set operations (`&`, `|`, `-`) make comparing two groups of students, tags, or features effortless.',
        ],
        codeTitle: 'lesson_3_2_tuples_sets.py',
        code: `# Lesson 3.2: Tuples, Unpacking & Set Operations

# Tuple unpacking & swapping without temp variables
point = (2.0469, 45.3182)
lat, lon = point
print(f"Mogadishu coords -> Lat: {lat}, Lon: {lon}")

# Star unpacking
first, *middle, last = [10, 20, 30, 40, 50]
print("First:", first, "| Middle:", middle, "| Last:", last)

# Sets: Deduplication & Set Algebra
my_skills = {"python", "sql", "git", "pandas", "html"}
job_reqs  = {"python", "pandas", "numpy", "scikit-learn", "sql"}

print("Matched skills :", sorted(my_skills & job_reqs))
print("Missing skills :", sorted(job_reqs - my_skills))
print("All combined   :", sorted(my_skills | job_reqs))

# Deduplicate a list while preserving order
raw_tags = ["python", "ml", "python", "data", "ml", "ai"]
unique_ordered = list(dict.fromkeys(raw_tags))
print("Unique ordered :", unique_ordered)
`,
        expectedOutput: `Mogadishu coords -> Lat: 2.0469, Lon: 45.3182
First: 10 | Middle: [20, 30, 40] | Last: 50
Matched skills : ['pandas', 'python', 'sql']
Missing skills : ['numpy', 'scikit-learn']
All combined   : ['git', 'html', 'numpy', 'pandas', 'python', 'scikit-learn', 'sql']
Unique ordered : ['python', 'ml', 'data', 'ai']`,
        practicePrompt: 'Given two lists of student IDs (course_a and course_b), use sets to find students enrolled in BOTH courses and students enrolled in ONLY course_a.',
        practiceSolution: `course_a = {101, 102, 103, 104}
course_b = {103, 104, 105, 106}
print("Both:", sorted(course_a & course_b))
print("Only A:", sorted(course_a - course_b))`,
        proTip: 'An empty set MUST be created with `set()`, NOT `{}` — `{}` creates an empty dictionary!',
      },
      {
        id: 'py-3-3',
        sectionId: 'sec-03-structures',
        number: '3.3',
        title: 'Dictionaries, Nested JSON & Dict Comprehensions',
        level: 'Intermediate',
        durationMin: 35,
        summary: 'Model structured records, count frequencies cleanly, merge dicts with |, and query nested API data safely.',
        keyPoints: [
          'Dictionaries map unique hashable keys to values with O(1) lookup and preserve insertion order (Python 3.7+).',
          'Use d.get("key", default) instead of d["key"] to avoid KeyError crashes.',
          'Loop over pairs with `for k, v in d.items():`; merge dicts with `merged = d1 | d2`.',
          'Dict comprehensions build lookup tables cleanly: {k: v for k, v in pairs}.',
        ],
        explanation: [
          'Dictionaries are the backbone of Python — JSON API payloads, configuration objects, frequency counters, and DataFrame row records all map naturally to `dict`.',
          'Always prefer `.get(key, default)` when reading optional keys from external data so missing fields never crash your script.',
          'Using `collections.Counter` or `dict.get(k, 0) + 1` makes counting word frequencies, categories, or error logs effortless.',
        ],
        codeTitle: 'lesson_3_3_dicts.py',
        code: `# Lesson 3.3: Dictionaries, Nested JSON & Frequency Counting

project = {
    "name": "DroughtSense-Africa",
    "status": "In Progress",
    "metrics": {"accuracy": 0.91, "samples": 12400},
    "stack": ["Python", "Pandas", "Scikit-Learn"],
}

# Safe access with .get()
print("Project :", project["name"])
print("Accuracy:", project["metrics"].get("accuracy", 0))
print("Owner   :", project.get("owner", "Unassigned"))

# Merging dictionaries (Python 3.9+)
updates = {"status": "Completed", "owner": "Ayuob"}
updated_project = project | updates
print("Updated status:", updated_project["status"], "| Owner:", updated_project["owner"])

# Word frequency counter
sentence = "python for data science and python for machine learning and data"
counts: dict[str, int] = {}
for word in sentence.split():
    counts[word] = counts.get(word, 0) + 1

# Dict comprehension: keep words appearing >= 2 times
frequent = {w: c for w, c in counts.items() if c >= 2}
print("Frequent words:", frequent)
`,
        expectedOutput: `Project : DroughtSense-Africa
Accuracy: 0.91
Owner   : Unassigned
Updated status: Completed | Owner: Ayuob
Frequent words: {'python': 2, 'for': 2, 'data': 2, 'and': 2}`,
        practicePrompt: 'Given prices = {"apple": 1.2, "banana": 0.8, "mango": 2.5}, create a new dict discounted with 15% off every item rounded to 2 decimals.',
        practiceSolution: `prices = {"apple": 1.2, "banana": 0.8, "mango": 2.5}
discounted = {k: round(v * 0.85, 2) for k, v in prices.items()}
print(discounted)`,
        proTip: 'Never use a mutable object like a list as a dictionary key — convert it to a tuple first (`tuple(coords)`).',
      },
    ],
  },
  {
    id: 'sec-04-functions',
    order: 4,
    stage: 'Core Python',
    title: 'Section 4: Functions, Scope & Functional Programming',
    subtitle: 'Write reusable, testable functions using *args, **kwargs, recursion, lambdas, and higher-order helpers.',
    icon: 'bi-braces',
    color: '#8b5cf6',
    estimatedHours: 5,
    lessons: [
      {
        id: 'py-4-1',
        sectionId: 'sec-04-functions',
        number: '4.1',
        title: 'Functions, Default Arguments, *args & **kwargs',
        level: 'Intermediate',
        durationMin: 30,
        summary: 'Design clean function signatures, return multiple values as tuples, and avoid the mutable default trap.',
        keyPoints: [
          'Functions follow Single Responsibility: take clear inputs, compute, and return outputs.',
          'NEVER use mutable defaults like `def add(item, items=[])` — use `items=None` instead!',
          '*args collects extra positional arguments into a tuple; **kwargs collects keyword arguments into a dict.',
          'Return multiple values cleanly via tuples: `return mean, std`.',
        ],
        explanation: [
          'Functions transform repetitive scripts into modular building blocks. Good functions have descriptive names, type hints, a short docstring, and return values instead of only calling `print()`.',
          'One of Python’s most famous gotchas is the **mutable default argument**: default values are evaluated ONCE when the function is defined, not on every call! Always default to `None` and initialize `if items is None: items = []` inside the function.',
          '`*args` and `**kwargs` power flexible APIs, wrappers, and plotting libraries like Matplotlib and Pandas.',
        ],
        codeTitle: 'lesson_4_1_functions.py',
        code: `# Lesson 4.1: Functions, Safe Defaults, *args & **kwargs

def summarize_numbers(*nums: float) -> tuple[float, float, float]:
    """Return (min, max, average) for any count of numbers."""
    if not nums:
        return (0.0, 0.0, 0.0)
    return min(nums), max(nums), round(sum(nums) / len(nums), 2)

lo, hi, avg = summarize_numbers(82, 91, 76, 95, 88)
print(f"Min: {lo} | Max: {hi} | Avg: {avg}")

# Safe mutable default pattern
def append_task(task: str, bucket: list[str] | None = None) -> list[str]:
    if bucket is None:
        bucket = []
    bucket.append(task)
    return bucket

print("Bucket 1:", append_task("Learn NumPy"))
print("Bucket 2:", append_task("Learn Pandas"))  # Fresh list every time!

# Flexible **kwargs builder
def build_experiment(name: str, **hyperparams) -> dict:
    return {"experiment": name, "params": hyperparams}

exp = build_experiment("RandomForest_v1", n_estimators=200, max_depth=8, lr=0.05)
print("Experiment:", exp)
`,
        expectedOutput: `Min: 76 | Max: 95 | Avg: 86.4
Bucket 1: ['Learn NumPy']
Bucket 2: ['Learn Pandas']
Experiment: {'experiment': 'RandomForest_v1', 'params': {'n_estimators': 200, 'max_depth': 8, 'lr': 0.05}}`,
        practicePrompt: 'Write a function `apply_tax(*amounts, rate=0.05)` that returns the total sum of all amounts plus tax rounded to 2 decimal places.',
        practiceSolution: `def apply_tax(*amounts: float, rate: float = 0.05) -> float:
    return round(sum(amounts) * (1 + rate), 2)

print(apply_tax(10, 25.5, 14.5, rate=0.10))`,
        proTip: 'Write pure functions whenever possible (output depends only on arguments, no hidden global mutations) — they are 10x easier to debug and test.',
      },
      {
        id: 'py-4-2',
        sectionId: 'sec-04-functions',
        number: '4.2',
        title: 'Scope (LEGB Rule), Recursion & Memoization',
        level: 'Intermediate',
        durationMin: 30,
        summary: 'Master how Python resolves variable names and accelerate recursive algorithms with @lru_cache.',
        keyPoints: [
          'Python resolves names in LEGB order: Local -> Enclosing -> Global -> Built-in.',
          'Every recursive function MUST have a base case (stops recursion) and a recursive step.',
          'Avoid `global` mutations; pass state via parameters or encapsulate in classes.',
          '`@functools.lru_cache` caches function results automatically, turning exponential recursion into O(n)!',
        ],
        explanation: [
          'When Python sees a variable name, it searches four scopes in strict order: **L**ocal (inside current function), **E**nclosing (outer nested function), **G**lobal (module top level), and **B**uilt-in (`len`, `sum`, `print`).',
          'Recursion solves problems that naturally break into smaller self-similar pieces (trees, folders, Fibonacci, divide-and-conquer sorting). Without caching, naive Fibonacci recomputes the same values millions of times — adding `@lru_cache` makes it instant!',
        ],
        codeTitle: 'lesson_4_2_scope_recursion.py',
        code: `# Lesson 4.2: LEGB Scope, Recursion & Memoization
from functools import lru_cache

# Demonstrating LEGB Scope
rate = 10  # Global scope

def outer(multiplier: int):
    factor = multiplier  # Enclosing scope
    def compute(x: int) -> int:
        local_bonus = 2  # Local scope
        return x * factor + rate + local_bonus
    return compute

fn = outer(3)
print("Closure compute(5):", fn(5))  # 5*3 + 10 + 2 = 27

# Fast Memoized Recursion with @lru_cache
@lru_cache(maxsize=None)
def fibonacci(n: int) -> int:
    if n <= 1:
        return n
    return fibonacci(n - 1) + fibonacci(n - 2)

print("First 12 Fibonacci:", [fibonacci(i) for i in range(12)])
print("fib(50) instantaneously:", fibonacci(50))
`,
        expectedOutput: `Closure compute(5): 27
First 12 Fibonacci: [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89]
fib(50) instantaneously: 12586269025`,
        practicePrompt: 'Write a recursive function `sum_nested(data)` that sums all integers inside arbitrarily nested lists like [1, [2, [3, 4]], 5].',
        practiceSolution: `def sum_nested(data):
    total = 0
    for item in data:
        total += sum_nested(item) if isinstance(item, list) else item
    return total

print(sum_nested([1, [2, [3, 4]], 5]))  # 15`,
        proTip: 'Python’s default recursion limit is ~1000 frames; for deep chains, prefer an iterative loop or stack.',
      },
      {
        id: 'py-4-3',
        sectionId: 'sec-04-functions',
        number: '4.3',
        title: 'Lambdas, Sorting Keys, map(), filter() & Higher-Order Functions',
        level: 'Intermediate',
        durationMin: 25,
        summary: 'Use concise anonymous functions as sorting keys and build clean data transformation pipelines.',
        keyPoints: [
          'Lambda syntax: `lambda args: single_expression` — ideal for short inline callbacks.',
          '`sorted(items, key=lambda x: x["score"], reverse=True)` sorts complex records cleanly.',
          'Functions are first-class objects in Python: pass them as arguments or store them in dicts.',
          'Prefer list comprehensions over `map()`/`filter()` for readability; use `lambda` mainly for `key=`.',
        ],
        explanation: [
          'In Python, functions are objects just like numbers or strings — you can store them in variables, pass them into `sorted()`, `min()`, `max()`, or put them in dispatch tables.',
          'Lambda functions shine when passed to `key=` in sorting and ranking operations (e.g., sorting projects by deadline, or sorting students by GPA then name).',
        ],
        codeTitle: 'lesson_4_3_lambdas.py',
        code: `# Lesson 4.3: Lambdas, Custom Sorting & Data Pipelines

courses = [
    {"title": "Python Foundations", "hours": 14, "progress": 100},
    {"title": "NumPy & Linear Algebra", "hours": 12, "progress": 65},
    {"title": "Pandas Data Mastery", "hours": 18, "progress": 40},
    {"title": "Scikit-Learn ML", "hours": 24, "progress": 15},
]

# Sort by progress descending, then hours ascending
by_progress = sorted(courses, key=lambda c: (-c["progress"], c["hours"]))
print("=== Courses by Progress ===")
for c in by_progress:
    print(f"  {c['title']:24} | {c['progress']:3d}% | {c['hours']}h")

# Find longest & shortest courses with key=
longest = max(courses, key=lambda c: c["hours"])
print("Longest course:", longest["title"], f"({longest['hours']}h)")

# Dispatch table of functions (no giant if/elif!)
transforms = {
    "double": lambda x: x * 2,
    "square": lambda x: x ** 2,
    "half":   lambda x: x / 2,
}
print("Apply square(9):", transforms["square"](9))
`,
        expectedOutput: `=== Courses by Progress ===
  Python Foundations       | 100% | 14h
  NumPy & Linear Algebra   |  65% | 12h
  Pandas Data Mastery      |  40% | 18h
  Scikit-Learn ML          |  15% | 24h
Longest course: Scikit-Learn ML (24h)
Apply square(9): 81`,
        practicePrompt: 'Sort a list of tuples `[("Amina", 88), ("Ayuob", 95), ("Omar", 95), ("Hana", 79)]` by highest score first, breaking ties alphabetically by name.',
        practiceSolution: `students = [("Amina", 88), ("Ayuob", 95), ("Omar", 95), ("Hana", 79)]
ranked = sorted(students, key=lambda s: (-s[1], s[0]))
print(ranked)`,
        proTip: 'Never assign a lambda to a variable (`f = lambda x: x + 1`) in production code — use `def f(x):` so stack traces show the real function name.',
      },
    ],
  },
  {
    id: 'sec-05-files-errors',
    order: 5,
    stage: 'Core Python',
    title: 'Section 5: Error Handling, Files, JSON/CSV & Standard Library',
    subtitle: 'Handle runtime failures gracefully, parse JSON & CSV datasets, and master Python’s built-in modules.',
    icon: 'bi-file-earmark-code-fill',
    color: '#f59e0b',
    estimatedHours: 5,
    lessons: [
      {
        id: 'py-5-1',
        sectionId: 'sec-05-files-errors',
        number: '5.1',
        title: 'Exception Handling — try / except / else / finally & Custom Errors',
        level: 'Intermediate',
        durationMin: 25,
        summary: 'Catch specific exceptions cleanly, raise informative errors, and guarantee cleanup with finally.',
        keyPoints: [
          'Always catch SPECIFIC exceptions (ValueError, ZeroDivisionError, KeyError) — never bare `except:`.',
          '`else` runs ONLY if no exception occurred; `finally` ALWAYS runs (cleanup/closing).',
          'Raise explicit exceptions with `raise ValueError("...")` to fail fast on invalid input.',
          'Create domain-specific errors by subclassing `Exception`.',
        ],
        explanation: [
          'Production scripts deal with corrupted CSV rows, missing network responses, and unexpected user input. Proper exception handling isolates bad records instead of crashing an entire pipeline.',
          'Use the full `try / except / else / finally` pattern deliberately: keep the `try` block small so you know exactly which operation failed.',
        ],
        codeTitle: 'lesson_5_1_exceptions.py',
        code: `# Lesson 5.1: Clean Exception Handling & Custom Exceptions

class InvalidScoreError(Exception):
    """Raised when a student score is outside 0..100."""

def parse_score(raw: str) -> float:
    try:
        val = float(raw)
    except ValueError as err:
        raise InvalidScoreError(f"Not a number: {raw!r}") from err
    if not (0 <= val <= 100):
        raise InvalidScoreError(f"Out of range (0-100): {val}")
    return val

raw_inputs = ["92.5", "abc", "120", "84"]
valid_scores = []

for item in raw_inputs:
    try:
        score = parse_score(item)
    except InvalidScoreError as e:
        print(f"  [SKIPPED] {e}")
    else:
        valid_scores.append(score)
        print(f"  [OK] Parsed score: {score}")

print("Clean dataset:", valid_scores)
`,
        expectedOutput: `  [OK] Parsed score: 92.5
  [SKIPPED] Not a number: 'abc'
  [SKIPPED] Out of range (0-100): 120.0
  [OK] Parsed score: 84.0
Clean dataset: [92.5, 84.0]`,
        practicePrompt: 'Write a safe `divide(a, b)` function that returns `None` on ZeroDivisionError or TypeError and prints a friendly error message.',
        practiceSolution: `def divide(a, b):
    try:
        return a / b
    except (ZeroDivisionError, TypeError) as err:
        print("Error:", err)
        return None

print(divide(10, 2), divide(10, 0))`,
        proTip: 'Use `raise CustomError("...") from err` to preserve the original cause in tracebacks.',
      },
      {
        id: 'py-5-2',
        sectionId: 'sec-05-files-errors',
        number: '5.2',
        title: 'Working with Text, CSV & JSON Data (Context Managers)',
        level: 'Intermediate',
        durationMin: 30,
        summary: 'Read, transform, and serialize JSON & CSV datasets cleanly using `with`, `json`, and `csv`.',
        keyPoints: [
          'Always open files using `with open(path, mode, encoding="utf-8") as f:` so files close automatically.',
          'Use `json.dumps()` / `json.loads()` for strings and `json.dump()` / `json.load()` for files.',
          'Use `csv.DictReader` to read CSV rows directly as dictionaries keyed by column header.',
          'Use `io.StringIO` to test CSV/file parsing purely in memory without touching disk!',
        ],
        explanation: [
          'Before reaching for Pandas, Python’s built-in `csv` and `json` modules handle 90% of lightweight ETL, API ingestion, and config storage with zero dependencies.',
          'Context managers (`with ... as f:`) guarantee resources are closed immediately when leaving the block, even if an exception occurs mid-read.',
        ],
        codeTitle: 'lesson_5_2_json_csv.py',
        code: `# Lesson 5.2: Parsing CSV & Serializing JSON Cleanly
import csv
import io
import json

# In-memory CSV dataset (works identically with open("data.csv"))
csv_text = """student,track,hours,score
Ayuob,Tech,18,95
Amina,Health,15,91
Omar,Agriculture,12,87
Hana,Tech,21,98
"""

reader = csv.DictReader(io.StringIO(csv_text))
records = [
    {
        "student": row["student"],
        "track": row["track"],
        "hours": int(row["hours"]),
        "score": float(row["score"]),
    }
    for row in reader
]

# Filter Tech learners and export formatted JSON
tech_learners = [r for r in records if r["track"] == "Tech"]
json_output = json.dumps(tech_learners, indent=2)
print("Tech Learners JSON:\n" + json_output)

# Parse JSON back into Python objects
parsed = json.loads(json_output)
print("Average Tech score:", sum(r["score"] for r in parsed) / len(parsed))
`,
        expectedOutput: `Tech Learners JSON:
[
  {
    "student": "Ayuob",
    "track": "Tech",
    "hours": 18,
    "score": 95.0
  },
  {
    "student": "Hana",
    "track": "Tech",
    "hours": 21,
    "score": 98.0
  }
]
Average Tech score: 96.5`,
        practicePrompt: 'Parse a JSON string representing 3 products (`name`, `price`, `in_stock`), filter only items with `in_stock == True`, and print the total value.',
        practiceSolution: `import json
raw = '[{"name":"Laptop","price":900,"in_stock":true},{"name":"Mouse","price":25,"in_stock":false},{"name":"Monitor","price":300,"in_stock":true}]'
items = [x for x in json.loads(raw) if x["in_stock"]]
print("In-stock total:", sum(x["price"] for x in items))`,
        proTip: 'Always pass `encoding="utf-8"` to `open()` on Windows so accented characters and emojis never raise UnicodeDecodeError.',
      },
      {
        id: 'py-5-3',
        sectionId: 'sec-05-files-errors',
        number: '5.3',
        title: 'Standard Library Power Tools — collections, datetime, re & pathlib',
        level: 'Intermediate',
        durationMin: 30,
        summary: 'Leverage Python’s "batteries included" standard library to solve everyday tasks in 3 lines instead of 30.',
        keyPoints: [
          '`collections.Counter` & `defaultdict` crush frequency counting and grouping tasks.',
          '`datetime` & `timedelta` handle dates, deadlines, and ISO timestamps safely.',
          '`re` (Regular Expressions) extracts patterns like emails, dates, and hashtags from raw text.',
          '`pathlib.Path` replaces fragile string-concatenated file paths across Windows/Mac/Linux.',
        ],
        explanation: [
          'Python is famous for its "batteries included" philosophy. Mastering `collections`, `datetime`, `re`, and `pathlib` saves hours of boilerplate and makes your scripts instantly look senior-level.',
          'Always prefer `Path("G:/My Drive") / "AYUOB-Projects" / "main.py"` over manually gluing backslashes.',
        ],
        codeTitle: 'lesson_5_3_stdlib.py',
        code: `# Lesson 5.3: Standard Library Power Tools
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path
import re

# 1. Counter for instant frequency analysis
logs = ["python", "pandas", "python", "sql", "numpy", "python", "pandas"]
print("Top 2 topics:", Counter(logs).most_common(2))

# 2. defaultdict for clean grouping
lessons = [("Python", "Loops"), ("Math", "Matrices"), ("Python", "OOP"), ("Math", "Stats")]
grouped = defaultdict(list)
for folder, title in lessons:
    grouped[folder].append(title)
print("Grouped:", dict(grouped))

# 3. datetime arithmetic
start = date(2027, 1, 1)
target = start + timedelta(days=90)
print(f"90-Day Sprint: {start.isoformat()} -> {target.isoformat()}")

# 4. Regex pattern extraction
text = "Contact team@jsomtech.com or ayuob@uni.edu before 2027-03-31!"
emails = re.findall(r"[\\w.-]+@[\\w.-]+\\.\\w+", text)
print("Extracted emails:", emails)

# 5. Cross-platform pathlib
project_file = Path("AYUOB-Projects") / "python_mastery" / "model.py"
print("Path:", project_file, "| Name:", project_file.name, "| Ext:", project_file.suffix)
`,
        expectedOutput: `Top 2 topics: [('python', 3), ('pandas', 2)]
Grouped: {'Python': ['Loops', 'OOP'], 'Math': ['Matrices', 'Stats']}
90-Day Sprint: 2027-01-01 -> 2027-04-01
Extracted emails: ['team@jsomtech.com', 'ayuob@uni.edu']
Path: AYUOB-Projects/python_mastery/model.py | Name: model.py | Ext: .py`,
        practicePrompt: 'Use `re.findall()` to extract all hashtags (like #python, #ml) from `"Learning #python #datascience and #ai2027 today!"`.',
        practiceSolution: `import re
text = "Learning #python #datascience and #ai2027 today!"
print(re.findall(r"#[A-Za-z0-9_]+", text))`,
        proTip: 'Prefix regex strings with `r"..."` (raw strings) so backslashes like `\\d` and `\\w` are never misinterpreted as escape sequences.',
      },
    ],
  },
  {
    id: 'sec-06-oop',
    order: 6,
    stage: 'Core Python',
    title: 'Section 6: Object-Oriented Programming (OOP) & Dataclasses',
    subtitle: 'Model complex domains cleanly with classes, inheritance, @property validation, dunder methods, and @dataclass.',
    icon: 'bi-diagram-3-fill',
    color: '#ec4899',
    estimatedHours: 6,
    lessons: [
      {
        id: 'py-6-1',
        sectionId: 'sec-06-oop',
        number: '6.1',
        title: 'Classes, Objects, __init__, Instance vs Class Attributes',
        level: 'Intermediate',
        durationMin: 30,
        summary: 'Bundle data (attributes) and behavior (methods) into reusable blueprints with clear state.',
        keyPoints: [
          'A class is a blueprint; an instance is a concrete object created from it.',
          '`__init__(self, ...)` initializes per-instance attributes; `self` refers to the current object.',
          'Class attributes are shared across all instances; instance attributes belong to one object.',
          'Define `__repr__` so printing or debugging objects displays human-readable info.',
        ],
        explanation: [
          'OOP shines whenever entities carry state that evolves over time — like a Scikit-Learn model (`model.fit()`, `model.predict()`), a Course tracker, or a BankAccount.',
          'Keep class attributes for constants or shared counters; put per-object data inside `__init__` on `self`.',
        ],
        codeTitle: 'lesson_6_1_classes.py',
        code: `# Lesson 6.1: Classes, Instances & Methods

class LearningCourse:
    platform = "AYUOB OS"  # Shared class attribute

    def __init__(self, title: str, total_lessons: int) -> None:
        self.title = title
        self.total_lessons = total_lessons
        self.completed = 0

    def complete_lesson(self, count: int = 1) -> None:
        self.completed = min(self.total_lessons, self.completed + count)

    def progress_pct(self) -> float:
        return round((self.completed / self.total_lessons) * 100, 1)

    def __repr__(self) -> str:
        return f"LearningCourse({self.title!r}, {self.completed}/{self.total_lessons} = {self.progress_pct()}%)"

py_course = LearningCourse("Python Mastery", 36)
py_course.complete_lesson(9)
print(py_course)
print("Platform:", py_course.platform)
`,
        expectedOutput: `LearningCourse('Python Mastery', 9/36 = 25.0%)
Platform: AYUOB OS`,
        practicePrompt: 'Create a `HabitTracker` class with `name` and `streak=0`, plus methods `check_in()` (increments streak) and `reset()` (sets streak to 0).',
        practiceSolution: `class HabitTracker:
    def __init__(self, name: str):
        self.name = name
        self.streak = 0
    def check_in(self):
        self.streak += 1
    def reset(self):
        self.streak = 0

h = HabitTracker("Python Daily")
h.check_in(); h.check_in()
print(h.name, "streak:", h.streak)`,
        proTip: 'Every Scikit-Learn estimator (`LinearRegression`, `RandomForestClassifier`) is just a clean Python class with `.fit()`, `.predict()`, and `.score()`!',
      },
      {
        id: 'py-6-2',
        sectionId: 'sec-06-oop',
        number: '6.2',
        title: 'Inheritance, Polymorphism, Encapsulation & @property',
        level: 'Intermediate',
        durationMin: 35,
        summary: 'Extend base classes with super(), validate attributes with @property, and write polymorphic interfaces.',
        keyPoints: [
          'Inheritance lets child classes reuse and specialize parent behavior using `super()`.',
          'Polymorphism means different classes share the same method interface (e.g., `.predict()`).',
          'Prefix internal attributes with `_name` and expose safe validated access with `@property`.',
          'Prefer composition ("has-a") over deep inheritance chains ("is-a") in large systems.',
        ],
        explanation: [
          '`@property` gives you Pythonic getters and setters: callers read and assign `obj.progress = 80` like a normal attribute while your setter silently validates that values stay between `0` and `100`.',
          'Polymorphism lets you loop through mixed objects (`for model in [LinearModel(), TreeModel()]: model.describe()`) without checking types with `if/elif`.',
        ],
        codeTitle: 'lesson_6_2_inheritance.py',
        code: `# Lesson 6.2: Inheritance, Polymorphism & @property Validation

class BaseModel:
    def __init__(self, name: str) -> None:
        self.name = name
        self._accuracy = 0.0

    @property
    def accuracy(self) -> float:
        return self._accuracy

    @accuracy.setter
    def accuracy(self, value: float) -> None:
        if not (0.0 <= value <= 1.0):
            raise ValueError("Accuracy must be between 0.0 and 1.0")
        self._accuracy = value

    def summary(self) -> str:
        return f"{self.name}: accuracy={self.accuracy:.1%}"

class TreeModel(BaseModel):
    def __init__(self, name: str, max_depth: int) -> None:
        super().__init__(name)
        self.max_depth = max_depth

    def summary(self) -> str:
        return f"{super().summary()} (max_depth={self.max_depth})"

m1 = BaseModel("LogisticRegression")
m1.accuracy = 0.885
m2 = TreeModel("RandomForest", max_depth=10)
m2.accuracy = 0.942

for m in [m1, m2]:
    print(m.summary())
`,
        expectedOutput: `LogisticRegression: accuracy=88.5%
RandomForest: accuracy=94.2% (max_depth=10)`,
        practicePrompt: 'Add a `NeuralNetModel(BaseModel)` subclass that stores `layers: int` and overrides `summary()` to include `(layers=...)`.',
        practiceSolution: `class NeuralNetModel(BaseModel):
    def __init__(self, name: str, layers: int):
        super().__init__(name)
        self.layers = layers
    def summary(self) -> str:
        return f"{super().summary()} (layers={self.layers})"`,
        proTip: 'Use `@property` for computed attributes too (like `area` or `progress_pct`) so they stay automatically up-to-date.',
      },
      {
        id: 'py-6-3',
        sectionId: 'sec-06-oop',
        number: '6.3',
        title: 'Dunder (Magic) Methods & Modern @dataclass',
        level: 'Intermediate',
        durationMin: 30,
        summary: 'Eliminate boilerplate with @dataclass and make custom objects work seamlessly with len(), +, ==, and sorting.',
        keyPoints: [
          '`@dataclass` automatically generates `__init__`, `__repr__`, and `__eq__` from type-annotated fields.',
          '`@dataclass(frozen=True)` creates immutable value objects that can be used in sets/dicts.',
          'Dunder methods (`__len__`, `__add__`, `__getitem__`, `__iter__`) plug objects directly into Python syntax.',
          'Use `field(default_factory=list)` inside dataclasses for safe mutable default fields.',
        ],
        explanation: [
          'Since Python 3.7, `@dataclass` is the standard way to model structured records cleanly without writing repetitive `self.x = x` constructors.',
          'Implementing dunder ("double underscore") methods like `__len__` and `__add__` lets your custom classes behave like built-in Python types — which is exactly how NumPy arrays and Pandas DataFrames support `a + b` and `len(df)`!',
        ],
        codeTitle: 'lesson_6_3_dataclasses.py',
        code: `# Lesson 6.3: Modern @dataclass & Dunder Methods
from dataclasses import dataclass, field

@dataclass(order=True)
class DatasetRecord:
    score: float
    name: str
    tags: list[str] = field(default_factory=list, compare=False)

@dataclass
class Vector2D:
    x: float
    y: float

    def __add__(self, other: "Vector2D") -> "Vector2D":
        return Vector2D(self.x + other.x, self.y + other.y)

    def magnitude(self) -> float:
        return round((self.x ** 2 + self.y ** 2) ** 0.5, 3)

records = [
    DatasetRecord(88.5, "Model A", ["baseline"]),
    DatasetRecord(94.2, "Model B", ["xgboost", "tuned"]),
]
print("Best model:", max(records))

v1 = Vector2D(3, 4)
v2 = Vector2D(1, 2)
v3 = v1 + v2
print(f"{v1} + {v2} = {v3} | |v1| = {v1.magnitude()}")
`,
        expectedOutput: `Best model: DatasetRecord(score=94.2, name='Model B', tags=['xgboost', 'tuned'])
Vector2D(x=3, y=4) + Vector2D(x=1, y=2) = Vector2D(x=4, y=6) | |v1| = 5.0`,
        practicePrompt: 'Add a `__mul__(self, scalar: float)` dunder method to `Vector2D` so `Vector2D(2, 5) * 3` returns `Vector2D(6, 15)`.',
        practiceSolution: `def __mul__(self, scalar: float) -> "Vector2D":
    return Vector2D(self.x * scalar, self.y * scalar)`,
        proTip: 'Always use `field(default_factory=list)` inside a `@dataclass` — Python will raise a ValueError if you put `tags: list = []` directly!',
      },
    ],
  },
];
