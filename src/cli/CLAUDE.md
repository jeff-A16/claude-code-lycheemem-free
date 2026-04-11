# CLI 模块

## 概述

CLI 相关功能，包括传输层、处理器和 IO。

## 核心文件

| 文件 | 描述 |
|------|------|
| `remoteIO.ts` | 远程 IO |
| `structuredIO.ts` | 结构化 IO |
| `print.ts` | 打印输出 |
| `exit.ts` | 退出处理 |

## 传输层

| 文件 | 描述 |
|------|------|
| `transports/SSETransport.ts` | SSE 传输 |
| `transports/HybridTransport.ts` | 混合传输 |

## 命令处理

| 目录 | 描述 |
|------|------|
| `handlers/` | 命令处理器 |
| `handlers/auth.ts` | 认证处理 |
| `handlers/agents.ts` | Agent 处理 |
| `handlers/mcp.tsx` | MCP 处理 |