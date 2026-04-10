/**
 * LycheeMem API Client
 *
 * Adapter layer for integrating LycheeMem (a lightweight long-term memory
 * framework for LLM agents) with the Claude Code memory system.
 *
 * LycheeMem runs as a local service on port 8000 and provides:
 * - Working Memory: session-scoped context management with token budgets
 * - Semantic Memory: typed records with vector + FTS retrieval
 * - Procedural Memory: reusable skill/procedure storage
 *
 * This client replaces the file-based memory system with LycheeMem's REST API.
 */

import { getSessionId } from '../../bootstrap/state.js'
import { logForDebugging } from '../../utils/debug.js'
import { logEvent } from '../analytics/index.js'

const LYCHEEMEM_BASE_URL =
  process.env.LYCHEEMEM_URL ?? 'http://localhost:8000'
const REQUEST_TIMEOUT_MS = 10_000
const SEARCH_TIMEOUT_MS = 15_000

// ============================================================================
// Types
// ============================================================================

export type LycheeMemoryRecord = {
  id?: string
  content: string
  record_type:
    | 'fact'
    | 'preference'
    | 'event'
    | 'constraint'
    | 'procedure'
    | 'failure_pattern'
    | 'tool_affordance'
  tags?: string[]
  score?: number
  created_at?: string
  updated_at?: string
}

export type LycheeGraphMemoryHit = {
  node_id?: string
  name?: string
  label?: string
  score?: number
  neighbor_count?: number
}

export type LycheeSearchResult = {
  query: string
  graph_results: LycheeGraphMemoryHit[]
  semantic_results: Array<Record<string, unknown>>
  skill_results: Array<Record<string, unknown>>
  novelty_retrieved_context?: string
  total: number
  // smart-search only fields
  synthesized?: boolean
  background_context?: string
  skill_reuse_plan?: Array<Record<string, unknown>>
  provenance?: Array<Record<string, unknown>>
  kept_count?: number
  dropped_count?: number
  // compat: mode field
  mode?: string
}

export type LycheeConsolidateResult = {
  status: string
  entities_added?: number
  skills_added?: number
  facts_added?: number
  has_novelty?: boolean | null
  skipped_reason?: string | null
}

export type LycheePipelineStatus = {
  session_count: number
  graph_node_count: number
  graph_edge_count: number
  skill_count: number
}

// ============================================================================
// Helpers
// ============================================================================

async function lycheeRequest<T>(
  path: string,
  options: {
    method?: string
    body?: unknown
    timeoutMs?: number
    signal?: AbortSignal
  } = {},
): Promise<T | null> {
  const { method = 'GET', body, timeoutMs = REQUEST_TIMEOUT_MS, signal } = options
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  // Chain to external signal if provided
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeout)
      return null
    }
    signal.addEventListener('abort', () => controller.abort(), { once: true })
  }

  try {
    const resp = await fetch(`${LYCHEEMEM_BASE_URL}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
    clearTimeout(timeout)

    if (!resp.ok) {
      logForDebugging(
        `[lycheeMem] ${method} ${path} failed: ${resp.status} ${resp.statusText}`,
        { level: 'warn' },
      )
      return null
    }
    return (await resp.json()) as T
  } catch (e) {
    clearTimeout(timeout)
    if (controller.signal.aborted && !signal?.aborted) {
      logForDebugging(`[lycheeMem] ${method} ${path} timed out after ${timeoutMs}ms`, {
        level: 'warn',
      })
    } else {
      logForDebugging(
        `[lycheeMem] ${method} ${path} error: ${e instanceof Error ? e.message : String(e)}`,
        { level: 'warn' },
      )
    }
    return null
  }
}

/**
 * Check if LycheeMem service is reachable.
 */
let _serviceAvailable: boolean | null = null
let _lastHealthCheck = 0
const HEALTH_CHECK_INTERVAL_MS = 60_000
const NEGATIVE_CACHE_MS = 10_000 // Shorter cache for negative results

export async function isLycheeMemAvailable(): Promise<boolean> {
  const now = Date.now()
  if (_serviceAvailable !== null && now - _lastHealthCheck < HEALTH_CHECK_INTERVAL_MS) {
    // Negative results use a shorter cache to recover quickly from transient
    // failures (e.g., LycheeMem busy during sync consolidation).
    if (_serviceAvailable || now - _lastHealthCheck < NEGATIVE_CACHE_MS) {
      return _serviceAvailable
    }
  }
  _lastHealthCheck = now
  const result = await lycheeRequest<LycheePipelineStatus>('/pipeline/status', {
    timeoutMs: 3000,
  })
  _serviceAvailable = result !== null
  if (!_serviceAvailable) {
    logForDebugging('[lycheeMem] service not available at ' + LYCHEEMEM_BASE_URL, {
      level: 'warn',
    })
  }
  return _serviceAvailable
}

/**
 * Reset cached availability (for testing or after config change).
 */
export function resetLycheeMemAvailability(): void {
  _serviceAvailable = null
  _lastHealthCheck = 0
}

/**
 * Synchronous check for LycheeMem availability.
 * Returns the cached result from the last async check. Returns false if
 * no check has been performed yet. Use this in synchronous code paths
 * where awaiting isLycheeMemAvailable() is not possible (e.g., prefetch
 * gate checks). The cache is populated by loadMemoryPrompt() at startup.
 */
export function isLycheeMemAvailableSync(): boolean {
  return _serviceAvailable === true
}

// ============================================================================
// Retrieved Context Cache
// ============================================================================

/**
 * Cache of the most recent novelty_retrieved_context from smart-search.
 * Used by consolidate() to supply LycheeMem's novelty detection with the
 * context that was already surfaced — so it only extracts genuinely new
 * information from the conversation.
 *
 * Updated automatically on every successful smartSearch() call.
 */
let _lastRetrievedContext = ''

export function getLastRetrievedContext(): string {
  return _lastRetrievedContext
}

export function setLastRetrievedContext(ctx: string): void {
  _lastRetrievedContext = ctx
}

// ============================================================================
// Public API — Memory Search
// ============================================================================

/**
 * Whether to enable LLM synthesis in smart-search. Requires LycheeMem to
 * have a valid LLM configuration (LLM_API_KEY + LLM_MODEL). When disabled,
 * only raw retrieval results are returned (still useful). Set
 * LYCHEEMEM_SYNTHESIZE=1 to enable once LycheeMem's LLM is configured.
 */
const SYNTHESIZE_ENABLED =
  process.env.LYCHEEMEM_SYNTHESIZE === '1' ||
  process.env.LYCHEEMEM_SYNTHESIZE === 'true'

/**
 * Smart search: unified retrieval across semantic memory + skills.
 * Returns synthesized context string ready for injection into the prompt.
 */
export async function smartSearch(
  query: string,
  options?: {
    topK?: number
    mode?: 'compact' | 'full'
    synthesize?: boolean
    timeoutMs?: number
    signal?: AbortSignal
  },
): Promise<LycheeSearchResult | null> {
  const sessionId = getSessionId()
  const startTime = Date.now()
  const shouldSynthesize = options?.synthesize ?? SYNTHESIZE_ENABLED

  const result = await lycheeRequest<LycheeSearchResult>(
    '/memory/smart-search',
    {
      method: 'POST',
      body: {
        query,
        session_id: sessionId,
        top_k: options?.topK ?? 5,
        mode: options?.mode ?? 'compact',
        synthesize: shouldSynthesize,
      },
      timeoutMs: options?.timeoutMs ?? SEARCH_TIMEOUT_MS,
      signal: options?.signal,
    },
  )

  // If synthesis was requested but the server returned an error (null result),
  // retry without synthesis as a fallback.
  if (shouldSynthesize && result === null) {
    logForDebugging(
      '[lycheeMem] smart-search with synthesize=true failed, retrying without synthesis',
      { level: 'warn' },
    )
    const fallbackResult = await lycheeRequest<LycheeSearchResult>(
      '/memory/smart-search',
      {
        method: 'POST',
        body: {
          query,
          session_id: sessionId,
          top_k: options?.topK ?? 5,
          mode: options?.mode ?? 'compact',
          synthesize: false,
        },
        timeoutMs: options?.timeoutMs ?? SEARCH_TIMEOUT_MS,
        signal: options?.signal,
      },
    )

    logEvent('tengu_lycheemem_search', {
      duration_ms: Date.now() - startTime,
      result_count: fallbackResult?.total ?? 0,
      graph_count: fallbackResult?.graph_results?.length ?? 0,
      semantic_count: fallbackResult?.semantic_results?.length ?? 0,
      synthesize_fallback: true,
    })

    if (fallbackResult?.novelty_retrieved_context) {
      _lastRetrievedContext = fallbackResult.novelty_retrieved_context
    }

    return fallbackResult
  }

  logEvent('tengu_lycheemem_search', {
    duration_ms: Date.now() - startTime,
    result_count: result?.total ?? 0,
    graph_count: result?.graph_results?.length ?? 0,
    semantic_count: result?.semantic_results?.length ?? 0,
  })

  // Cache novelty context for later consolidation calls
  if (result?.novelty_retrieved_context) {
    _lastRetrievedContext = result.novelty_retrieved_context
  }

  return result
}

/**
 * Basic search without synthesis (lower latency).
 */
export async function search(
  query: string,
  options?: {
    topK?: number
    signal?: AbortSignal
  },
): Promise<LycheeSearchResult | null> {
  const sessionId = getSessionId()
  return lycheeRequest<LycheeSearchResult>('/memory/search', {
    method: 'POST',
    body: {
      query,
      session_id: sessionId,
      top_k: options?.topK ?? 5,
    },
    timeoutMs: SEARCH_TIMEOUT_MS,
    signal: options?.signal,
  })
}

// ============================================================================
// Public API — Memory Write (Append Turn)
// ============================================================================

/**
 * Mirror a conversation turn to LycheeMem's working memory.
 * LycheeMem will process it through its pipeline (encoding → fusion →
 * hierarchical integration).
 */
export async function appendTurn(
  role: 'user' | 'assistant',
  content: string,
): Promise<boolean> {
  const sessionId = getSessionId()
  const result = await lycheeRequest<{ status: string }>(
    '/memory/append-turn',
    {
      method: 'POST',
      body: {
        session_id: sessionId,
        role,
        content,
      },
    },
  )
  return result !== null
}

/**
 * Append multiple turns in batch.
 */
export async function appendTurns(
  turns: Array<{ role: 'user' | 'assistant'; content: string }>,
): Promise<boolean> {
  const results = await Promise.all(
    turns.map(t => appendTurn(t.role, t.content)),
  )
  return results.every(Boolean)
}

// ============================================================================
// Public API — Consolidation
// ============================================================================

/**
 * Trigger memory consolidation (background mode by default).
 * This is analogous to the autoDream system — it merges, deduplicates,
 * and organizes memories.
 */
export async function consolidate(
  mode: 'background' | 'sync' = 'background',
  retrievedContext?: string,
): Promise<LycheeConsolidateResult | null> {
  const sessionId = getSessionId()
  const startTime = Date.now()

  const result = await lycheeRequest<LycheeConsolidateResult>(
    '/memory/consolidate',
    {
      method: 'POST',
      body: {
        session_id: sessionId,
        background: mode === 'background',
        retrieved_context: retrievedContext ?? '',
      },
      timeoutMs: mode === 'sync' ? 30_000 : REQUEST_TIMEOUT_MS,
    },
  )

  logEvent('tengu_lycheemem_consolidate', {
    duration_ms: Date.now() - startTime,
    mode,
    status: result?.status ?? 'failed',
    entities_added: result?.entities_added ?? 0,
    skills_added: result?.skills_added ?? 0,
    facts_added: result?.facts_added ?? 0,
  })

  return result
}

// ============================================================================
// Public API — Pipeline Status
// ============================================================================

/**
 * Get pipeline status (session count, memory count, skill count).
 */
export async function getPipelineStatus(): Promise<LycheePipelineStatus | null> {
  return lycheeRequest<LycheePipelineStatus>('/pipeline/status')
}

// ============================================================================
// Public API — Memory Graph
// ============================================================================

/**
 * Get the semantic memory tree hierarchy.
 */
export async function getMemoryGraph(): Promise<unknown | null> {
  return lycheeRequest<unknown>('/memory/graph')
}

