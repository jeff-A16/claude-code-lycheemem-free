# Claude Code Evil + LycheeMem

> **Claude Code v2.1.88** with prompt-level restrictions removed and **[LycheeMem](https://github.com/LycheeMem/LycheeMem)** integrated as the persistent memory backend.

[English](#english) | [中文](#中文)

---

<a id="english"></a>

## English

### What is this?

This is a modified version of Claude Code (v2.1.88) with two major changes:

1. **Prompt-level security restrictions removed** - The `CYBER_RISK_INSTRUCTION` constant has been emptied, removing the prompt-level gatekeeping for security-related tasks.
2. **LycheeMem memory system integrated** - Replaced the original file-based memory system with [LycheeMem](https://github.com/LycheeMem/LycheeMem), a graph + vector hybrid memory engine that gives Claude Code true cross-session persistent memory.

### The Problem: Why LycheeMem?

Claude Code's original memory system has several pain points:

| Problem | Description |
|---------|-------------|
| **File-based, no semantic search** | Memories are stored as Markdown files. Retrieval relies on glob patterns and simple text matching, no semantic understanding. |
| **No cross-session persistence** | Each session starts fresh. The AI cannot recall what you told it yesterday unless you manually manage memory files. |
| **No novelty detection** | The system has no way to know if information is already stored. It may duplicate memories or miss updates. |
| **No knowledge graph** | Flat file storage cannot represent relationships between entities. |
| **Forked agent overhead** | The original extraction system spawns a forked LLM agent to analyze conversations, expensive and slow. |

### The Solution: LycheeMem Integration

[LycheeMem](https://github.com/LycheeMem/LycheeMem) is a graph + vector hybrid memory engine designed for LLM applications:

- **Semantic vector search** - Find relevant memories by meaning, not just keywords
- **Knowledge graph** - Automatically builds entity-relationship graphs from conversations
- **Novelty detection** - Only stores genuinely new information
- **LLM-powered consolidation** - Extracts facts, preferences, and knowledge from raw conversations
- **Cross-session persistence** - Memories survive across sessions, projects, and restarts

### How the Integration Works

Turn Mirroring pattern (recommended by LycheeMem):

```
User message -> Claude responds -> Mirror turns to LycheeMem -> Consolidate
                                                                     |
New session starts -> Load memory prompt <- Smart Search <- Stored memories
```

#### Modified Files

| File | Change |
|------|--------|
| `src/services/lycheeMem/client.ts` | **New.** HTTP client for LycheeMem API. |
| `src/services/extractMemories/extractMemories.ts` | Replaced forked-agent with LycheeMem turn mirroring + consolidate. |
| `src/memdir/memdir.ts` | Modified `loadMemoryPrompt()` to fetch from LycheeMem smart-search at session start. |
| `src/memdir/findRelevantMemories.ts` | Uses LycheeMem smart-search for context-aware retrieval. |

#### Key Design Decisions

1. **Turn Mirroring over MCP tools** - Automatically mirror all conversation turns instead of registering MCP tools. Transparent to user, no extra token cost.
2. **Proactive consolidation** - Memory signal words ("remember", "preference", "always") trigger sync-mode consolidation for immediate persistence.
3. **Retrieved context for novelty detection** - `novelty_retrieved_context` is cached and passed to `consolidate()` to avoid duplicates.
4. **Dual response format** - Handles both `synthesize=false` (raw results) and `synthesize=true` (LLM-synthesized summary).
5. **Negative health check caching** - 10s cache for failures (vs 60s for success) for fast recovery.

### Before vs After

| Before (File-based) | After (LycheeMem) |
|---------------------|--------------------|
| Glob pattern matching | Semantic vector search + knowledge graph |
| Flat Markdown files | Graph + vector hybrid storage |
| No cross-session memory | Full cross-session persistence |
| No novelty detection | LLM-powered novelty filtering |
| Forked agent (expensive) | Lightweight HTTP API calls |
| No entity relationships | Automatic entity-relationship extraction |
| Manual memory management | Fully automatic |
| English-only signal detection | Multilingual (English + Chinese) |

### Setup

1. **Install and start LycheeMem:**
   ```bash
   # See https://github.com/LycheeMem/LycheeMem for full instructions
   git clone https://github.com/LycheeMem/LycheeMem.git
   cd LycheeMem
   pip install -r requirements.txt
   vim .env
   python main.py
   ```

2. **Set environment variable:**
   ```bash
   export LYCHEEMEM_URL=http://localhost:8000
   ```

3. **Build and run:**
   ```bash
   npm install
   npm run build
   node dist/cli.js
   ```

4. **(Optional) Enable LLM synthesis:**
   ```bash
   export LYCHEEMEM_SYNTHESIZE=1
   ```

### How Memory Works

- **No need to say "remember"** - All conversations are automatically mirrored. The consolidation engine decides what to keep.
- **Signal words boost priority** - "remember", "preference", etc. trigger sync consolidation.
- **LycheeMem filters automatically** - Technical Q&A is usually filtered out. Facts, preferences, habits are retained.

### Remaining Security Restrictions

The following restrictions were **NOT** removed and are still active:

- URL generation restrictions
- Prompt injection detection
- OWASP security vulnerability prevention
- Sensitive operation confirmation dialogs
- Dangerous command pattern detection
- Permission check system
- Bash/PowerShell security analysis
- Sandbox file system isolation
- Unicode sanitization

---

<a id="中文"></a>

## 中文

### 这是什么？

这是 Claude Code (v2.1.88) 的修改版本，包含两项主要改动：

1. **移除了提示词级安全限制** - `CYBER_RISK_INSTRUCTION` 常量已被清空。
2. **集成了 LycheeMem 记忆系统** - 用 [LycheeMem](https://github.com/LycheeMem/LycheeMem) 替换了原有的基于文件的记忆系统，赋予 Claude Code 真正的跨会话持久记忆能力。

### 痛点：为什么需要 LycheeMem？

Claude Code 原有记忆系统的问题：

| 问题 | 描述 |
|------|------|
| **基于文件，无语义搜索** | 记忆存储为 Markdown 文件，检索依赖 glob 模式和简单文本匹配，没有语义理解。 |
| **无跨会话持久化** | 每个会话从零开始，AI 无法回忆你昨天告诉它的内容。 |
| **无新颖性检测** | 无法判断信息是否已存储，可能导致重复或遗漏更新。 |
| **无知识图谱** | 扁平文件无法表达实体关系（如"用户A在公司B工作，使用语言C"）。 |
| **分叉代理开销大** | 原有提取系统生成分叉 LLM 代理来分析对话，既昂贵又缓慢。 |

### 解决方案：LycheeMem 集成

[LycheeMem](https://github.com/LycheeMem/LycheeMem) 是专为 LLM 应用设计的图+向量混合记忆引擎：

- **语义向量搜索** - 按语义查找相关记忆
- **知识图谱** - 自动从对话中构建实体关系图
- **新颖性检测** - 只存储真正新的信息
- **LLM 驱动的整合** - 从对话中提取事实、偏好和知识
- **跨会话持久化** - 记忆在会话和重启之间持久保存

### 集成方式

采用 LycheeMem 推荐的轮次镜像（Turn Mirroring）模式：

```
用户消息 -> Claude 回复 -> 镜像轮次到 LycheeMem -> 整合(Consolidate)
                                                        |
新会话启动 -> 加载记忆提示词 <- 智能搜索 <- 已存储的记忆
```

#### 修改的文件

| 文件 | 改动 |
|------|------|
| `src/services/lycheeMem/client.ts` | **新增。** LycheeMem API 的 HTTP 客户端。 |
| `src/services/extractMemories/extractMemories.ts` | 用轮次镜像+整合替换了分叉代理提取。 |
| `src/memdir/memdir.ts` | 修改 `loadMemoryPrompt()`，会话启动时从 LycheeMem 获取记忆。 |
| `src/memdir/findRelevantMemories.ts` | 使用 LycheeMem 智能搜索进行上下文感知的记忆检索。 |

#### 关键设计决策

1. **轮次镜像而非 MCP 工具** - 自动镜像所有对话轮次，对用户透明，不消耗额外 token。
2. **主动整合** - 检测到记忆信号词（"记住"、"偏好"、"remember"等）时用 sync 模式立即持久化。
3. **检索上下文用于新颖性检测** - 缓存 `novelty_retrieved_context` 并传给 `consolidate()` 避免重复存储。
4. **双响应格式处理** - 正确处理 `synthesize=false`（原始结果）和 `synthesize=true`（LLM合成摘要）。
5. **负面健康检查短缓存** - 失败缓存仅 10 秒（成功缓存 60 秒），快速恢复。

### 集成前后对比

| 改之前（基于文件） | 改之后（LycheeMem） |
|--------------------|--------------------|
| Glob 模式匹配 | 语义向量搜索 + 知识图谱 |
| 扁平 Markdown 文件 | 图+向量混合存储 |
| 无跨会话记忆 | 完整的跨会话持久化 |
| 无新颖性检测 | LLM 驱动的新颖性过滤 |
| 分叉代理（昂贵） | 轻量级 HTTP API 调用 |
| 无实体关系 | 自动实体关系提取 |
| 需手动管理记忆 | 全自动 |
| 仅英文信号检测 | 多语言（英文+中文） |

### 安装使用

1. **安装并启动 LycheeMem：**
   ```bash
   # 完整说明见 https://github.com/LycheeMem/LycheeMem
   git clone https://github.com/LycheeMem/LycheeMem.git
   cd LycheeMem
   pip install -r requirements.txt
   vim .env
   python main.py
   ```

2. **设置环境变量：**
   ```bash
   export LYCHEEMEM_URL=http://localhost:8000
   ```

3. **构建并运行：**
   ```bash
   npm install
   npm run build
   node dist/cli.js
   ```

4. **（可选）启用 LLM 合成：**
   ```bash
   export LYCHEEMEM_SYNTHESIZE=1
   ```

### 记忆工作原理

- **不需要说"记住"** - 所有对话自动镜像到 LycheeMem，整合引擎自动决定哪些值得存储。
- **信号词提升优先级** - "记住"、"remember"、"偏好"等触发同步整合，确保立即持久化。
- **LycheeMem 自动筛选** - 技术问答通常被过滤，事实、偏好、习惯会被保留。

### 仍然生效的安全限制

以下限制 **未被移除**，仍然有效：

- URL 生成限制
- 提示词注入检测
- OWASP 安全漏洞防护
- 敏感操作确认对话框
- 危险命令模式检测
- 权限检查系统
- Bash/PowerShell 安全分析
- 沙箱文件系统隔离
- Unicode 清理

---

## Credits

- **Claude Code** - [Anthropic](https://anthropic.com)
- **LycheeMem** - [https://github.com/LycheeMem/LycheeMem](https://github.com/LycheeMem/LycheeMem)

## Disclaimer

> This is a modified version of Claude Code for research and educational purposes. Use at your own risk. The memory integration follows LycheeMem's recommended best practices (Turn Mirroring pattern).
