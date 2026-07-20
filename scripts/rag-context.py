#!/usr/bin/env python3
"""
rag-context.py — Generate a condensed codebase summary for cheap session init.

Usage:
    python scripts/rag-context.py                        # print to stdout
    python scripts/rag-context.py --save                 # save to .rag-context.md
    python scripts/rag-context.py --save --watch         # save and watch for changes

What it does:
    Walks all tracked source files, extracts key structures
    (classes, functions, routes, exports), and outputs a
    compact Markdown summary (~3-5K tokens).

    An agent can read this at session start instead of
    grepping through the whole codebase. It's cheap,
    deterministic, and always up-to-date.

Output sections:
    1. Project identity
    2. All source files with line counts and key symbols
    3. REST routes and WebSocket message contracts
    4. Data model fields
"""

import ast
import os
import re
import json
import subprocess
import sys
import time
from pathlib import Path
from typing import List, Dict, Optional

PROJECT_ROOT = Path(__file__).resolve().parent.parent

IGNORE_DIRS = {
    ".venv", "node_modules", "__pycache__", ".git",
    "venv", "vector_db", "frontend/dist", ".opencode",
}

SOURCE_EXTENSIONS = {".py", ".jsx", ".js", ".jsonc", ".css", ".html"}

MODEL_DIR = PROJECT_ROOT / "models" / "smollm2"


def git_tracked_files() -> List[Path]:
    """Return list of git-tracked files in the repo."""
    try:
        result = subprocess.run(
            ["git", "ls-files"],
            capture_output=True, text=True, cwd=PROJECT_ROOT, timeout=10
        )
        return [PROJECT_ROOT / f for f in result.stdout.strip().split("\n") if f]
    except Exception:
        return []


class ParentVisitor(ast.NodeVisitor):
    def __init__(self):
        self.result = {"classes": [], "functions": [], "routes": []}
        self._parent = None

    def _get_deco_str(self, node):
        parts = []
        for d in node.decorator_list:
            if isinstance(d, ast.Call) and isinstance(d.func, ast.Attribute):
                parts.append(d.func.attr)
            elif isinstance(d, ast.Attribute):
                parts.append(d.attr)
            elif isinstance(d, ast.Name):
                parts.append(d.id)
        return f" @{', '.join(parts)}" if parts else ""

    def visit_ClassDef(self, node):
        deco_str = self._get_deco_str(node)
        self.result["classes"].append(f"{node.name}{deco_str}")
        methods = [n.name for n in node.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
        for m in methods:
            self.result["functions"].append(f"  {node.name}.{m}")
        self.generic_visit(node)

    def visit_FunctionDef(self, node):
        if isinstance(self._parent, ast.Module):
            deco_str = self._get_deco_str(node)
            self.result["functions"].append(f"{node.name}{deco_str}")
        self._parent = node
        self.generic_visit(node)

    def visit_AsyncFunctionDef(self, node):
        if isinstance(self._parent, ast.Module):
            deco_str = self._get_deco_str(node)
            self.result["functions"].append(f"{node.name}{deco_str}")
        self._parent = node
        self.generic_visit(node)

    def visit_Call(self, node):
        func = getattr(node, "func", None)
        if func and isinstance(func, ast.Attribute) and func.attr in ("get", "post", "put", "delete", "websocket"):
            for arg in node.args:
                if isinstance(arg, ast.Constant):
                    self.result["routes"].append(f"{func.attr.upper()} {arg.value}")
                    break
        self.generic_visit(node)


def get_python_symbols(source: str) -> Dict[str, List[str]]:
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return {"classes": [], "functions": [], "routes": []}
    visitor = ParentVisitor()
    visitor.visit(tree)
    return visitor.result


def get_jsx_exports(source: str) -> List[str]:
    """Extract exported/default components from JSX/JS."""
    exports = []
    for m in re.finditer(r"export\s+(default\s+)?function\s+(\w+)", source):
        exports.append(m.group(2))
    for m in re.finditer(r"export\s+(default\s+)?const\s+(\w+)", source):
        exports.append(m.group(2))
    return exports


def get_jsx_imports(source: str) -> List[str]:
    """Extract import statements."""
    imports = []
    for m in re.finditer(r"import\s+.+?\s+from\s+['\"](.+?)['\"]", source):
        imports.append(m.group(1))
    return imports


def is_model_file(path: Path) -> bool:
    """Check if file is under the smollm2 model directory."""
    try:
        return MODEL_DIR in path.parents
    except ValueError:
        return False


def summarize_file(path: Path) -> Optional[str]:
    """Summarize a single source file."""
    relative = path.relative_to(PROJECT_ROOT)
    ext = path.suffix

    if ext not in SOURCE_EXTENSIONS:
        return None
    if any(ignore in path.parts for ignore in IGNORE_DIRS):
        return None
    if is_model_file(path):
        return None

    try:
        source = path.read_text()
    except Exception:
        return None

    lines = source.count("\n") + 1
    summary = f"## {relative} ({lines} lines)\n"

    if ext == ".py":
        symbols = get_python_symbols(source)
        for category, items in symbols.items():
            if items:
                summary += f"**{category}:** {', '.join(items)}\n"
    elif ext in (".jsx", ".js"):
        exports = get_jsx_exports(source)
        imports = get_jsx_imports(source)
        if exports:
            summary += f"**exports:** {', '.join(exports)}\n"
        if imports:
            # Only show project imports, not node_modules
            local_imports = [i for i in imports if i.startswith(".") or i.startswith("/")]
            if local_imports:
                summary += f"**imports:** {', '.join(local_imports)}\n"

    return summary


def build_context() -> str:
    """Build the full RAG context document."""
    lines = [
        "# Codebase Context — SPY\n",
        f"_Generated: {time.strftime('%Y-%m-%d %H:%M:%S')}_\n",
        "_Read this at session start to understand the project without reading every file._\n",
        "",
        "## Quick Stats",
        "",
    ]

    files = git_tracked_files()
    py_files = [f for f in files if f.suffix == ".py"]
    jsx_files = [f for f in files if f.suffix in (".jsx", ".js")]
    total_lines = 0
    for f in files:
        try:
            total_lines += len(f.read_text().splitlines())
        except Exception:
            pass

    lines.append(f"- Source files: {len(files)} ({len(py_files)} Python, {len(jsx_files)} JSX/JS)")
    lines.append(f"- Total lines: ~{total_lines}")
    lines.append("")

    lines.append("## Spec Files")
    lines.append("")
    spec_files = [f for f in files if f.name.startswith("SPEC-") or f.name == "SOUL.md"]
    for sf in spec_files:
        try:
            sf_lines = sf.read_text().splitlines()
            # Get first heading as description
            desc = ""
            for l in sf_lines[:5]:
                if l.startswith("## ") or l.startswith("# "):
                    desc = l.strip("# ")
                    break
            lines.append(f"- `{sf.relative_to(PROJECT_ROOT)}` (~{len(sf_lines)} lines) — {desc}")
        except Exception:
            pass
    lines.append("")

    lines.append("## Source Files")
    lines.append("")
    for f in files:
        summary = summarize_file(f)
        if summary:
            lines.append(summary)

    lines.append("## File Map")
    lines.append("")
    lines.append("| File | Type | Size |")
    lines.append("|---|---|---|")
    for f in sorted(files):
        if is_model_file(f):
            continue
        ext = f.suffix
        if ext in SOURCE_EXTENSIONS:
            try:
                size = f.stat().st_size
                lines.append(f"| `{f.relative_to(PROJECT_ROOT)}` | {ext} | {size}B |")
            except Exception:
                pass

    return "\n".join(lines)


def save_context():
    """Save context to .rag-context.md"""
    output_path = PROJECT_ROOT / ".rag-context.md"
    content = build_context()
    output_path.write_text(content)
    print(f"Saved to {output_path} ({len(content.splitlines())} lines, ~{len(content.split())} words)")


def watch():
    """Watch for file changes and regenerate."""
    import hashlib

    def file_hash() -> str:
        h = hashlib.sha256()
        for f in git_tracked_files():
            try:
                h.update(f.read_bytes())
            except Exception:
                pass
        return h.hexdigest()

    last_hash = file_hash()
    save_context()
    print("Watching for changes... Ctrl+C to stop")
    try:
        while True:
            time.sleep(5)
            current = file_hash()
            if current != last_hash:
                last_hash = current
                save_context()
                print(f"[{time.strftime('%H:%M:%S')}] Updated")
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    args = set(sys.argv[1:])
    if "--watch" in args:
        watch()
    elif "--save" in args:
        save_context()
    else:
        print(build_context())
