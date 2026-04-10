/**
 * memory - 记忆文件编辑命令
 * 编辑 Claude 的记忆文件
 */
import type { Command } from '../../commands.js'

const memory: Command = {
  type: 'local-jsx',
  name: 'memory',
  description: 'Edit Claude memory files',
  load: () => import('./memory.js'),
}

export default memory
