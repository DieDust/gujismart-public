# GujiSmart MCP（AI 工具连接）

让 **Trae、Cursor、Claude 桌面版、Codex** 等本机 AI 工具检索文献、读取正文和提交待审核的整理建议。
**普通用户不必会敲命令、不必知道盘符。**

## 给电脑小白（推荐）

1. 打开 **文献管理 → 设置 → AI 工具连接**。
2. 打开 **「允许 AI 工具访问文献库」**。
3. 在 **「你用的是哪家 AI 客户端？」** 里切换（默认 **Trae**，国内较常用；也可选 Cursor / Claude / Codex / 其他）。
4. 按当前客户端面板上的步骤操作（复制 JSON，或 Codex 一键写入）。
5. **重启对应 AI 客户端** 后，在对话里直接问文献库问题。

### Trae / Cursor / Claude / 其他（JSON）

1. 切换到对应客户端。
2. 点 **「复制 MCP 配置 JSON」**。
3. 粘贴到该软件的 MCP / 本地工具设置（类型 **STDIO**）。

配置会自动带上程序路径、数据目录、连接令牌（**不必自己写盘符**）。

### Codex

Codex **不能**在无配置时自己发现本机软件（安全设计）。可选：

1. **推荐**：点 **「一键写入 Codex 配置」**，然后完全退出并重新打开 Codex。
2. **手填表单**：类型选 **STDIO**，按设置页「手动表单对照」逐项粘贴名称、启动命令、参数，以及环境变量 **`ELECTRON_RUN_AS_NODE=1`**（Windows 必需，否则会一直「重新连接」）。

说明：

- `gujismart` **不会**出现在 Codex 左侧「插件」列表（那是 Documents/PDF 等内置插件）。
- 配置成功后，在对话里直接问文献库即可；列表里可能显示「不支持身份验证 / 已启用」，这是本地 STDIO 的正常状态。
- 若出现 Electron 弹窗 `Unable to find Electron app` 或 MCP「正在重新连接」，请重新点一键写入并完全重启 Codex（旧配置用全量 Electron 启 UI 会在 Windows 上断开 stdin）。

> 只有网页版聊天、不支持 MCP 的 AI，无法用此功能。

## 安全

- 读取范围是当前文献项目。书目、正文和已保存摘录可用于查资料或写作。
- 整理建议单独保存。用户在「文献整理 → 待审核」查看并选择应用的文献。
- 默认关闭；你主动打开开关后才可用。
- 可随时 **关闭开关** 或 **更换连接令牌**（换令牌后需在客户端重新写入/粘贴配置）。

## 高级用户（命令行）

仍可用工程内脚本（需 Node 依赖）：

```bash
# 需先在设置中打开「允许 AI 工具访问」，并带上令牌；或开发时设 GUJISMART_MCP_DEV=1
npm run mcp -- --data-dir "<你的数据目录>" --mcp-token "<令牌>"
```

更省事的方式仍是设置里按客户端一键复制（已含路径与令牌）。

## 工具一览

| Tool | 作用 |
|------|------|
| `library_search` | 全库关键词检索，`translationScope` 可选 `all`、`source` 或 `translation`。用 `detail:"full"` 获取完整 locator。 |
| `vector_search` | **语义/向量** 检索（需用户在软件内建过向量索引；主题描述优于整词匹配；可用 `docId` 限定单篇文献走索引快速路径） |
| `vector_index_stats` | 向量索引状态（模型、段数、排队，不含密钥） |
| `list_documents` | 文献列表（精简元数据，无本地路径） |
| `get_document` | 元数据、当前归档文件名和标签。用 `includePages:true` 获取页清单 |
| `get_document_toc` | 文献目录（章节标题 + 页码），配合 `get_page_text` 按章阅读 |
| `get_page_text` | 默认读取页正文。`textKind:"translation"` 读取已保存的译文，`textKind:"parallel"` 读取对应的原文和译文段落。 |
| `resolve_evidence` | 出处解析（需 full locator；日常阅读优先 `get_page_text`） |
| `list_excerpts` | 用户在软件里保存的**摘录/笔记**（可按 `docId` 或关键词过滤，只读） |
| `list_folders` / `list_tags` | 文件夹与标签 |
| `list_library_organization_context` | 当前项目的完整层级文件夹名称和常用标签，使用 `nextOffset` 继续读取 |
| `submit_library_organization` | 每份最多提交 30 篇文献的标题、文件名、文件夹和标签建议，供桌面端审核 |
| `library_stats` | 统计 |

默认返回刻意压短，避免把 `sourceHash` / `contentVersion` / `sourceRanges` 等机读字段灌进 AI 上下文；桌面端界面检索不受影响。

### 查资料、起草和整理

1. 用 `library_search` 找资料，再用 `get_page_text` 核对要引用的页。只查译文时传入 `translationScope:"translation"`。逐段核对时传入 `textKind:"parallel"`。如返回 `nextParagraphOffset`，可用它作为下一次读取同一页的 `paragraphOffset`。写作时随观点保留文献标题与页码。
2. 整理时先读取现有文件夹和标签。示例参数将一篇文献加入「史料 / 清代」，并添加「书院」标签。

```json
{
  "fields": ["folder", "tags"],
  "folderMode": "add",
  "changes": [
    { "docId": "<文献 ID>", "folderPath": ["史料", "清代"], "tags": ["书院"] }
  ]
}
```

`folderMode` 设为 `move` 时，会替换这篇文献在当前项目的原文件夹归属。应用前可在桌面端核对本次拟改的各项内容。

### 向量索引（软件内）

1. 设置 → **向量索引**：配置 OpenAI 兼容 Embeddings Base URL / 模型；密钥可复用 LLM 或单独填写。  
2. **「入库后自动向量化」默认关**；一般请在文献库 **批量处理 → 向量化所选文献**。  
3. Agent 侧：`vector_search` 缩小候选 → `get_page_text` 精读；专名仍用 `library_search`。  

**向量化对象（重要）**：只对入库后、已转成文字的**正文**做 embedding（与导出 TXT/MD 的页文同类：校对稿/OCR 纯文本分段）。  
**不会**向量化 PDF 文件本身，也不会把 locator、坐标、hash、代码、路径等机读结构送进向量模型；检索结果里的 `ref` 只是指回某一页，方便再取正文。

## 开发自检

```bash
npm run check:mcp
```
