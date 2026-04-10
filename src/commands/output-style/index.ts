/**
 * output-style - 输出样式命令（已弃用）
 * 已弃用，请使用 /config 命令更改输出样式
 */
import type { Command } from '../../commands.js'

const outputStyle = {
  type: 'local-jsx',
  name: 'output-style',
  description: 'Deprecated: use /config to change output style',
  isHidden: true,
  load: () => import('./output-style.js'),
} satisfies Command

export default outputStyle
