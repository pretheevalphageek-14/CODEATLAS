# AI Pipeline

## Planned Pipeline (Phases 03–05)

1. Repository ingestion & file filtering
2. Language detection & Tree-sitter AST parsing
3. Semantic code chunking with file/line/symbol metadata
4. OpenAI embedding generation & Qdrant vector indexing (`repository_code_embeddings`)
5. Hybrid retrieval (semantic + keyword + dependency graph expansion)
6. Grounded LLM reasoning with source citations

In Phase 01, no AI endpoints or fabricated AI outputs are active.
