/**
 * config - 配置管理命令
 * 打开配置面板，管理 Claude Code 的各项设置
 */
import type { Command } from '../../commands.js'

const config = {
  aliases: ['settings'],
  type: 'local-jsx',
  name: 'config',
  description: 'Open config panel',
  load: () => import('./config.js'),
} satisfies Command

export default config
