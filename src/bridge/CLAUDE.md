# Bridge 模块

## 概述

桥接层，负责 Claude Code 的进程间通信、消息传递和远程会话管理。

## 核心文件

| 文件 | 描述 |
|------|------|
| `bridgeMain.ts` | 桥接主入口 |
| `replBridge.ts` | REPL 桥接实现 |
| `bridgeApi.ts` | 桥接 API |
| `bridgeMessaging.ts` | 消息传递 |
| `initReplBridge.ts` | 桥接初始化 |

## 通信相关

| 文件 | 描述 |
|------|------|
| `replBridgeTransport.ts` | 传输层 |
| `SSETransport.ts` (cli/) | SSE 传输 |
| `HybridTransport.ts` (cli/) | 混合传输 |

## 认证和安全

| 文件 | 描述 |
|------|------|
| `jwtUtils.ts` | JWT 工具 |
| `workSecret.ts` | 工作密钥 |
| `trustedDevice.ts` | 信任设备 |
| `webhookSanitizer.ts` | Webhook 清理 |

## 会话管理

| 文件 | 描述 |
|------|------|
| `createSession.ts` | 创建会话 |
| `sessionRunner.ts` | 运行会话 |
| `peerSessions.ts` | 对等会话 |
| `sessionIdCompat.ts` | 会话 ID 兼容性 |

## 配置和调试

| 文件 | 描述 |
|------|------|
| `bridgeConfig.ts` | 桥接配置 |
| `bridgeDebug.ts` | 调试功能 |
| `pollConfig.ts` | 轮询配置 |
| `flushGate.ts` | 刷新控制 |