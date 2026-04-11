import { feature } from 'bun:bundle'
import { logForDebugging } from '../utils/debug.js'
import { errorMessage } from '../utils/errors.js'
import { getDefaultSonnetModel } from '../utils/model/model.js'
import { sideQuery } from '../utils/sideQuery.js'
import { jsonParse } from '../utils/slowOperations.js'
import {
  formatMemoryManifest,
  type MemoryHeader,
  scanMemoryFiles,
} from './memoryScan.js'
import {
  smartSearch as lycheeSmartSearch,
  isLycheeMemAvailable,
} from '../services/lycheeMem/client.js'

export type RelevantMemory = {
  path: string
  mtimeMs: number
  /** LycheeMem synthesized context, if available */
  synthesizedContext?: string
  /** LycheeMem memory content (when path is virtual) */
  lycheeContent?: string
}

const SELECT_MEMORIES_SYSTEM_PROMPT = `You are selecting memories that will be useful to Claude Code as it processes a user's query. You will be given the user's query and a list of available memory files with their filenames and descriptions.

Return a list of filenames for the memories that will clearly be useful to Claude Code as it processes the user's query (up to 5). Only include memories that you are certain will be helpful based on their name and description.
- If you are unsure if a memory will be useful in processing the user's query, then do not include it in your list. Be selective and discerning.
- If there are no memories in the list that would clearly be useful, feel free to return an empty list.
- If a list of recently-used tools is provided, do not select memories that are usage reference or API documentation for those tools (Claude Code is already exercising them). DO still select memories containing warnings, gotchas, or known issues about those tools — active use is exactly when those matter.
`

/**
 * Find memory files relevant to a query using LycheeMem's smart-search API.
 * Falls back to the original Sonnet-based selection if LycheeMem is unavailable.
 *
 * Returns absolute file paths + mtime of the most relevant memories
 * (up to 5). When using LycheeMem, returns virtual paths with content
 * from the semantic memory store.
 */
export async function findRelevantMemories(
  query: string,
  memoryDir: string,
  signal: AbortSignal,
  recentTools: readonly string[] = [],
  alreadySurfaced: ReadonlySet<string> = new Set(),
): Promise<RelevantMemory[]> {
  // Try LycheeMem first — skip for overly long queries (likely system prompts
  // from forked agents, not real user input). LycheeMem's Pydantic schema
  // enforces max_length=1000 on the query field; sending more triggers 422.
  const LYCHEEMEM_QUERY_MAX_CHARS = 500
  if (query.length <= LYCHEEMEM_QUERY_MAX_CHARS && await isLycheeMemAvailable()) {
    try {
      const result = await lycheeSmartSearch(query, {
        topK: 5,
        mode: 'compact',
        signal,
      })

      if (result && result.total > 0) {
        const memories: RelevantMemory[] = []

        // LycheeMem smart-search returns different structures depending on
        // the synthesize flag:
        //
        // synthesize=false:
        //   graph_results / semantic_results contain context blocks with
        //   { anchor, subgraph, constructed_context, provenance }
        //
        // synthesize=true (compact mode):
        //   graph_results=[], semantic_results=[] (empty)
        //   background_context: LLM-synthesized summary at response top level
        //   provenance: flat list at response top level

        const hasInlineResults =
          result.graph_results.length > 0 || result.semantic_results.length > 0

        if (hasInlineResults) {
          // Path A: synthesize=false — extract from graph_results + semantic_results
          const processContextBlock = (
            block: Record<string, unknown>,
            source: 'graph' | 'semantic',
          ) => {
            const ctx = block.constructed_context as string | undefined
            if (ctx) {
              const anchor = block.anchor as Record<string, unknown> | undefined
              const id = String(anchor?.node_id ?? `${source}_block`)
              const key = `lycheemem:${source}:${id}`
              if (!alreadySurfaced.has(key)) {
                memories.push({
                  path: key,
                  mtimeMs: Date.now(),
                  lycheeContent: ctx,
                })
              }
              return
            }

            // Fallback: extract individual records from provenance
            const provenance = block.provenance as Array<Record<string, unknown>> | undefined
            if (provenance) {
              for (const p of provenance) {
                const text = String(p.semantic_text ?? p.content ?? '')
                if (!text) continue
                const rid = String(p.record_id ?? text.slice(0, 50).replace(/[/\s]/g, '_'))
                const key = `lycheemem:${source}:${rid}`
                if (alreadySurfaced.has(key)) continue
                memories.push({
                  path: key,
                  mtimeMs: Date.now(),
                  lycheeContent: text,
                })
              }
            }
          }

          for (const g of result.graph_results as unknown as Array<Record<string, unknown>>) {
            processContextBlock(g, 'graph')
          }
          for (const s of result.semantic_results as unknown as Array<Record<string, unknown>>) {
            processContextBlock(s, 'semantic')
          }
        } else {
          // Path B: synthesize=true — use top-level background_context + provenance
          if (result.background_context) {
            const key = 'lycheemem:synthesized:background'
            if (!alreadySurfaced.has(key)) {
              memories.push({
                path: key,
                mtimeMs: Date.now(),
                lycheeContent: result.background_context,
                synthesizedContext: result.background_context,
              })
            }
          }

          // Also extract individual provenance records for granularity
          if (result.provenance && result.provenance.length > 0) {
            for (const p of result.provenance) {
              const text = String(p.semantic_text ?? p.summary ?? '')
              if (!text) continue
              const rid = String(p.record_id ?? text.slice(0, 50).replace(/[/\s]/g, '_'))
              const key = `lycheemem:provenance:${rid}`
              if (alreadySurfaced.has(key)) continue
              memories.push({
                path: key,
                mtimeMs: Date.now(),
                lycheeContent: text,
              })
            }
          }
        }

        if (memories.length > 0) {
          logForDebugging(
            `[memdir] LycheeMem returned ${memories.length} memories (${result.graph_results.length} graph, ${result.semantic_results.length} semantic)`,
          )
          // Attach background_context if synthesized
          if (result.background_context) {
            for (const m of memories) {
              m.synthesizedContext = result.background_context
            }
          }
          return memories.slice(0, 5)
        }
      }
    } catch (e) {
      if (signal.aborted) return []
      logForDebugging(
        `[memdir] LycheeMem search failed, falling back: ${errorMessage(e)}`,
        { level: 'warn' },
      )
    }
  }

  // Fallback: original Sonnet-based selection from local files
  const memories = (await scanMemoryFiles(memoryDir, signal)).filter(
    m => !alreadySurfaced.has(m.filePath),
  )
  if (memories.length === 0) {
    return []
  }

  const selectedFilenames = await selectRelevantMemories(
    query,
    memories,
    signal,
    recentTools,
  )
  const byFilename = new Map(memories.map(m => [m.filename, m]))
  const selected = selectedFilenames
    .map(filename => byFilename.get(filename))
    .filter((m): m is MemoryHeader => m !== undefined)

  if (feature('MEMORY_SHAPE_TELEMETRY')) {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { logMemoryRecallShape } =
      require('./memoryShapeTelemetry.js') as typeof import('./memoryShapeTelemetry.js')
    /* eslint-enable @typescript-eslint/no-require-imports */
    logMemoryRecallShape(memories, selected)
  }

  return selected.map(m => ({ path: m.filePath, mtimeMs: m.mtimeMs }))
}

async function selectRelevantMemories(
  query: string,
  memories: MemoryHeader[],
  signal: AbortSignal,
  recentTools: readonly string[],
): Promise<string[]> {
  const validFilenames = new Set(memories.map(m => m.filename))

  const manifest = formatMemoryManifest(memories)

  // When Claude Code is actively using a tool (e.g. mcp__X__spawn),
  // surfacing that tool's reference docs is noise — the conversation
  // already contains working usage.  The selector otherwise matches
  // on keyword overlap ("spawn" in query + "spawn" in a memory
  // description → false positive).
  const toolsSection =
    recentTools.length > 0
      ? `\n\nRecently used tools: ${recentTools.join(', ')}`
      : ''

  try {
    const result = await sideQuery({
      model: getDefaultSonnetModel(),
      system: SELECT_MEMORIES_SYSTEM_PROMPT,
      skipSystemPromptPrefix: true,
      messages: [
        {
          role: 'user',
          content: `Query: ${query}\n\nAvailable memories:\n${manifest}${toolsSection}`,
        },
      ],
      max_tokens: 256,
      output_format: {
        type: 'json_schema',
        schema: {
          type: 'object',
          properties: {
            selected_memories: { type: 'array', items: { type: 'string' } },
          },
          required: ['selected_memories'],
          additionalProperties: false,
        },
      },
      signal,
      querySource: 'memdir_relevance',
    })

    const textBlock = result.content.find(block => block.type === 'text')
    if (!textBlock || textBlock.type !== 'text') {
      return []
    }

    const parsed: { selected_memories: string[] } = jsonParse(textBlock.text)
    return parsed.selected_memories.filter(f => validFilenames.has(f))
  } catch (e) {
    if (signal.aborted) {
      return []
    }
    logForDebugging(
      `[memdir] selectRelevantMemories failed: ${errorMessage(e)}`,
      { level: 'warn' },
    )
    return []
  }
}
