# 更新日志 / Changelog

## 1.2.41 - 2026-12-29

### 中文

- 修复「文件夹」页单击直接进入目录、无法批量选择的问题。文献库侧栏、文件夹树和卡片现在都能单击多选，再点一次取消。双击打开，右键重命名。
- 选中后在左侧点「移动」或「删除」。支持 Shift 连选和「全选本层」。删除需要确认，保留文献和磁盘原件。
- 保留 1.2.40 停止自动复制文献的修复。升级前请退出程序并备份 `data` 和外部原件。已有 `data/文献目录` 不会自动删除，清理前请核对独有文件和修改。
- Windows x64 下载 [安装版](https://github.com/DieDust/gujismart-public/releases/download/v1.2.41/GujiSmart-1.2.41-Setup-x64.exe) · [便携版](https://github.com/DieDust/gujismart-public/releases/download/v1.2.41/GujiSmart-1.2.41-Portable-x64.exe)

### English

- Fixed folder clicks navigating away before a selection could be made. Click a folder in the Library sidebar, folder tree or card grid to add or remove it from the selection. Double-click to open and right-click to rename.
- Move or delete selected folders from the sidebar. Shift selects a range and Select this level selects the current cards. Deletion requires confirmation and preserves documents and original files.
- Automatic mirroring remains disabled. Quit and back up `data` and external originals before upgrading. The old `data/文献目录` stays untouched. Check for unique files and edits before cleaning it up.
- Windows x64 downloads [Setup](https://github.com/DieDust/gujismart-public/releases/download/v1.2.41/GujiSmart-1.2.41-Setup-x64.exe) · [Portable](https://github.com/DieDust/gujismart-public/releases/download/v1.2.41/GujiSmart-1.2.41-Portable-x64.exe)

## 1.2.40 - 2026-12-28

### 中文

- 修复启动和打开文件夹时额外复制文献、持续占用磁盘的问题。“打开原件所在目录”现在定位到关联目录或一份可用原件的位置。
- 文件夹树首次只显示顶层，按项目记住展开状态。按 Ctrl 或 Shift 多选，也可从文件夹标题旁的菜单进入多选。批量移动保留层级，删除前再次确认，文献和磁盘原件均保留。
- 退出旧版并备份完整的 `data` 和外部原件。使用原系统账户安装到原目录。已有 `data/文献目录` 保持原样，升级不会自动释放这部分空间。清理前请核对是否有单独修改的文件或唯一副本。
- Windows x64 下载 [安装版](https://github.com/DieDust/gujismart-public/releases/download/v1.2.40/GujiSmart-1.2.40-Setup-x64.exe) · [便携版](https://github.com/DieDust/gujismart-public/releases/download/v1.2.40/GujiSmart-1.2.40-Portable-x64.exe)

### English

- Startup and opening folders no longer duplicate documents. Open original folder locates the linked directory or a folder containing an available original.
- Folder trees start collapsed and remember expanded branches per project. Use Ctrl, Shift or the folder menu to select multiple folders. Moving preserves subtrees. Deletion requires confirmation and keeps documents and originals.
- Quit the old version and back up `data` and external originals. Install in the same location under the same system account. The existing `data/文献目录` mirror stays untouched. Check for edits or unique files before reclaiming that space.
- Windows x64 downloads [Setup](https://github.com/DieDust/gujismart-public/releases/download/v1.2.40/GujiSmart-1.2.40-Setup-x64.exe) · [Portable](https://github.com/DieDust/gujismart-public/releases/download/v1.2.40/GujiSmart-1.2.40-Portable-x64.exe)

## 1.2.39 - 2026-12-09

### 中文

- 批量 OCR 在可用 Token 之间分配新分片。飞桨拒绝受理时，短暂延后该 Token 的提交，并用其他可用 Token 接力。
- 已受理的 PDF 任务记录到本机。续跑会先查询原任务，保留已保存的文字和校对。任务失效后只补还缺结果的页面。
- 识别进度区分等待上传、飞桨排队、正在识别、结果待取回和保存。自动检查过期的 OCR 租约，应用退出时将可恢复的识别标为暂停。
- OCR 保存期间暂缓全文索引的全量重建。飞桨本机用量按任务去重，数据库空闲时回收过大的 WAL 文件。
- Windows x64 提供 `GujiSmart-1.2.39-Setup-x64.exe` 安装版和 `GujiSmart-1.2.39-Portable-x64.exe` 便携版。升级沿用现有文献库和校对内容。

### English

- Distribute new OCR chunks across available Tokens. When PaddleOCR declines a submission, back off for that Token and try another available one.
- Persist accepted PDF jobs locally. Resuming checks the original job first and retains saved text and proofreading. Expired jobs only require further OCR for missing pages.
- Show separate stages for upload, provider queueing, recognition, result retrieval, and saving. Check expired OCR leases and mark resumable work as paused when the app exits.
- Defer full-text index rebuilds during OCR writes. Count locally received OCR pages once per provider job and reclaim oversized WAL files when the database is idle.
- Windows x64 builds include `GujiSmart-1.2.39-Setup-x64.exe` and `GujiSmart-1.2.39-Portable-x64.exe`. Upgrades retain the existing library and proofreading.

## 1.2.38 - 2026-12-07

### 中文

- 修复批量 OCR 长时间运行后被重复领取的问题。PDF 识别会显示飞桨排队、识别和保存状态，续跑沿用已保存的页和校对内容。
- 混合 PDF 优先提取可读文本，尽量只提交需识别的页面。OCR 正文分批入库，全文索引在后台按改动页更新。
- 导入文件夹时保留子目录。AI 可按规则整理标题、文件名、文件夹与标签，方案可以预览、审核或丢弃。外部 AI 可通过 MCP 提交待审整理方案。
- 阅读器支持逐段对照原文和译文，每本书可使用独立术语表。已保存的译文可以检索。
- Windows x64 提供 `GujiSmart-1.2.38-Setup-x64.exe` 安装版与 `GujiSmart-1.2.38-Portable-x64.exe` 便携版。升级沿用现有文库和数据目录。

### English

- Fix batch OCR tasks being claimed again during long runs. PDF OCR reports provider queueing, recognition, and saving. Resumed tasks retain saved pages and proofreading.
- Extract readable text from mixed PDFs and submit only pages that need recognition when possible. OCR text is saved in batches, and the full-text index updates changed pages in the background.
- Preserve subfolders when importing a directory. Use AI and rules to organize titles, filenames, folders, and tags. Preview, review, or discard proposals. External assistants can submit proposals for review through MCP.
- Read source text and translations side by side by paragraph, with a glossary for each book. Saved translations are searchable.
- Windows x64 builds include `GujiSmart-1.2.38-Setup-x64.exe` and `GujiSmart-1.2.38-Portable-x64.exe`. Upgrades retain the existing library and data directory.

## 1.2.38-beta.9 - 2026-12-07

### 中文

- 批量 OCR 在识别期间持续更新任务租约。恢复任务会跳过仍在运行的文献，窗口关闭前未完成的任务可以在下次打开时继续。
- PDF 续跑显示飞桨排队、识别和结果保存状态。普通混合 PDF 优先只提交剩余页面，沿用已经保存的文字和校对。

### English

- Batch OCR renews its task leases during recognition. Recovery skips documents that are still running and resumes interrupted work when the app reopens.
- Resumed PDF OCR shows provider queueing, recognition, and result-saving status. For standard mixed PDFs it uploads only the remaining pages when possible and keeps saved text and proofreading.

## 1.2.38-beta.8 - 2026-12-07

### 中文

- 飞桨提交队列繁忙时，显示本次尚未受理和预计重试时间。
- 被拒绝的分片在等待重试时释放本地 OCR 名额。服务恢复受理后，其他文献有机会先提交，已受理的任务继续查询原任务。

### English

- When PaddleOCR's submission queue is busy, show that the request is awaiting acceptance and display the retry countdown.
- Release local OCR capacity while waiting to retry a rejected chunk. Other documents can submit after the pause, and accepted jobs continue to be queried using their original IDs.

## 1.2.38-beta.7 - 2026-12-07

### 中文

- 分开显示 PDF 分片的本地排队、上传受理、飞桨排队、识别、下载和保存状态。进度栏持续更新等待时长，并显示实际保存的页数。
- 普通混合 PDF 直接保存可提取的文字层，将需要识别的页面合成一份或按限额分片提交。
- 提交失败后的等待会释放本地上传通道，已受理的任务继续查询原有任务。

### English

- Show separate stages for local queues, submission, provider queues, recognition, result downloads, and saving. Progress displays elapsed wait time and the number of saved pages.
- Save readable text from mixed PDFs directly and submit the remaining pages together or in batches within the size and page limits.
- Release the local upload lane during retry delays and continue polling jobs the provider has accepted.

## 1.2.38-beta.6 - 2026-12-07

### 中文

- OCR 先分批保存正文。已保存的页面可阅读和检索，其余页面继续识别。
- 全文索引在后台按改动页更新，适用于 OCR、校对和译文。关闭软件后，待更新的页面会在下次打开时继续处理。
- 缩小检索时读取上下文的范围。现有文库、原文和校对数据可直接沿用。

### English

- OCR saves text in batches. Saved pages are available for reading and search while recognition continues for the remaining pages.
- The background full-text index updates changed pages after OCR, proofreading, and translation. Pending updates resume when the app reopens.
- Search loads context from the relevant pages. Existing libraries, originals, and proofreading data carry forward.

## 1.2.37 - 2026-12-04

### 中文

- 正式发布 Windows x64 安装版 `GujiSmart-1.2.37-Setup-x64.exe` 和便携版 `GujiSmart-1.2.37-Portable-x64.exe`。
- 默认使用 PaddleOCR-VL-1.8。旧的 PaddleOCR-VL 和 1.5 选项会在下次识别时切换到 1.8。PDF 识别保留脚注，单页和选区也走新的异步接口。
- 减少重复的 PDF 页面渲染。二次校对会加载已保存的文字，支持 `Ctrl+S` 保存。文件夹预览和 AI 资料清单按需加载。
- 在「设置 → 关于」可选择更新线路。自动线路会依次尝试 GitHub 和两个代理，用户可从浏览器下载新版安装包。
- 更新桌面运行时和依赖，纳入上游安全修复。
- 升级沿用现有数据目录。安装版使用原安装目录，便携版将新程序放在原 `data` 目录旁。升级前请备份文库。程序包未签名，Windows 可能提示未知发布者。

### English

- The Windows x64 release includes `GujiSmart-1.2.37-Setup-x64.exe` and `GujiSmart-1.2.37-Portable-x64.exe`.
- Use PaddleOCR-VL-1.8 by default. Saved PaddleOCR-VL and 1.5 selections move to 1.8 at the next recognition. PDF OCR retains footnotes, and page and region recognition use the new asynchronous API.
- Reduce duplicate PDF rendering. Reopening the proofreader loads saved edits and supports `Ctrl+S`. Folder previews and AI source lists load on demand.
- Choose an update route in Settings → About. Automatic selection tries GitHub and two proxies in order, and package downloads open in the browser.
- Update the desktop runtime and dependencies with upstream security fixes.
- Keep the existing data directory during upgrades. Install over the original installation, or put the new portable executable next to the existing `data` directory. Back up the library first. The builds are unsigned, so Windows may display an unknown-publisher notice.

## 1.2.36 - 2026-11-23

### 中文

- 下载：`GujiSmart-1.2.36-Setup-x64.exe` 为安装版，`GujiSmart-1.2.36-Portable-x64.exe` 为便携版。
- 修复 AI 工具连接尚未使用文献库时就打开 SQLite 的问题。握手、列工具及空闲重连不会打开文献库；断开时会关闭本次连接打开的数据库并退出。
- 修复 Windows 安装版的专用 MCP 宿主找不到 SQLite 原生依赖的问题。已经使用 `mcp-host.cjs` 的用户装回原位置无需重新配置；仍使用旧 `--mcp` 命令的用户，请升级后在「AI 工具连接」重新生成配置。未使用 MCP 的用户无需操作。
- 本次更新不会主动清理数据库日志。升级前请备份文献库，不要手动删除 `-wal` 或 `-shm` 文件。安装包未数字签名，Windows 可能提示未知发布者。

### English

- Downloads: `GujiSmart-1.2.36-Setup-x64.exe` is the installer; `GujiSmart-1.2.36-Portable-x64.exe` is the portable build.
- MCP initialization, tool discovery and idle reconnects no longer open the library. When a connection ends, its opened database is closed and the host exits.
- Fix native SQLite dependency lookup in the dedicated Windows MCP host. Existing `mcp-host.cjs` configurations still work after upgrading to the same location. If you still use the legacy `--mcp` command, regenerate the configuration from AI Tool Connection after upgrading. No action is required if you do not use MCP.
- This update does not proactively clear existing database logs. Back up your library before upgrading, and do not manually delete `-wal` or `-shm` files. Windows may show an unknown publisher because the builds are unsigned.

## 1.2.35 - 2026-09-12

### 中文

- 下载：`GujiSmart-1.2.35-Setup-x64.exe` 为安装版，`GujiSmart-1.2.35-Portable-x64.exe` 为便携版。
- 修复设置页和首次引导把已保存的 PaddleOCR-VL 显示为 VL-1.6 的问题，保留用户选择，不自动迁移模型。
- 阅读 PDF 和可搜索 PDF 不再被仅适用于可编辑排版 PDF 的 Type 3 字体检查阻断；保留可编辑排版 PDF 的检查，并取消导出加载完成后的重复等待。
- 飞桨服务端正常返回排队状态时继续查询原任务，不再因为排队超过进度停滞阈值而自动重复提交；保留处理中失联与取消保护。
- PDF OCR 处理中进度暂时停留或结果文件未就绪时，优先重查已受理的原任务，保留已有进度；超过重查上限明确报错，不再自动重复上传同批文件。
- 古籍竖排 PDF 使用 VL 模型时保留外层文字区域，减少嵌套版面框过滤造成的漏列；普通文献及其他模型维持原参数。识别结果仍需核对原图。
- 增加长段循环生成检测，拦截高占比、数千字的重复新结果；不自动删除已有正文或正常重复文字。
- 旧版批处理接入重复生成检测；失败重试保留已有 OCR 正文、外置内容和校对文字。普通导入的新结果质量异常时也保留旧正文，但本页仍标记为失败，不冒充识别完成。
- README 新增 QQ 交流群 **1124897826** 与入群二维码。
- 升级前请备份资料库；沿用原有应用标识和数据目录，不自动重写旧 OCR、不自动调用收费服务。漏列修复已有问题页实测，但不保证消除所有识别遗漏或错误，仍需对照原图校核。安装包未数字签名，Windows 可能提示未知发布者。

### English

- Downloads: `GujiSmart-1.2.35-Setup-x64.exe` is the installer; `GujiSmart-1.2.35-Portable-x64.exe` is the portable build.
- Preserve the saved PaddleOCR-VL selection in Settings and onboarding instead of displaying VL-1.6; no automatic model migration.
- Restrict the Type 3 font editing guard to editable layout PDFs, allowing reading and searchable PDFs to export. Remove the redundant wait after the export page has loaded.
- Keep polling the original Paddle job while the provider acknowledges queueing instead of resubmitting after the progress-stall threshold. Preserve processing-stall and cancellation safeguards.
- Retry the accepted PDF OCR job when processing pauses or its result file is not ready, preserving progress. Stop with an explicit error after bounded retries rather than uploading the same batch again.
- Retain enclosing text regions for historical vertical PDFs using VL models to reduce missing columns from nested-box filtering. Other document profiles and models retain their parameters; source-image verification remains necessary.
- Detect long repeated generation cycles in new OCR results, without automatically deleting existing text or ordinary repetitions.
- Apply repeated-generation checks to legacy PDF batches. Preserve existing OCR payloads and proofreading on failed legacy retries; regular import quality failures retain prior text while marking the page as an error rather than completed.
- Add QQ community group **1124897826** and its QR code to the README.
- Back up your library before upgrading. The app identity and data locations remain unchanged; upgrading does not automatically rewrite old OCR or invoke paid services. Missing-column fixes were tested on affected pages, but do not eliminate all omissions or transcription errors; source-image checking remains necessary. Installers are unsigned and Windows may display an unknown-publisher warning.

## 1.2.34 - 2026-09-12

### 中文

- 正式发布安装版 Setup 与便携版 Portable（Windows x64）。升级前请备份资料库；沿用原有应用标识和数据目录，不删除旧文献、引用快照或研究任务。安装包尚未数字签名，Windows 可能提示未知发布者。
- 汇总 beta 阶段的启动、文件导入、OCR 队列与保存性能改进，以及版式校对、编辑撤销、真实页码、引注和导出联动修复；普通全文检索不缩减文献与正文范围。
- 全范围研究新增带原文定位的实体与别名抽取、同名候选核对、人工归并/分离及可撤销的核对记录。自动归组不跨文献猜测同名身份；保留旧任务、引注和原始资料，不自动启动付费重跑。
- 新增独立于快速问答的全范围专题研究入口：按正文分块保存处理状态、失败项和原文发现，支持确认请求预算、暂停续跑、失败重试及相同输入的成功结果复用；不自动启动付费任务。
- 新增可搜索、全范围排序和分页的文献研究表，保留完整原文摘句及稳定定位。专题综合分批保存中间结果，报告失败不重跑成功抽取；明确区分阶段结果、完整处理和待人工核验的结论。
- 知识问答接通所选范围内的关键词与向量混合检索；本地融合排名、去重并兼顾文献多样性，最终最多 8 条主出处、18 KB 证据正文。统一模型输入与界面出处，保留未向量化文献的全文检索，向量请求失败可退回关键词。
- 修复同一研究目标更换字段或任务类型后误用旧数据集的问题；统计批次不再自动合并，旧的不兼容任务停止写入并保留原有记录。
- CI 与发布流程新增八组隔离交互检查，覆盖校对编辑、知识问答、全范围研究及实体核对、报告失败重试、图谱缩放与大图显示及专题证据操作。
- 取消启动维护中自动调用付费 AI 重新分类旧文献的路径，保留用户主动触发的分析流程。
- 发布交互测试改为后台窗口，避免视口尺寸测试抢占桌面；补充研究历史抽屉在真实窗口边界内的检查。
- 修正报告提示词将少量命中误称为证据压缩的问题；用户指定短摘要时优先遵守篇幅，不再强制附加完整报告结构。
- 修复知识问答完成事件晚于 IPC 回复时停留在保存中的问题；必要时读取已保存历史确认，不重复调用模型。问答更明确地区分原文证据、研究建议及未取得依据的文献。
- AI 使用边界：已有小批量真实模型测试；新增全范围研究与实体整理主要经过隔离模拟回归，尚未完成真实千篇馆藏质量验收。自动整理、共现线索和模型结论均不等于已核实的历史事实，旧统计图谱不会自动重建。

### English

- Published Setup and Portable builds for Windows x64. Back up the library before upgrading. Application identity and data-directory rules remain unchanged, preserving documents, citation snapshots and research jobs. Installers are not digitally signed; Windows may display an unknown-publisher warning.
- Includes beta-stage startup, import, OCR queue/save performance improvements and fixes linking facsimile editing, undo, printed page numbers, citations and exports. Ordinary full-text search retains its complete document and text scope.
- Added source-anchored entity and alias extraction to full-scope research, homonym review, manual grouping/separation and reversible review history. Automatic grouping does not infer identity from matching names across documents. Legacy jobs, citations and original sources remain intact, without automatic paid reruns.
- Added an opt-in full-scope research workflow alongside quick questions, with persisted text-unit coverage, failures and source findings, confirmed request budgets, pause/resume, failed-stage retries and reuse of successful identical inputs. Paid work never starts automatically.
- Added searchable, globally sortable and paginated document research results with full quotations and stable source locators. Synthesis checkpoints survive report failures without repeating successful extraction; partial coverage and claims requiring human review remain explicit.
- Added scoped keyword/vector retrieval for document questions, with local rank fusion, deduplication and document diversity. Final evidence is limited to eight primary sources and 18 KB of serialized UTF-8 text, shared by the model prompt and visible citations. Unvectorized documents retain keyword retrieval, with fallback on embedding failures.
- Prevented dataset reuse across incompatible research fields or task types. Statistical batches no longer merge automatically; incompatible legacy tasks stop without overwriting existing records.
- Added eight isolated interaction checks to CI and release workflows, covering proofreading, document questions, full-scope research and entity review, report failure recovery, graph zoom and large graphs, and topic evidence workflows.
- Removed automatic paid AI reclassification of legacy documents from startup maintenance; user-initiated analysis remains available.
- Release UI fixtures now run in background windows instead of taking over the desktop during viewport tests, with an additional native-window history-drawer bounds check.
- Corrected report instructions that misattributed sparse hits to evidence compression. Requested short summaries now take precedence over the default full report outline.
- Fixed question completion getting stuck when stream events arrive after the IPC reply, recovering committed history without repeating model calls. Evidence-based answers now distinguish source claims, research recommendations, and documents without retrieved evidence more explicitly.
- AI limitations: small live-model tests exist, while the new full-scope research and entity workflow primarily passed isolated simulated regressions, not a real thousand-document quality evaluation. Automated grouping, co-occurrence and model claims are not verified historical facts. Legacy statistical graphs are not automatically rebuilt.

## 1.2.34-beta.2 - 2026-09-10

### 中文

- 本地测试安装包，未公开发布；保留原有应用标识和数据目录规则。升级测试前请先备份资料库。
- 修复版式还原校对首次打开时模式重置、文字及表格编辑撤销缺失、保存失败误报成功等问题，补齐页面重做。
- 校准文献页码不再改动前面页面；校对保存后刷新当前全文命中，索引准备中能够继续等待并显示失败状态。
- 修复摘录原文可用性混用文献页码与自然页码的问题；新生成引注和专题 Markdown 导出读取当前校准页码，保留历史摘录和引用快照。
- 复制引用不再使用旧显示缓存，批量复制引用去重并限制最多 4 路并发；保留完整摘录和检索范围。
- 包含 beta.1 之后的知识图谱与专题工作流调整，以及编辑、导入和跨功能联动修复。

### English

- Local test installers, not a public release. Application identity and data-directory rules are unchanged. Back up your library before upgrading.
- Fixed facsimile proofreading mode resets on first open, missing undo for text and table edits, and false save-success feedback; added page redo.
- Printed-page calibration leaves earlier pages unchanged. Saved proofreading refreshes current full-text hits, with index-wait and failure handling.
- Fixed confusion between printed citation pages and physical source pages in excerpt availability. Newly generated citations and project Markdown exports use current calibrated pages, preserving historical excerpts and citation snapshots.
- Copying citations no longer uses stale display caches. Bulk citation copying deduplicates requests with at most four concurrent calls, preserving all excerpts and search coverage.
- Includes knowledge-graph and topic workflow changes since beta.1, plus editing, import, and cross-feature integration fixes.

## 1.2.34-beta.1 - 2026-09-09

### 中文

- 本地测试版：尚未公开发布。升级前请使用软件备份功能备份资料库；安装版沿用现有应用标识和安装目录规则。
- 数据库公共读写增加有界 SQL 编译缓存，减少文献记录入库、队列状态更新和重复查询的编译开销；不缓存查询结果，不减少搜索文献、正文或结果覆盖范围。
- OCR 批量保存将大字段压缩移出数据库写事务，写回前重新核对页面；当前页与版本记录复用同一份已准备正文和布局，保留校对稿与历史记录。
- 正文解压缓存增加 32MiB 字符存储预算，超大正文仍完整读取；缺失或损坏的旧版正文文件恢复后可重新读取，不再被失败缓存遮挡。

- 新增独立“知识图谱”工作台：跨专题材料集、网络/实体/关系/时间记录视图、字段和有向关系定义、关联路径、证据考证修订及 JSON/CSV 导出；明确区分共现候选与材料陈述。
- 图谱支持鼠标位置锚定的平滑滚轮缩放、悬停提示、单击证据、双击聚焦和右键菜单；筛选时保留拖动位置与视角，新增节点固定、缩放比例和显式重新布局。
- 考察表按人物、地点、事件、关系考证和时间线索组织，补充原文关联、出处和待核验材料数；支持表头排序、即时搜索与核验筛选，并可从对象进入关联网络或限定文献的 AI 考证。
- MCP 新增图谱材料集、图谱查询和证据检索三个只读工具，保留项目隔离、来源与覆盖范围。
- 图谱按需加载，分页读取已有研究数据，对大数据集明确提示展示范围；不改变旧数据库与向量格式，不自动调用付费 AI。
- 修复研究专题切换时旧请求覆盖新内容、部分刷新动作被缓存标记拦截的问题；减少研究数据集列表的重复数据库查询。
- 缩小向量缓存扫描的连续计算批次，并防止并发索引修改后重新发布失效缓存。
- 更新兼容范围内的 XML/YAML 等间接依赖，修复已知安全漏洞。
- 修复并发启动时目录探测文件互相删除引发的“目录不可写”误报；后台 MCP/测试模式不再显示该系统弹窗，前台提示按真实错误代码区分原因。数据位置和目录权限不变。

### English

- Local beta for testing, not a public release. Back up the library using the application before upgrading; the installer retains the existing application identity and installation-directory rules.
- Added a bounded compiled-SQL cache to reduce repeated preparation during document insertion, queue updates, and queries. Query results are not cached and search scope/content coverage is unchanged.
- Batch OCR compresses large payloads outside write transactions and rechecks pages before committing. Current pages and version records reuse prepared text/layout payloads while preserving proofreading and history.
- Added a 32MiB character-storage budget to the decompressed-text cache. Oversized text is still read completely; restored legacy missing/corrupt payloads are retried instead of being hidden by cached failures.

- Added a standalone Knowledge Graph workspace with cross-topic datasets, network/entity/relation/time views, directed-relation definitions, association paths, evidence review and revisions, and JSON/CSV exports. Co-occurrence candidates and source assertions remain distinct.
- Added smooth cursor-anchored wheel zoom, hover previews, click-to-evidence, double-click focus, and context menus. Filtering retains dragged positions and viewport; nodes can be pinned, with zoom percentage and explicit relayout controls.
- Organized study tables around people, places, events, relation review, and original time expressions, with same-record context, sources, and pending-review counts. Added column sorting, live search, review filters, and links to focused networks or document-scoped AI review.
- Added three read-only MCP tools for graph sources, queries, and evidence, preserving project isolation, provenance, and coverage.
- Graph data loads on demand in bounded pages with explicit partial-view notices. Existing database/vector formats remain unchanged and no paid AI request is triggered automatically.
- Fixed stale responses overwriting a newly selected research project and refresh actions being skipped by cache markers; reduced redundant dataset-list database queries.
- Shortened uninterrupted vector-cache scan batches and prevented invalidated in-flight scans from republishing their cache.
- Updated compatible XML/YAML and other transitive dependencies to address known security vulnerabilities.
- Fixed false directory-writability errors caused by concurrent startups deleting the same probe file. Headless MCP/test launches no longer show this modal; interactive errors distinguish actual error codes. Data locations and permissions are unchanged.

## 1.2.33 - 2026-08-20

### 中文

- 优化校对与正文保存：连续输入改为防抖写入并按页串行提交，避免保存互相抢锁导致卡顿；大字段写入改为异步压缩。
- 删除或插入页面后的页码重排改为一次性集合更新，不再逐页循环 `UPDATE`；文献校对状态改为增量同步。
- 页编辑后增量更新检索索引，不再把整篇文献标为过期后全量重建；修复按标签检索因参数绑定错误始终返回空结果的问题。
- 阅读器平移缩放与分栏拖拽不再触发整页重绘；页内搜索框独立为子组件，避免逐键输入重绘整页。
- 文献库网格卡片与列表行改为按卡片记忆渲染，滚动与多选时不再整表重绘。
- 向量检索改为零拷贝解码、有界内存缓存，以及按文献/文件夹/标签走索引扫描；重复语义检索与限定范围检索更快。
- 设置新增「清理 OCR 历史版本」：只删除已被取代且未被当前页或校对底稿引用的历史 OCR 版本、任务记录及未引用大字段文件；当前 OCR 结果与校对文本不受影响。清理后请在空闲时再点「压缩数据库」释放文件空间。
- MCP 新增 `get_document_toc`（章节目录）与 `list_excerpts`（用户摘录，只读）；`get_document` 按白名单返回书目元数据并标记元数据标签；`vector_search` 支持 `docId` 限定单篇。

### English

- Smoothed proofreading and text saves with debounced, per-page serialized writes so rapid edits no longer contend for the database lock; large payloads are compressed asynchronously.
- Page insert/delete now renumbers with a single set-based update instead of a per-page loop, and document proof status is updated incrementally.
- Page edits incrementally refresh the search index instead of marking the whole document stale; tag-scoped search no longer returns empty results because of a parameter-binding bug.
- Reader pan/zoom and divider dragging no longer re-render the full document view; the in-page search box is isolated so typing does not rebuild the page.
- Library grid cards and list rows are memoized so scrolling and multi-select no longer re-render every card.
- Vector search uses zero-copy decoding, a bounded in-memory cache, and indexed scans for document, folder, and tag scopes, making repeated and scoped semantic queries faster.
- Settings now includes “Clean OCR history versions,” which deletes superseded OCR artifacts, orphaned run/attempt rows, and unreferenced payload files that are not the active page result or the proof base. Live OCR text and proofreading are left intact; compact the database afterwards to reclaim file space.
- MCP adds `get_document_toc` (chapter outline) and read-only `list_excerpts`; `get_document` returns whitelisted bibliographic metadata and marks metadata-derived tags; `vector_search` accepts `docId` to search one document.

#### 下载 / Downloads

- `GujiSmart-1.2.33-Setup-x64.exe`
- `GujiSmart-1.2.33-Portable-x64.exe`

## 1.2.32 - 2026-08-14

### 中文

- 修复正式安装包无法执行全文检索摘录导出的问题。后台导出 Worker 现在使用独立的 Node 构建，不再携带 Electron 主进程依赖，避免安装包中出现 `Cannot find module 'electron'`。
- 补上安装包级真实导出回归：测试会在打包后的应用中导入测试文献、等待检索命中，并实际调用摘录预览导出；不再只检查应用能启动或开发环境能导出。

### English

- Fixed full-text search excerpt exports failing in packaged builds. The background export worker is now emitted as an isolated Node bundle without Electron main-process dependencies, preventing `Cannot find module 'electron'` at runtime.
- Added a true packaged-export regression that imports a fixture into the packaged application, waits for a search hit, and executes excerpt preview export instead of merely checking startup or development-mode export.

#### 下载 / Downloads

- `GujiSmart-1.2.32-Setup-x64.exe`
- `GujiSmart-1.2.32-Portable-x64.exe`

## 1.2.31 - 2026-08-11

### 中文

- 检索摘录导出默认支持 10,000 条，可手动输入更高数量或选择“全部”；大批量任务采用临时文件和完成后替换，支持进度显示与取消。
- 修复全文导出提交后软件长时间“未响应”、任务停在 0%，随后突然秒完成的问题。全量检索准备现在运行在独立只读工作线程，不再占用 Electron 主进程；准备阶段持续显示当前检索阶段与已等待时间，取得命中总量后再切换为真实百分比；段落还原按小批次让出事件循环，并缓存同页、同段文本以减少重复数据库读取。
- 修复导出任务开始事件早于启动 IPC 返回、导致界面被旧的“已加入队列”状态覆盖的问题；任务现在先返回编号，再进入后台准备，取消按钮也能终止仍在准备阶段的检索线程。
- 修复后台全文导出任务启动后立即报错 `Cannot read properties of undefined (reading 'isPackaged')` 的问题。只读检索线程不再加载依赖 Electron 主进程 `app` 对象的环境判断，并增加无 `app` 环境回归测试。
- 文献卡片“加入文件夹”现在按父文件夹与子文件夹真实层级显示。父文件夹仍可直接选择，已经加入的父文件夹仍会保留为可用子文件夹的路径。
- 文件夹菜单每一级最多占窗口约 60% 高度，文件夹过多时可独立上下滚动；长名称自动省略并可悬停查看完整内容。
- 修复单篇文献右键后错误显示“批量加入文件夹”、批量选择后误报未选择文献的问题。只有多选时才使用批量菜单；批量加入文件夹现在像文件管理器一样直接展开右侧父子目录，不再打开额外弹窗。
- “加入文件夹”已提升为右键一级菜单中的高频操作：单篇显示“加入文件夹”，多选显示“批量加入文件夹”，不再隐藏在“整理”或“整理与 AI”二级菜单中。
- 文件夹页与文献库现在复用同一套父子文件夹菜单：右键单篇或多选文献都能在一级菜单直接“加入文件夹”；文件夹页原有的“移动到其他文件夹”和“从当前文件夹移出”仍然保留，且单篇操作不再误用批量文案。
- 优化导出弹窗：“全部”模式不再保留无意义的数量输入框；展开预览会自动生成，尚未生成与确实无结果会分别显示；预览优先复用当前检索结果，避免为少量预览重新发起无上限全库检索。
- 统一全文导出的数量口径：检索页明确标注为快速统计，“全部”导出会完整扫描原始命中；进度条显示已处理的原始命中数，完成提示同时报告完整扫描数、同段重复命中的合并数和最终写入的完整段落数，不再把三种数字都称为“导出条数”。
- 修复“清理未引用大字段”遗漏新版 OCR 产物引用的问题。清理前现在会把当前页面、OCR 历史、不可变 OCR 产物、AI 版式和翻译缓存的全部外置引用纳入保护，避免误删仍供检索、导出、校对或 OCR 历史使用的正文与坐标数据。
- 修复超大文献库在选择项目后再次明显变慢的问题。启动检查改为固定 512 行的有界抽样，不再自动遍历数百万条大字段引用及整个外置文件目录；设置页的完整诊断、未引用大字段清理和数据库维护仍保持原有完整扫描能力。
- 优化文件夹页恢复速度：父子文件夹菜单树现在每次目录快照只生成一次，并由全部已加载文献卡片和批量菜单复用，避免 80 张卡片重复构造同一棵大型菜单树。
- 修复人工补写正文并保存后，页面仍因陈旧的 OCR 状态留在“OCR 待修复”中的问题。人工版式与叠加校对保存有效文字时会同步完成页面 OCR 状态；最后一个错页修好后，文献级错误提示、当前待修复列表和项目侧栏计数会自动更新，不需要重新 OCR 或手动刷新。
- 备份恢复与 Electron 下载链路改用官方维护的安全解压分支，修复旧 `extract-zip` 依赖的符号链接路径穿越风险；不改变现有 ZIP 备份格式与旧备份兼容性。

### English

- Search excerpt exports now default to 10,000 records, accept larger custom counts or `All`, and run as cancellable progress-reporting jobs using temporary files and completion-time replacement.
- Fixed full-text exports leaving the application “Not Responding” at 0% and then finishing suddenly. Exhaustive search preparation now runs in a dedicated read-only worker instead of the Electron main process; the preparation stage continuously reports its current phase and elapsed wait time, then switches to a real percentage once the hit count is known; paragraph restoration yields in small batches and caches repeated page/segment reads.
- Fixed the export processing event racing ahead of the start IPC response and being overwritten by a stale queued state. The task ID now returns before background preparation starts, and cancellation can terminate a query that is still preparing.
- Fixed background full-text export failing immediately with `Cannot read properties of undefined (reading 'isPackaged')`. The read-only query worker no longer loads environment detection that requires Electron's main-process `app`, with regression coverage for an app-less worker runtime.
- “Add to folder” on document cards now preserves the actual parent/child hierarchy. Parent folders remain directly selectable, and an already assigned parent is retained as the path to available descendants.
- Every folder submenu is capped at roughly 60% of the window height and scrolls independently when needed. Long names are truncated with the full value available on hover.
- Fixed single-document context menus incorrectly showing “Batch add to folder” and batch operations occasionally reporting no selected documents. Batch menus are now used only for multi-selection, and batch folder assignment opens the nested folder tree directly instead of a separate dialog.
- “Add to folder” is now a high-priority top-level context-menu action: single selections show “Add to folder,” multi-selections show “Batch add to folder,” and neither is hidden under Organize or Organize & AI.
- The Folders page and Library now reuse the same parent/child folder menu. Single and multi-selection context menus expose top-level add-to-folder actions, while the Folders page retains move-to-folder and remove-from-current-folder workflows without incorrectly using batch wording for one document.
- Improved the export dialog: `All` no longer leaves an irrelevant numeric input visible; expanding Preview generates it automatically and distinguishes “not generated” from a genuinely empty result; preview reuses the current search result sample instead of starting an unbounded full-library query.
- Unified full-text export count semantics. The search page identifies its total as a fast count, while `All` performs an exhaustive raw-hit scan; progress reports processed raw hits, and completion reports the exhaustive total, merged same-paragraph hits, and final complete-paragraph output instead of calling all three values “exported records.”
- Fixed orphaned-payload cleanup omitting references held by the new immutable OCR artifact table. Cleanup now protects every external reference used by current pages, OCR history, immutable OCR artifacts, AI layout, and translation caches, preventing live text or coordinate data used by search, export, proofreading, or OCR history from being deleted.
- Fixed a renewed slowdown after project selection in very large libraries. Startup maintenance detection now uses a bounded 512-row sample and no longer walks millions of payload references or the entire external payload directory automatically; full Settings diagnostics, orphan cleanup, and database maintenance retain their exhaustive scans.
- Improved Folders-page restoration by building the parent/child folder menu tree once per folder snapshot and sharing it across all loaded document cards and batch actions instead of rebuilding the same large tree for up to 80 cards.
- Fixed manually repaired pages remaining in `OCR Needs Repair` because their OCR status stayed stale after text was saved. Saving usable text from either manual layout editor now completes the page OCR state; once the last broken page is repaired, the document warning, active repair list, and project sidebar count refresh automatically without rerunning OCR or requiring a manual reload.
- Backup restore and Electron download tooling now use the officially maintained safe extraction fork, removing the symlink path-traversal exposure in the old `extract-zip` dependency without changing the ZIP backup format or legacy-backup compatibility.

#### 下载 / Downloads

- `GujiSmart-1.2.31-Setup-x64.exe`
- `GujiSmart-1.2.31-Portable-x64.exe`

## 1.2.30 - 2026-08-06

### 中文

- 新增 Excel 式表格编辑：支持大块 TSV/HTML 粘贴、单元格编辑、行列调整、合并/拆分、撤销/重做，并保留合并关系、行高和列宽。
- 新增统一的人工版式区块模型与工具栏：支持文本、标题、注释、表格、图片和印章区块，可移动、八方向缩放，并与底图模糊度联动。
- 新增人工空白页：可在当前页前或后插入，页码、搜索、翻译、AI 布局和阅读窗口会在同一事务中保持一致；失败时完整回滚。
- 无 OCR 结果或识别失败的页面现在仍可进入版式编辑，在白色画布上手动创建文本、表格、图片和注释区块；文献页工具栏新增“删除当前页”，事务化清理关联 OCR、翻译、向量和检索数据，自动重排页码并保护最后一页与外部原始文件。
- 修复“停止全部 OCR”后重新单开仍长期等待的问题：停止操作现在会跨项目取消持久化 OCR 任务，并清空全局 OCR 与大 PDF 滑动窗口中的未启动任务，避免已取消队列继续占用新任务前面的槽位。
- 图片/印章区块支持受管裁剪、仓库图片替换、资源引用保护和安全清理；资源不可用时自动回退原页裁剪。
- 阅读、检索、导入和导出统一使用人工区块投影：表格结构、图片裁剪、资源引用、稳定区块定位和无 caption 图片的无文本语义保持一致。
- 修复新建区块短暂闪现后消失、印章被当作装饰跳过、旧 OCR 图片文字被错误带入正文/搜索/导出的多处问题。

### English

- Added Excel-style table editing with bulk TSV/HTML paste, cell editing, row and column sizing, merge/split, undo/redo, and preservation of merges, row heights, and column widths.
- Added a unified manual-layout block model and toolbar for text, titles, notes, tables, images, and seals, including move, eight-direction resize, and linked underlay blur controls.
- Added transactional blank-page insertion before or after the current page. Page numbers, search, translation, AI layout, and reader windows stay consistent, and failures roll back atomically.
- Pages with no OCR result or failed recognition can now enter layout editing and create text, table, image, or annotation blocks on a blank white canvas. The document toolbar also supports transactional current-page deletion with associated OCR, translation, vector, and search cleanup, automatic renumbering, last-page protection, and no deletion of external source files.
- Fixed new OCR runs remaining stuck after “Stop all OCR.” Cancel-all now cancels persisted OCR jobs across projects and clears not-yet-started work from both the global and heavy-PDF sliding windows, so canceled queue entries cannot stay ahead of a new request.
- Image and seal blocks now support managed crops, repository replacement, reference-safe cleanup, and automatic fallback to a crop of the original page when a managed asset is unavailable.
- Reading, search, import, and export now share one manual-block projection, preserving table structure, image crops, asset references, stable block locators, and the rule that captionless visual blocks have no fabricated text.
- Fixed newly created blocks flashing and disappearing, seals being skipped as decoration, and stale OCR image words leaking into reading text, search, or exports.

#### 下载 / Downloads

- `GujiSmart-1.2.30-Setup-x64.exe`
- `GujiSmart-1.2.30-Portable-x64.exe`

## 1.2.28 - 2026-08-05

### 中文

- 修复已有 OCR 正文但页面状态字段仍为 `error/pending` 时，文献继续错误出现在“OCR 待修复”列表的问题。文献库列表、左侧智能视图数量和 OCR 状态汇总现在统一依据实际可用 OCR 文本/外部化文本引用判断；真正没有 OCR 内容的失败页仍会保留，方便继续补跑。
- 增加陈旧 OCR 状态回归测试，打开列表或刷新智能视图后会自动清理可修复的旧状态与错误提示。
- 优化飞桨异步 OCR 的提交节奏：默认分片并发调整为 2，保留设置页中的并发上限；正常情况下仍可并行，服务端队列已满时自动进入临时串行退避，恢复后再回到用户设置。
- 修复“任务提交队列已满”被误显示为 Token 限流的问题。队列满属于飞桨服务端共享背压，不会再错误切换 Token 或把 Token 冷却。
- 队列满重试改为有界指数退避，并在界面明确显示“不会切换 Token”；升级后会自动清理旧版本遗留的队列满假限流状态。
- 修复“OCR 待修复”列表中的文献没有显示具体异常的问题：该筛选现在只对当前已加载页精确核对页级状态，显示失败页或尚未识别页的页码，并恢复“重新 OCR 错页”入口；普通文献库列表仍保持轻量加载。
- OCR 排队提示现在会显示全局正在处理和排队的文献数量，并提示任务可能位于其他项目或筛选结果中；已经取消但尚未释放的运行槽位会在新任务入队前自动清理。

#### 下载

- `GujiSmart-1.2.28-Setup-x64.exe`
- `GujiSmart-1.2.28-Portable-x64.exe`

### English

- Fixed documents that still appeared in “OCR repair needed” after their OCR text had already been repaired while the page status remained stale (`error`/`pending`). The Library list, Smart View count, and OCR summaries now share one content-aware check for usable OCR text or externalized text references; genuine failed pages with no OCR content remain available for retry.
- Added regression coverage for stale OCR statuses, including automatic cleanup of stale status and error messages when the list or Smart View is refreshed.
- Smoothed PaddleOCR async submission: the default per-document chunk concurrency is now 2 while the Settings limit remains available; normal jobs still run in parallel, but a full provider queue temporarily switches to serialized backoff and later returns to the user setting.
- Fixed “submission queue is full” being reported as Token rate limiting. Provider-wide backpressure no longer fails over or cools down an otherwise valid Token.
- Queue retries now use bounded exponential backoff with an explicit “Token will not be switched” message, and stale false queue-limit blocks from older builds are cleared on upgrade.
- Fixed unexplained entries in “OCR repair needed”: only the currently loaded page is inspected for exact page-level state, failed or unrecognized page ranges are displayed, and the failed-page retry action is restored while the normal Library list remains lightweight.
- OCR queue messages now show global active/queued counts and explain that work may belong to another project or hidden filter; aborted runtime slots are released before a new enqueue attempt.

#### Downloads

- `GujiSmart-1.2.28-Setup-x64.exe`
- `GujiSmart-1.2.28-Portable-x64.exe`

## 1.2.27 - 2026-08-04

### 中文

- 校对模式新增可视化版式编辑：进入“编辑版式”后自动显示清晰底图，可在底图空白处拖拽新建文本框，拖动已有框移动位置，并通过八个边缘/角点控制柄调整宽高；删除、文字编辑与横竖排切换继续沿用原有保存链路。
- OCR 识别出的表格现在可以直接在表格视图中修改单元格、插入/删除行列、合并选区和拆分单元格，保存后同步更新版式、正文和校对内容，不需要编辑表格代码。
- 修复视觉 OCR 在部分豆包 Seed 模型上只返回 reasoning_content、最终 content 为空导致 JSON 解析失败的问题：自动关闭深度思考，兼容重试 JSON/纯文本输出，并保留明确诊断日志。

### English

- Added visual layout editing to proofing mode: entering “Edit layout” automatically shows a clear page underlay, supports drawing new text boxes, moving existing boxes, and resizing them from eight edge/corner handles. Existing delete, text editing, and orientation switching continue to use the same persistence path.
- Recognized tables can now be edited directly in a visual grid: cell text, row/column insertion and deletion, rectangular merge, and cell splitting are supported without editing table JSON or Markdown.
- Fixed visual OCR failures on some Doubao Seed models that returned only `reasoning_content` with an empty final `content`. The client now disables thinking, retries JSON/plain-text responses compatibly, and records an explicit diagnostic when no final answer is returned.

## 1.2.26 - 2026-08-04

### 中文

- 修复大批量 OCR 中“未处理页被批量登记为失败页”的严重问题：补跑预算或服务查询中断后，尚未实际识别的页面会保留为待继续；整本零成功页不再显示为 OCR 完成。再次补跑时还会自动恢复旧版本生成的“第 N 页 OCR 未成功”占位错误，不触碰真实错页或已有正文。
- 为飞桨单页与古籍安全页图路线增加系统故障熔断。Token、网络、限流或服务端故障只会暂停当前文献并保留未处理页，不再把同一个接口错误复制到后续几百页。
- 异步 PDF 状态查询连续失联超过 90 秒时，会在稳健串行模式下自动重新提交当前分片；整本任务停滞则切换为原 PDF 分段处理，已保存分片不重跑，也不再要求用户重启软件才能继续。
- 多次点击错页补跑时，新任务会保持“排队”直到共享 OCR 槽位真正可用，不再提前显示处理中或影响已经运行的文献；单本文献异常也不会中断后续队列。
- 修复错页补跑成功后仍停留在“OCR 待修复”列表的问题；页面事实优先于旧的文献错误提示，成功补跑后会立即刷新列表与智能视图数量。大型文献的整书结构与页码整理继续采用分块、让出事件循环的方式，降低保存末尾失去响应的概率。

#### 下载

- `GujiSmart-1.2.26-Setup-x64.exe`
- `GujiSmart-1.2.26-Portable-x64.exe`

### English

- Fixed a severe bulk-OCR issue where pages that were never actually processed could be recorded as failed. Pages left after a recovery budget or status-query interruption now remain resumable, and a book with zero successful pages can no longer be reported as OCR-complete. Retrying also repairs the exact legacy “page N OCR unsuccessful” placeholders without touching genuine page failures or existing text.
- Added a document-level circuit breaker for Paddle single-page OCR and the safer facsimile page-image route. Token, network, rate-limit, and provider outages pause the document while preserving untouched pages instead of copying one systemic error across hundreds of pages.
- When asynchronous PDF status queries remain unreachable for more than 90 seconds, only the affected chunk is automatically resubmitted under serialized reliability mode. A stalled whole-document job switches to original-PDF page-range chunks, preserving chunks already saved and removing the need to restart the app.
- New failed-page retry requests remain queued until a shared OCR slot actually starts them, instead of appearing active early or disturbing running documents. An unexpected failure in one document no longer terminates the remaining queue.
- Fixed successfully repaired documents remaining in the “OCR repair needed” view. Current page states now override stale document-level error text, and both the list and Smart View counts refresh immediately. Large-document structure and page-number finalization continue in cooperative chunks to reduce end-of-task UI stalls.

#### Downloads

- `GujiSmart-1.2.26-Setup-x64.exe`
- `GujiSmart-1.2.26-Portable-x64.exe`

## 1.2.25 - 2026-08-01

### 中文

- 修复“文件夹”页与“文献库”侧栏显示不同文献数量的问题；文献库保持缓存首屏，随后只读取实时文件夹计数，旧版本遗留的过期数量也会自动校正。
- 文件夹归属、导入、删除和跨项目移动现在按项目合并刷新计数；文件夹计数与智能视图并发刷新时采用字段级合并，不再由旧缓存覆盖新数量，也不会为更新文件夹数量而重算 OCR、向量和标签统计。
- 新增“OCR 待修复”智能视图与实时数量，集中显示存在失败、等待或中断页的文献，便于批量处理错页。
- 文献卡片与右键菜单中的“重新 OCR 错页”和“重新 OCR 整本”现支持多级选择飞桨、大模型以及已配置的具体视觉模型；直接点击仍采用默认方案。
- 单本文献 OCR 失败不再中断后续文献，队列会继续运行并保留失败页供定向补跑。
- 从已连接的 PDF 仓库导入时会保留来源路径；OCR 后自动清理软件内 PDF 时会立即切换到仓库原文，继续提供原图预览与校对能力，无需手动重新连接。
- 旧版本中误标为“仅文本”的文献会按文件哈希与大小在仓库索引中自愈链接，同时修复空索引路径被误当作当前目录的问题。
- 修复外部仓库 PDF 已显示连接但预览生成失败的问题；运行时会恢复读取授权，静默自动恢复仅在真实失败时提示用户。
- 修复 175% 等高显示缩放与窄窗口组合下，图标密度标签分组被弹性压缩、导致分组边界与内部标签重叠的问题。

#### 下载

- `GujiSmart-1.2.25-Setup-x64.exe`
- `GujiSmart-1.2.25-Portable-x64.exe`

### English

- Fixed document-count mismatches between the Folders page and the Library sidebar. The Library still paints immediately from cache, then refreshes only live folder counts so stale values left by older versions repair themselves automatically.
- Folder assignment, import, deletion, and cross-project moves now coalesce project-scoped count refreshes. Folder and smart-view refreshes merge cache fields instead of overwriting each other, without recalculating OCR, vector, or tag statistics just to update folder counts.
- Added an “OCR repair needed” Smart View with a live count, collecting documents that contain failed, pending, or interrupted pages for batch recovery.
- “Retry failed OCR pages” and “Rerun OCR for the full document” on document cards and context menus now provide nested choices for Paddle, vision models, and each configured vision profile; direct activation still uses the default route.
- An OCR failure in one document no longer stops later documents. The queue continues and preserves failed pages for targeted recovery.
- Imports from a connected PDF repository now retain their source paths. When the managed PDF is removed after OCR, the document switches immediately to the repository original and keeps image preview and proofreading available without manual relinking.
- Documents incorrectly left as text-only by older versions can self-heal against the repository index using file hashes and sizes. Empty index paths are no longer mistaken for the current directory.
- Fixed external repository PDFs reporting a valid link while preview generation failed. Runtime read authorization is restored as needed, and silent automatic recovery now notifies users only on genuine failures.
- Fixed icon-density tab groups being flex-compressed under combinations such as 175% display scaling and a narrow window, which could make group boundaries overlap their tabs.

#### Downloads

- `GujiSmart-1.2.25-Setup-x64.exe`
- `GujiSmart-1.2.25-Portable-x64.exe`

## 1.2.24 - 2026-07-30

### 中文

- 恢复 `1.2.0` 之前版本的稳健提交特性：正常时仍按用户设置并发，但所有文献共享同一个服务端任务闸门；一旦返回残缺结果，会临时切换为串行稳健模式完成重试，十分钟后再恢复设置值，避免高并发持续放大错页率。

#### 下载

- `GujiSmart-1.2.24-Setup-x64.exe`
- `GujiSmart-1.2.24-Portable-x64.exe`

### English

- Restored the reliable submission behavior seen before `1.2.0`: normal work still uses the configured concurrency, but all documents share one live-provider gate. Any incomplete result temporarily switches retries to serial reliability mode, returning to the configured limit after ten minutes instead of letting sustained concurrency amplify failed pages.

#### Downloads

- `GujiSmart-1.2.24-Setup-x64.exe`
- `GujiSmart-1.2.24-Portable-x64.exe`

## 1.2.23 - 2026-07-30

### 中文

- 修复异步 PDF 并发识别中一个分片失败后其他 worker 停止领取后续分片的问题；单片失败现在只记录该片，其他页继续识别，全部活动分片收尾后再仅补跑真正未成功的页。
- 文献卡片和右键菜单的 OCR 分组新增“重新 OCR 错页”；只处理失败、待处理或中断页，保留已成功页和人工校对内容，不再需要整本覆盖或逐页重跑。

#### 下载

- `GujiSmart-1.2.23-Setup-x64.exe`
- `GujiSmart-1.2.23-Portable-x64.exe`

### English

- Fixed asynchronous PDF workers abandoning all later chunks after a single chunk failed. A failed chunk is now recorded independently, remaining pages continue, and recovery starts only after active chunks settle, targeting only pages that did not complete.
- Added “Retry failed OCR pages” to document cards and context menus. It retries only failed, pending, or interrupted pages while preserving successful OCR and manually proofed text, avoiding full-book or page-by-page reruns.

#### Downloads

- `GujiSmart-1.2.23-Setup-x64.exe`
- `GujiSmart-1.2.23-Portable-x64.exe`

## 1.2.22 - 2026-07-29

### 中文

- 恢复飞桨异步 PDF 原有的吞吐范围：单本文献分片并发默认 4、最大 8，并在全局设置页提供明确的调整项。
- 新增“超大 PDF 同时处理数”全局设置，默认 2、范围 1-20；仅限制超过 200 MB 或 1000 页的扫描件，并始终受“批大小”总并发约束。
- 将超大 PDF 限流改为独立子窗口，不再通过隐藏限制缩小整个 OCR 文档窗口；普通文献可以继续使用批大小中的剩余槽位。
- OCR 并发设置与 API 配置一样由所有文献项目共享，切换项目不会切换或重置这些参数。
- 修复异步 PDF 服务少返回整页或整段结果时仍把分片标记为完成的问题；残缺分片现在最多重新提交 3 次，只有页数齐全且没有空结果时才允许保存。
- 失败页恢复改为原 PDF 定向补跑后再单页兜底，每批最多处理 100 个失败页且恢复 worker 不超过 2；原 PDF 阶段、单页请求和整轮补跑分别设有 3 分钟、75 秒和 6 分钟上限，超时会结算失败页并继续后续文献。

#### 下载

- `GujiSmart-1.2.22-Setup-x64.exe`
- `GujiSmart-1.2.22-Portable-x64.exe`

### English

- Restored the original Paddle asynchronous PDF throughput range: four chunks per document by default and up to eight, with an explicit global Settings control.
- Added a global heavy-PDF document concurrency setting, defaulting to two with a range of 1-20. It applies only to scans over 200 MB or 1,000 pages and remains bounded by the total batch size.
- Moved heavy-PDF throttling into an independent sub-window so it no longer silently shrinks the entire OCR document window; ordinary documents can use the remaining batch slots.
- OCR concurrency settings are global like API configuration and do not switch or reset with library projects.
- Fixed incomplete asynchronous PDF responses being marked complete when the service omitted individual pages or a trailing range. Incomplete chunks are now resubmitted up to three times and are persisted only when every expected page has a non-empty result.
- Changed failed-page recovery to targeted original-PDF ranges followed by single-page fallback, processing up to 100 failed pages per targeted batch with at most two recovery workers. Original-PDF recovery, each page request, and the full recovery round now stop after three minutes, 75 seconds, and six minutes respectively, settle remaining failures, and continue the batch.

#### Downloads

- `GujiSmart-1.2.22-Setup-x64.exe`
- `GujiSmart-1.2.22-Portable-x64.exe`

## 1.2.21 - 2026-07-29

### 中文

- 修复从设置页切换或新建文献项目时直接卸载未保存表单的问题；项目切换现在沿用统一的保存/放弃确认，OCR、AI、向量等 API 配置继续由所有文献项目共享。
- 恢复受控的 OCR 吞吐量：异步 PDF 默认同时处理 2 个分块、最多 4 个；超过 200 MB 或 1000 页的大型扫描文献不再把整个队列压成单本文献运行，而是使用最多 2 本的独立限流窗口。
- 保留 OCR 任务去重、取消释放、服务端繁忙重试、分块结果串行保存和大文件内存保护，避免用无上限并发换取速度。

#### 下载

- `GujiSmart-1.2.21-Setup-x64.exe`
- `GujiSmart-1.2.21-Portable-x64.exe`

### English

- Fixed project switching and creation silently unmounting unsaved Settings forms. Project changes now use the shared save/discard guard, while OCR, AI, embedding, and other API configuration remains global across library projects.
- Restored bounded OCR throughput: asynchronous PDFs now process two chunks by default with a maximum of four, and scans over 200 MB or 1,000 pages use a two-document window instead of serializing the entire queue.
- Preserved OCR task deduplication, cancellation release, remote queue retry, serialized chunk-result saves, and large-file memory guards instead of using unbounded concurrency.

#### Downloads

- `GujiSmart-1.2.21-Setup-x64.exe`
- `GujiSmart-1.2.21-Portable-x64.exe`

## 1.2.20 - 2026-07-29

### 中文

#### 批量永久删除写锁与 OCR 恢复

- 根据数据库占用监视的现场信息，确认同一进程内的后台永久删除在首批 `0/N` 阶段长期占用 SQLite 写锁，导致 OCR 入队、取消、文件夹操作和智能视图刷新依次超时；问题不是用户数据库损坏，也不是旧版本外部进程持锁。
- 修复 OCR 历史的退化级联删除：先通过已有的 `run_id` 索引分块清理 OCR 产物，再显式删除页尝试和运行记录，避免未索引的 `attempt_id` / `page_id` 外键让 SQLite 为每一页重复扫描整张 OCR 历史表。
- 页面所有子数据清理完成后，不再执行冗余的旧库外键全表复查；向量、OCR、全文索引、AI、翻译、标签、项目关系和文献主记录仍会完整物理删除，不改为仅隐藏或软删除。
- 删除 worker 的普通写入批次由 2,000 行缩小到 500 行，向量 BLOB、OCR 产物和页面等大负载表缩小到 100 行，FTS 清理缩小到 250 行，使 OCR、导入等前台写入能够在批次间取得写锁。
- 删除 worker 连接关闭默认的 WAL 自动检查点，避免提交路径额外承担检查点 I/O；进度新增向量、全文检索、OCR、AI/翻译、页面和主记录阶段，数据库占用监视可直接显示当前清理位置。
- 扩充真实 SQLite worker 回归：在缺少 OCR `attempt_id` 索引、保留其他文献 OCR 历史以及 320 篇 / 32,000 条向量的条件下，验证删除完成、前台写入可穿插、外键无残留且 Electron 主线程持续响应。

#### 下载

- `GujiSmart-1.2.20-Setup-x64.exe`
- `GujiSmart-1.2.20-Portable-x64.exe`

### English

#### Bulk Permanent-Delete Writer Locks and OCR Recovery

- Used the database occupancy report to confirm that the in-process permanent-delete worker held the SQLite writer during the initial `0/N` batch, causing OCR enqueue/cancel, folder actions, and Smart View refreshes to time out. The incident was not database corruption or an external older process.
- Replaced the regressed OCR cascade path with indexed, layered cleanup: OCR artifacts are drained in bounded batches through `run_id` before page attempts and run records are removed, avoiding repeated full-history scans through unindexed `attempt_id` and `page_id` foreign keys.
- After all page children are explicitly cleaned, page removal skips redundant legacy foreign-key rescans. Vectors, OCR history, full-text indexes, AI and translation data, tags, project memberships, and document rows remain fully and physically removed.
- Reduced ordinary delete-worker statements from 2,000 to 500 rows, large vector/OCR/page payload statements to 100 rows, and FTS statements to 250 rows so foreground OCR and import writers can acquire SQLite between chunks.
- Disabled connection-local WAL auto-checkpointing in the delete worker and added stage-level progress for vector, search, OCR, AI/translation, page, and final record cleanup so occupancy reports identify the active phase.
- Expanded real SQLite worker coverage for a missing OCR attempt index, preserved unrelated OCR history, and 320 documents with 32,000 vectors while checking interleaved foreground writes, foreign-key integrity, and Electron main-thread responsiveness.

#### Downloads

- `GujiSmart-1.2.20-Setup-x64.exe`
- `GujiSmart-1.2.20-Portable-x64.exe`

## 1.2.19 - 2026-07-29

### 中文

#### 数据库写锁与后台队列诊断

- 设置的“数据管理”新增数据库占用监视，每 2 秒以独立工作线程进行一次无等待 SQLite 写锁探测；探测不会读取正文、标题、文件路径或密钥，也不会阻塞 Electron 主线程。
- 占用状态明确区分“写锁可用”“已确认内部持锁任务”“内部任务疑似占用”“未归属写锁”和“探测失败”。SQLite 无法提供外部持锁者名称时，界面会如实标明可能来自另一个 GujiSmart、旧版本进程或未登记连接，不再笼统显示 `database is locked`。
- 批量永久删除从提交起登记队列状态，显示文献数量、排队/等待/运行阶段、已完成数量和持续时间；后续删除被旧任务挡住时，可以直接看到前序任务仍在运行，而不会误以为新任务持有数据库锁。
- OCR 入队、OCR 取消、文件夹删除、全文索引、WAL 检查点和普通前台写事务均登记业务名称与锁等待；面板保留最近锁等待及其恢复/失败结果，并支持一键复制不含文献内容的占用信息供远程排查。
- 新增真实双连接锁竞争回归：验证写锁空闲、外部连接持锁、释放后恢复，以及删除任务与锁等待记录的完整诊断链路。

#### 下载

- `GujiSmart-1.2.19-Setup-x64.exe`
- `GujiSmart-1.2.19-Portable-x64.exe`

### English

#### Database Writer-Lock and Background Queue Diagnostics

- Added a database occupancy monitor under Data Management. A dedicated worker performs a non-waiting SQLite writer-lock probe every two seconds without reading document content, titles, file paths, or credentials and without blocking Electron's main thread.
- The UI now distinguishes an available writer, a confirmed internal owner, a correlated internal candidate, an unattributed writer lock, and a probe failure. When SQLite cannot name an external owner, the monitor explicitly reports a possible second GujiSmart, older-version process, or unregistered connection instead of flattening every case into `database is locked`.
- Permanent bulk deletes are registered from submission onward with queue, wait, and running states, document counts, completed progress, and elapsed time. A later delete waiting behind an older job is now visible as queued rather than misidentified as the lock owner.
- OCR enqueue/cancel, folder deletion, search indexing, WAL checkpoints, and ordinary foreground write transactions now publish diagnostic activity names and lock waits. Recent recovered/failed waits are retained, and the safe occupancy report can be copied for remote troubleshooting.
- Added a real two-connection lock regression covering available, externally occupied, and released writer states plus delete activity and lock-wait recording.

#### Downloads

- `GujiSmart-1.2.19-Setup-x64.exe`
- `GujiSmart-1.2.19-Portable-x64.exe`

## 1.2.18 - 2026-07-29

### 中文

#### OCR 永久等待与数据库写入优先级

- 修复导入后自动 OCR 与手动“继续 OCR”同时处理同一篇文献时互相占用“文献槽位”和“全局并发槽位”，导致界面长期显示 `0 篇处理中，1 篇等待` 或 `1 篇处理中`、但页数始终不增长的问题。自动恢复现在必须先取得文献所有权，再申请全局 OCR 并发位，不再形成循环等待。
- 手动 OCR、导入后自动 OCR 和旧版批处理恢复现在共用同一套按文献串行调度。同一篇文献不会被多条队列重复识别；其他文献仍可按设置并发处理。自动队列取得任务后还会重新核对持久化租约，已被取消或替代的旧任务不会重新启动；文献已完整识别时会直接结清旧队列项。
- 取消单篇或全部 OCR 时，即使远端请求不响应中止信号，也会立即释放全局并发位和按文献占用，后续 OCR 不再被旧请求永久挡住。晚到的旧请求继续受取消信号保护，不能覆盖新任务结果。
- 新增前台数据库写入优先级协调：OCR 入队、取消、刷新等写入正在等待时，后台永久删除 worker 会在下一条删除语句前暂停，待前台事务完成后再继续。物理删除范围不变，向量、全文索引、标签、摘录、项目关系和原文文件仍会完整清理。
- 普通界面启用单实例保护，避免旧版本或重复启动的第二个主进程同时写入同一 SQLite 数据库；再次启动会唤醒已有窗口。无界面的 MCP 模式保持独立运行方式。
- 新增同文献串行、不同文献并发、强制取消释放槽位、删除 worker 前台写入优先级和真实双连接锁竞争回归测试。

#### 下载

- `GujiSmart-1.2.18-Setup-x64.exe`
- `GujiSmart-1.2.18-Portable-x64.exe`

### English

#### Permanent OCR Waiting and Foreground Database Priority

- Fixed a circular wait between import-auto OCR and manual “Continue OCR” for the same document. Automatic recovery now acquires document ownership before requesting a global OCR slot, so the UI no longer remains indefinitely at `0 processing, 1 waiting` or `1 processing` without page progress.
- Manual OCR, import-auto OCR, and legacy batch recovery now share per-document serialization. The same document cannot be processed by multiple queue paths while different documents retain configured concurrency. Claimed automatic tasks revalidate their persisted lease, and already completed documents settle stale queue items without duplicate OCR.
- Canceling one or all OCR tasks now releases both the global slot and document ownership even when a remote request ignores abort. Late work remains guarded by its abort signal and cannot overwrite a newer run.
- Added foreground database writer priority. While OCR enqueue, cancellation, or another foreground transaction is waiting, the permanent-delete worker pauses before its next delete statement and resumes after the foreground commit. Deletion coverage remains complete for vectors, full-text indexes, tags, excerpts, project relations, and source files.
- Added single-instance protection for the desktop UI so an older or duplicate main process cannot write the same SQLite database concurrently. A second launch focuses the existing window; headless MCP mode remains independent.
- Added regressions for same-document serialization, cross-document concurrency, forced release of hung OCR slots, delete-worker writer priority, and real two-connection lock contention.

#### Downloads

- `GujiSmart-1.2.18-Setup-x64.exe`
- `GujiSmart-1.2.18-Portable-x64.exe`

## 1.2.17 - 2026-07-29

### 中文

#### OCR 队列写锁与删除并发

- 修复 `1.2.16` 中 OCR 已显示入队进度、但实际持久化仍提示 `documents:batchOcr: database is locked`，继而把文献标记为“识别失败 / 处理失败”的问题。
- OCR 可恢复任务、批处理队列和文献排队状态现在在同一个真正持有 SQLite 写锁的事务中原子写入；不再先取得并释放写锁、随后才执行多次同步写入，从根源上关闭删除 worker 重新抢锁的竞态窗口。
- OCR 开始和完成时的可恢复任务状态也改为异步等待写入机会，数据库被删除、导入或其他后台任务短暂占用时不会直接中断 OCR。
- 数据库异步写入检查间隔由 100ms 缩短为 25ms，大批量删除每 25 篇主动让出 150ms 的前台写入窗口，避免 OCR、导入、文件夹操作和状态刷新长期错过锁释放时机。删除范围保持不变，数百篇删除只增加少量公平调度时间。
- 新增真实双连接写锁集成测试：一个连接持有写锁时，OCR 队列等待且界面事件循环继续运行；锁释放后任务记录与文献状态同时成功落库。

#### 下载

- `GujiSmart-1.2.17-Setup-x64.exe`
- `GujiSmart-1.2.17-Portable-x64.exe`

### English

#### OCR Queue Writer Locks and Concurrent Deletion

- Fixed `1.2.16` showing OCR queue progress but still failing persistence with `documents:batchOcr: database is locked`, which then marked the document as recognition and processing failed.
- Recoverable OCR tasks, legacy batch rows, and document queue state are now written atomically inside the same transaction while its SQLite writer lock remains held. The previous acquire-release probe followed by several synchronous writes no longer leaves a race for the deletion worker to reclaim the lock.
- Recoverable task transitions at OCR start and completion now also wait asynchronously for a writer opportunity, so brief contention from deletion, import, or another background task does not abort OCR.
- Asynchronous writer polling now runs every 25ms instead of 100ms, while large deletion yields a 150ms foreground writer window after each 25-document batch. This prevents OCR, import, folder operations, and status refresh from repeatedly missing lock-release windows. Deletion coverage is unchanged, with only a small fairness delay for large batches.
- Added a real two-connection writer-lock integration test: OCR queue persistence waits without blocking the event loop, then commits task and document state together after the competing writer releases the lock.

#### Downloads

- `GujiSmart-1.2.17-Setup-x64.exe`
- `GujiSmart-1.2.17-Portable-x64.exe`

## 1.2.16 - 2026-07-29

### 中文

#### OCR 重试即时入队与锁等待

- 修复点击“继续 OCR”或“重新 OCR”后只显示顶部“正在重新处理”，文献没有进度条、没有“停止全部 OCR”，也迟迟未进入 OCR 队列的问题。
- OCR 重试不再在入队前额外等待文献状态写入和详情读取；当前文献使用原有 OCR 引擎直接提交，完整队列状态由主进程统一持久化。
- 前端会立即显示“正在加入 OCR 队列”、0% 进度和停止入口；主进程也会先发布可取消的排队状态，再异步等待 SQLite 写入机会。数据库正被导入、删除或其他任务占用时，界面仍保持响应。
- 队列写入成功后会原子清除旧的重试计数和错误时间；写入失败会释放内存中的排队占位并显示明确原因，不再留下无法取消的假队列状态。
- 保留原有断点恢复、OCR 引擎选择、批量并发、页图准备和结果保存逻辑，不减少 OCR 功能。

#### 下载

- `GujiSmart-1.2.16-Setup-x64.exe`
- `GujiSmart-1.2.16-Portable-x64.exe`

### English

#### Immediate OCR Retry Queueing and Writer-Lock Waiting

- Fixed “Continue OCR” or “Retry OCR” showing only the top processing notice while no document progress bar, cancel-all action, or visible OCR queue entry appeared.
- OCR retry no longer waits for a separate document status write and detail read before enqueueing. It submits with the document's existing OCR engine, while the main process persists the complete queue state.
- The renderer now immediately shows “Joining OCR queue,” 0% progress, and a stop action. The main process also publishes a cancellable queued state before asynchronously waiting for a SQLite writer opportunity, keeping the interface responsive while imports, deletion, or another task is writing.
- Successful queue persistence atomically clears stale retry counters and timestamps. Failed persistence releases in-memory queue reservations and reports the reason instead of leaving an uncancellable phantom queue state.
- Existing restart recovery, OCR engine selection, batch concurrency, page-image preparation, and result persistence behavior remain intact.

#### Downloads

- `GujiSmart-1.2.16-Setup-x64.exe`
- `GujiSmart-1.2.16-Portable-x64.exe`

## 1.2.15 - 2026-07-29

### 中文

#### 大批量删除锁死、进度与退出恢复

- 修复永久删除数百至上千篇文献时，删除 worker 在真正处理文献前为整座数据库同步创建多组索引，长时间独占 SQLite 写锁，继而导致删除无进度、OCR 停止、智能视图刷新失败、文件夹删除失败和文献详情无法打开的问题。正常删除不再执行全库建索引。
- OCR 记录现在沿数据库已有的 `ocr_runs -> attempts -> artifacts` 索引关系级联清理，向量、全文索引、标签、摘录、项目关系及原文文件仍按原有永久删除语义完整清除，不阉割删除范围。
- 大批量删除继续使用独立 worker 和 25 篇一批的事务边界，并在批次之间短暂释放写入机会，让 OCR、导入和前台状态保存能够继续推进。
- 新增可见的后台删除进度，显示等待、准备、已完成篇数、原文清理、完成或失败状态；失败后先恢复未删除文献，再刷新列表。
- 打开文献详情、轻量详情和阅读窗口时，最近打开时间改为后台尽力写入。即使另一个任务短暂持有写锁，文献内容仍可正常读取。
- 退出软件时优先终止删除 worker，再等待 OCR、导入等任务保存状态；未完成且已标记为删除中的文献会在下次启动继续恢复，不再让退出长期卡死。

#### 下载

- `GujiSmart-1.2.15-Setup-x64.exe`
- `GujiSmart-1.2.15-Portable-x64.exe`

### English

#### Bulk-Delete Lockups, Progress, and Shutdown Recovery

- Fixed bulk permanent deletion creating several whole-library indexes before processing documents. That schema write could monopolize SQLite and stall deletion progress, OCR, Smart View refresh, folder deletion, and document detail loading. Normal deletion no longer performs global index creation.
- OCR history now cascades through the existing indexed `ocr_runs -> attempts -> artifacts` relations. Vectors, full-text indexes, tags, excerpts, project memberships, and source files retain their complete permanent-delete semantics.
- Bulk deletion remains isolated in a worker with 25-document transaction boundaries and now leaves a short writer opportunity between batches so OCR, imports, and foreground state updates can continue.
- Added visible background deletion progress for queued, preparing, completed-count, source-file cleanup, completion, and failure states. Failed rows are restored before the library refreshes.
- Document detail, lightweight detail, and reading-window loads now record recent-open timestamps on a best-effort background path, so content reads remain available during brief writer contention.
- Application shutdown now terminates delete workers before OCR and import runtimes persist their state. Interrupted rows remain recoverable on the next start instead of keeping the application stuck during exit.

#### Downloads

- `GujiSmart-1.2.15-Setup-x64.exe`
- `GujiSmart-1.2.15-Portable-x64.exe`

## 1.2.14 - 2026-07-29

### 中文

#### 永久删除写锁与中断导入恢复

- 修复永久删除或批量永久删除在真正进入后台队列之前，因同步刷新项目侧栏缓存而直接提示 `documents:deleteBatch: database is locked`、导致文献根本无法删除的问题。删除入口现在只进行异步读取，删除标记、项目缓存失效和完整清理统一在后台写入队列中依次执行。
- 删除请求会在数据库被导入、OCR 或其他任务短暂占用时异步等待，不阻塞 Electron 主进程；向量、OCR、全文索引、标签、摘录、项目关系和原文文件仍按原有永久删除语义完整清理。
- 修复中断导入后把已经处理完成的文件名继续保存为“待重新授权”，从而反复要求重新选择、选择后却显示“已加入导入队列：0 个文件”的问题。
- 重新授权大目录时，即使前一个扫描批次没有找到目标文件也会继续扫描；全部目标已匹配后会及时停止，不再无意义扫描整个目录。选择不匹配时会明确提示重新选择原文件或包含它的目录。
- 重新授权提示新增“放弃任务”。它只移除未完成的断点续传记录，不会删除已导入文献、原文、OCR 或其他数据。
- 修复手动或自动刷新智能视图时，为了保存统计快照而同步争抢 SQLite 写锁，导致提示“智能视图状态刷新失败”的问题。统计读取现在异步执行，快照写入在后台合并并重试；即使 OCR、导入或删除正在写库，刷新结果也能先正常显示。
- 修复取消单篇 OCR 时，任务已经收到终止信号但持久化取消状态被 SQLite 写锁拦截，导致提示 `ocr:cancelDocument: database is locked` 的问题。现在会先立即中止运行和释放 OCR 槽位，再异步等待写锁，将任务队列、文献和页面状态原子保存。
- “取消全部 OCR”同步使用非阻塞写锁等待，避免任务在当前界面看似取消、重启后却又被恢复。

#### 下载

- `GujiSmart-1.2.14-Setup-x64.exe`
- `GujiSmart-1.2.14-Portable-x64.exe`

### English

#### Permanent-Deletion Writer Lock and Interrupted Import Recovery

- Fixed permanent and batch deletion failing before reaching the background queue because synchronous project-cache invalidation surfaced `documents:deleteBatch: database is locked`. The submission path is now read-only and asynchronous; delete markers, project-cache invalidation, and complete cleanup run serially on the background writer queue.
- Delete requests now wait asynchronously while import, OCR, or another task briefly owns SQLite's writer lock without blocking Electron's main process. Vectors, OCR, full-text indexes, tags, excerpts, project memberships, and source files retain their complete permanent-delete semantics.
- Fixed completed file names remaining in interrupted-import authorization snapshots, which caused repeated reauthorization prompts followed by “0 files added to the import queue.”
- Directory reauthorization now continues after empty intermediate scan batches and stops as soon as every requested file is matched. A completed but unmatched selection now gives an actionable explanation.
- Added a “Discard task” action that removes only the stale resume record; already imported documents, source files, OCR, and all other data are preserved.
- Fixed manual and automatic Smart View refreshes competing synchronously for SQLite's writer lock merely to persist a count snapshot. Count reads are now asynchronous, while snapshot writes are coalesced and retried in the background so current results can render while OCR, imports, or deletion are writing.
- Fixed single-document OCR cancellation aborting the live task but then surfacing `ocr:cancelDocument: database is locked` before its cancellation state could be persisted. The live request and OCR slot are released first, followed by an asynchronously acquired transaction that atomically updates task, document, and page state.
- “Cancel all OCR” now uses the same nonblocking writer-lock path so canceled work cannot silently return after restart.

#### Downloads

- `GujiSmart-1.2.14-Setup-x64.exe`
- `GujiSmart-1.2.14-Portable-x64.exe`

## 1.2.12 - 2026-07-29

### 中文

#### 文件夹删除写锁恢复

- 修复 OCR、导入、批量删除或后台数据库任务持有 SQLite 写锁时，删除文件夹直接提示 `database is locked` 的问题。
- 文件夹删除现在会异步等待写锁释放，等待期间窗口和其他交互保持响应；获得写锁后，解除文件夹归属、将直接子文件夹移到根层并删除目标文件夹仍在同一事务内原子完成。
- 删除文件夹仍只删除文件夹及其归属关系，不会删除文件夹中的文献、OCR、向量或原文文件。
- 删除完成后的 WAL 检查点改为延迟后台执行，避免刚释放写锁后再次同步阻塞 Electron 主进程。

#### 下载

- `GujiSmart-1.2.12-Setup-x64.exe`
- `GujiSmart-1.2.12-Portable-x64.exe`

### English

#### Folder-Deletion Writer-Lock Recovery

- Fixed folder deletion surfacing `database is locked` while OCR, imports, bulk deletion, or another background database task owns SQLite's writer lock.
- Folder deletion now waits asynchronously for the writer lock while the window and other interactions remain responsive. Once acquired, detaching document memberships, moving direct child folders to the root, and deleting the target folder still complete atomically in one transaction.
- Deleting a folder continues to remove only the folder and its memberships; documents, OCR, vectors, and source files are preserved.
- The post-delete WAL checkpoint is now deferred to the background instead of synchronously blocking Electron's main process immediately after the writer lock is released.

#### Downloads

- `GujiSmart-1.2.12-Setup-x64.exe`
- `GujiSmart-1.2.12-Portable-x64.exe`

## 1.2.11 - 2026-07-28

### 中文

#### 批量导入后的 OCR 队列恢复

- 修复一次导入几十本文献时，自动 OCR 必须等全部导入和大库列表刷新结束后才启动的问题。现在每个已完成的导入小批次都会先完整持久化，再立即启动 OCR，后续文献可继续导入。
- 修复旧版在项目后台恢复与导入任务同时发生时，OCR 任务已进入错误状态、后续文献却仍被追加为排队状态，导致重启或换版本后一直显示“待 OCR”的问题；项目恢复时会自动重新打开这类遗留任务并继续处理。
- 文献写入持久化 OCR 队列后会立即显示“已入队”，无需等待 worker 真正领取任务才更新界面状态。
- 保留全局 OCR 文档窗口与大型 PDF 单本处理限制。批量任务可持续推进，但不会把几十本文献无上限地同时提交给 OCR 服务。

#### 下载

- `GujiSmart-1.2.11-Setup-x64.exe`
- `GujiSmart-1.2.11-Portable-x64.exe`

### English

#### OCR Queue Recovery After Bulk Imports

- Fixed automatic OCR waiting for every imported book and the final large-library refresh before it could start. Each completed import batch is now persisted as a self-contained task and starts immediately while later files continue importing.
- Fixed a legacy race where project background recovery could start a still-growing import task, leave the job in an error state, and then append more queued documents that were never selected after restart or upgrade. Project recovery now reopens these stranded jobs and resumes their queued documents.
- Documents now become visibly queued as soon as they are persisted to the OCR task instead of waiting for a worker claim.
- Preserved the global OCR document window and single-heavy-PDF limit, so bulk work continues without submitting dozens of books to the OCR service without bounds.

#### Downloads

- `GujiSmart-1.2.11-Setup-x64.exe`
- `GujiSmart-1.2.11-Portable-x64.exe`

## 1.2.10 - 2026-07-28

### 中文

#### 批量删除吞吐与写锁恢复

- 永久删除改为单一后台写入队列：连续提交多批删除时，界面会立即移除所选文献，数据库标记和物理清理依次执行，不再让两个删除任务争抢 SQLite 写锁并向用户显示 `database is locked`。
- 删除状态写入遇到 OCR、导入等短暂占锁时改为异步等待重试，Electron 主进程仍可处理窗口与交互；SQLite 的向量、OCR、全文索引及其他关联数据仍会完整清理。
- 后台 worker 的文献批次由 4 篇提升到 25 篇，关联行批次由 80 条提升到 2,000 条；全文索引删除由逐条命令改为批量 `INSERT ... SELECT`，显著减少事务和 WAL 提交次数。
- 在删除 worker 中按需补齐 OCR 产物、翻译上下文和研究证据等外键子表索引，避免删除父记录时反复全表扫描；索引创建不占用软件启动主线程。
- 新增真实写锁恢复测试和大批量向量删除压力回归。自动化夹具中 320 篇文献及 32,000 条向量记录约 0.25 秒完成清理，同时主进程心跳持续响应。

#### 下载

- `GujiSmart-1.2.10-Setup-x64.exe`
- `GujiSmart-1.2.10-Portable-x64.exe`

### English

#### Bulk-Deletion Throughput and Writer-Lock Recovery

- Serialized permanent deletion through one background writer queue. Consecutive submissions disappear from the UI immediately, while database markers and physical cleanup run in order instead of competing for SQLite's writer lock and surfacing `database is locked`.
- Delete-state writes now wait and retry asynchronously when OCR, import, or another short write temporarily owns the database. Electron's main process remains responsive while vectors, OCR, full-text indexes, and all other related data are still cleaned completely.
- Increased worker batches from 4 to 25 documents and relation drains from 80 to 2,000 rows. Full-text index cleanup now uses batched `INSERT ... SELECT` delete commands to eliminate thousands of small transactions and WAL commits.
- Added delete-time child-key indexes for OCR artifacts, translation contexts, and research evidence inside the worker, preventing repeated full-table scans without moving index creation onto the startup main thread.
- Added a real writer-lock recovery test and a high-volume vector deletion regression. The automated fixture cleans 320 documents and 32,000 vector rows in about 0.25 seconds while Electron main-process heartbeats continue.

#### Downloads

- `GujiSmart-1.2.10-Setup-x64.exe`
- `GujiSmart-1.2.10-Portable-x64.exe`

## 1.2.9 - 2026-07-28

### 中文

#### 批量删除无响应修复

- 修复批量永久删除中的 SQLite `rowid` 字段名兼容问题：部分关联表会把未显式命名的 `rowid` 返回为主键字段，旧代码因此反复读取同一批记录而无法完成；现在所有分批清理都使用稳定别名，重启后也能继续完成此前卡住的删除任务。
- 将向量、OCR、全文索引及其他关联数据的完整删除流水线移到独立数据库 worker。即使用户库中的某条 SQLite 清理语句耗时较长，Electron 主进程和窗口仍保持响应。
- 增加真实 worker 压力回归：用故意变慢的同步 SQLite 删除语句验证主线程心跳持续运行，并覆盖向量行、标签关系、项目关系和最终文献记录的完整清理。

#### 下载

- `GujiSmart-1.2.9-Setup-x64.exe`
- `GujiSmart-1.2.9-Portable-x64.exe`

### English

#### Responsive Bulk-Deletion Recovery

- Fixed SQLite `rowid` result-name handling during batched permanent deletion. Some relation tables returned an implicit rowid under the primary-key column name, causing the old loop to repeatedly select the same rows forever. Every row drain now uses an explicit stable alias, including startup recovery of already-stuck deletions.
- Moved the complete vector, OCR, full-text index, and related-data deletion pipeline to a dedicated database worker. A slow synchronous SQLite cleanup statement can no longer block Electron's main process or freeze the window.
- Added a real worker stress regression that deliberately slows a synchronous SQLite delete while verifying continuous main-thread heartbeats and complete cleanup of vector rows, tags, project relations, and document records.

#### Downloads

- `GujiSmart-1.2.9-Setup-x64.exe`
- `GujiSmart-1.2.9-Portable-x64.exe`

## 1.2.8 - 2026-07-28

### 中文

#### 大批量永久删除恢复

- 修复一次永久删除数百篇文献后，向量 BLOB、OCR 记录和其他关联数据由 SQLite 主线程级联清理，导致窗口长时间无响应的问题；现在会按小批次清理并在批次之间让出事件循环。
- 自动 WAL 检查点改由数据库工作线程执行，批量删除期间暂停自动检查点，避免重启后恢复删除任务与数据库检查点同时争用主线程。
- 已中断的永久删除会跨项目继续完成，不再因为用户重启后选择了其他项目而残留在“正在删除”状态。

#### 下载

- `GujiSmart-1.2.8-Setup-x64.exe`
- `GujiSmart-1.2.8-Portable-x64.exe`

### English

#### Bulk Permanent-Deletion Recovery

- Fixed long window hangs after permanently deleting hundreds of documents. Vector BLOBs, OCR records, and other related rows are now drained in small yielding batches before the final document rows are removed.
- Moved automatic WAL checkpoints to the database worker and suppresses them while a bulk delete is active, preventing startup delete recovery and checkpoints from competing on Electron's main thread.
- Interrupted permanent deletions now resume across projects instead of remaining stuck when the user opens a different project after restarting.

#### Downloads

- `GujiSmart-1.2.8-Setup-x64.exe`
- `GujiSmart-1.2.8-Portable-x64.exe`

## 1.2.7 - 2026-07-28

### 中文

#### 文献移除与智能视图同步

- 文献删除拆分为“从当前项目移除”和“从总库永久删除”：项目移除只解除当前项目关联并清理项目专属整理数据，PDF、OCR、校对、向量及其他项目中的同一文献保持不变；永久删除仍会从所有项目删除完整文献数据。
- 单篇操作、右键菜单和批量处理均提供两种删除方式，并使用独立确认说明避免误删。
- 修复导入文献后智能视图计数仍显示旧状态的问题；导入、OCR 和向量状态变化会合并为约 5 秒一次的轻量项目统计刷新，避免重复执行完整侧栏统计。
- 智能视图标题增加手动刷新按钮；项目或筛选范围变化时会取消旧刷新任务，避免过期状态写回当前界面。

#### 下载

- `GujiSmart-1.2.7-Setup-x64.exe`
- `GujiSmart-1.2.7-Portable-x64.exe`

### English

#### Project Removal and Smart View Sync

- Split document removal into “remove from current project” and “permanently delete from library.” Project removal only detaches the active project and clears project-specific organization data while preserving PDFs, OCR, proofreading, vectors, and memberships in other projects; permanent deletion still removes the complete document from every project.
- Added both removal choices to single-document actions, context menus, and batch actions, with distinct confirmation text to reduce accidental deletion.
- Fixed stale Smart View counts after imports. Import, OCR, and embedding status changes now coalesce into a lightweight project-scoped refresh about once every five seconds instead of rebuilding all sidebar statistics.
- Added a manual Smart View refresh button; stale scheduled refreshes are canceled when the active project or list scope changes.

#### Downloads

- `GujiSmart-1.2.7-Setup-x64.exe`
- `GujiSmart-1.2.7-Portable-x64.exe`

## 1.2.6 - 2026-07-28

### 中文

#### 项目进入与后台维护响应

- 将进入项目后自动执行的数据库完整诊断移到独立只读 worker，保留自动升级提示、设置页诊断和导出诊断功能，同时避免页面大字段与外置文件扫描阻塞 Electron 主进程。
- 大库保护现在同时按数据库文件、WAL 体积、页面数和检索段数判断；体积较大但页面数不多的文献库不再于启动 45 秒后自动执行全库维护。
- 数据库诊断复用同一次页面大字段统计，不再为了存储分层重复扫描整库。

#### 下载

- `GujiSmart-1.2.6-Setup-x64.exe`
- `GujiSmart-1.2.6-Portable-x64.exe`

### English

#### Responsive Project Entry and Background Maintenance

- Moved automatic full database diagnostics to a read-only worker, preserving upgrade prompts, settings diagnostics, and diagnostic exports without blocking Electron's main process.
- Large-library protection now considers database and WAL bytes in addition to page and search-segment counts, so byte-heavy libraries no longer run full automatic maintenance 45 seconds after startup.
- Reuses one page-payload statistics pass per diagnostic instead of scanning the same large tables twice.

#### Downloads

- `GujiSmart-1.2.6-Setup-x64.exe`
- `GujiSmart-1.2.6-Portable-x64.exe`

## 1.2.5 - 2026-07-27

### 中文

#### 项目选择首屏响应

- 优化从启动软件到项目选择页可操作之间的顿卡：项目选择页改为独立轻量入口，完整工作区、Ant Design 和各业务模块仅在选择或新建项目后加载。
- 所选项目直接作为工作区初始状态传入，避免完整界面加载后重复读取项目与闪回选择页；项目新建、切换、恢复任务和单库隔离逻辑保持不变。
- 在约 835 MB 的真实数据库副本上，项目选择页稳定可操作时间由约 2.3-2.6 秒降至约 0.84-0.96 秒；首屏 JavaScript 由约 1.48 MB 降至约 166 KB。

#### 下载

- `GujiSmart-1.2.5-Setup-x64.exe`
- `GujiSmart-1.2.5-Portable-x64.exe`

### English

#### Responsive Project Selection Startup

- Moved the project selection screen into a lightweight entry so the full workspace, Ant Design, and feature modules load only after a project is selected or created.
- Passes the selected project directly into the workspace initial state, avoiding a duplicate project fetch and project-gate flash while preserving project creation, switching, recovery, and single-library isolation behavior.
- On an approximately 835 MB real database copy, stable project-gate readiness improved from about 2.3-2.6 seconds to about 0.84-0.96 seconds, while initial JavaScript dropped from about 1.48 MB to about 166 KB.

#### Downloads

- `GujiSmart-1.2.5-Setup-x64.exe`
- `GujiSmart-1.2.5-Portable-x64.exe`

## 1.2.4 - 2026-07-27

### 中文

#### 项目选择与新建响应

- 修复主窗口显示后立即执行全库启动恢复，导致用户虽然看到项目选择页，但点击已有项目或新建项目后主进程长时间无响应的问题。
- 启动恢复改为项目成功进入后再等待 15 秒启动，并在各个有界恢复阶段之间主动让出事件循环；同一会话只执行一次，不会随着后续项目切换重复运行。
- 项目切换不再无意义地把侧栏统计缓存标记为需要重建；大库发生真实数据变化时保留旧统计快照，不再自动触发可能阻塞界面的全库计数。
- 选择项目改为按项目主键读取，不再为了返回一个项目而聚合全部项目；新建空项目直接返回创建结果，项目数量刷新移到进入工作区之后异步执行。
- 新增 20,000 篇文献项目压力回归及真实 Electron 操作回归，覆盖启动页选择、新建并进入、再次切换项目以及原有共享、复制、转移和隔离功能。

#### 下载

- `GujiSmart-1.2.4-Setup-x64.exe`
- `GujiSmart-1.2.4-Portable-x64.exe`

## 1.2.3 - 2026-07-27

### 中文

#### 标签栏显示比例响应

- 修复 Windows 显示比例或 Electron 页面缩放变化后，标签栏仍沿用旧槽位宽度、无法自动压缩并导致右侧标签移出可视区域的问题。
- 同时监听窗口尺寸、可视视口与显示分辨率变化，并为 Electron 偶发漏发缩放事件的情况增加轻量 DPI 检测；仅在 DPI 实际变化时触发重新排版。
- 缩放后分阶段复测标签栏最终宽度，兼容 Chromium 视口延迟更新；保留 1.2.2 的分组边界约束，标签不会重叠或被分组遮盖。
- 扩充真实 Chromium 回归测试，覆盖 100%、125%、150%、175% 显示比例来回切换以及多分组、折叠分组和普通标签共存的布局。

#### 下载

- `GujiSmart-1.2.3-Setup-x64.exe`
- `GujiSmart-1.2.3-Portable-x64.exe`

## 1.2.2 - 2026-07-27

### 中文

#### 标签分组响应式布局

- 修复应用从全屏切换到较小窗口后，展开分组中的标签越过分组边界并与后续分组或标签重叠的问题。
- 顶部标签栏现在统一计算分组按钮、分组内边距、标签间距和所有可见标签的槽位宽度；普通标签与分组内标签使用同一套压缩结果。
- 窗口尺寸变化时会丢弃旧窗口坐标并取消尚未结束的标签位移动画，避免缩放前的动画位置残留。
- 新增真实 Chromium 多分组缩放回归，覆盖全屏、缩小和恢复窗口的连续切换；分组、折叠、拖拽、重命名和颜色功能保持不变。

#### 下载

- `GujiSmart-1.2.2-Setup-x64.exe`
- `GujiSmart-1.2.2-Portable-x64.exe`

## 1.2.1 - 2026-07-27

### 中文

#### 大型文献库启动与项目切换

- 修复大型旧库首次升级时同步回填全文检索段和向量块、创建无用项目索引而导致启动数分钟无响应的问题。
- 项目选择现在先完成界面切换，再延迟恢复所选项目的向量、自动 OCR 和批处理队列；项目选择页不再等待后台任务。
- 禁用 SQLite 提交线程上的自动 WAL 检查点，并移除项目切换与向量队列恢复路径中的同步检查点，避免窗口显示“未响应”。
- 文献项目仍通过总库关联表隔离；检索、向量、OCR、转移、复制和旧数据兼容逻辑保持不变。

#### 下载

- `GujiSmart-1.2.1-Setup-x64.exe`
- `GujiSmart-1.2.1-Portable-x64.exe`

## 1.2.0 - 2026-07-26

### 中文

#### 摘录库

- 摘录页新增跨表格、列表和卡片视图的多选、全选已加载及批量删除；删除前明确显示数量并通过单次数据库事务提交。
- 摘录页改为数据库分页：默认加载 200 条，向下滚动或点击“加载更多”继续追加；筛选、排序、AI 文献范围和“复制当前视图”仍覆盖完整结果集。

#### 文献项目

- 新增文献项目隔离：启动时选择本次加载的项目，一次只加载一个项目；旧版本文献自动归入“默认项目”。
- 支持创建和切换项目，并可批量转移文献；正文、OCR、向量、标签、文件夹、摘录和研究关联均完整保留。
- 文献右键菜单新增“转移到文献项目”一级操作；单篇右键只转移当前文献，多选后右键可转移全部选中文献。
- 项目选择界面统一为软件原有的深色水墨与暖金交互风格。

#### 下载

- `GujiSmart-1.2.0-Setup-x64.exe`
- `GujiSmart-1.2.0-Portable-x64.exe`

## 1.1.33 - 2026-07-26

### 中文

#### 向量检索与导出

- 向量召回数量改为在检索前选择：默认 200 条，可提高到 5000 条，并记住上次设置。
- 大结果集改用有界 Top-K 堆、SQLite 游标分页和批量元数据回填，避免候选越多时反复排序与逐条查库。
- 导出复用当前向量结果；预览按需展开且只构建 3 条样例，正式导出批量解析页码并异步写盘。
- 导出弹窗重排为紧凑双列布局，引用与预览收进折叠区，保留数量、最低相似度、格式、页码与引用模板等原功能。

#### 启动与兼容

- 保留列表首屏不做全库页面扫描/文件探测的启动优化；仅对当前列表页中的矛盾 OCR 状态做有界兼容修复，恢复旧库的完成状态与复核提示。

#### 安装包体积

- 本地与 GitHub Actions 共用同一套精简规则：前端依赖只参与 Vite 构建，不再重复打入生产依赖；仅保留中英文 Electron 语言包。
- 删除数据库/PDF/简繁转换依赖中的编译中间文件、source map 与重复发行格式，同时保留 SQLite 原生模块、PDF 解析/导出字体、OCR、QPDF、MCP 和全部运行功能。
- 新增安装包体积回归检查与更细的 `size:build` 报告，防止后续升级悄悄恢复冗余文件。

#### 下载

- `GujiSmart-1.1.33-Setup-x64.exe`
- `GujiSmart-1.1.33-Portable-x64.exe`

## 1.1.32 - 2026-07-26

### 中文

#### 向量 / 检索导出

- **导出弹窗可选一次条数**：20 / 50 / 100 / 200（默认 50，可改并记住）。
- **最低相似度**控件加高亮区块，向量模式下更易发现；全文模式会提示需先用向量检索。
- **减轻导出卡死**：前端先截断再 IPC；向量导出优先用摘录、轻量引用，避免每条查库拼模板。

#### 下载

- `GujiSmart-1.1.32-Setup-x64.exe`
- `GujiSmart-1.1.32-Portable-x64.exe`

## 1.1.31 - 2026-07-26

### 中文

#### 启动体验

- **关闭启动诊断窗口**：不再弹出「启动诊断完成（请截图）」测试窗；启动计时仍写日志，正常只进主界面。

#### 下载

- `GujiSmart-1.1.31-Setup-x64.exe`
- `GujiSmart-1.1.31-Portable-x64.exe`

## 1.1.30 - 2026-07-26

### 中文

#### 向量检索与导出

- **向量命中上限**：界面与引擎由约 40/50 提升到 **200** 条（`VECTOR_SEARCH_MAX_LIMIT`）。
- **导出不再二次全库扫描**：预览/导出/批量保存复用当前检索结果（`exportGroups`），避免大向量库导出时主进程「未响应」。
- **向量扫描让出事件循环**：无复用结果时分批扫描 embedding 并 `setImmediate`，减轻标题栏卡死。
- **导出预览**：统计为「预计可导出全部条数」，界面仅展示前 3 条样例，文案不再误导为只能导 3 条。
- 向量导出优先段文本/摘录，整页 OCR 作最后回退，降低导出时同步读盘压力。
- **最低相似度筛选**：向量导出弹窗可设「关联度门槛」（如 ≥0.6 才导出）；选择后写入本地默认，下次打开仍可改；预览会显示因相似度过滤的条数。

#### 下载

- `GujiSmart-1.1.30-Setup-x64.exe`
- `GujiSmart-1.1.30-Portable-x64.exe`

## 1.1.29 - 2026-07-24

### 中文

#### 设计对齐

- **列表按「导入/OCR 写死的字段」展示**：`page_count` / `ocr_status` 只在导入、识别完成、删除等路径维护；列表/筛选项只读这些字段，**不再每次打开重算 pages 表**。
- 新增 `documents:listFilterOptions`：检索筛选项拉**全库轻量元数据**（id/title/author/doc_type/page_count/ocr_status），不扫 pages、不探盘，也**不人为砍成 100 本**。
- 检索**结果**仍是独立分页搜索接口，与筛选项名单无关。

#### 下载

- `GujiSmart-1.1.29-Setup-x64.exe`
- `GujiSmart-1.1.29-Portable-x64.exe`

## 1.1.28 - 2026-07-24

### 中文

#### 性能

- **关检索仍卡死的根因**：不只是检索页；**任意文献列表**（文献库/标签/研究等）在 attach 时都会碰 `pages` 表整行（含 OCR 正文）。现列表路径**一律不查 pages**，页数只信 `documents` 字段。
- 列表不再做 OCR 状态“顺手改写/扫页”逻辑，避免首屏二次扫库。

#### 下载

- `GujiSmart-1.1.28-Setup-x64.exe`
- `GujiSmart-1.1.28-Portable-x64.exe`

## 1.1.27 - 2026-07-24

### 中文

#### 性能

- **修复「诊断很快但界面仍卡很久」**：文献列表路径解析不再对每一行 `existsSync`（杀毒下 1000 条列表可卡数分钟）；打开/阅读时再校验文件是否存在。
- **检索页首屏**：不再 `listDocuments({ limit: 1000 })` 拉全量列表做筛选项，改为最近 100 条分页轻量加载。

#### 下载

- `GujiSmart-1.1.27-Setup-x64.exe`
- `GujiSmart-1.1.27-Portable-x64.exe`

## 1.1.26 - 2026-07-24

### 中文

#### 性能

- **根治「恢复只 1 秒、整窗却卡 4 分钟」**：大库文献列表首屏**完全不查 `pages` 表**（即使只 SELECT 状态也会装入含 OCR 正文的整行，杀毒下可达数分钟）。
- 列表 OCR 汇总不再 `TRIM(ocr_text)`；大库跳过列表侧 OCR 状态改写与 pages 探测。
- 启动恢复中段不再 `setImmediate` 让出主线程，避免首屏 IPC 插队把「启动恢复（整体）」拖成数分钟。
- 诊断增加 `ipc.documents.listPage` 阶段，便于确认首屏列表是否仍慢。

#### 下载

- `GujiSmart-1.1.26-Setup-x64.exe`
- `GujiSmart-1.1.26-Portable-x64.exe`

## 1.1.25 - 2026-07-23

### 中文

#### 存储

- **OCR 会话临时目录改到软件数据目录**：`{数据目录}/temp/ocr/gujismart-ocr-*`，不再写 Windows `%TEMP%`。
- 延迟清理只扫应用自己的 `temp/ocr` 与 `temp/pdf-compression`，范围可控；旧版残留在系统 TEMP 的可手动删，不再自动全盘扫。

#### 下载

- `GujiSmart-1.1.25-Setup-x64.exe`
- `GujiSmart-1.1.25-Portable-x64.exe`

## 1.1.24 - 2026-07-23

### 中文

#### 性能

- **修复「没操作也突然未响应」**：打开后延迟清理不再扫/删 Windows `%TEMP%` 下的 `gujismart-ocr-*`（杀毒下可无故卡死主线程）；只清应用目录内小临时文件夹。
- 大库不再在打开后自动全量重建侧栏计数缓存（`json_extract` 全库 COUNT 很重）；沿用快照，需要时再手动刷新。

#### 下载

- `GujiSmart-1.1.24-Setup-x64.exe`
- `GujiSmart-1.1.24-Portable-x64.exe`

## 1.1.23 - 2026-07-23

### 中文

#### 性能

- **修复「诊断完成立刻卡死」**：文献列表首屏 `attachPageStats` 不再 TRIM/读取 `ocr_text`/`proofed_text` 正文（大库 + 杀毒下可堵主线程数分钟）；仅用 status/ref 统计。
- 启动恢复无实际修复项时，不再立刻二次刷新文件夹+列表。
- 大库跳过启动后本地资源路径全量预加载（避免对数万路径 `existsSync`）。

#### 下载

- `GujiSmart-1.1.23-Setup-x64.exe`
- `GujiSmart-1.1.23-Portable-x64.exe`

## 1.1.22 - 2026-07-23

### 中文

#### 性能

- **启动恢复完全不做临时目录删除**：1.1.21 仍可能因单次 `readdir`/`rm` 无法中断而卡 ~70 秒；现打开路径 0 清理，90 秒后延迟清理。
- 诊断上「清理临时目录」应显示约 0 ms。

#### 下载

- `GujiSmart-1.1.22-Setup-x64.exe`
- `GujiSmart-1.1.22-Portable-x64.exe`

## 1.1.21 - 2026-07-23

### 中文

#### 性能

- **启动时不再递归清理系统 TEMP 里的 OCR 残留**：大库打开路径跳过 `%TEMP%/gujismart-ocr-*` 全量删除（失败 OCR 树 + 杀毒下可达 ~70 秒）；改为 90 秒后延迟清理。
- 1.1.20 已把「修复中断导入」降到毫秒；本版针对新瓶颈「清理临时目录」。

#### 下载

- `GujiSmart-1.1.21-Setup-x64.exe`
- `GujiSmart-1.1.21-Portable-x64.exe`

## 1.1.20 - 2026-07-23

### 中文

#### 性能

- **大库启动导入修复改轻量模式**：文献数 ≥500 或 pages 超阈值时，只清 `import_status=processing`，不做 `existsSync` / 读 PDF / 批量插页（杀毒下单次 `existsSync` 可达秒级）。
- 小库完整修复也限制文件探测次数，避免连环磁盘探测。
- 诊断窗口显示应用版本号；导入修复拆成 collect / light / full 子步骤便于截图定位。

#### 下载

- `GujiSmart-1.1.20-Setup-x64.exe`
- `GujiSmart-1.1.20-Portable-x64.exe`

## 1.1.19 - 2026-07-23

### 中文

#### 性能

- **修复中断导入记录不再拖垮大库冷启动**：去掉全库相关子查询 `(SELECT COUNT(*) FROM pages …)`；候选集上限 + 仅探测最近文档缺页；页统计改为 status-only，不再扫 OCR 正文列。
- 1.1.18 诊断已定位约 70 秒卡在「修复中断的导入记录」；本版针对该路径。

#### 下载

- `GujiSmart-1.1.19-Setup-x64.exe`
- `GujiSmart-1.1.19-Portable-x64.exe`

## 1.1.18 - 2026-07-23

### 中文

#### 性能

- **启动恢复不再被主线程空等拖成两分钟**：关键库内修复路径连续执行，减少 `setImmediate` 让出后被大库首屏 IPC 插队。
- **OCR 恢复快路径**：无中断任务时用 `LIMIT 1` 探测，避免大 `pages` 表无意义的 DISTINCT/COUNT。
- **Dashboard 统计**：改为分页 COUNT，不再一次拉全库列表。
- **`documents:list` 上限 2000**：防止无界列表打爆主线程。

#### 测试诊断

- 长等待单独记为「等待主线程（被其他任务占用）」；父子阶段按名称层级嵌套，不再把延迟维护/预加载误算进启动恢复。
- Smoke 环境不打开诊断闪屏，避免抢主窗口。

#### 下载

- `GujiSmart-1.1.18-Setup-x64.exe`
- `GujiSmart-1.1.18-Portable-x64.exe`

## 1.1.17 - 2026-07-23

### 中文

#### 性能

- **去掉启动恢复固定 8 秒空等**：主窗口显示后立即排队启动恢复（`setTimeout(0)` 仅让出当前轮次），冷启动体感约快 8 秒。

#### 下载

- `GujiSmart-1.1.17-Setup-x64.exe`
- `GujiSmart-1.1.17-Portable-x64.exe`

## 1.1.16 - 2026-07-22

### 中文

#### 测试诊断

- **修正启动诊断时间口径**：顶部显示墙钟总用时；另列「已计量工作 / 未计量间隔」。
- 阶段列表改为**时间轴**（从启动起的偏移 + 该步耗时），嵌套子步骤缩进且不重复计入已计量。
- 把「等待首屏后再恢复」的固定延迟记为正式阶段，避免总用时与分项对不上。

#### 下载

- `GujiSmart-1.1.16-Setup-x64.exe`
- `GujiSmart-1.1.16-Portable-x64.exe`

## 1.1.15 - 2026-07-22

### 中文

#### 测试诊断（不公开）

- **启动诊断窗口**：冷启动时显示中文阶段进度与耗时；主窗口就绪后**不自动关闭**，便于大库用户截图反馈。
- **启动分段计时**：主进程 `initDatabase` / 窗口 / 启动恢复各子步骤写入诊断列表。
- 完成后提示「请截图本窗口」；可手动关闭。120 秒兜底解锁关闭。

#### 下载

- `GujiSmart-1.1.15-Setup-x64.exe`
- `GujiSmart-1.1.15-Portable-x64.exe`

### English

#### Diagnostics (internal test)

- Persistent startup diagnostics window with phase timings for remote large-library feedback.
- Does not auto-close after main window is ready.

#### Downloads

- `GujiSmart-1.1.15-Setup-x64.exe`
- `GujiSmart-1.1.15-Portable-x64.exe`

## 1.1.14 - 2026-07-22

### 中文

#### 修复

- **补回原文不再全盘重哈希**：一键补回先查索引，未命中时按该文献指纹/大小做定向匹配，避免主进程卡死（尤其在杀软实时扫描时）。
- **全量扫描仅手动/添加目录触发**：设置「立即扫描」与添加仓库后台扫仍可用；日常补回不强制整库重扫。
- **设置说明**：补充杀软白名单与扫描策略提示。

#### 下载

- `GujiSmart-1.1.14-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.14-Portable-x64.exe`：适合免安装便携使用。

### English

#### Fixed

- **No full warehouse rehash on restore**: index lookup first, then targeted size/hash search for the document only — avoids UI freezes under antivirus.
- **Full scans only for manual “Scan now” / add-folder background jobs**.
- **Settings copy** about AV exclusions and scan policy.

#### Downloads

- `GujiSmart-1.1.14-Setup-x64.exe`
- `GujiSmart-1.1.14-Portable-x64.exe`

## 1.1.13 - 2026-07-22

### 中文

#### 修复

- **PDF 原件仓库自动刷新**：一键补回前会软刷新/按需强制重扫索引，云盘/NAS 新上传的 PDF 不必次次手点「立即扫描」。
- **批量补回合并扫描**：多篇补回共用一次索引，避免重复全盘扫描。
- **添加仓库目录后后台建索引**：添加路径后自动启动扫描。
- **设置页说明**：补充「新文件补回时自动刷新索引」的说明。

#### 下载

- `GujiSmart-1.1.13-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.13-Portable-x64.exe`：适合免安装便携使用。

### English

#### Fixed

- **Auto-refresh PDF warehouse index** on one-click restore so newly uploaded cloud/NAS files are found without always clicking “Scan now”.
- **Shared index scan for batch restore** to avoid repeated full rescans.
- **Background index after adding a repository folder**.
- **Settings copy** clarifies automatic refresh behavior.

#### Downloads

- `GujiSmart-1.1.13-Setup-x64.exe`
- `GujiSmart-1.1.13-Portable-x64.exe`

## 1.1.12 - 2026-07-22

### 中文

#### 修复

- **「原文未知」可补回**：文献库右键/批量补回、文档内「补回原文 / 手动选择 PDF」均覆盖 `unknown` 状态。
- **自动补回失败后手选**：无指纹或仓库未命中时，会引导手动选择 PDF。
- **补回后写入指纹**：手动补回会写入 `pdf_sha256` 等元数据并标为有原文，之后可一键自动补回，不再长期显示「原文未知」。
- **校对模式恢复原图**：`unknown` 文献进入校对/区域模式时也可尝试补回 PDF。

#### 下载

- `GujiSmart-1.1.12-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.12-Portable-x64.exe`：适合免安装便携使用。

### English

#### Fixed

- **Restore for “unknown” PDF assets**: library context/batch restore and document toolbar cover unknown state.
- **Manual pick fallback** when warehouse auto-restore lacks fingerprint or miss.
- **Stamp fingerprints on restore** so later one-click restore works and the badge is no longer stuck on unknown.
- **Proof mode recovery** for unknown documents when entering proof/region views.

#### Downloads

- `GujiSmart-1.1.12-Setup-x64.exe`
- `GujiSmart-1.1.12-Portable-x64.exe`

## 1.1.11 - 2026-07-22

### 中文

#### 修复

- **标签拖拽分组防误触**：默认仅目标标签中间 50% 建组，左右 25% 只换序。
- **Shift/Alt + 拖拽建组**：按住 Shift 或 Alt 拖动后，丢到任意未分组标签的任意位置即可建组；纯点击不会建组。
- **建组动效**：拖拽高亮、预览发光、新建分组动画，落点更清晰。
- **折叠分组参与缩放**：折叠后按折叠后的可见宽度重算密度，不再按全展开标签挤压。
- **拖到最右侧分组后**：分组左右缘可插到整组前/后，中间仍加入该组。
- **拖拽更顺滑**：预览跟手、落点指示线、拖动中避免多余 React 重渲染。

#### 下载

- `GujiSmart-1.1.11-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.11-Portable-x64.exe`：适合免安装便携使用。

### English

#### Fixed

- **Safer tab-group drag zones**: middle 50% creates a group; side 25% only reorders.
- **Shift/Alt drag-to-group**: hold modifier while dragging to group on any part of an ungrouped tab; click alone does not group.
- **Group create feedback**: target highlight, preview glow, and create animation.
- **Collapsed groups in density math**: folded groups no longer reserve expanded tab width.
- **Insert after rightmost group**: group edge zones place before/after the whole block.
- **Smoother tab dragging**: immediate preview tracking, insertion indicator, fewer re-renders mid-drag.

#### Downloads

- `GujiSmart-1.1.11-Setup-x64.exe`
- `GujiSmart-1.1.11-Portable-x64.exe`

## 1.1.10 - 2026-07-22

### 中文

#### 新增

- **PDF 补回「仅登记路径」**：设置 → PDF 原件仓库可开启；补回时不整本复制进软件目录，大书更快；清理原图仍绝不删除外部源文件。
- **OCR 错页短提示 + 鸟瞰定位**：文案形如「OCR完成，第 3、7-9 页 OCR 未成功」；鸟瞰页可筛选/跳转失败页。

#### 修复

- **OCR 单页失败不再拖垮整本**：未完成/失败页 settle 为页级复核，文献仍 `completed` 入库。
- **「先 OCR 再向量」不重跑已 OCR 书**：仅缺正文时才自动飞桨。
- **批量 OCR 连续性**：取消后槽位释放、按 `batch_size` 并发、单本墙钟超时跳过、排队与自动续跑更稳。
- **导出页码模式**：支持「文献页码 / 自然页码」，默认文献页码。
- **Toast 堆叠**：限制并发提示条数，避免刷屏。
- **豆包视觉 OCR 连接测试**：探测图改为 32×32，避免「最短边 ≥ 14 像素」导致 HTTP 400。
- **清理 OCR 原图**：仅删 `storage/{docId}/` 托管副本；链接原文/原件仓库永不删除。

#### 下载

- `GujiSmart-1.1.10-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.10-Portable-x64.exe`：适合免安装便携使用。

### English

#### Added

- **Link-only PDF restore** option (register external path, no copy); cleanup still never deletes external originals.
- **Short OCR failed-page notices** and birdseye jump/filter for failed pages.

#### Fixed

- **Page-level OCR failures no longer fail the whole document**.
- **Vectorize-after-OCR skips books that already have OCR body**.
- **Bulk OCR continuity**: cancel slot release, concurrency, per-doc wall timeout, resume.
- **Export page-number mode**: literature vs natural; literature default.
- **Toast stacking** capped.
- **Doubao vision connection test** uses a 32×32 probe image (min 14px).
- **Cleanup OCR assets** only removes managed `storage/{docId}/` files.

#### Downloads

- `GujiSmart-1.1.10-Setup-x64.exe`
- `GujiSmart-1.1.10-Portable-x64.exe`

## 1.1.8 - 2026-07-21

### 中文

#### 新增

- **智能视图增强**：可自定义显示/隐藏分类；新增未向量化、向量排队、向量化中、向量失败；可与文件夹/标签组合筛选。
- **文本向量化（当前仅正文）**：基于 OCR/校对正文建向量；「批量向量化 · 先 OCR(飞桨) 再向量」；停止队列/单本/所选；跳过已完成。
- **文内向量检索与高亮**：从向量结果进入阅读后按语义命中导航；前 3 / 后 3 字锚定整段高亮；右上角可切换「文本 / 向量」并自动重搜。
- **向量侧栏**：显示「向量命中」与相似度，不再误用关键词高亮/全文回落。
- **向量证据导出**：导出含相似度分数与中文定位标签，不误走全文检索。

#### 下载

- `GujiSmart-1.1.8-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.8-Portable-x64.exe`：适合免安装便携使用。

### English

#### Added

- **Smarter library smart views** with embedding status chips and compose filters.
- **Text embeddings + OCR→embed pipeline**, queue cancel, skip-ready.
- **In-document vector search** with paragraph highlight; reader toolbar text/vector mode switch.
- **Vector evidence export** with similarity scores and Chinese locators.

#### Downloads

- `GujiSmart-1.1.8-Setup-x64.exe`
- `GujiSmart-1.1.8-Portable-x64.exe`

## 1.1.7 - 2026-07-20

### 中文

#### 新增

- **向量库检索**：检索页独立「向量库检索」模式（与全文检索分开）；设置 →「向量索引」配置 OpenAI 兼容 Embeddings；文献库可批量向量化；MCP `vector_search` / `vector_index_stats`。
- **文献页码（印刷页）**：OCR 后按连续关系推断印刷页码；阅读页显示「影像 / 文献」页码；点文献页可手动校准并顺延；支持「重置全文」恢复自动识别；导出 TXT/MD 等优先使用文献页；普遍无页码时回退物理页 1、2、3…
- **校对删除文本块**：版式还原与普通文本校对均支持右键/按钮删除 OCR 文本块，并写回数据库。
- **复制直接引用快捷键**：默认 `Ctrl+D`（设置 → 快捷键可改）；阅读/校对选中文本后一键复制带引用格式。
- **版式还原校对**：支持划选/点块「复制原文」「复制直接引用」。
- **默认打开阅读模式**：设置项「默认使用阅读模式」默认开启；单篇手动切换的模式仍优先。

#### 修复

- **全局检索 → 打开文献 → 再点另一篇**：不再因 `last_opened_at` 误判检索快照过期而提示「请重新检索」；快照失效时自动恢复。
- **校对模式左侧无原图**：不再把双页阅读样式塞进窄栏；显示明确「本页暂无原图」并提供补 PDF / 生成页图 / 改阅读模式。
- **阅读 ↔ 校对切换**：保留当前影像页，避免进度跳回首页或首次切换需点两次。
- **期刊页脚页码**：改进 `·-63-·` / 多位印刷页识别，减少默认显示成个位数的问题。

#### 下载

- `GujiSmart-1.1.7-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.7-Portable-x64.exe`：适合免安装便携使用。

### English

#### Added

- **Vector search mode** separate from full-text; embeddings settings; batch vectorize; MCP `vector_search` / `vector_index_stats`.
- **Literature (printed) page numbers** with continuity inference, manual calibrate/reset, reading chrome labels; exports prefer literature pages; sparse anchors fall back to physical 1..N.
- **Proof block delete** in facsimile and text proof modes (persisted to DB).
- **Copy direct-quote shortcut** default `Ctrl+D` (configurable in Settings → Shortcuts).
- **Facsimile proof**: copy plain text / direct citation from selection or block.
- **Prefer read mode on open** setting (default on); per-document manual mode still wins.

#### Fixes

- **Search return flow**: opening a document no longer invalidates the search snapshot via `last_opened_at`; soft-recover when snapshots expire.
- **Proof left pane without image**: clear empty state instead of dual-page reading chrome crammed into the side panel.
- **Read ↔ proof switch**: keep the current source page; avoid first-switch bounce.
- **Journal footer page labels**: better multi-digit / dotted footer extraction.

#### Downloads

- `GujiSmart-1.1.7-Setup-x64.exe`
- `GujiSmart-1.1.7-Portable-x64.exe`

## 1.1.6 - 2026-07-18

### 中文

#### 修复

- **Codex / Windows MCP 连不上**：修复在 Windows 上将完整 Electron 进程直接作为 MCP 时 stdin 立即断开、导致「正在重新连接」、工具列表为空的问题。现改为 `ELECTRON_RUN_AS_NODE` + `mcp-host.cjs` 宿主，一键写入 Codex 配置会带上必要环境变量。
- 设置页 Codex 表单对照补充环境变量说明；打包产物包含 MCP 宿主脚本。

#### 改进

- **MCP 默认返回精简（compact）**：检索结果默认只返回标题、页码、短摘录与 `ref{docId,pageNum}`，不再默认灌入 locator/hash 等机读字段，减少 AI 上下文噪音；需要完整定位时传 `detail:"full"`。桌面端界面检索不受影响。

#### 下载

- `GujiSmart-1.1.6-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.6-Portable-x64.exe`：适合免安装便携使用。

### English

#### Fixes

- **Codex / Windows MCP disconnect**: Fixed stdin closing immediately when the full Electron app was used as an MCP server on Windows (endless reconnect, empty tool list). MCP now runs via `ELECTRON_RUN_AS_NODE` + `mcp-host.cjs`; one-click Codex config writes the required env vars.
- Codex form map documents env vars; packages ship the MCP host script.

#### Improvements

- **Compact MCP responses by default**: search hits return title, page, short excerpt, and `ref{docId,pageNum}` without locator/hash blobs; use `detail:"full"` for full locators. Desktop UI search is unchanged.

#### Downloads

- `GujiSmart-1.1.6-Setup-x64.exe`
- `GujiSmart-1.1.6-Portable-x64.exe`

## 1.1.5 - 2026-07-17

### 中文

#### 新增

- **AI 工具连接（小白向）**：设置 →「AI 工具连接」可切换 **Trae（默认）/ Cursor / Claude / Codex / 其他**；JSON 客户端一键复制 MCP 配置，Codex 支持一键写入配置或手动表单对照（名称 / STDIO / 启动命令 / 参数）。
- Headless MCP：本机 Agent 可不打开界面只读检索文献库（`library_search` 等工具）。见设置页与 `docs/MCP.md`。

#### 下载

- `GujiSmart-1.1.5-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.5-Portable-x64.exe`：适合免安装便携使用。

### English

#### Added

- Beginner-friendly **AI tool connection** in Settings with a client switcher (**Trae** default / Cursor / Claude / Codex / Other): copy MCP JSON for JSON clients; Codex one-click config write or form field map (name / STDIO / command / args).
- Headless MCP for read-only library access without opening the UI. See Settings and `docs/MCP.md`.

#### Downloads

- `GujiSmart-1.1.5-Setup-x64.exe`
- `GujiSmart-1.1.5-Portable-x64.exe`

## 1.1.4 - 2026-07-17

### 中文

#### 新增

- **AI 工具连接（MCP）**：设置里「AI 工具连接」一键开关 + **一键复制配置**；AI 客户端用本机程序 `--mcp` 只读访问文献库，**不必打开界面、不必手填盘符**。见设置页与 `docs/MCP.md`。

#### 改进

- 修正飞桨多 Token 对 HTTP 429 的误判：接口返回「请求频率过高」时只做短时限流冷却（约 90 秒），不再标成「今日额度已用完」并整天禁用该 Token。
- 真正的单日页数/额度耗尽与限流分开处理；升级后会清理此前误存的「假额度」记录。
- 继续减轻 OCR 写库与批量删除对主进程的阻塞：payload 先落盘再短事务、删除分批分片并让出事件循环，降低点设置/列表时的未响应概率。

#### 下载

- `GujiSmart-1.1.4-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.4-Portable-x64.exe`：适合免安装便携使用。

### English

#### Added

- **AI tool connection (MCP)**: Settings → “AI 工具连接” with enable switch and one-click copy config. Clients launch the app with `--mcp` for read-only library access without opening the UI or hand-editing drive letters. See Settings and `docs/MCP.md`.

#### Improvements

- Fixed multi-token Paddle OCR mishandling of HTTP 429: rate-limit responses (“too many requests”) now cool down for about 90 seconds instead of being marked as daily quota exhausted for the rest of the day.
- Daily page/credit exhaustion and temporary rate limiting are classified separately; false “quota exhausted” runtime marks from earlier builds are cleared on upgrade.
- Further reduced main-process freezes during OCR saves and bulk deletes via short SQL transactions, batched deletes, and deferred WAL checkpoints.

#### Downloads

- `GujiSmart-1.1.4-Setup-x64.exe`
- `GujiSmart-1.1.4-Portable-x64.exe`

## 1.1.3 - 2026-07-17

### 中文

#### 改进

- 重写启动 OCR 恢复逻辑：打开时只重置明确中断的 `queued/processing` 状态，不再对全库 `pages` 做正文内容扫描与批量重写，避免大库存启动后长时间“未响应”、磁盘占满。
- 启动恢复不再自动续跑批量 OCR / 导入自动 OCR；未完成任务保持排队，需用户手动继续，避免打开瞬间磁盘打满。
- 搜索索引恢复改为仅处理本轮已触碰的文献 ID，避免打开路径上的全库正文谓词扫描。
- 大幅减轻写库/删除卡主进程：OCR 结果先写 payload 文件再做短事务；删除按小批次与小行块推进并让出事件循环；推迟 WAL checkpoint。
- OCR 队列调度改为有界 worker 池，按并发分波领取任务；大批量续跑不再一次挂起上百个 Promise 或对每篇文献做重 SQL。
- 单篇/全部取消 OCR 会同步清理持久化队列，避免“点了取消仍被续跑”。
- 文献库列表在数据库忙碌时保留已有数据并自动重试，不再误显示“还没有文献”。
- 正在 OCR 的文献在列表刷新后仍会显示进度条。

#### 下载

- `GujiSmart-1.1.3-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.3-Portable-x64.exe`：适合免安装便携使用。

### English

#### Improvements

- Rewrote startup OCR recovery to only reset clearly interrupted `queued/processing` rows instead of full-table page content scans/rewrites that froze large libraries on open.
- Startup recovery no longer auto-starts batch OCR / import-auto OCR; unfinished work stays queued until the user continues, preventing disk saturation right after open.
- Search-index recovery is limited to document IDs touched in the current recovery pass, avoiding full-library content predicates on the open path.
- Reduced freezes during library writes/deletes: OCR payload files are prepared outside short SQL transactions; deletes advance in small document/row batches with event-loop yields; WAL checkpoints are deferred.
- OCR scheduling now uses a bounded worker pool and concurrency-sized claim waves so large resume queues no longer hang the main process.
- Cancel OCR now clears persisted queue rows so canceled work is not revived after restart.
- Library list keeps existing data and retries on transient database busy/timeout instead of showing a false empty library.
- Active OCR documents keep a progress bar after list refresh.

#### Downloads

- `GujiSmart-1.1.3-Setup-x64.exe`
- `GujiSmart-1.1.3-Portable-x64.exe`

## 1.1.2 - 2026-07-17

### 中文

#### 新增

- 飞桨云端 OCR 支持配置多个 API Token。用户可设置主 Token、启用或停用备用 Token，并查看各 Token 的可用、限额或失效状态；额度耗尽或凭证失效时会自动切换到下一枚可用 Token。
- 大型 PDF 的异步 OCR 支持按失败分段续跑：已完成的分段不会重复识别，仅重试失败或结果异常的部分，兼顾处理速度、额度消耗与结果完整性。
- 单页重新 OCR 增加“顺时针旋转后识别”，适合横置表格和横向页面；识别结果会映射回原始页面坐标，继续兼容校对与版式还原。

#### 改进

- 优化数百页、数百 MB PDF 的导入与保存流程：不再于异步 PDF OCR 前预先生成全部页面图片，并将结果保存、结构整理和质量检查拆成小批次执行，减少长时间停在 0%、界面无响应和保存阶段卡顿。
- 优化首次启动和文献库加载：延后后台恢复任务、放宽大型文献库加载超时并为瞬时失败增加重试，降低首次进入空白、加载错误或切换页面后才恢复的概率。
- 新文献或没有阅读偏好记录的文献默认进入版式还原模式；已有用户明确保存的阅读模式偏好保持不变。
- 修正横置真实表格可能被异步 PDF OCR 的异常结果检测误判、导致单页 OCR 回退失败的问题，同时保留可疑重复内容的质量保护。
- OCR Token 继续由主进程安全保存，旧版单 Token 设置可直接升级，无需迁移数据库或重新导入文献。

#### 下载

- `GujiSmart-1.1.2-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.2-Portable-x64.exe`：适合免安装便携使用。

### English

#### Added

- Paddle cloud OCR now supports multiple API tokens. Users can select a primary token, enable or disable fallbacks, inspect token status, and automatically rotate when a token is exhausted or invalid.
- Large-PDF asynchronous OCR can resume by failed segment: completed segments are preserved while only failed or suspicious parts are retried, reducing repeated work and quota usage without sacrificing completeness.
- Single-page OCR now offers clockwise-rotated recognition for sideways tables and landscape content, with coordinates mapped back to the original page for proofreading and facsimile rendering.

#### Improvements

- Optimized import and persistence for PDFs with hundreds of pages or hundreds of megabytes. Page images are no longer generated up front for asynchronous PDF OCR, and saving, structure processing, and quality checks yield in small batches to reduce frozen progress and interface stalls.
- Improved first launch and library loading by delaying background recovery, allowing more time for large libraries, and retrying transient failures.
- New documents, or documents without a saved reader preference, now open in facsimile mode by default; explicitly saved preferences remain unchanged.
- Fixed genuine sideways tables being rejected by the asynchronous PDF OCR anomaly detector and then failing single-page fallback, while retaining protection against suspicious repeated output.
- Paddle OCR credentials remain securely stored in the main process. Existing single-token settings upgrade directly without a database migration or document re-import.

#### Downloads

- `GujiSmart-1.1.2-Setup-x64.exe` for normal Windows installation.
- `GujiSmart-1.1.2-Portable-x64.exe` for portable use.

## 1.1.1 - 2026-07-13

### 中文

#### 改进

- 优化阅读模式“上一处/下一处”检索定位，降低同页和跨页连续切换的停顿，并保持完整命中、当前页优先和正确阅读顺序。
- 修复版式还原模式的关键词高亮、当前页起始与回车确认检索，并修正全库检索的文献数量、命中数量和分页说明。
- 优化批量文献与文件夹删除反馈：界面先移除项目，数据库与索引清理在后台继续，减少大批量删除时的卡顿。
- 新安装默认关闭“OCR 后自动 AI 分析”，需要时可在设置中手动开启；已有用户明确保存的设置保持不变。

#### 下载

- `GujiSmart-1.1.1-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.1-Portable-x64.exe`：适合免安装便携使用。

### English

#### Improvements

- Optimized Previous/Next reader search navigation to reduce pauses across same-page and cross-page matches while preserving complete results, current-page priority, and reading order.
- Fixed keyword highlighting, current-page start, and Enter-to-search behavior in facsimile mode, and corrected document counts, hit counts, and pagination text in library-wide search.
- Improved bulk document and folder deletion feedback: items disappear from the interface first while database and search-index cleanup continues in the background.
- New installations now keep “Automatically run AI analysis after OCR” disabled until the user enables it; explicitly saved settings for existing users remain unchanged.

#### Downloads

- `GujiSmart-1.1.1-Setup-x64.exe` for normal Windows installation.
- `GujiSmart-1.1.1-Portable-x64.exe` for portable use.

## 1.1.0 - 2026-07-12

### 中文

#### 新增

- 新增可恢复的持久任务调度、稳定阅读定位、搜索快照与研究证据谱系，为大批量导入、OCR、检索、翻译和 AI 研究提供统一的状态与追溯能力。
- 新增 AI OCR 服务商配置管理和真实图片连接测试；只有测试成功且 URL、模型、API Key 均未变化的配置才能保存、切换、设为默认或执行 OCR。
- 新增引用快照、导出快照、研究输出版本、翻译修订与冲突保护，降低后台结果覆盖人工修改或正式研究成果失去来源的问题。
- 新增本地 RC 证据、SPDX SBOM、vendor 文件哈希清单和 packaged smoke，为后续开源发布提供可复核材料。

#### 改进

- 批量导入改为按用户设置的并发数量持续补位处理，队列可容纳大量文件，并强化中断恢复、授权恢复和进度一致性。
- OCR 结果使用不可变产物和唯一正文解析链路，优先保护人工校对；改进整本 PDF 双栏文本层、纵横排阅读顺序、坐标、图片和表格数据的兼容性。
- 改进文献批量删除、多选取消、文件夹与标签管理、工作区恢复和阅读器定位，减少大批量操作卡顿及交互状态意外退出。
- 改进设置与凭据安全，API Key 仅由主进程安全存储，备份、日志、IPC 和渲染进程不再暴露明文密钥。
- 改进全库/全文检索、研究证据、翻译、引用和导出的版本化与原子写入，增强结果稳定性和可追溯性。

#### 调整

- 暂停本地 PaddleOCR 功能。当前继续使用飞桨云端 OCR 或通过测试的 AI OCR，以确保坐标、图片和表格能力完整。
- 本版本可直接从 GitHub Release 升级；继续兼容原有数据库和文献目录，首次启动后会在后台恢复未完成任务，无需手动迁移数据。

#### 下载

- `GujiSmart-1.1.0-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.1.0-Portable-x64.exe`：适合免安装便携使用。

### English

#### Added

- Added a recoverable persistent task scheduler, stable reader locators, search snapshots, and research evidence lineage for consistent state and traceability across large imports, OCR, search, translation, and AI research.
- Added AI OCR provider management with a real image connection test. A configuration can only be saved, activated, selected as default, or used for OCR after a successful test, and any URL, model, or API key change invalidates that result.
- Added citation snapshots, export snapshots, research output versions, translation revisions, and conflict protection to prevent background results from overwriting manual work or detaching formal research outputs from their sources.
- Added local RC evidence, an SPDX SBOM, bundled-vendor file hashes, and packaged smoke testing for later open-source release review.

#### Improvements

- Changed bulk import to continuously refill the user-configured concurrency window, support large queues, and improve interruption recovery, authorization recovery, and progress consistency.
- Moved OCR results to immutable artifacts and a single canonical content path that protects manual proofreading, with improved compatibility for whole-PDF two-column text layers, mixed reading directions, coordinates, images, and tables.
- Improved bulk document deletion, selection toggling, folder and tag management, workspace restoration, and reader positioning to reduce freezes and unexpected interaction exits during large operations.
- Hardened settings and credential storage so API keys remain main-process-only and are not exposed through backups, logs, IPC payloads, or renderer state snapshots.
- Improved versioning and atomic persistence for library/full-text search, research evidence, translation, citation, and export results.

#### Changes

- Temporarily retired local PaddleOCR. Cloud PaddleOCR or a successfully tested AI OCR provider should be used to retain coordinate, image, and table support.
- This release can be installed directly from GitHub Releases. Existing databases and document directories remain compatible, and unfinished tasks resume in the background after startup without a manual data migration.

#### Downloads

- `GujiSmart-1.1.0-Setup-x64.exe` for normal Windows installation.
- `GujiSmart-1.1.0-Portable-x64.exe` for portable use.

## 1.0.9 - 2026-07-03

### 中文

#### 新增

- 新增浏览器式标签页分组管理：右键标签页可关闭所有标签页、关闭其他标签页、新建分组并加入、移动到已有分组、关闭分组、取消分组。
- 新增标签页分组设置面板，支持修改分组名称、选择分组颜色、展开/折叠分组、在组内添加首页标签页，并用分组色条和分组胶囊在标签栏中区分不同分组。
- 新增标签页分组拖拽逻辑：拖入分组可直接加入，拖出分组会自动脱离，把两个未分组标签拖到一起会自动建立新分组；在选中分组内打开的新页面会自动继承该分组。
- 新增标签栏空白处“重新打开刚关闭的标签页/分组”，关闭整组后可像浏览器一样恢复。

#### 改进

- 改进工作区恢复，保存并恢复标签页分组、分组颜色、折叠状态和标签归属，减少重启后工作上下文丢失。
- 改进标签栏在大量标签和分组场景下的压缩、拖拽反馈和视觉连贯性，让分组边界更清晰且减少突兀高亮。
- 改进 OCR、导入、搜索索引和 AI 研究等后台任务状态，统一进度状态封装并记录 OCR 运行元数据，便于排查任务卡住、重跑或失败原因。
- 改进 AI、研究、引用、搜索、备份和设置链路的结构化校验：新增 AI 响应封装、研究完整性报告、引用字段解析诊断、搜索索引健康诊断、备份完整性报告和配置校验。
- 改进元数据标签同步保护，降低自动清理标签关系时误删手动标签绑定的风险。
- 扩展开源回归检查，覆盖函数契约、模块分层、状态封装、配置校验、OCR 运行元数据、搜索证据、备份完整性和研究完整性。

#### 修复

- 修复古籍 OCR 重新识别后，PaddleOCR 已返回的插图/图片块在保存阶段被当成纯文本占位内容清理，导致版式还原和阅读模式看不到图片的问题。
- 修复古籍 OCR 文本清理时把带 `<img>` 的 markdown 结果重建为纯文本的问题，保留 OCR 返回的图片引用、坐标和后续本地图片资产生成链路。
- 修复/加固部分后台任务在异常状态下只返回散乱错误信息的问题，让导入、OCR、搜索索引、AI 研究等状态更容易被前端和回归测试一致处理。

#### 下载

- `GujiSmart-1.0.9-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.0.9-Portable-x64.exe`：适合免安装便携使用。

### English

#### Added

- Added browser-like tab group management: right-click a tab to close all tabs, close other tabs, create a new group, move into an existing group, close a group, or ungroup tabs.
- Added a tab group settings panel with group renaming, color selection, expand/collapse controls, adding a home tab inside a group, and clearer group chips/color bars in the tab strip.
- Added richer tab group drag behavior: drag a tab into a group to join it, drag it out to ungroup it, drag two ungrouped tabs together to create a group, and open new pages inside the currently active group.
- Added “reopen recently closed tab/group” from the blank tab-strip area, including restoring a whole closed group.

#### Improvements

- Improved workspace restore so tab groups, colors, collapsed state, and tab membership are preserved across restarts.
- Improved tab-strip compression, drag feedback, and grouped-tab visuals for large numbers of tabs and groups.
- Improved background task status for OCR, import, search indexing, and AI research with shared status envelopes and OCR run metadata for easier diagnosis.
- Improved structured validation across AI, research, citation, search, backup, and settings with AI response envelopes, research integrity reports, citation field diagnostics, search-index health diagnostics, backup integrity reports, and config validation.
- Improved metadata-tag synchronization safeguards to reduce the risk of removing manual tag bindings during automated cleanup.
- Expanded open-source regression coverage for function contracts, module layering, status envelopes, config validation, OCR run metadata, search evidence, backup integrity, and research integrity.

#### Fixes

- Fixed a Guji OCR re-recognition issue where PaddleOCR-returned illustration/image blocks were treated as plain placeholder text during persistence, so layout restoration and reading mode no longer showed images.
- Fixed Guji OCR text cleanup replacing image-bearing markdown with plain text, preserving OCR-returned image references, coordinates, and the downstream local image asset path.
- Hardened task status/error handling so import, OCR, search indexing, and AI research states can be handled consistently by the UI and regression checks.

#### Downloads

- `GujiSmart-1.0.9-Setup-x64.exe` for normal Windows installation.
- `GujiSmart-1.0.9-Portable-x64.exe` for portable use.

## 1.0.8 - 2026-06-30

### 中文

#### 改进

- 改进整本 PDF 异步 OCR 的坐标保存方式，优先保留 PaddleOCR 返回的每页坐标尺寸，减少版式还原、校对和源图叠加时的上下偏移。
- 优化整本 OCR 结果回写流程，保存阶段不再为了坐标兜底批量渲染缺失页面图，恢复大文件异步 OCR 的快速处理路径。
- 补充 OCR 坐标与异步 PDF 上传回归检查，防止后续修改重新引入坐标漂移或整本 OCR 保存变慢的问题。

#### 修复

- 修复整本异步 OCR 后 OCR 块在部分文献中整体上移或下移的问题。
- 修复整本 OCR 完成后结果保存阶段额外生成大量页面图，导致看起来像上传或 OCR 过程从十几秒变成数分钟的问题。

#### 下载

- `GujiSmart-1.0.8-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.0.8-Portable-x64.exe`：适合免安装便携使用。

### English

#### Improvements

- Improved coordinate persistence for whole-PDF asynchronous OCR by preserving PaddleOCR's per-page coordinate dimensions, reducing vertical drift in layout restoration, proofing, and source-image overlays.
- Optimized whole-document OCR result saving so missing local page images are no longer rendered in bulk during persistence, restoring the fast asynchronous PDF OCR path for larger files.
- Added OCR coordinate and asynchronous PDF upload regression checks to guard against future coordinate drift and save-time slowdowns.

#### Fixes

- Fixed OCR blocks shifting upward or downward after whole-document asynchronous OCR on some documents.
- Fixed an OCR result-save regression that generated many page images after whole-PDF OCR, making upload/OCR appear to take minutes instead of seconds.

#### Downloads

- `GujiSmart-1.0.8-Setup-x64.exe` for normal Windows installation.
- `GujiSmart-1.0.8-Portable-x64.exe` for portable use.

## 1.0.7 - 2026-06-27

### 中文

#### 改进

- 优化整本 PDF 异步 OCR 的上传、回写和状态统计流程，减少整本处理时出现缺页、空白页、重复重试或结果未正确落库的情况。
- 调整 OCR 结果保存逻辑，尽量保留飞桨 OCR / PaddleOCR 返回的页码、文本块和坐标信息，减少保存阶段对坐标或正文的额外改写。
- 改进古籍 OCR 的异常内容拦截和阅读方向处理，减少纵排正文被误并入表格、横排块或无关内容的情况。
- 改进重新 OCR 与失败页补救流程，异常页会记录到任务状态中，便于继续补跑和排查。
- 改进翻译模式和整本翻译：按 OCR 块保存译文，翻译模式再次打开时可复用已有译文，并支持在检索中搜索译文内容。
- 版式还原翻译改为在原 OCR 块位置显示译文，关闭翻译模式后恢复原文显示。
- 改进标签页拥挤时的压缩显示，打开较多页面时仍尽量保留在可视区域内。
- 补充首页文件夹入口、文件夹页框选多选和工作区恢复等体验调整，这些改动随 1.0.7 一并进入公开发行版。
- 改进 PDF 原图、页图资源加载与后台任务关闭流程，降低重启、退出或删除文献时的状态残留。

#### 修复

- 修复已定位的整本 OCR 回写问题，包括部分页面缺失、失败状态不准确、任务进度回跳、重复补跑和无关识别内容混入正文。
- 修复部分纵排古籍页面被误判为表格或局部横排后影响正文阅读顺序的问题。
- 修复文献删除后搜索索引残留可能导致删除失败、检索异常或库状态不一致的问题。
- 修复翻译模式下版式还原显示为额外译文页，而不是替换原 OCR 块的问题。
- 修复关闭或退出应用时，OCR、批处理、导入、删除、翻译等后台任务可能在数据库关闭后继续写入的问题。

#### 下载

- `GujiSmart-1.0.7-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.0.7-Portable-x64.exe`：适合免安装便携使用。

### English

#### Improvements

- Improved whole-PDF asynchronous OCR upload, persistence, and status accounting to reduce missing pages, blank pages, repeated retries, and unsaved page results during full-document runs.
- Adjusted OCR persistence to preserve page numbers, text blocks, and coordinates returned by PaddleOCR as much as possible, reducing extra coordinate or text rewriting during save.
- Improved classic-book OCR handling for anomalous content and reading direction, reducing vertical body text being merged into tables, horizontal blocks, or unrelated content.
- Improved re-OCR and failed-page recovery tracking so affected pages are recorded for follow-up processing and diagnosis.
- Improved translation mode and whole-book translation with OCR-block translation units. Saved translations can be reused when translation mode is reopened and included in translation-scoped search.
- Facsimile translation now displays translated text in place on the original OCR blocks, then restores the source text when translation mode is disabled.
- Improved crowded tab compression so more open tabs stay inside the visible area.
- Included home-folder entry, folder multi-select, and workspace restoration improvements in the 1.0.7 public release.
- Improved PDF source/page-image resource loading and background-task shutdown to reduce stale states after restart, exit, or document deletion.

#### Fixes

- Fixed identified whole-document OCR persistence issues around missing pages, inaccurate failed states, progress resets, duplicate recovery, and unrelated OCR text leaking into body text.
- Fixed some vertical classic-book pages being treated as tables or local horizontal blocks that affected the reading order.
- Fixed stale search-index entries after document deletion that could cause delete failures, search anomalies, or inconsistent library state.
- Fixed facsimile translation rendering as an extra translated page instead of replacing the original OCR blocks.
- Fixed shutdown handling so OCR, batch processing, import, delete, and translation jobs stop before the database is closed.

#### Downloads

- `GujiSmart-1.0.7-Setup-x64.exe` for normal Windows installation.
- `GujiSmart-1.0.7-Portable-x64.exe` for portable use.

## 1.0.6 - 2026-06-25

### 中文

#### 改进

- 校对模式的右侧文本块列表支持拖拽重排，适合修正 OCR 在多栏、插图或复杂版式下产生的阅读顺序问题。
- 扩大文本块拖拽热区，并增加行间插入提示和拖动反馈，让手动重排更容易命中。
- 拖放后会保存当前页新的阅读顺序，并同步刷新普通阅读模式、搜索和摘录读取到的文本顺序。
- 手动顺序写入独立字段，不改 OCR 块坐标，也不影响版式还原视图的坐标排版。
- PDF 导入增加文本层预检基础能力，优先保留可用原生文本，扫描页再进入 OCR 流程。
- 阅读、搜索和纯文本导出改为使用更稳定的结构化正文流；校对编辑和版式还原仍保留原始块与坐标。

#### 修复

- 修复文本块拖拽完成后高亮可能落到目标位置原有文本块的问题；现在高亮会继续跟随被拖动的同一个文本块。

#### 发布说明

- 1.0.6 是 1.0.7 之前的过渡版本，未单独上传发行包；以上核心改动随 1.0.7 的安装版和便携版一并提供。

### English

#### Improvements

- Added drag-and-drop reordering for OCR text blocks in the proofing text list, useful for correcting reading-order issues from multi-column pages, figures, or complex layouts.
- Expanded the drag hit area with insertion hints and drag feedback so manual reordering is easier to target.
- Dropping a block saves the current page's reading order and refreshes the text order used by normal reading mode, search, and excerpts.
- Manual order is stored separately, leaving OCR block coordinates and the facsimile/layout restoration view unchanged.
- Added the foundation for PDF text-layer preflight, preserving usable native text first and sending scanned pages through OCR.
- Reading, search, and plain-text export now use a more stable structured body flow, while proofing and facsimile restoration retain original blocks and coordinates.

#### Fixes

- Fixed the active highlight after dragging a text block so it stays on the dragged block instead of the block that previously occupied the drop position.

#### Release Note

- 1.0.6 was a transitional version before 1.0.7 and was not published as a separate package. These core changes are included in the 1.0.7 installer and portable builds.

## 1.0.5 - 2026-06-23

### 中文

#### 改进

- 新增独立“文件夹”页面，支持类似资源管理器的目录树、文件夹卡片和文献封面预览。
- 支持文件夹拖拽归类与同级排序，禁止拖入自身或子文件夹，避免误操作破坏层级。
- 文件夹页面支持文献封面网格、未分类入口、滚动加载、多选拖拽和文献卡片大小调整。
- 文件夹页面支持选中文献后的批量移入文件夹、从当前文件夹移出、删除文献本体和右键操作。
- 文件夹页面新增文献排序，可按题名、导入时间、更新时间、页数、文献年代、最后打开时间排序。
- 文件夹页面拖入文件或目录时，会在当前页面原地导入并写入目标文件夹，不再跳转到文献库。
- 从文件夹页面打开文献后返回，会恢复之前选中的文件夹和滚动位置。
- 手动导出完整备份时，现在会生成单个 `.zip` 备份包，导入时可直接选择压缩包；旧版备份文件夹仍然兼容。
- 导入备份前会自动写入一份当前数据安全备份包，方便用户在导入后不满意或选错备份时再恢复。
- 设置页数据管理支持直接拖入 `.zip` 备份包导入，减少手动选择步骤；导入前仍会确认并写入安全备份包。
- 统一标签管理、引用格式、研究工作台和文件夹页面的基础视觉样式，减少内联样式并统一页面标题、卡片和拖拽反馈。

#### 修复

- 修复文件夹页面上传文件后自动切到文献库的问题。
- 修复文件夹页面打开文献再返回后回到初始页面的问题。
- 修复手动数据备份只导出文件夹、不方便转移和再次导入的问题。
- 修复文件夹拖拽反馈依赖内联边框、视觉状态不统一的问题。
- 修复部分标签批量操作入口占用顶部空间、页面操作不够清晰的问题。
- 修复安装在带空格、中文或特殊路径时，PDF 本地资源地址可能解析异常，导致原 PDF/校对原图无法加载的问题。
- 修复部分 Windows/Electron 环境下 PDF.js 把本地 PDF 协议响应识别为状态 0，导致仍然提示 `Unexpected server response (0)` 的问题；现在会自动回退到安全的文件缓冲加载。
- 修复旧 PDF 路径不可读时，校对模式直接弹出 `fs:readFileBuffer` 底层错误的问题；已有页图会继续显示，手动选择 PDF 时也会真正使用新选择的文件。
- 修复从移动硬盘、旧电脑或旧安装目录恢复整套软件数据后，数据库里的旧绝对路径导致全部 PDF 原图无法读取、自动补回失败的问题；安装版和便携版都会优先使用当前软件目录下的 `data`，不再默认迁到 C 盘 AppData。
- 修复旧 `storage/文献ID/...` 路径搬家后无法自愈的问题；打开文献、检查原图状态和补回 PDF 时会按当前库目录重新定位，并把可读的新路径写回数据库。
- 修复从校对模式切回阅读模式后，源图/版式阅读器的单页设置被重置为双页的问题；普通阅读模式和源图/版式阅读器会分别保存自己的阅读偏好。
- 修正文件夹来源状态文案：拖入电脑文件夹只会创建同名分类并导入当时的 PDF，不会绑定、扫描或自动同步后续变动；移除容易误解的“绑定磁盘目录”入口。

#### 下载

- `GujiSmart-1.0.5-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.0.5-Portable-x64.exe`：适合免安装便携使用。

### English

#### Improvements

- Added a dedicated Folders page with an Explorer-like tree, folder cards, and document cover previews.
- Added folder drag-and-drop classification and sibling ordering, with safeguards against moving a folder into itself or its descendants.
- Added document cover grids, an Unfiled entry, incremental loading, multi-select dragging, and adjustable document card sizes in the Folders page.
- Added batch actions after selecting documents in the Folders page, including move to folder, remove from current folder, delete document records, and context-menu actions.
- Added document sorting in the Folders page by title, import time, update time, page count, publication year, and last opened time.
- Dropping files or directories into the Folders page now imports them in place and assigns them to the target folder without switching to the Library page.
- Returning from a document opened through the Folders page now restores the previously selected folder and scroll position.
- Manual full backup export now creates a single `.zip` backup package that can be selected directly during import, while legacy backup folders remain supported.
- Before importing a backup, the app now automatically writes a restorable safety backup package of the current data.
- The Settings data management page now supports importing a `.zip` backup package by drag-and-drop, while still confirming the operation and writing a safety backup first.
- Unified baseline visual styling across Tags, Citation, Research, and Folders views, reducing inline styles and standardizing headers, cards, and drag feedback.

#### Fixes

- Fixed Folders page imports unexpectedly navigating to the Library page.
- Fixed returning from a document opened in the Folders page resetting the folder view to its initial state.
- Fixed manual data backup exporting only a folder, which made transfer and later import inconvenient.
- Fixed inconsistent folder drag feedback caused by inline border styles.
- Fixed unclear top-bar batch actions in Tags management by moving selected-tag actions into a floating action bar.
- Fixed local PDF resource parsing in installation paths with spaces, Chinese characters, or special characters, which could prevent the original PDF/proof image view from loading.
- Fixed a PDF.js compatibility issue in some Windows/Electron environments where local PDF protocol responses were reported as status 0 and still showed `Unexpected server response (0)`; the app now falls back to safe file-buffer loading automatically.
- Fixed raw `fs:readFileBuffer` errors when an old PDF path is no longer readable; existing page images continue to display, and manually selected replacement PDFs are now used instead of being short-circuited by stale paths.
- Fixed whole-library restores from an external drive, an old computer, or an old install directory where stale absolute paths could make all original PDFs unreadable and automatic restoration fail. Installer and portable builds now prefer the current software directory's `data` folder instead of moving the library to AppData by default.
- Fixed stale `storage/document-id/...` paths after moving a library. Document open, source-state checks, and PDF restoration now relocate managed files into the active library storage directory and write readable paths back to the database.
- Fixed source/facsimile reader single-page layout resetting to two-page layout after switching from proof mode back to reading mode. The ordinary text reader and source/facsimile reader now keep separate reading preferences.
- Clarified folder source wording: dropping a computer folder only creates a same-named category and imports the PDFs at that moment; it does not bind, scan, or auto-sync future changes. Misleading disk-binding actions were removed.

#### Downloads

- `GujiSmart-1.0.5-Setup-x64.exe` for normal Windows installation.
- `GujiSmart-1.0.5-Portable-x64.exe` for portable use.

## 1.0.4 - 2026-06-21

### 中文

#### 改进

- 改进 PDF 原图与页图缓存恢复逻辑：旧缓存缺失、空文件或损坏时，会优先识别为不可用，并在源 PDF 可读时自动重建当前页图。
- 改进 PDF 本地资源路径处理，兼容中文路径、Windows 盘符以及文件名中的 `#`、`?` 等特殊字符。
- 改进阅读模式与校对模式的切换稳定性，避免异步补图、恢复阅读状态或保存状态晚到后把用户刚选择的模式抢回去。
- 改进补回 PDF 后的当前页预览恢复流程，补回后会立即缓存并显示当前页原图。
- 增强文献资源状态判断，空文件、目录路径或不可读页图不再被误判为可用原图。
- 改进安装版后台检索索引更新流程，上传或 OCR 后的索引 worker 不再依赖 Electron 主进程模块。
- 改进重新 OCR 的交互体验，整本/批量重新 OCR 不再弹出阻塞式确认框，任务会直接进入后台处理并显示非阻塞进度提示。

#### 修复

- 修复部分文献显示“有原图”但左侧原图无法加载的问题。
- 修复删除旧页图缓存后重新上传才恢复正常的缓存状态错误。
- 修复从阅读模式切到校对模式时偶发闪回阅读模式的问题。
- 修复从校对模式切回阅读模式时偶发闪回校对模式的问题。
- 修复本地 PDF 路径被错误编码后导致 `Invalid PDF url data` 的问题。
- 修复安装版上传或 OCR 后后台索引更新提示 `Cannot find module 'electron'` 的问题。
- 修复重新 OCR 确认弹窗遮挡文献库、影响继续操作的问题。
- 修复版式还原校对中，大块竖排识别区域被强制挤成单列、无法自动换列阅读的问题。

#### 下载

- `GujiSmart-1.0.4-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.0.4-Portable-x64.exe`：适合免安装便携使用。

### English

#### Improvements

- Improved PDF source and page-image cache recovery. Missing, empty, or corrupt cached page images are now treated as unavailable and rebuilt from a readable source PDF when possible.
- Improved local PDF resource URL handling for Chinese paths, Windows drive letters, and special filename characters such as `#` and `?`.
- Improved reading/proof mode switching stability so late async image repair, reader-state restore, or state-save results no longer override the mode the user just selected.
- Improved restored-PDF preview recovery so the current page is cached and shown immediately after the source PDF is restored.
- Improved source asset validation so empty files, directory paths, and unreadable page images are no longer reported as available originals.
- Improved packaged-app background search indexing so the upload/OCR index worker no longer depends on Electron main-process modules.
- Improved full-document and batch OCR rerun interaction by removing the blocking confirmation modal and using non-blocking progress messages instead.

#### Fixes

- Fixed cases where documents appeared to have original page images but the left-side original preview could not load.
- Fixed stale page-image cache state where deleting old cached images and re-uploading was required to recover.
- Fixed occasional flicker back to reading mode when switching into proof mode.
- Fixed occasional flicker back to proof mode when switching from proof mode to reading mode.
- Fixed `Invalid PDF url data` caused by incorrectly encoded local PDF paths.
- Fixed packaged uploads/OCR runs showing `Cannot find module 'electron'` during background index updates.
- Fixed the OCR rerun confirmation modal blocking the library view and preventing continued work.
- Fixed facsimile proofreading rendering where large vertical OCR regions were forced into one unreadable column instead of flowing into additional columns.

#### Downloads

- `GujiSmart-1.0.4-Setup-x64.exe` for normal Windows installation.
- `GujiSmart-1.0.4-Portable-x64.exe` for portable use.

## 1.0.3 - 2026-06-20

### 中文

#### 改进

- 优化研究工作台体验，新增轻量“专题概览”，让用户更清楚研究专题、证据摘录、AI 结果和写作导出的关系。
- 优化“研究结果”页签性能，进入页签时只显示轻量摘要；提取结果和分析报告改为按需加载。
- 优化专题文献列表，长标题会自动省略并可悬停查看完整标题，避免撑出卡片。
- 优化 AI 研究结果展示，长证据和报告默认显示摘要，完整数据通过复制或导出获取。
- 优化原文补回后的 PDF/图片预览逻辑，减少“显示有原文但无法预览”的情况。
- 优化 OCR 上传、排队、状态显示和批量处理流程，减少处理状态长时间不更新的问题。
- 改进数据库治理、备份导出导入和大库状态缓存，降低大文献库下的重复刷新压力。

#### 修复

- 修复研究工作台部分页面切换卡顿、信息不清晰的问题。
- 修复研究结果页签点击后直接加载大量 AI 数据导致卡顿的问题。
- 修复专题文献标题过长时超出文本框的问题。
- 修复部分补回原文后阅读模式仍无法正常显示原图的问题。
- 修复部分导入排序、OCR 状态和原文资源识别相关的回归问题。

#### 下载

- `GujiSmart-1.0.3-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.0.3-Portable-x64.exe`：适合免安装便携使用。

### English

#### Improvements

- Improved the research workspace with a lightweight topic overview that makes the relationship between topic documents, evidence notes, AI results, and writing/export clearer.
- Improved the Research Results tab performance. The tab now opens with a lightweight summary, while extracted datasets and reports load only when requested.
- Improved the project document list so long titles are ellipsized with full titles available on hover, preventing card overflow.
- Improved AI research result rendering by showing concise previews for long evidence and reports, while full content remains available through copy/export actions.
- Improved restored-source PDF/image preview handling to reduce cases where a document appears to have source files but cannot preview them.
- Improved OCR upload, queueing, status display, and batch processing flows to reduce stale processing states.
- Improved database maintenance, backup/export/import coverage, and large-library state caching to reduce repeated heavy refreshes.

#### Fixes

- Fixed research workspace tab switching stutters and unclear empty/summary states.
- Fixed the Research Results tab loading too much AI data immediately after being opened.
- Fixed long project document titles overflowing their container.
- Fixed cases where restored source files still failed to show original page images in reading mode.
- Fixed regressions around import sorting, OCR status reconciliation, and source asset detection.

#### Downloads

- `GujiSmart-1.0.3-Setup-x64.exe` for normal Windows installation.
- `GujiSmart-1.0.3-Portable-x64.exe` for portable use.

## 1.0.2 - 2026-06-15

### 中文

#### 改进

- 优化 OCR 导入与批量处理稳定性，包括队列恢复、进度显示、PDF 上传和 OCR 结果保存。
- 为旧版搜索索引用户增加数据库维护指引。
- 增加强制旧数据库维护流程：清理旧搜索索引、压缩数据库，然后在后台继续重建轻量索引。
- 优化大文献库体验，减少重复的全量侧栏/统计刷新，并改进文献库状态缓存。
- 增强数据库空间管理，提供更安全的诊断、旧索引清理、轻量索引重建和手动压缩能力。
- 加固构建工具依赖，使完整依赖审计和生产依赖审计都通过。

#### 修复

- 修复部分已有识别页的文献仍被错误计入“未识别”的问题。
- 修复旧索引已经清理后，“一键瘦身搜索索引”仍会重复触发全量重建的问题。
- 修复启动维护提示流程，旧数据库需要完成升级和压缩后再继续使用。
- 修复原文阅读图片、页面初始化、导入队列、OCR 进度、OCR 版式去重和搜索索引一致性相关回归问题。

#### 下载

- `GujiSmart-1.0.2-Setup-x64.exe`：适合普通 Windows 安装。
- `GujiSmart-1.0.2-Portable-x64.exe`：适合免安装便携使用。

### English

#### Improvements

- Improved OCR import and batch processing stability, including queue recovery, progress reporting, PDF upload handling, and OCR result saving.
- Added database maintenance guidance for users upgrading from older search-index versions.
- Added a required legacy database maintenance flow that cleans old search indexes, compacts the database, and then continues lightweight index rebuilding in the background.
- Improved large-library behavior by reducing repeated full sidebar/statistics refreshes and improving cached library state handling.
- Enhanced database storage management with safer diagnostics, old-index cleanup, lightweight search index rebuilding, and manual compaction.
- Hardened build tool dependencies so both full and production dependency audits pass.

#### Fixes

- Fixed documents with existing recognized pages being incorrectly counted as unrecognized.
- Fixed repeated "one-click search index slimming" after old indexes have already been cleaned.
- Fixed startup maintenance guidance so old databases must be upgraded and compacted before continuing.
- Fixed regressions around source reader images, page initialization, import queues, OCR progress, OCR layout deduplication, and search-index consistency.

#### Downloads

- `GujiSmart-1.0.2-Setup-x64.exe` for normal Windows installation.
- `GujiSmart-1.0.2-Portable-x64.exe` for portable use.

## 0.9.9 - 2026-06-11

### 中文

- 首次开源发布。

### English

- Initial open-source release.
- 知识图谱新增“选择文献并提取”入口：分析范围复用文献库的题名/作者搜索、文献类型、标签和文件夹筛选，支持单本、多本及拖拽框选；确认后才进入研究提取流程，既有图谱材料集与历史数据保持不变。
