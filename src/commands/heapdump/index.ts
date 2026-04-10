/**
 * heapdump - 堆内存转储命令入口
 * 将 JavaScript 堆导出到桌面用于调试（隐藏命令）
 */
import type { Command } from '../../commands.js'

const heapDump = {
  type: 'local',
  name: 'heapdump',
  description: 'Dump the JS heap to ~/Desktop',
  isHidden: true,
  supportsNonInteractive: true,
  load: () => import('./heapdump.js'),
} satisfies Command

export default heapDump
