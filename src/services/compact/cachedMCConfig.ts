/**
 * CachedMCConfig - 缓存的微配置服务
 * 提供微压缩配置的缓存版本，支持快速访问
 */

export function getCachedMCConfig(): {
  enabled: boolean
  systemPromptSuggestSummaries: boolean
  supportedModels: string[]
} {
  return {
    enabled: false,
    systemPromptSuggestSummaries: false,
    supportedModels: [],
  }
}
