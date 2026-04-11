> **🌐 Language / 语言切换**: [English](#lycheemem-comprehensive-analysis-report) | [中文](#lycheemem-全面分析报告中文版)

---

# LycheeMem Comprehensive Analysis Report

> **LycheeMem** is a lightweight long-term memory framework for LLM Agents, developed by the TMG Lab at Harbin Institute of Technology (Shenzhen), part of the 3rd-generation "LiZhi" large model series. Built with Python 3.9+, core dependencies include LangGraph, FastAPI, LiteLLM, LanceDB, and SQLite.

---

**Table of Contents**

- [1. Project Structure](#1-project-structure)
- [2. API Route Definitions](#2-api-route-definitions)
- [3. Core Data Models](#3-core-data-models)
- [4. Search / Retrieval Mechanism](#4-search--retrieval-mechanism)
- [5. Memory Lifecycle](#5-memory-lifecycle)
- [6. Recommended Integration Patterns](#6-recommended-integration-patterns)
- [7. Configuration Options](#7-configuration-options)

---

## 1. Project Structure

```
LycheeMem/
├── main.py                          # Entry point, starts Uvicorn server
├── pyproject.toml                   # Project config & dependencies
├── .env.example                     # Environment variable template
├── README.md / README_zh.md         # English / Chinese documentation
├── LICENSE                          # Apache-2.0
│
├── src/                             # Core source code
│   ├── agents/                      # 5 Pipeline Agents
│   │   ├── base_agent.py            # Agent base class
│   │   ├── wm_manager.py            # Working Memory Manager (Stage 1)
│   │   ├── search_coordinator.py    # Retrieval Coordinator (Stage 2)
│   │   ├── synthesizer_agent.py     # LLM-as-Judge Synthesizer (Stage 3)
│   │   ├── reasoning_agent.py       # Final Reasoning Agent (Stage 4)
│   │   └── consolidator_agent.py    # Background Consolidation Agent
│   │
│   ├── api/                         # HTTP API layer
│   │   ├── server.py                # FastAPI app factory
│   │   ├── models.py                # Pydantic request/response models
│   │   ├── dependencies.py          # Dependency injection
│   │   ├── trace_builders.py        # Trace building utilities
│   │   └── routers/
│   │       ├── chat.py              # /chat conversation endpoints
│   │       ├── memory.py            # /memory/* memory endpoints
│   │       ├── session.py           # /sessions session management
│   │       └── pipeline.py          # /pipeline/* status endpoints
│   │
│   ├── core/                        # Core Pipeline orchestration
│   │   ├── config.py                # Pydantic Settings configuration
│   │   ├── factory.py               # Pipeline factory (one-shot assembly)
│   │   ├── graph.py                 # LangGraph StateGraph definition
│   │   └── state.py                 # PipelineState TypedDict
│   │
│   ├── memory/                      # Three-layer memory system
│   │   ├── working/                 # Working memory (session-level)
│   │   │   ├── compressor.py        # Dual-threshold token compressor
│   │   │   ├── session_store.py     # In-memory session store
│   │   │   └── sqlite_session_store.py  # SQLite persistent sessions
│   │   ├── semantic/                # Semantic long-term memory
│   │   │   ├── base.py              # Abstract interface
│   │   │   ├── models.py            # MemoryRecord/CompositeRecord/SearchPlan etc.
│   │   │   ├── engine.py            # CompactSemanticEngine main engine (2722 lines)
│   │   │   ├── encoder.py           # Semantic encoder (conversation → MemoryRecord)
│   │   │   ├── planner.py           # ActionAwareSearchPlanner
│   │   │   ├── scorer.py            # Multi-dimensional MemoryScorer
│   │   │   ├── synthesizer.py       # RecordFusionEngine (record fusion)
│   │   │   ├── sqlite_store.py      # SQLite FTS5 store
│   │   │   ├── vector_index.py      # LanceDB vector index
│   │   │   └── prompts.py           # All LLM prompts
│   │   └── procedural/              # Procedural memory (skill library)
│   │       └── sqlite_skill_store.py # SQLite+LanceDB skill store
│   │
│   ├── llm/                         # LLM adapter layer
│   │   ├── base.py                  # BaseLLM abstract class
│   │   └── litellm_llm.py          # LiteLLM implementation
│   │
│   ├── embedder/                    # Embedding adapter layer
│   │   ├── base.py                  # BaseEmbedder abstract class
│   │   └── litellm_embedder.py     # LiteLLM implementation
│   │
│   └── mcp/                         # MCP protocol support
│       ├── server.py                # MCP route registration
│       ├── handler.py               # JSON-RPC handler
│       └── tools_schema.py          # MCP tool definitions
│
├── examples/
│   └── api_pipeline_demo.py         # Complete API usage example
│
├── openclaw-plugin/                 # OpenClaw plugin integration
│   ├── index.ts                     # Plugin main logic
│   ├── src/client.py                # Python HTTP/MCP client
│   └── INSTALL_OPENCLAW.md          # Installation guide
│
└── web-demo/                        # Frontend demo UI
    ├── src/
    │   ├── api.ts                   # API client
    │   ├── types.ts                 # TypeScript types
    │   └── components/              # React components
    └── vite.config.ts
```

## 2. API Route Definitions

### Chat Endpoints

| Method | Path | Description | Request Model | Response Model |
|--------|------|-------------|---------------|----------------|
| POST | `/chat/complete` | Non-streaming full conversation (complete Pipeline) | `ChatRequest` | `ChatResponse` |
| POST | `/chat` | SSE streaming conversation (step-by-step progress) | `ChatRequest` | `StreamingResponse (SSE)` |

**ChatRequest parameters:**

```python
session_id: str   # Required, 1-128 chars
message: str      # Required, 1-100,000 chars
```

**ChatResponse returns:**

```python
session_id: str
response: str
memories_retrieved: int
wm_token_usage: int
turn_input_tokens: int
turn_output_tokens: int
trace: PipelineTrace | None  # Detailed trace for each stage
```

### Memory Endpoints

| Method | Path | Description | Request Model | Response Model |
|--------|------|-------------|---------------|----------------|
| POST | `/memory/search` | Unified memory retrieval (semantic + skills) | `MemorySearchRequest` | `MemorySearchResponse` |
| POST | `/memory/smart-search` | One-stop retrieval + optional synthesis | `MemorySmartSearchRequest` | `MemorySmartSearchResponse` |
| POST | `/memory/synthesize` | LLM-as-Judge scoring & fusion | `MemorySynthesizeRequest` | `MemorySynthesizeResponse` |
| POST | `/memory/append-turn` | Append external host conversation turn | `MemoryAppendTurnRequest` | `MemoryAppendTurnResponse` |
| POST | `/memory/reason` | Generate final answer from synthesized context | `MemoryReasonRequest` | `MemoryReasonResponse` |
| POST | `/memory/consolidate` | Trigger memory consolidation (sync/async) | `MemoryConsolidateRequest` | `MemoryConsolidateResponse` |
| POST | `/memory/consolidate/{session_id}` | Legacy-compatible consolidation endpoint | No body | `DeleteResponse` |
| GET | `/memory/graph` | Get semantic memory tree (`mode=cleaned\|debug`) | Query: `mode` | `GraphResponse` |
| GET | `/memory/graph/search` | Search memory entries by keyword | Query: `q`, `top_k` | `GraphResponse` |
| DELETE | `/memory/graph/clear` | Clear all semantic memories | None | `DeleteResponse` |
| GET | `/memory/skills` | View skill library | None | `SkillsResponse` |
| DELETE | `/memory/skills/clear` | Clear all skills | None | `DeleteResponse` |
| DELETE | `/memory/skills/{skill_id}` | Delete specific skill | None | `DeleteResponse` |

### Session Endpoints

| Method | Path | Description | Parameters | Response Model |
|--------|------|-------------|------------|----------------|
| GET | `/sessions` | List all sessions (paginated) | Query: `offset`, `limit` | `SessionListResponse` |
| GET | `/memory/session/{session_id}` | View specific session details | Path: `session_id` | `SessionResponse` |
| DELETE | `/memory/session/{session_id}` | Delete specific session | Path: `session_id` | `DeleteResponse` |
| PATCH | `/memory/session/{session_id}/meta` | Update session metadata | `SessionUpdateRequest` | `DeleteResponse` |

### Pipeline Endpoints

| Method | Path | Description | Parameters | Response Model |
|--------|------|-------------|------------|----------------|
| GET | `/pipeline/status` | Pipeline runtime statistics | None | `PipelineStatusResponse` |
| GET | `/pipeline/last-consolidation` | Last consolidation result | Query: `session_id` | `dict` |

### Other Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| GET | `/demo` | Demo UI (if available) |
| POST/GET | `/mcp` | MCP JSON-RPC endpoint |

### Detailed Endpoint Parameters

**POST /memory/search**

```python
query: str           # Required, 1-1000 chars
top_k: int = 5       # 1-50
session_id: str?     # Optional, injects session context
include_graph: bool = True    # Whether to search semantic memory
include_skills: bool = True   # Whether to search skill library
```

**POST /memory/smart-search**

```python
query: str           # Required
top_k: int = 5
session_id: str?
include_graph: bool = True
include_skills: bool = True
synthesize: bool = True       # Whether to auto-execute synthesize
mode: str = "compact"         # "raw" | "full" | "compact"
```

**POST /memory/synthesize**

```python
user_query: str              # Required, 1-100,000 chars
graph_results: list[dict]    # Legacy field compatibility
semantic_results: list[dict] # Preferred
skill_results: list[dict]
```

**POST /memory/reason**

```python
session_id: str              # Required
user_query: str              # Required
background_context: str = ""
skill_reuse_plan: list[dict]
retrieved_skills: list[dict]
append_to_session: bool = True   # Whether to write back to session
reference_time: str?             # ISO 8601 reference time
```

**POST /memory/append-turn**

```python
session_id: str     # Required
role: str           # "user" | "assistant"
content: str        # Required
token_count: int = 0
```

**POST /memory/consolidate**

```python
session_id: str              # Required
retrieved_context: str = ""  # Should pass novelty_retrieved_context
background: bool = True      # True=async, False=sync
```

## 3. Core Data Models

### Three-Layer Memory Architecture

#### MemoryRecord (Atomic Memory Record)

```python
@dataclass
class MemoryRecord:
    record_id: str          # SHA256(normalized_text), naturally idempotent dedup
    memory_type: str        # One of 7 types

    # Text
    semantic_text: str      # Full semantic text after coreference resolution
    normalized_text: str    # Normalized compact representation (dedup & FTS)

    # Action-Facing Metadata
    entities: list[str]
    temporal: dict           # {t_ref, t_valid_from, t_valid_to}
    task_tags: list[str]
    tool_tags: list[str]
    constraint_tags: list[str]
    failure_tags: list[str]
    affordance_tags: list[str]

    # Confidence & Source
    confidence: float = 1.0
    evidence_turn_range: list[int]   # [start_turn, end_turn]
    source_session: str
    source_role: str         # "user" | "assistant" | "both"
    created_at: str
    updated_at: str

    # Usage Statistics (RL-ready)
    retrieval_count: int = 0
    retrieval_hit_count: int = 0
    action_success_count: int = 0
    action_fail_count: int = 0
    last_retrieved_at: str

    # Soft Delete
    expired: bool = False
    expired_at: str
    expired_reason: str
```

#### 7 Memory Types

| Type | Constant | Description |
|------|----------|-------------|
| fact | `MEMORY_TYPE_FACT` | Objective facts |
| preference | `MEMORY_TYPE_PREFERENCE` | User preferences |
| event | `MEMORY_TYPE_EVENT` | Events that occurred |
| constraint | `MEMORY_TYPE_CONSTRAINT` | Must-follow constraints |
| procedure | `MEMORY_TYPE_PROCEDURE` | Reusable steps/methods |
| failure_pattern | `MEMORY_TYPE_FAILURE_PATTERN` | Failure patterns and causes |
| tool_affordance | `MEMORY_TYPE_TOOL_AFFORDANCE` | Tool/API capabilities |

#### CompositeRecord (Composite Memory Record)

```python
@dataclass
class CompositeRecord:
    composite_id: str
    memory_type: str         # composite_preference | composite_pattern |
                             # composite_constraint | usage_pattern

    semantic_text: str
    normalized_text: str

    source_record_ids: list[str]       # Source MemoryRecord IDs
    child_composite_ids: list[str]     # Child Composite IDs (forming hierarchical tree)
    synthesis_reason: str

    # Inherited aggregated metadata
    entities, temporal, task_tags, tool_tags, constraint_tags,
    failure_tags, affordance_tags
    # Usage statistics
    retrieval_count, retrieval_hit_count, action_success_count, action_fail_count
```

#### ActionState (Decision State)

```python
@dataclass
class ActionState:
    current_subgoal: str
    tentative_action: str
    last_tool_name: str
    last_tool_result: str
    missing_slots: list[str]
    known_constraints: list[str]
    available_tools: list[str]
    failure_signal: str
    token_budget: int
    recent_context_excerpt: str
```

#### SearchPlan (Retrieval Plan)

```python
@dataclass
class SearchPlan:
    mode: str                    # "answer" | "action" | "mixed"
    semantic_queries: list[str]
    pragmatic_queries: list[str]
    temporal_filter: dict | None
    tool_hints: list[str]
    required_constraints: list[str]
    required_affordances: list[str]
    missing_slots: list[str]
    tree_retrieval_mode: str     # "root_only" | "balanced" | "descend"
    tree_expansion_depth: int
    include_leaf_records: bool
    include_episodic_context: bool
    episodic_turn_window: int
    depth: int = 5
    reasoning: str
```

#### UsageLog (Retrieval Usage Log)

```python
@dataclass
class UsageLog:
    log_id: str
    session_id: str
    timestamp: str
    query: str
    retrieval_plan: dict
    action_state: dict
    retrieved_record_ids: list[str]
    kept_record_ids: list[str]
    final_response_excerpt: str
    user_feedback: str       # "positive" | "negative" | "correction" | ""
    action_outcome: str      # "success" | "fail" | "unknown"
```

### Storage Structure

| Storage Layer | Technology | Purpose | Default Path |
|--------------|------------|---------|--------------|
| Session Store | SQLite | Conversation turns, summaries, watermarks | `data/sessions.db` |
| Semantic Memory (structured) | SQLite + FTS5 | MemoryRecord/CompositeRecord full-text search | `data/compact_memory.db` |
| Semantic Memory (vector) | LanceDB | ANN vector retrieval (semantic_text + normalized_text) | `data/compact_vector/` |
| Skill Library (structured) | SQLite | Skill entry storage | `data/skill_store.db` |
| Skill Library (vector) | LanceDB | HyDE vector retrieval | `data/skill_vector/` |

## 4. Search / Retrieval Mechanism

### /memory/search vs /memory/smart-search

| Feature | `/memory/search` | `/memory/smart-search` |
|---------|------------------|------------------------|
| Returns raw retrieval results | Yes | Depends on `mode` |
| Auto synthesize | No | Yes (when `synthesize=True`) |
| Returns `background_context` | No | Yes (compact/full mode) |
| Use case | Developers need raw data | One-stop integration, recommended default |
| `mode` options | N/A | `raw` / `full` / `compact` |

**smart-search modes:**

- **raw**: Equivalent to `/memory/search`, returns raw results only, no synthesis
- **full**: Returns raw results + synthesized `background_context`
- **compact** (default): Returns only synthesized `background_context`, raw results emptied to reduce transfer size

Both return `novelty_retrieved_context` for subsequent consolidation novelty detection.

### Vector Retrieval Implementation

The core is in `CompactSemanticEngine.search()`, using a **three-phase LLM-driven retrieval pipeline**:

**Phase 1: LLM-filtered CompositeRecord selection**

- Fetch all CompositeRecords, chunk into batches of 20
- LLM determines which composites are relevant (`selected_ids`)
- Which need expansion to leaf nodes (`needs_detail_ids`)

**Phase 2: Tree drill-down to leaf MemoryRecords**

- For composites marked as `needs_detail`, BFS recursively collects all leaf MemoryRecords
- Non-expired leaf records are added to the candidate pool

**Phase 3: Reflection loop (up to `max_reflection_rounds=2`)**

- LLM judges whether current candidate memories are sufficient (adequacy check)
- If insufficient, executes fallback multi-channel recall:
  - **FTS full-text search** — SQLite FTS5 BM25 keyword recall
  - **Semantic vector search** — LanceDB ANN over vector column (semantic_text embedding)
  - **Pragmatic vector search** — LanceDB ANN over normalized_vector column (normalized_text embedding)
  - **Raw conversation turns search** — Direct search in session store raw conversations
- New candidates added to pool, repeat until sufficient or no new additions

**Final processing:**

- Sort by `final_score` descending, take `top_k`
- Record UsageLog, update retrieval statistics
- Format output context and provenance

### Skill Retrieval (HyDE)

Defined in `SearchCoordinator._search_skills`:

- Adaptively decides whether to search skill library based on `SearchPlan.mode`:
  - **answer** mode: Only search when query looks like a procedural question (`top_k=1`)
  - **mixed** mode: `top_k = skill_top_k - 1`
  - **action** mode: Use full `skill_top_k`, lower reuse threshold
- Build enhanced query (merge `pragmatic_queries`, `tool_hints`, etc.)
- LLM generates hypothetical ideal answer (HyDE)
- Embed the hypothetical answer, use that vector to search skill library
- Skills with similarity >= `skill_reuse_threshold` (default 0.85) marked as `reusable=True`

## 5. Memory Lifecycle

### Complete Flow: append-turn → Pipeline → consolidation → retrieval

#### Stage 1: WMManager (Working Memory Management)

- Append user message to session store (with token counting)
- Dual-threshold token budget check:
  - **Warn (70%)**: Background thread async pre-compression, non-blocking
  - **Block (90%)**: Prefer reusing ready background summary, otherwise sync compression
- Compression output: summary anchors (historical summaries) + raw recent turns (last N raw turns)
- Output: `compressed_history` + `raw_recent_turns` + `wm_token_usage`

#### Stage 2: SearchCoordinator (Retrieval Coordination)

- Build `recent_context` (summaries + recent turns)
- Build `ActionState` (infer current action intent, constraints, failure signals, available tools)
- Attempt feedback application from previous retrieval log (`apply_feedback_from_user_turn`)
- Call `CompactSemanticEngine.search()` for three-phase retrieval
- Adaptively search skill library by mode (HyDE)
- Output: `retrieved_graph_memories` + `retrieved_skills` + `novelty_retrieved_context`

#### Stage 3: SynthesizerAgent (LLM-as-Judge Synthesis)

- Flatten multi-source retrieval results into independent fragments
- LLM scores each fragment with 0-1 absolute contribution score
- Recall-oriented: partial evidence is retained
- Fuse retained fragments into dense `background_context`
- Build `skill_reuse_plan` (reusable skill list)
- Output: `background_context` + `skill_reuse_plan` + `provenance`

#### Stage 4: ReasoningAgent (Final Reasoning)

- Receive `compressed_history` + `background_context` + `skill_reuse_plan`
- Build system prompt (inject historical summaries, background knowledge, skill docs)
- LLM generates final answer
- Write assistant reply back to session store
- Complete usage log response excerpt backfill

#### Background: ConsolidatorAgent (Background Consolidation)

Triggered after ReasoningAgent completes via `asyncio.create_task` or background thread, non-blocking.

1. **LLM overall analysis**: Determine `should_extract_entities` (whether there are facts worth consolidating) and `new_skills`
2. **Conditional semantic consolidation** (parallel with skill extraction):
   - If `should_extract_entities=True`, call `CompactSemanticEngine.ingest_conversation()`
   - Internally executes: typed extraction → coreference resolution → action metadata annotation → dedup write to SQLite+LanceDB → conflict-aware Record Fusion
3. **Skill extraction**:
   - Dual-layer dedup: LLM layer (inject existing skill list) + vector similarity fallback (threshold 0.85)
   - If similar skill exists, upsert; otherwise create new

### Watermark Mechanism

- Each session maintains `last_consolidated_turn_index` (watermark)
- Consolidation only processes turns added after the watermark
- Watermark advances after successful consolidation, completely eliminating cross-turn duplicate consolidation

## 6. Recommended Integration Patterns

### Pattern 1: Fully Managed Chat (Simplest)

Use `/chat/complete` or `/chat` (SSE) directly — LycheeMem handles everything:

```python
import requests

resp = requests.post("http://localhost:8000/chat/complete", json={
    "session_id": "my-session",
    "message": "User's question"
})
print(resp.json()["response"])
```

### Pattern 2: Step-by-Step Pipeline (Recommended for External Integration)

Standard 4-step flow from `examples/api_pipeline_demo.py`:

```python
# Step 1: Retrieve
search_res = requests.post("http://localhost:8000/memory/search", json={
    "query": "user question",
    "top_k": 5,
    "include_graph": True,
    "include_skills": True,
}).json()

# Step 2: Synthesize
synth_res = requests.post("http://localhost:8000/memory/synthesize", json={
    "user_query": "user question",
    "graph_results": search_res["graph_results"],
    "skill_results": search_res["skill_results"],
}).json()

# Step 3: Reason
reason_res = requests.post("http://localhost:8000/memory/reason", json={
    "session_id": "my-session",
    "user_query": "user question",
    "background_context": synth_res["background_context"],
    "skill_reuse_plan": synth_res["skill_reuse_plan"],
    "append_to_session": True,
}).json()

# Step 4: Consolidate
requests.post("http://localhost:8000/memory/consolidate", json={
    "session_id": "my-session",
    "retrieved_context": search_res.get("novelty_retrieved_context", ""),
    "background": True,  # async execution
})
```

### Pattern 3: Smart-Search One-Stop (Recommended for Quick Integration)

```python
# Single call completes retrieval + synthesis
result = requests.post("http://localhost:8000/memory/smart-search", json={
    "query": "user question",
    "top_k": 5,
    "synthesize": True,
    "mode": "compact",
}).json()

background_context = result["background_context"]
novelty_ctx = result["novelty_retrieved_context"]

# Use background_context to inject into your own LLM call
# Or continue calling /memory/reason
```

### Pattern 4: External Host Turn Mirroring

When your Agent has its own conversation management and only needs LycheeMem for memory storage and retrieval:

```python
# 1. Mirror user message
requests.post("http://localhost:8000/memory/append-turn", json={
    "session_id": "my-session",
    "role": "user",
    "content": "What the user said",
})

# 2. Retrieve memories (for your Agent)
result = requests.post("http://localhost:8000/memory/smart-search", json={
    "query": "What the user said",
    "session_id": "my-session",
    "mode": "compact",
}).json()

# 3. After your Agent generates a response, mirror assistant message
requests.post("http://localhost:8000/memory/append-turn", json={
    "session_id": "my-session",
    "role": "assistant",
    "content": "Agent's response",
})

# 4. Trigger consolidation at appropriate timing
requests.post("http://localhost:8000/memory/consolidate", json={
    "session_id": "my-session",
    "retrieved_context": result.get("novelty_retrieved_context", ""),
    "background": True,
})
```

### Pattern 5: MCP Integration

```json
{
  "mcpServers": {
    "lycheemem": {
      "url": "http://localhost:8000/mcp"
    }
  }
}
```

MCP exposes 5 tools:

- `lychee_memory_smart_search` — Default memory recall entry point
- `lychee_memory_search` — Raw retrieval (for developers)
- `lychee_memory_append_turn` — Mirror conversation turns
- `lychee_memory_synthesize` — Standalone synthesis step
- `lychee_memory_consolidate` — Trigger consolidation

### Pattern 6: OpenClaw Plugin

```bash
openclaw plugins install "/path/to/LycheeMem/openclaw-plugin"
openclaw gateway restart
```

The plugin automatically handles turn mirroring; the model only needs to call `lychee_memory_smart_search` for memory recall.

## 7. Configuration Options

All configuration defined in `src/core/config.py`, set via `.env` file or environment variables.

### LLM Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `LLM_MODEL` | `openai/gpt-4o-mini` | LiteLLM format model string |
| `LLM_API_KEY` | `""` | API key |
| `LLM_API_BASE` | `""` | Custom API endpoint |

### Embedding Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `EMBEDDING_MODEL` | `openai/text-embedding-3-small` | Embedding model |
| `EMBEDDING_DIM` | `1536` | Vector dimension |
| `EMBEDDING_API_KEY` | `""` | Optional API key |
| `EMBEDDING_API_BASE` | `""` | Optional API endpoint |

### Working Memory Budget

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `WM_MAX_TOKENS` | `128000` | Maximum token budget |
| `WM_WARN_THRESHOLD` | `0.7` | Warning threshold (70%, triggers async pre-compression) |
| `WM_BLOCK_THRESHOLD` | `0.9` | Blocking threshold (90%, sync compression) |
| `MIN_RECENT_TURNS` | `4` | Recent turns preserved during compression |

### Storage Paths

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `SESSION_BACKEND` | `sqlite` | Session storage backend |
| `SQLITE_DB_PATH` | `data/sessions.db` | Session database path |
| `COMPACT_MEMORY_DB_PATH` | `data/compact_memory.db` | Semantic memory SQLite path |
| `COMPACT_VECTOR_DB_PATH` | `data/compact_vector` | Semantic memory LanceDB path |
| `SKILL_DB_PATH` | `data/skill_store.db` | Skill library SQLite path |
| `SKILL_VECTOR_DB_PATH` | `data/skill_vector` | Skill library LanceDB path |

### Compact Semantic Memory Parameters

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `COMPACT_DEDUP_THRESHOLD` | `0.85` | Dedup similarity threshold |
| `COMPACT_SYNTHESIS_MIN_RECORDS` | `2` | Min records to trigger Record Fusion |
| `COMPACT_SYNTHESIS_SIMILARITY` | `0.75` | Fusion similarity threshold |

### Skill Library

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `SKILL_TOP_K` | `3` | Default skill retrieval count |

### API Server

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `API_HOST` | `0.0.0.0` | Listen address |
| `API_PORT` | `8000` | Listen port |

### Timeouts & Batch Processing

- OpenClaw client: HTTP timeout controlled by `PluginConfig.timeout`
- Consolidation `background=True`: HTTP timeout 30s (only waits for trigger confirmation)
- Consolidation `background=False`: HTTP timeout 600s (waits for completion)
- Pipeline internal consolidation via `ThreadPoolExecutor` or `asyncio.create_task`, non-blocking
- Working memory compression uses `ThreadPoolExecutor(max_workers=2)` background execution
- Semantic consolidation and skill extraction use `ThreadPoolExecutor(max_workers=2)` parallel execution
- Reflection loop: max `max_reflection_rounds=2`
- Composite filtering: 20 per batch

### Key Highlights

- **Three-layer memory architecture**: Working memory / Semantic memory / Procedural memory
- **7 typed MemoryRecords**: fact, preference, event, constraint, procedure, failure_pattern, tool_affordance
- **Action-aware retrieval planning**: ActionState + SearchPlan
- **Three-phase LLM-driven retrieval pipeline**: LLM filtering → tree drill-down → reflection loop
- **Conflict-aware Record Fusion**: forming hierarchical memory trees
- **Watermark mechanism**: preventing duplicate consolidation

---

> **🌐 Language / 语言切换**: [English](#lycheemem-comprehensive-analysis-report) | [中文](#lycheemem-全面分析报告中文版)

# LycheeMem 全面分析报告（中文版）

> **LycheeMem** 是一个面向 LLM Agent 的轻量级长期记忆框架，来自哈尔滨工业大学（深圳）TMG 实验室，属于第三代"立知"大模型系列的一部分。项目使用 Python 3.9+，核心依赖包括 LangGraph、FastAPI、LiteLLM、LanceDB 和 SQLite。

---

**目录**

- [1. 项目整体结构](#1-项目整体结构)
- [2. API 路由定义](#2-api-路由定义)
- [3. 核心数据模型](#3-核心数据模型)
- [4. 搜索/检索机制](#4-搜索检索机制)
- [5. 记忆生命周期](#5-记忆生命周期)
- [6. 推荐的集成方式](#6-推荐的集成方式)
- [7. 配置选项](#7-配置选项)

---

## 1. 项目整体结构

```
LycheeMem/
├── main.py                          # 主入口，启动 Uvicorn 服务器
├── pyproject.toml                   # 项目配置和依赖
├── .env.example                     # 环境变量模板
├── README.md / README_zh.md         # 英文/中文文档
├── LICENSE                          # Apache-2.0
│
├── src/                             # 核心源代码
│   ├── agents/                      # 5 个 Pipeline Agent
│   │   ├── base_agent.py            # Agent 基类
│   │   ├── wm_manager.py            # 工作记忆管理器（Stage 1）
│   │   ├── search_coordinator.py    # 检索协调器（Stage 2）
│   │   ├── synthesizer_agent.py     # LLM-as-Judge 合成器（Stage 3）
│   │   ├── reasoning_agent.py       # 最终推理器（Stage 4）
│   │   └── consolidator_agent.py    # 后台固化 Agent
│   │
│   ├── api/                         # HTTP API 层
│   │   ├── server.py                # FastAPI 应用工厂
│   │   ├── models.py                # Pydantic 请求/响应模型
│   │   ├── dependencies.py          # 依赖注入
│   │   ├── trace_builders.py        # Trace 构建工具
│   │   └── routers/
│   │       ├── chat.py              # /chat 对话端点
│   │       ├── memory.py            # /memory/* 记忆端点
│   │       ├── session.py           # /sessions 会话管理
│   │       └── pipeline.py          # /pipeline/* 状态端点
│   │
│   ├── core/                        # 核心 Pipeline 编排
│   │   ├── config.py                # Pydantic Settings 配置
│   │   ├── factory.py               # Pipeline 工厂（一键组装）
│   │   ├── graph.py                 # LangGraph StateGraph 定义
│   │   └── state.py                 # PipelineState TypedDict
│   │
│   ├── memory/                      # 三层记忆系统
│   │   ├── working/                 # 工作记忆（会话级）
│   │   │   ├── compressor.py        # 双阈值 token 压缩器
│   │   │   ├── session_store.py     # 内存会话存储
│   │   │   └── sqlite_session_store.py  # SQLite 持久化会话
│   │   ├── semantic/                # 语义长期记忆
│   │   │   ├── base.py              # 抽象接口
│   │   │   ├── models.py            # MemoryRecord/CompositeRecord/SearchPlan 等
│   │   │   ├── engine.py            # CompactSemanticEngine 总装引擎（2722行）
│   │   │   ├── encoder.py           # 语义编码器（对话→MemoryRecord）
│   │   │   ├── planner.py           # ActionAwareSearchPlanner
│   │   │   ├── scorer.py            # 多维度评分器 MemoryScorer
│   │   │   ├── synthesizer.py       # RecordFusionEngine（记录融合）
│   │   │   ├── sqlite_store.py      # SQLite FTS5 存储
│   │   │   ├── vector_index.py      # LanceDB 向量索引
│   │   │   └── prompts.py           # 所有 LLM 提示词
│   │   └── procedural/              # 程序性记忆（技能库）
│   │       └── sqlite_skill_store.py # SQLite+LanceDB 技能存储
│   │
│   ├── llm/                         # LLM 适配层
│   │   ├── base.py                  # BaseLLM 抽象类
│   │   └── litellm_llm.py          # LiteLLM 实现
│   │
│   ├── embedder/                    # Embedding 适配层
│   │   ├── base.py                  # BaseEmbedder 抽象类
│   │   └── litellm_embedder.py     # LiteLLM 实现
│   │
│   └── mcp/                         # MCP 协议支持
│       ├── server.py                # MCP 路由注册
│       ├── handler.py               # JSON-RPC 处理器
│       └── tools_schema.py          # MCP 工具定义
│
├── examples/
│   └── api_pipeline_demo.py         # API 调用完整示例
│
├── openclaw-plugin/                 # OpenClaw 插件集成
│   ├── index.ts                     # 插件主逻辑
│   ├── src/client.py                # Python HTTP/MCP 客户端
│   └── INSTALL_OPENCLAW.md          # 安装指南
│
└── web-demo/                        # 前端演示界面
    ├── src/
    │   ├── api.ts                   # API 客户端
    │   ├── types.ts                 # TypeScript 类型
    │   └── components/              # React 组件
    └── vite.config.ts
```

## 2. API 路由定义

### 对话端点

| 方法 | 路径 | 描述 | 请求模型 | 响应模型 |
|------|------|------|----------|----------|
| POST | `/chat/complete` | 非流式完整对话（经过完整 Pipeline） | `ChatRequest` | `ChatResponse` |
| POST | `/chat` | SSE 流式对话（逐 step 推送进度） | `ChatRequest` | `StreamingResponse (SSE)` |

**ChatRequest 参数：**

```python
session_id: str   # 必填，1-128 字符
message: str      # 必填，1-100,000 字符
```

**ChatResponse 返回：**

```python
session_id: str
response: str
memories_retrieved: int
wm_token_usage: int
turn_input_tokens: int
turn_output_tokens: int
trace: PipelineTrace | None  # 包含各阶段详细追踪
```

### 记忆端点

| 方法 | 路径 | 描述 | 请求模型 | 响应模型 |
|------|------|------|----------|----------|
| POST | `/memory/search` | 统一记忆检索（语义+技能） | `MemorySearchRequest` | `MemorySearchResponse` |
| POST | `/memory/smart-search` | 一站式检索+可选合成 | `MemorySmartSearchRequest` | `MemorySmartSearchResponse` |
| POST | `/memory/synthesize` | LLM-as-Judge 评分融合 | `MemorySynthesizeRequest` | `MemorySynthesizeResponse` |
| POST | `/memory/append-turn` | 追加外部宿主对话轮次 | `MemoryAppendTurnRequest` | `MemoryAppendTurnResponse` |
| POST | `/memory/reason` | 基于合成上下文生成最终回答 | `MemoryReasonRequest` | `MemoryReasonResponse` |
| POST | `/memory/consolidate` | 触发记忆固化（支持同步/异步） | `MemoryConsolidateRequest` | `MemoryConsolidateResponse` |
| POST | `/memory/consolidate/{session_id}` | 遗留兼容固化端点 | 无 body | `DeleteResponse` |
| GET | `/memory/graph` | 获取语义记忆树（`mode=cleaned\|debug`） | Query: `mode` | `GraphResponse` |
| GET | `/memory/graph/search` | 按关键词搜索记忆条目 | Query: `q`, `top_k` | `GraphResponse` |
| DELETE | `/memory/graph/clear` | 清空所有语义记忆 | 无 | `DeleteResponse` |
| GET | `/memory/skills` | 查看技能库 | 无 | `SkillsResponse` |
| DELETE | `/memory/skills/clear` | 清空所有技能 | 无 | `DeleteResponse` |
| DELETE | `/memory/skills/{skill_id}` | 删除指定技能 | 无 | `DeleteResponse` |

### 会话端点

| 方法 | 路径 | 描述 | 参数 | 响应模型 |
|------|------|------|------|----------|
| GET | `/sessions` | 列出所有会话（分页） | Query: `offset`, `limit` | `SessionListResponse` |
| GET | `/memory/session/{session_id}` | 查看指定会话详情 | Path: `session_id` | `SessionResponse` |
| DELETE | `/memory/session/{session_id}` | 删除指定会话 | Path: `session_id` | `DeleteResponse` |
| PATCH | `/memory/session/{session_id}/meta` | 更新会话元数据 | `SessionUpdateRequest` | `DeleteResponse` |

### Pipeline 端点

| 方法 | 路径 | 描述 | 参数 | 响应模型 |
|------|------|------|------|----------|
| GET | `/pipeline/status` | Pipeline 运行状态统计 | 无 | `PipelineStatusResponse` |
| GET | `/pipeline/last-consolidation` | 最近一次固化结果 | Query: `session_id` | `dict` |

### 其他端点

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/health` | 健康检查 |
| GET | `/demo` | Demo UI（如存在） |
| POST/GET | `/mcp` | MCP JSON-RPC 端点 |

### 各端点详细参数

**POST /memory/search**

```python
query: str           # 必填，1-1000 字符
top_k: int = 5       # 1-50
session_id: str?     # 可选，注入会话上下文
include_graph: bool = True    # 是否检索语义记忆
include_skills: bool = True   # 是否检索技能库
```

**POST /memory/smart-search**

```python
query: str           # 必填
top_k: int = 5
session_id: str?
include_graph: bool = True
include_skills: bool = True
synthesize: bool = True       # 是否自动执行 synthesize
mode: str = "compact"         # "raw" | "full" | "compact"
```

**POST /memory/synthesize**

```python
user_query: str              # 必填，1-100,000 字符
graph_results: list[dict]    # 兼容旧字段
semantic_results: list[dict] # 优先使用
skill_results: list[dict]
```

**POST /memory/reason**

```python
session_id: str              # 必填
user_query: str              # 必填
background_context: str = ""
skill_reuse_plan: list[dict]
retrieved_skills: list[dict]
append_to_session: bool = True   # 是否写回会话
reference_time: str?             # ISO 8601 参考时间
```

**POST /memory/append-turn**

```python
session_id: str     # 必填
role: str           # "user" | "assistant"
content: str        # 必填
token_count: int = 0
```

**POST /memory/consolidate**

```python
session_id: str              # 必填
retrieved_context: str = ""  # 应传 novelty_retrieved_context
background: bool = True      # True=异步，False=同步
```

## 3. 核心数据模型

### 三层记忆架构

#### MemoryRecord（原子记忆记录）

```python
@dataclass
class MemoryRecord:
    record_id: str          # SHA256(normalized_text)，天然幂等去重
    memory_type: str        # 7 种类型之一

    # 文本
    semantic_text: str      # 指代消解后的完整语义文本
    normalized_text: str    # 归一化紧凑表述（去重 & FTS）

    # Action-Facing 元数据
    entities: list[str]
    temporal: dict           # {t_ref, t_valid_from, t_valid_to}
    task_tags: list[str]
    tool_tags: list[str]
    constraint_tags: list[str]
    failure_tags: list[str]
    affordance_tags: list[str]

    # 置信度 & 来源
    confidence: float = 1.0
    evidence_turn_range: list[int]   # [start_turn, end_turn]
    source_session: str
    source_role: str         # "user" | "assistant" | "both"
    created_at: str
    updated_at: str

    # 使用统计（RL-ready）
    retrieval_count: int = 0
    retrieval_hit_count: int = 0
    action_success_count: int = 0
    action_fail_count: int = 0
    last_retrieved_at: str

    # 软删除
    expired: bool = False
    expired_at: str
    expired_reason: str
```

#### 7 种记忆类型

| 类型 | 常量 | 描述 |
|------|------|------|
| fact | `MEMORY_TYPE_FACT` | 客观事实 |
| preference | `MEMORY_TYPE_PREFERENCE` | 用户偏好 |
| event | `MEMORY_TYPE_EVENT` | 发生的事件 |
| constraint | `MEMORY_TYPE_CONSTRAINT` | 必须遵守的约束 |
| procedure | `MEMORY_TYPE_PROCEDURE` | 可复用的步骤/方法 |
| failure_pattern | `MEMORY_TYPE_FAILURE_PATTERN` | 失败模式及原因 |
| tool_affordance | `MEMORY_TYPE_TOOL_AFFORDANCE` | 工具/API 能力 |

#### CompositeRecord（复合记忆记录）

```python
@dataclass
class CompositeRecord:
    composite_id: str
    memory_type: str         # composite_preference | composite_pattern |
                             # composite_constraint | usage_pattern

    semantic_text: str
    normalized_text: str

    source_record_ids: list[str]       # 源 MemoryRecord IDs
    child_composite_ids: list[str]     # 子 Composite IDs（形成层级树）
    synthesis_reason: str

    # 继承的聚合元数据
    entities, temporal, task_tags, tool_tags, constraint_tags,
    failure_tags, affordance_tags
    # 使用统计
    retrieval_count, retrieval_hit_count, action_success_count, action_fail_count
```

#### ActionState（决策状态）

```python
@dataclass
class ActionState:
    current_subgoal: str
    tentative_action: str
    last_tool_name: str
    last_tool_result: str
    missing_slots: list[str]
    known_constraints: list[str]
    available_tools: list[str]
    failure_signal: str
    token_budget: int
    recent_context_excerpt: str
```

#### SearchPlan（检索计划）

```python
@dataclass
class SearchPlan:
    mode: str                    # "answer" | "action" | "mixed"
    semantic_queries: list[str]
    pragmatic_queries: list[str]
    temporal_filter: dict | None
    tool_hints: list[str]
    required_constraints: list[str]
    required_affordances: list[str]
    missing_slots: list[str]
    tree_retrieval_mode: str     # "root_only" | "balanced" | "descend"
    tree_expansion_depth: int
    include_leaf_records: bool
    include_episodic_context: bool
    episodic_turn_window: int
    depth: int = 5
    reasoning: str
```

#### UsageLog（检索使用记录）

```python
@dataclass
class UsageLog:
    log_id: str
    session_id: str
    timestamp: str
    query: str
    retrieval_plan: dict
    action_state: dict
    retrieved_record_ids: list[str]
    kept_record_ids: list[str]
    final_response_excerpt: str
    user_feedback: str       # "positive" | "negative" | "correction" | ""
    action_outcome: str      # "success" | "fail" | "unknown"
```

### 存储结构

| 存储层 | 技术 | 用途 | 默认路径 |
|--------|------|------|----------|
| 会话存储 | SQLite | 对话轮次、摘要、水位线 | `data/sessions.db` |
| 语义记忆（结构化） | SQLite + FTS5 | MemoryRecord/CompositeRecord 全文检索 | `data/compact_memory.db` |
| 语义记忆（向量） | LanceDB | ANN 向量检索（semantic_text + normalized_text） | `data/compact_vector/` |
| 技能库（结构化） | SQLite | 技能条目存储 | `data/skill_store.db` |
| 技能库（向量） | LanceDB | HyDE 向量检索 | `data/skill_vector/` |

## 4. 搜索/检索机制

### /memory/search 与 /memory/smart-search 的区别

| 特性 | `/memory/search` | `/memory/smart-search` |
|------|------------------|------------------------|
| 返回原始检索结果 | 是 | 取决于 `mode` |
| 自动 synthesize | 否 | 是（当 `synthesize=True`） |
| 返回 `background_context` | 否 | 是（compact/full 模式） |
| 适用场景 | 开发者需要原始数据 | 一站式集成，推荐默认用法 |
| `mode` 选项 | 无 | `raw` / `full` / `compact` |

**smart-search 的三种 mode：**

- **raw**：等同于 `/memory/search`，只返回原始结果，不 synthesize
- **full**：返回原始结果 + synthesize 后的 `background_context`
- **compact**（默认）：只返回 synthesize 后的 `background_context`，原始结果置空，减少传输体积

两者都返回 `novelty_retrieved_context`，用于后续 consolidate 的新颖性判断。

### 向量检索实现

核心在 `CompactSemanticEngine.search()` 方法，采用**三阶段 LLM 驱动检索管线**：

**Phase 1: LLM 过滤 CompositeRecord**

- 获取所有 CompositeRecord，分块（每块 20 条）
- LLM 判断哪些 composite 与查询相关（`selected_ids`）
- 哪些需要展开到叶子（`needs_detail_ids`）

**Phase 2: 树下钻叶子 MemoryRecord**

- 对标记为 `needs_detail` 的 composite，BFS 递归收集所有叶子 MemoryRecord
- 将未过期的叶子 record 加入候选池

**Phase 3: 反思循环（最多 `max_reflection_rounds=2` 轮）**

- LLM 判断当前候选记忆是否充分（adequacy check）
- 若不充分，执行 fallback 多通道召回：
  - **FTS 全文检索** — SQLite FTS5 BM25 关键词召回
  - **语义向量检索** — LanceDB ANN over vector 列（semantic_text embedding）
  - **实用向量检索** — LanceDB ANN over normalized_vector 列（normalized_text embedding）
  - **原始对话 turns 检索** — 直接搜索 session store 中的原始对话
- 新增候选加入池，重复直到充分或无新增

**最终处理：**

- 按 `final_score` 降序排序，取 `top_k`
- 记录 UsageLog，更新检索统计
- 格式化输出 context 和 provenance

### 技能检索（HyDE）

定义在 `SearchCoordinator._search_skills`：

- 根据 `SearchPlan` 的 `mode` 自适应决定是否检索技能库：
  - **answer** 模式：仅当查询看起来像程序性问题时才检索（`top_k=1`）
  - **mixed** 模式：`top_k = skill_top_k - 1`
  - **action** 模式：使用完整 `skill_top_k`，降低复用阈值
- 构建增强查询（合并 `pragmatic_queries`、`tool_hints` 等）
- LLM 生成假设性理想答案（HyDE）
- 对假设答案做 embedding，用该向量在技能库中检索
- 相似度 >= `skill_reuse_threshold`（默认 0.85）的技能标记为 `reusable=True`

## 5. 记忆生命周期

### 完整流程：append-turn → Pipeline → consolidation → retrieval

#### Stage 1: WMManager（工作记忆管理）

- 追加用户消息到 session store（含 token 计数）
- 双阈值 token 预算检查：
  - **Warn (70%)**：后台线程异步预压缩，不阻塞
  - **Block (90%)**：优先复用后台已就绪摘要，否则同步压缩
- 压缩产出：summary anchors（历史摘要）+ raw recent turns（最近 N 轮原文）
- 输出：`compressed_history` + `raw_recent_turns` + `wm_token_usage`

#### Stage 2: SearchCoordinator（检索协调）

- 构建 `recent_context`（摘要 + 近期轮次）
- 构建 `ActionState`（推断当前动作意图、约束、失败信号、可用工具）
- 尝试对上一轮检索日志应用反馈（`apply_feedback_from_user_turn`）
- 调用 `CompactSemanticEngine.search()` 执行三阶段检索
- 按 mode 自适应检索技能库（HyDE）
- 输出：`retrieved_graph_memories` + `retrieved_skills` + `novelty_retrieved_context`

#### Stage 3: SynthesizerAgent（LLM-as-Judge 合成）

- 将多源检索结果打平为独立片段
- LLM 对每个片段进行 0-1 绝对贡献度评分
- 偏向召回（recall-oriented），部分证据也保留
- 融合保留片段为密集 `background_context`
- 构建 `skill_reuse_plan`（可复用技能列表）
- 输出：`background_context` + `skill_reuse_plan` + `provenance`

#### Stage 4: ReasoningAgent（最终推理）

- 接收 `compressed_history` + `background_context` + `skill_reuse_plan`
- 构建系统提示词（注入历史摘要、背景知识、技能文档）
- LLM 生成最终回答
- 将 assistant 回复写回 session store
- 完成 usage log 的 response excerpt 回填

#### Background: ConsolidatorAgent（后台固化）

在 ReasoningAgent 完成后，通过 `asyncio.create_task` 或后台线程触发，不阻塞响应返回。

1. **LLM 整体分析**：判断 `should_extract_entities`（是否有值得固化的事实）和 `new_skills`
2. **条件语义固化**（与技能抽取并行执行）：
   - 若 `should_extract_entities=True`，调用 `CompactSemanticEngine.ingest_conversation()`
   - 该方法内部执行：类型化提取 → 指代消解 → Action 元数据标注 → 去重写入 SQLite+LanceDB → 冲突感知 Record Fusion
3. **技能抽取**：
   - 双层去重：LLM 层（注入已有技能列表）+ 向量相似度兜底（阈值 0.85）
   - 相似技能已存在则 upsert，否则新建

### 水位线机制

- 每个 session 维护 `last_consolidated_turn_index`（水位线）
- 固化只处理水位线之后的新增 turns
- 固化成功后推进水位线，彻底消除跨轮重复固化

## 6. 推荐的集成方式

### 方式一：全托管 Chat（最简单）

直接使用 `/chat/complete` 或 `/chat`（SSE），LycheeMem 完成全部工作：

```python
import requests

resp = requests.post("http://localhost:8000/chat/complete", json={
    "session_id": "my-session",
    "message": "用户的问题"
})
print(resp.json()["response"])
```

### 方式二：分步 Pipeline（推荐的外部集成模式）

从 `examples/api_pipeline_demo.py` 提取的标准 4 步流程：

```python
# Step 1: 检索
search_res = requests.post("http://localhost:8000/memory/search", json={
    "query": "用户问题",
    "top_k": 5,
    "include_graph": True,
    "include_skills": True,
}).json()

# Step 2: 合成
synth_res = requests.post("http://localhost:8000/memory/synthesize", json={
    "user_query": "用户问题",
    "graph_results": search_res["graph_results"],
    "skill_results": search_res["skill_results"],
}).json()

# Step 3: 推理
reason_res = requests.post("http://localhost:8000/memory/reason", json={
    "session_id": "my-session",
    "user_query": "用户问题",
    "background_context": synth_res["background_context"],
    "skill_reuse_plan": synth_res["skill_reuse_plan"],
    "append_to_session": True,
}).json()

# Step 4: 固化
requests.post("http://localhost:8000/memory/consolidate", json={
    "session_id": "my-session",
    "retrieved_context": search_res.get("novelty_retrieved_context", ""),
    "background": True,  # 异步执行
})
```

### 方式三：Smart-Search 一站式（推荐快速集成）

```python
# 一次调用完成检索+合成
result = requests.post("http://localhost:8000/memory/smart-search", json={
    "query": "用户问题",
    "top_k": 5,
    "synthesize": True,
    "mode": "compact",
}).json()

background_context = result["background_context"]
novelty_ctx = result["novelty_retrieved_context"]

# 用 background_context 注入到你自己的 LLM 调用中
# 或者继续调用 /memory/reason
```

### 方式四：外部宿主 Turn Mirroring

当你的 Agent 有自己的对话管理，只需要 LycheeMem 做记忆存储和检索：

```python
# 1. 镜像用户消息
requests.post("http://localhost:8000/memory/append-turn", json={
    "session_id": "my-session",
    "role": "user",
    "content": "用户说的话",
})

# 2. 检索记忆（给你的 Agent 用）
result = requests.post("http://localhost:8000/memory/smart-search", json={
    "query": "用户说的话",
    "session_id": "my-session",
    "mode": "compact",
}).json()

# 3. 你的 Agent 生成回答后，镜像 assistant 消息
requests.post("http://localhost:8000/memory/append-turn", json={
    "session_id": "my-session",
    "role": "assistant",
    "content": "Agent 的回答",
})

# 4. 适当时机触发固化
requests.post("http://localhost:8000/memory/consolidate", json={
    "session_id": "my-session",
    "retrieved_context": result.get("novelty_retrieved_context", ""),
    "background": True,
})
```

### 方式五：MCP 集成

```json
{
  "mcpServers": {
    "lycheemem": {
      "url": "http://localhost:8000/mcp"
    }
  }
}
```

MCP 暴露 5 个工具：

- `lychee_memory_smart_search` — 默认记忆召回入口
- `lychee_memory_search` — 原始检索（开发者用）
- `lychee_memory_append_turn` — 镜像对话轮次
- `lychee_memory_synthesize` — 独立合成步骤
- `lychee_memory_consolidate` — 触发固化

### 方式六：OpenClaw 插件

```bash
openclaw plugins install "/path/to/LycheeMem/openclaw-plugin"
openclaw gateway restart
```

插件自动处理 turn mirroring，模型只需调用 `lychee_memory_smart_search` 进行记忆召回。

## 7. 配置选项

所有配置定义在 `src/core/config.py`，通过 `.env` 文件或环境变量设置。

### LLM 配置

| 环境变量 | 默认值 | 描述 |
|----------|--------|------|
| `LLM_MODEL` | `openai/gpt-4o-mini` | LiteLLM 格式模型字符串 |
| `LLM_API_KEY` | `""` | API 密钥 |
| `LLM_API_BASE` | `""` | 自定义 API 端点 |

### Embedding 配置

| 环境变量 | 默认值 | 描述 |
|----------|--------|------|
| `EMBEDDING_MODEL` | `openai/text-embedding-3-small` | Embedding 模型 |
| `EMBEDDING_DIM` | `1536` | 向量维度 |
| `EMBEDDING_API_KEY` | `""` | 可选 API 密钥 |
| `EMBEDDING_API_BASE` | `""` | 可选 API 端点 |

### 工作记忆预算

| 环境变量 | 默认值 | 描述 |
|----------|--------|------|
| `WM_MAX_TOKENS` | `128000` | 最大 token 预算 |
| `WM_WARN_THRESHOLD` | `0.7` | 预警阈值（70%，触发异步预压缩） |
| `WM_BLOCK_THRESHOLD` | `0.9` | 阻塞阈值（90%，同步压缩） |
| `MIN_RECENT_TURNS` | `4` | 压缩时保留的最近轮次数 |

### 存储路径

| 环境变量 | 默认值 | 描述 |
|----------|--------|------|
| `SESSION_BACKEND` | `sqlite` | 会话存储后端 |
| `SQLITE_DB_PATH` | `data/sessions.db` | 会话数据库路径 |
| `COMPACT_MEMORY_DB_PATH` | `data/compact_memory.db` | 语义记忆 SQLite 路径 |
| `COMPACT_VECTOR_DB_PATH` | `data/compact_vector` | 语义记忆 LanceDB 路径 |
| `SKILL_DB_PATH` | `data/skill_store.db` | 技能库 SQLite 路径 |
| `SKILL_VECTOR_DB_PATH` | `data/skill_vector` | 技能库 LanceDB 路径 |

### Compact Semantic Memory 参数

| 环境变量 | 默认值 | 描述 |
|----------|--------|------|
| `COMPACT_DEDUP_THRESHOLD` | `0.85` | 去重相似度阈值 |
| `COMPACT_SYNTHESIS_MIN_RECORDS` | `2` | 触发 Record Fusion 的最小记录数 |
| `COMPACT_SYNTHESIS_SIMILARITY` | `0.75` | Fusion 相似度阈值 |

### 技能库

| 环境变量 | 默认值 | 描述 |
|----------|--------|------|
| `SKILL_TOP_K` | `3` | 技能检索默认返回数 |

### API 服务器

| 环境变量 | 默认值 | 描述 |
|----------|--------|------|
| `API_HOST` | `0.0.0.0` | 监听地址 |
| `API_PORT` | `8000` | 监听端口 |

### 超时与批量处理

- OpenClaw 客户端：HTTP 超时由 `PluginConfig.timeout` 控制
- 固化 `background=True` 时 HTTP 超时 30 秒（只等触发确认）
- 固化 `background=False` 时 HTTP 超时 600 秒（等待完成）
- Pipeline 内部固化通过 `ThreadPoolExecutor` 或 `asyncio.create_task` 在后台执行，不阻塞响应
- 工作记忆压缩使用 `ThreadPoolExecutor(max_workers=2)` 后台执行
- 固化中的语义固化和技能抽取使用 `ThreadPoolExecutor(max_workers=2)` 并行执行
- 反思循环最多 `max_reflection_rounds=2` 轮
- Composite 过滤每批 20 条

### 核心亮点

- **三层记忆架构**：工作记忆 / 语义记忆 / 程序性记忆
- **7 种类型化 MemoryRecord**：fact、preference、event、constraint、procedure、failure_pattern、tool_affordance
- **行动感知检索规划**：ActionState + SearchPlan
- **三阶段 LLM 驱动检索管线**：LLM 过滤 → 树下钻 → 反思循环
- **冲突感知 Record Fusion**：形成层级记忆树
- **水位线机制**：防止重复固化

