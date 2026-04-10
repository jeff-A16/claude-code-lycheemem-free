/**
 * force-snip - 强制截断历史命令（不可用）
 * 强制执行历史截断操作，当前版本不可用
 */
import { createUnavailableCommand } from './recovery.js'

export default createUnavailableCommand(
  'force-snip',
  'Force a history snip operation',
)
