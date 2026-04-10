/**
 * add-dir - 添加工作目录命令
 * 允许用户添加额外的目录到 CLAUDE.md 配置中，供 Claude Code 使用
 */
import type { Command } from '../../commands.js'

const addDir = {
  type: 'local-jsx',
  name: 'add-dir',
  description: 'Add a new working directory',
  argumentHint: '<path>',
  load: () => import('./add-dir.js'),
} satisfies Command

export default addDir
