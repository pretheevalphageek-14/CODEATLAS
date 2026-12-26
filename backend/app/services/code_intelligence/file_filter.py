"""File filtering and programming language detection for repository ingestion."""

from pathlib import PurePosixPath
from typing import Optional

MAX_FILE_SIZE_BYTES = 250 * 1024

IGNORED_DIRS = {
    ".git",
    ".github",
    "node_modules",
    ".next",
    "dist",
    "build",
    "out",
    "coverage",
    ".venv",
    "venv",
    "env",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    "vendor",
    "target",
    ".idea",
    ".vscode",
}

IGNORED_FILES = {
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "poetry.lock",
    "cargo.lock",
    "composer.lock",
}

IGNORED_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".svg", ".bmp",
    ".woff", ".woff2", ".ttf", ".eot", ".otf",
    ".pdf", ".zip", ".tar", ".gz", ".7z", ".rar",
    ".exe", ".dll", ".so", ".dylib", ".bin", ".pyc", ".pyo",
    ".db", ".sqlite", ".sqlite3",
    ".mp3", ".mp4", ".wav", ".mov", ".avi",
    ".pem", ".key", ".p12", ".pfx", ".crt",
}

EXTENSION_LANGUAGE_MAP = {
    ".py": "Python",
    ".ts": "TypeScript",
    ".tsx": "TSX",
    ".js": "JavaScript",
    ".jsx": "JSX",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".kt": "Kotlin",
    ".c": "C",
    ".h": "C",
    ".cpp": "C++",
    ".hpp": "C++",
    ".cs": "C#",
    ".rb": "Ruby",
    ".php": "PHP",
    ".sql": "SQL",
    ".sh": "Shell",
    ".bash": "Shell",
    ".yaml": "YAML",
    ".yml": "YAML",
    ".json": "JSON",
    ".toml": "TOML",
    ".md": "Markdown",
    ".css": "CSS",
    ".scss": "SCSS",
    ".html": "HTML",
    ".dockerfile": "Dockerfile",
}


def is_sensitive_file(file_path: str) -> bool:
    """Return True if the file path looks like a secret/env/credential file."""
    name = PurePosixPath(file_path).name.lower()
    if name == ".env" or (name.startswith(".env.") and name != ".env.example"):
        return True
    if name.startswith("id_rsa") or name.startswith("id_ed25519"):
        return True
    return False


def should_index_file(file_path: str, size_bytes: Optional[int] = None) -> bool:
    """Filter out binary, generated, dependency, oversized, and sensitive files."""
    if not file_path:
        return False

    if size_bytes is not None and size_bytes > MAX_FILE_SIZE_BYTES:
        return False

    posix = PurePosixPath(file_path)
    parts = {part.lower() for part in posix.parts[:-1]}
    if parts & IGNORED_DIRS:
        return False

    name_lower = posix.name.lower()
    if name_lower in IGNORED_FILES:
        return False
    if name_lower.endswith(".min.js") or name_lower.endswith(".min.css"):
        return False
    if is_sensitive_file(file_path):
        return False

    suffix = posix.suffix.lower()
    if suffix in IGNORED_EXTENSIONS:
        return False

    return detect_language(file_path) is not None


def detect_language(file_path: str) -> Optional[str]:
    """Detect programming or markup language from file path."""
    posix = PurePosixPath(file_path)
    name_lower = posix.name.lower()
    if name_lower == "dockerfile" or name_lower.startswith("dockerfile."):
        return "Dockerfile"
    if name_lower == "makefile":
        return "Makefile"
    return EXTENSION_LANGUAGE_MAP.get(posix.suffix.lower())
