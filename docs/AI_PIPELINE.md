# AI Pipeline

## Phase 03–04 Implemented Architecture

1. **File Filtering & Language Detection** (`file_filter.py`): Excludes dependencies, binaries, lockfiles, minified files, oversized files (>250 KB), and sensitive files (`.env`, `*.pem`, `*.key`).
2. **Tree-sitter AST Parsing & Semantic Chunking** (`ast_parser.py`): Extracts classes, functions, methods, types, line ranges, and internal/external import dependencies.
3. **OpenAI Embeddings** (`embedding_service.py`): Formats each chunk with file path, language, symbol name, and line range, then generates batched embeddings via OpenAI (`text-embedding-3-small`).
4. **Qdrant Vector Indexing** (`vector_store_service.py`): Stores vectors in `repository_code_embeddings` with `repository_id`, `file_id`, `file_path`, `language`, `chunk_id`, `symbol_name`, `symbol_type`, `start_line`, and `end_line`. Every Qdrant query enforces a strict `repository_id` filter.
5. **Hybrid Retrieval & Context Construction** (`retrieval_service.py`): Combines semantic vector search and keyword scoring via Reciprocal Rank Fusion (RRF), expands context with internal `FileDependency` targets, and formats bounded evidence blocks with `file_path:start_line-end_line` citations.
