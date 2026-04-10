/**
 * stats - 使用统计命令
 * 显示 Claude Code 的使用统计和活动信息
 */
import type { Command } from '../../commands.js'

const stats = {
  type: 'local-jsx',
  name: 'stats',
  description: 'Show your Claude Code usage statistics and activity',
  load: () => import('./stats.js'),
} satisfies Command

export default stats
