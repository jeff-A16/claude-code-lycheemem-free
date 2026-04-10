/**
 * agents - 代理配置管理命令
 * 管理 agent 配置，包括创建、编辑和删除代理设置
 */
import type { Command } from '../../commands.js'

const agents = {
  type: 'local-jsx',
  name: 'agents',
  description: 'Manage agent configurations',
  load: () => import('./agents.js'),
} satisfies Command

export default agents
