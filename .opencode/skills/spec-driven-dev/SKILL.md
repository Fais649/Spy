# Spec-Driven Development Skill

## When To Load

Any time you are asked to make changes, add features, fix bugs, or improve any part of the SPY project.

## Global Rules (ALWAYS)

### R1: Spec-First Editing

Update the SPEC before the code. Always. No exceptions.

Correct order: 1) Read SPEC → 2) Update SPEC → 3) Edit code to match → 4) Update SOUL.md if architecture changed.

### R2: Read Specs, Not Code

Read SOUL.md then the relevant SPEC-\*.md. Only read source files you intend to edit. The specs are the authoritative reference — trust them.

### R3: One Concern Per Commit

Each commit addresses exactly one concern. Bugfix + feature in separate commits. No unrelated cleanup alongside changes.

### R4: Tests Must Be Green

Write unit tests for every change (backend: pytest, frontend: vitest or manual verification). Run tests before committing. If there are no tests yet, add them for the changed module. Never commit with failing tests.

### R5: Lint/Format Before Commit

- Backend: `ruff check` (we use ruff conventions)
- Frontend: `cd frontend && npx oxlint`
- If linter finds issues, fix them. Always.

### R6: No Explanatory Code Comments

Code should be self-documenting through clear naming and structure. Do not add comments explaining what code does. Specs document the *why*, code expresses the *what*.

### R7: Never Commit Secrets

Check for .env, keys, tokens, passwords before staging. Use `.gitignore` for secrets. Use environment variables or secret injection in production.

### R8: Never Modify Files Outside Project Root

All work stays within the project root directory. No system files, no home directory files.

### R9: Never Rewrite Git History

No rebase, no amend, no force push. Every commit is permanent. Use new commits for fixes.

### R10: Production-Grade Standards

- Typed Python (type hints everywhere)
- Error handling (no bare except, no silent failures)
- Defensive programming (validate inputs, handle edge cases)
- No dead code, no commented-out code, no debug prints in production paths
- Async/await for I/O-bound operations
- Consistent naming (snake_case Python, camelCase JS)

## Token Compression

All .md files in this project (SOUL.md, SPEC-\*.md, .rag-context.md) are kept under compression using `scripts/compress.py`.

- Run `scripts/compress.py` before any session to compress all .md files
- Run `scripts/compress.py --decompress` to restore for human reading
- The compression preserves all semantic content, uses abbrev tables, removes filler words, and collapses whitespace
- Agent output is automatically compressed — keep responses dense
- When reading compressed files, the content is still fully parseable

## Cost Optimization

- Read SPEC files, not source code
- Do not read files you aren't changing
- Keep responses dense — no preamble, no postamble, no "I will now..."
- Use grep to locate specific functions instead of dumping files
- Run `scripts/rag-context.py --save` after meaningful changes to keep context fresh

## Workflow

```
Session Start
  ├── Read SOUL.md
  ├── Read relevant SPEC-*.md
  ├── scripts/compress.py --decompress (if needed)
  ├── Read only source files to edit
  │
  Make Change
  ├── Update SPEC-*.md FIRST
  ├── Edit code
  ├── Write/update tests
  │
  Verify
  ├── pytest (backend)
  ├── npx oxlint (frontend)
  ├── All tests green
  ├── scripts/compress.py (compress .md files)
  │
  Commit
  ├── Reference SPEC files in message
  ├── One concern only
  └── Never rewrite history
```
