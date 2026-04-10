/**
 * SnipProjection - 剪裁视图投射服务
 * 管理剪裁后消息的视图投射和边界消息处理
 */

export function projectSnippedView<T>(messages: T[]): T[] {
  return messages
}

export function isSnipBoundaryMessage(message: unknown): boolean {
  return (
    typeof message === 'object' &&
    message !== null &&
    'type' in message &&
    'subtype' in message &&
    (message as { type?: string; subtype?: string }).type === 'system' &&
    (message as { subtype?: string }).subtype === 'snip_boundary'
  )
}
