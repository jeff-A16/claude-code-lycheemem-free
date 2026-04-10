/**
 * clear - 会话清除命令
 * 清除当前对话内容，可以选择保留摘要
 */
import type { LocalCommandCall } from '../../types/command.js'
import { clearConversation } from './conversation.js'

export const call: LocalCommandCall = async (_, context) => {
  await clearConversation(context)
  return { type: 'text', value: '' }
}
