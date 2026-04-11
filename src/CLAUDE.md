# Source Code Modules

## 模块清单

本目录包含 Claude Code 的所有源代码模块。

### 核心功能模块

| 目录 | 描述 | 关键文件 |
|------|------|----------|
| `bridge/` | 桥接层，消息传递和进程通信 | bridgeMain.ts, replBridge.ts |
| `commands/` | CLI 命令实现 (100+ 命令) | commands.ts, 各子目录 |
| `assistant/` | 助手功能 | index.ts, sessionHistory.ts |
| `cli/` | CLI 入口和传输层 | remoteIO.ts, transports/ |
| `context/` | 上下文管理 | context.ts |

### UI 模块

| 目录 | 描述 |
|------|------|
| `components/` | React UI 组件 (100+ 组件) |
| `ink/` | Ink 文本 UI 组件 |
| `screens/` | 屏幕组件 |
| `outputStyles/` | 输出样式定义 |

### 业务逻辑模块

| 目录 | 描述 |
|------|------|
| `services/` | 业务服务层 |
| `tools/` | 工具函数集合 |
| `hooks/` | React hooks (50+) |
| `state/` | 状态管理 |
| `tasks/` | 任务管理 |

### 数据和配置

| 目录 | 描述 |
|------|------|
| `types/` | TypeScript 类型定义 |
| `constants/` | 常量定义 |
| `schemas/` | 数据模式定义 |
| `migrations/` | 数据迁移 |

### 辅助功能

| 目录 | 描述 |
|------|------|
| `utils/` | 通用工具函数 |
| `plugins/` | 插件系统 |
| `skills/` | 技能系统 |
| `keybindings/` | 键盘绑定 |
| `server/` | 内置服务器 |

### 其他模块

| 目录 | 描述 |
|------|------|
| `bootstrap/` | 启动初始化 |
| `buddy/` | 伙伴/Companion 功能 |
| `coordinator/` | 协调器 |
| `jobs/` | 后台任务 |
| `query/` | 查询引擎 |
| `remote/` | 远程功能 |
| `vim/` | Vim 集成 |
| `voice/` | 语音功能 |

## 主要入口文件

- `main.tsx` - 主入口点
- `query.ts` - 查询处理
- `tools.ts` - 工具定义
- `setup.ts` - 设置和初始化