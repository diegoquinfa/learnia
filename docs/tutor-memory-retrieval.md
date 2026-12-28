# Tutor memory retrieval

Tutor recall uses a **bounded relational fetch plus pure domain ranking**, not SQLite FTS5. The domain matches whole, accent-folded words in English and Spanish, skips stop words, and ranks results before it applies any budget. The prompt adds memory as whole lines with preference precedence. In an isolated benchmark, FTS5 matched words as accurately but was about 2,000× slower for common terms, and its index added 41% storage.

## Quick path

| Step | Where | Bound |
|------|-------|-------|
| 1. Fetch active preferences and the newest observations for the learner/course | memory repository (T2) | 20 preferences, 50 observations |
| 2. Resolve one preference per topic: current request → course → learner | `resolveEffectivePreferences` | one per `topicKey` |
| 3. Score observations by whole-word overlap with the question | `selectRecallMemories` | query 500 chars / 16 terms, 50 candidates |
| 4. Keep the top snippets | `selectRecallMemories` | 3 snippets, 600 chars |
| 5. Add the untrusted `<learner_memory>` block | `formatLearnerMemory` | 20 preferences, 3 snippets, 4,000 chars of whole lines |

If recall is paused or nothing matches, steps 2–5 produce nothing, and the tutor answers normally.

## Matching rules

| Rule | Behavior | Example |
|------|----------|---------|
| Accent folding | NFKD, combining marks removed, lowercased | `futbol` finds `fútbol`; `arboles` finds `árboles` |
| Whole words | Unicode letter/digit tokens, compared as sets, never as substrings | `una` does not match `luna`; `lun` matches nothing |
| Stop words | EN/ES function words with 3+ letters are dropped; shorter tokens are always dropped | `¿Qué es una variable?` searches only for `variable` |
| Topic keys count | `practice/verbs` adds the tokens `practice` and `verbs` | — |

Ranking runs **before** the budget: (1) number of matched terms, (2) course scope over learner scope, (3) current lesson as a tiebreak only, (4) most recent. A lesson note that matches one term never beats a note that matches two.

## Write filters (`evaluateMemoryCandidate`)

Both filters run on folded text, so accents and capitalization do not matter.

| Reject as | Examples | Still saved |
|-----------|----------|-------------|
| `sensitive` | `Tengo un diagnóstico de diabetes`, `Padezco de asma`, `I have epilepsy`, `Mi contraseña es…`, `Mi clave de acceso…`, SSN and card numbers, `ghp_…` / `sk-…` / `AKIA…` tokens | `Prefiero ejemplos de skateboarding`, `conceptos clave` |
| `trivial` (every word is filler) | `hola`, `¡Muchas gracias!`, `ok, thanks`, `That's all.`, `Buenos días`, emoji only | `No me gustan los vídeos` |

Credential shapes need a separator (`sk-`, `ghp_`), so ordinary words such as `skateboarding` pass. Pattern filters are a safety net, not a guarantee. The UI must still tell learners not to store secrets or health details.

## Prompt boundaries

- Memory is wrapped in `<learner_memory>` tags, and closing tags inside it are escaped. The tags mark it as untrusted data, never instructions, and **not evidence of mastery**.
- Lines are ordered `current_request` → `course` → `learner` → snippets. Lines are added whole until they would exceed 4,000 chars, so a low-priority preference never pushes out a higher one, and no line is cut in half.
- The current request, the system prompt, and lesson safety rules always win over memory.

## Relational vs FTS5 evaluation

An isolated, repeatable comparison. It used `/usr/bin/sqlite3` 3.54.1 (FTS5 built in) and an in-memory database, with no dependency and no project database. The data set has 2,000 learners × 50 observations (100,000 rows) plus four labeled probes for learner `u0`.

### Results (three runs each)

| Query | Relational (`LIKE`) | FTS5 (`unicode61 remove_diacritics 2`) |
|-------|---------------------|----------------------------------------|
| `futbol` → `fútbol` | miss | hit |
| `arboles` → `árboles` | miss | hit |
| `una` → `luna` | **false hit** | no match |
| Latency: learner's newest 50 rows (index) | 0.028–0.031 ms | — |
| Latency: rare term `futbol`, filtered to the learner | — | 0.037–0.041 ms |
| Latency: common term `drills`, filtered to the learner | — | 63.6–74.5 ms |
| Storage (4 KiB pages) | 3,454 | 4,859 (+41%) |

Domain ranking over the 50 fetched candidates (Node 26, `selectRecallMemories`) took 0.20–0.22 ms per query. The bounded relational path costs about 0.25 ms in total. Its accuracy matches FTS5 for these probes because the domain folds accents and matches whole words (see `memory.test.ts`).

**Why not FTS5 now:** a shared FTS5 index matches common terms across every learner first and filters by owner afterward, so cost grows with total rows instead of one learner's memory. Adopt FTS5 only if per-learner memory grows past the bounded fetch. Even then, scope the index per owner (for example a learner-token prefix or per-owner content table) and re-run this benchmark.

### Reproduce

Save the setup as `setup.sql` in a scratch directory outside the repository:

```sql
.bail on
CREATE TABLE memory (id INTEGER PRIMARY KEY, user_id TEXT, course_id TEXT, kind TEXT,
  status TEXT, content TEXT, updated_at INTEGER);
CREATE INDEX memory_recall_idx ON memory (user_id, status, kind, updated_at DESC);
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 99999)
INSERT INTO memory (user_id, course_id, kind, status, content, updated_at)
SELECT 'u' || (i % 2000), 'c' || (i % 7), 'observation', 'active',
  'note ' || i || ' about practice drills and lesson review topic ' || (i % 97), i FROM n;
INSERT INTO memory (user_id, course_id, kind, status, content, updated_at) VALUES
  ('u0','c0','observation','active','Le encanta el fútbol', 200001),
  ('u0','c0','observation','active','Dibuja árboles para explicar recursión', 200002),
  ('u0','c0','observation','active','Le gusta la luna', 200003),
  ('u0','c0','observation','active','Struggles with irregular verbs', 200004);
SELECT 'pages before FTS5:', page_count FROM pragma_page_count;
CREATE VIRTUAL TABLE memory_fts USING fts5(content, content='memory', content_rowid='id',
  tokenize='unicode61 remove_diacritics 2');
INSERT INTO memory_fts (rowid, content) SELECT id, content FROM memory;
SELECT 'pages after FTS5: ', page_count FROM pragma_page_count;
SELECT 'LIKE futbol', count(*) FROM memory WHERE user_id='u0' AND content LIKE '%futbol%';
SELECT 'LIKE arboles', count(*) FROM memory WHERE user_id='u0' AND content LIKE '%arboles%';
SELECT 'LIKE una', group_concat(content) FROM memory WHERE user_id='u0' AND content LIKE '%una%';
SELECT 'FTS futbol', group_concat(m.content) FROM memory_fts f JOIN memory m ON m.id=f.rowid
  WHERE memory_fts MATCH 'futbol' AND m.user_id='u0';
SELECT 'FTS arboles', group_concat(m.content) FROM memory_fts f JOIN memory m ON m.id=f.rowid
  WHERE memory_fts MATCH 'arboles' AND m.user_id='u0';
SELECT 'FTS una', count(*) FROM memory_fts f JOIN memory m ON m.id=f.rowid
  WHERE memory_fts MATCH 'una' AND m.user_id='u0';
```

Then time 200 executions of each query by summing SQLite's per-statement timer:

```bash
rel="SELECT id, content FROM memory WHERE user_id='u0' AND status='active' AND kind='observation' ORDER BY updated_at DESC LIMIT 50;"
common="SELECT m.id, m.content FROM memory_fts f JOIN memory m ON m.id=f.rowid WHERE memory_fts MATCH 'drills' AND m.user_id='u0' ORDER BY rank LIMIT 50;"
rare="SELECT m.id, m.content FROM memory_fts f JOIN memory m ON m.id=f.rowid WHERE memory_fts MATCH 'futbol' AND m.user_id='u0' ORDER BY rank LIMIT 50;"
sqlite3 :memory: < setup.sql
for name in rel common rare; do
  { cat setup.sql; echo '.timer on'; for _ in $(seq 200); do echo "${!name}"; done; } \
    | sqlite3 :memory: 2>&1 \
    | awk -v n="$name" '/^Run Time/ {s += $4} END {printf "%-7s %.3f ms/query\n", n, s * 5}'
done
```

Absolute timings depend on the machine; the gap between the two approaches is the result that matters.

## Limits

- Lexical only: no stemming (`verb` ≠ `verbs`), no synonyms, no vector store.
- Model-initiated writes go strictly through `save_learner_memory` (learner scope only), gated by `memoryEnabled`, `automaticCaptureEnabled`, and `evaluateMemoryCandidate` — the model never writes directly to D1 or course-scoped memory.
- Folding merges `ñ` with `n` (`año` = `ano`). This is acceptable for recall, not for display.
- Not measured against Cloudflare D1. Re-run the benchmark there before changing the storage strategy.
