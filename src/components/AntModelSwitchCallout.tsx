/**
 * AntModelSwitchCallout - AI模型切换提示组件
 * 当用户切换AI模型时显示提示信息
 */

import * as React from 'react'
import { Box, Text } from '../ink.js'

type Props = {
  onDone?: (selection: string, modelAlias?: string) => void
}

export function AntModelSwitchCallout(_props: Props): React.JSX.Element {
  return (
    <Box>
      <Text dimColor>Model switch recommendations are unavailable in this recovery build.</Text>
    </Box>
  )
}

export function shouldShowModelSwitchCallout(): boolean {
  return false
}
