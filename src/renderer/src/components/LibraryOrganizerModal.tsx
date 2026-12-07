import { useEffect, useState } from 'react'
import { Alert, Button, Checkbox, Input, Modal, Select, Space, Tabs, Typography, message } from 'antd'
import { DeleteOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import type {
  LibraryOrganizationChange, LibraryOrganizationDraft, LibraryOrganizationField, LibraryOrganizationFolderMode,
  LibraryOrganizationRequest, LibraryOrganizationRule, LibraryOrganizationScope, LlmProviderProfile,
} from '@shared/types'
import { getErrorMessage } from '@shared/errors'
import { LIBRARY_RELATIONS_CHANGED_EVENT } from '../utils/libraryEvents'

const FIELD_OPTIONS = [
  { label: '文献标题', value: 'title' },
  { label: '磁盘文件名', value: 'fileName' },
  { label: '文件夹', value: 'folder' },
  { label: '标签', value: 'tags' },
]

interface EditableRule {
  id: string
  target: LibraryOrganizationRule['target']
  pattern: string
  flags: string
  title: string
  fileName: string
  folder: string
  tags: string
}

interface Settings {
  fields: LibraryOrganizationField[]
  folderMode: LibraryOrganizationFolderMode
  rules: EditableRule[]
  useAi: boolean
  prompt: string
}

const DEFAULTS: Settings = { fields: ['folder', 'tags'], folderMode: 'add', rules: [], useAi: false, prompt: '' }
const SOURCE_LABELS = { rules: '规则', ai: '内置 AI', mcp: '外部 MCP' }

interface Props {
  selectedIds: string[]
  folderId?: string | null
  folderName?: string
  unfiled?: boolean
  onClose: () => void
}

function storedSettings(projectId: string): Settings {
  try {
    const saved = localStorage.getItem('gujismart.organizer.' + projectId)
    if (saved) return { ...DEFAULTS, ...JSON.parse(saved) }
  } catch {
    // An unavailable or old preference should leave the editor usable.
  }
  return DEFAULTS
}

function toRule(rule: EditableRule): LibraryOrganizationRule {
  const { target, pattern, flags, title, fileName, folder, tags } = rule
  return {
    target, pattern, flags: flags.trim(),
    values: {
      ...(title.trim() ? { title } : {}),
      ...(fileName.trim() ? { fileName } : {}),
      ...(folder.trim() ? { folderPath: folder.trim().split('/').map((segment) => segment.trim()) } : {}),
      ...(tags.trim() ? { tags: tags.split(/[,，\n]/).map((tag) => tag.trim()).filter(Boolean) } : {}),
    },
  }
}

function describeChange(change: LibraryOrganizationChange) {
  const lines: Array<{ label: string; from?: string; to: string }> = []
  if (change.title !== undefined) lines.push({ label: '标题', from: change.currentTitle, to: change.title })
  if (change.fileName !== undefined) lines.push({ label: '文件名', from: change.currentFileName || '', to: change.fileName })
  if (change.folderPath) lines.push({
    label: '文件夹', from: change.currentFolders.map((parts) => parts.join(' / ')).join('、') || '未分类',
    to: change.folderPath.join(' / '),
  })
  if (change.tags?.length) lines.push({ label: '添加标签', to: change.tags.join('、') })
  return lines
}

export default function LibraryOrganizerModal({ selectedIds, folderId, folderName, unfiled, onClose }: Props) {
  const [projectId, setProjectId] = useState('')
  const [settings, setSettings] = useState(DEFAULTS)
  const [aiProfile, setAiProfile] = useState<LlmProviderProfile | null>(null)
  const [scopeKey, setScopeKey] = useState<'documents' | 'folder' | 'unfiled' | 'project'>(
    selectedIds.length ? 'documents' : folderId ? 'folder' : unfiled ? 'unfiled' : 'project',
  )
  const [tab, setTab] = useState('configure')
  const [drafts, setDrafts] = useState<LibraryOrganizationDraft[]>([])
  const [draftId, setDraftId] = useState('')
  const [chosenIds, setChosenIds] = useState<string[]>([])
  const [next, setNext] = useState<{ request: LibraryOrganizationRequest; id: string; untilId: string | null } | null>(null)
  const [scanned, setScanned] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    void window.api.listLlmProviderProfiles().then(({ current }) => {
      if (alive) setAiProfile(current)
    }).catch(() => undefined)
    void window.api.getActiveLibraryProject().then(async (project) => {
      if (!alive) return
      setSettings(storedSettings(project.id))
      setProjectId(project.id)
      const pending = await window.api.listLibraryOrganizationDrafts(project.id)
      if (!alive) return
      setDrafts((current) => [...current, ...pending.filter(({ id }) => !current.some((draft) => draft.id === id))])
    }).catch((reason) => { if (alive) setError(getErrorMessage(reason, '无法打开文献整理')) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!projectId) return
    try {
      localStorage.setItem('gujismart.organizer.' + projectId, JSON.stringify(settings))
    } catch {
      // Preferences can still be used in this session.
    }
  }, [projectId, settings])

  const active = drafts.find((draft) => draft.id === draftId)

  function selectDraft(draft: LibraryOrganizationDraft | undefined): void {
    setDraftId(draft?.id || '')
    setChosenIds(draft?.changes.map(({ docId }) => docId) || [])
  }

  function updateSettings(values: Partial<Settings>): void {
    setSettings((current) => ({ ...current, ...values }))
    setNext(null)
  }

  function editRule(id: string, values: Partial<EditableRule>): void {
    updateSettings({ rules: settings.rules.map((rule) => rule.id === id ? { ...rule, ...values } : rule) })
  }

  function currentScope(): LibraryOrganizationScope {
    if (scopeKey === 'documents') return { kind: 'documents', docIds: selectedIds }
    if (scopeKey === 'folder' && folderId) return { kind: 'folder', folderId }
    if (scopeKey === 'unfiled') return { kind: 'unfiled' }
    return { kind: 'project' }
  }

  async function generate(resume = false): Promise<void> {
    if (!projectId || busy || (resume && !next)) return
    if (!settings.fields.length) {
      setError('请选择要整理的字段')
      return
    }
    setBusy(true)
    setError('')
    try {
      const request: LibraryOrganizationRequest = resume && next ? next.request : {
        projectId, scope: currentScope(), fields: settings.fields, folderMode: settings.folderMode,
        rules: settings.rules.map(toRule), useAi: settings.useAi, prompt: settings.prompt,
      }
      const result = await window.api.previewLibraryOrganization({
        ...request, afterId: resume ? next?.id : null, untilId: resume ? next?.untilId : null,
      })
      setScanned(result.scanned)
      setNext(result.nextId ? { request, id: result.nextId, untilId: result.untilId } : null)
      if (result.draft) {
        const draft = result.draft
        setDrafts((current) => [draft, ...current])
        selectDraft(draft)
        setTab('review')
      } else {
        message.info('这批文献没有需要应用的更改')
      }
    } catch (reason) {
      setError(getErrorMessage(reason, '无法生成整理建议'))
    } finally {
      setBusy(false)
    }
  }

  async function refreshDrafts(): Promise<void> {
    if (!projectId || busy) return
    setBusy(true)
    setError('')
    try {
      const pending = await window.api.listLibraryOrganizationDrafts(projectId)
      setDrafts(pending)
      if (!pending.some(({ id }) => id === draftId)) selectDraft(pending[0])
    } catch (reason) {
      setError(getErrorMessage(reason, '无法读取待审核建议'))
    } finally {
      setBusy(false)
    }
  }

  async function finishDraft(apply: boolean): Promise<void> {
    if (!active || busy) return
    setBusy(true)
    setError('')
    try {
      if (apply) {
        const result = await window.api.applyLibraryOrganizationDraft(projectId, active.id, chosenIds)
        window.dispatchEvent(new Event(LIBRARY_RELATIONS_CHANGED_EVENT))
        message.success('已整理 ' + result.applied + ' 篇文献')
      } else {
        await window.api.discardLibraryOrganizationDraft(projectId, active.id)
      }
      const remaining = drafts.filter(({ id }) => id !== active.id)
      setDrafts(remaining)
      selectDraft(remaining[0])
    } catch (reason) {
      setError(getErrorMessage(reason, '无法处理这份整理建议'))
    } finally {
      setBusy(false)
    }
  }

  const nextButton = next ? <Button onClick={() => void generate(true)} loading={busy}>继续预览下一批</Button> : null
  const scopeOptions = [
    ...(selectedIds.length ? [{ value: 'documents', label: '所选文献（' + selectedIds.length + ' 篇）' }] : []),
    ...(folderId ? [{ value: 'folder', label: (folderName || '当前文件夹') + '及其子文件夹' }] : []),
    ...(unfiled ? [{ value: 'unfiled', label: '未分类文献' }] : []),
    { value: 'project', label: '当前文献项目' },
  ]
  const fieldInputs: Array<{ key: 'title' | 'fileName' | 'folder' | 'tags'; placeholder: string }> = [
    { key: 'title', placeholder: '新标题，支持 $1' },
    { key: 'fileName', placeholder: '新文件名主体，支持 $1' },
    { key: 'folder', placeholder: '文件夹路径，例如 史料/清代' },
    { key: 'tags', placeholder: '要添加的标签，逗号分隔' },
  ]
  return (
    <Modal title="文献整理" open width={780} footer={null} onCancel={onClose} closable={!busy} maskClosable={!busy} keyboard={!busy}>
      {error && <Alert type="error" showIcon message={error} />}
      <Tabs
        activeKey={tab}
        onChange={(key) => {
          setTab(key)
          if (key === 'review' && !active) selectDraft(drafts[0])
        }}
        items={[
          {
            key: 'configure', label: '新建整理', children: (
              <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <Typography.Text type="secondary">选好范围和字段后生成预览，再到「待审核」勾选并应用建议。</Typography.Text>
                <div>
                  <label htmlFor="organizer-scope">整理范围</label>
                  <Select id="organizer-scope" style={{ display: 'block', width: '100%' }} value={scopeKey} options={scopeOptions} disabled={busy}
                    onChange={(value) => { setScopeKey(value); setNext(null) }} />
                </div>
                <Space direction="vertical" size={4}>
                  <Typography.Text>整理字段</Typography.Text>
                  <Checkbox.Group options={FIELD_OPTIONS} value={settings.fields} disabled={busy}
                    onChange={(values) => updateSettings({ fields: values as LibraryOrganizationField[] })} />
                  {settings.fields.includes('title') ? (
                    <Typography.Text type="secondary">修改标题会同步到收录同一篇文献的其他项目。</Typography.Text>
                  ) : null}
                  {settings.fields.includes('fileName') ? (
                    <Typography.Text type="secondary">磁盘文件名用于本项目同步到「文献目录」的文件。</Typography.Text>
                  ) : null}
                </Space>
                {settings.fields.includes('folder') ? (
                  <div>
                    <label htmlFor="organizer-folder-mode">文件夹操作</label>
                    <Select id="organizer-folder-mode" style={{ display: 'block', width: '100%' }} value={settings.folderMode} disabled={busy}
                      onChange={(folderMode) => updateSettings({ folderMode })}
                      options={[{ value: 'add', label: '加入目标文件夹，保留原归类' }, { value: 'move', label: '移入目标文件夹，替换本项目的原文件夹归属' }]} />
                  </div>
                ) : null}
                {settings.rules.length ? <Typography.Text type="secondary">正文按页匹配。规则按顺序填充字段，$0 代表完整匹配，$1 代表第一组。</Typography.Text> : null}
                {settings.rules.map((rule, index) => (
                  <Space direction="vertical" key={rule.id} style={{ width: '100%', border: '1px solid var(--gs-border)', padding: 10, borderRadius: 8 }}>
                    <Space wrap>
                      <Select aria-label={'规则 ' + (index + 1) + ' 匹配字段'} value={rule.target} disabled={busy} style={{ width: 126 }}
                        onChange={(target) => editRule(rule.id, { target })}
                        options={[{ value: 'title', label: '匹配标题' }, { value: 'fileName', label: '匹配文件名' }, { value: 'body', label: '匹配正文' }]} />
                      <Input aria-label="正则表达式" placeholder="正则表达式" value={rule.pattern} disabled={busy} maxLength={240}
                        onChange={(event) => editRule(rule.id, { pattern: event.target.value })} />
                      <Input aria-label="正则选项" placeholder="选项 i m s u" value={rule.flags} disabled={busy} maxLength={4} style={{ width: 112 }}
                        onChange={(event) => editRule(rule.id, { flags: event.target.value })} />
                      <Button aria-label={'删除规则 ' + (index + 1)} icon={<DeleteOutlined />} disabled={busy}
                        onClick={() => updateSettings({ rules: settings.rules.filter(({ id }) => id !== rule.id) })} />
                    </Space>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                      {fieldInputs.filter(({ key }) => settings.fields.includes(key)).map(({ key, placeholder }) => (
                        <Input key={key} aria-label={placeholder} placeholder={placeholder} value={rule[key]} disabled={busy}
                          onChange={(event) => editRule(rule.id, { [key]: event.target.value })} />
                      ))}
                    </div>
                  </Space>
                ))}
                <Button icon={<PlusOutlined />} disabled={busy || settings.rules.length >= 20}
                  onClick={() => updateSettings({ rules: [...settings.rules, { id: crypto.randomUUID(), target: 'title', pattern: '', flags: '', title: '', fileName: '', folder: '', tags: '' }] })}>
                  添加正则规则
                </Button>
                <Checkbox disabled={busy} checked={settings.useAi} onChange={(event) => updateSettings({ useAi: event.target.checked })}>
                  用当前 AI 生成整理建议
                </Checkbox>
                {settings.useAi ? (
                  <Space direction="vertical" size={4} style={{ width: '100%' }}>
                    <Typography.Text>
                      当前模型　{aiProfile ? `${aiProfile.provider || aiProfile.name} · ${aiProfile.model}` : '使用设置中启用的模型'}
                    </Typography.Text>
                    {aiProfile?.credential && !aiProfile.credential.configured ? (
                      <Typography.Text type="warning">请在设置中的 AI 服务添加密钥或切换模型。</Typography.Text>
                    ) : null}
                    <Typography.Text type="secondary">模型读取文献标题和部分正文，补充正则规则尚未填入的字段。</Typography.Text>
                    <label htmlFor="organizer-ai-prompt">整理要求（选填）</label>
                    <Input.TextArea id="organizer-ai-prompt" placeholder="例如按朝代和主题归入二级文件夹，再添加地域标签。"
                      maxLength={4000} autoSize={{ minRows: 2, maxRows: 6 }} disabled={busy} value={settings.prompt}
                      onChange={(event) => updateSettings({ prompt: event.target.value })} />
                  </Space>
                ) : null}
                <Space wrap>
                  <Button type="primary" disabled={!projectId} loading={busy} onClick={() => void generate()}>生成整理预览</Button>
                  {nextButton}
                  {scanned !== null ? <Typography.Text type="secondary">本批查看 {scanned} 篇</Typography.Text> : null}
                </Space>
              </Space>
            ),
          },
          {
            key: 'review', label: '待审核（' + drafts.length + '）', children: (
              <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <Space wrap>
                  <Select value={draftId || undefined} aria-label="选择整理建议" placeholder="选择整理建议" disabled={busy || !drafts.length}
                    style={{ width: 330, maxWidth: '70vw' }} options={drafts.map((draft) => ({
                      value: draft.id, label: SOURCE_LABELS[draft.source] + ' · ' + new Date(draft.createdAt).toLocaleString() + ' · ' + draft.changes.length + ' 篇',
                    }))}
                    onChange={(id) => selectDraft(drafts.find((draft) => draft.id === id))} />
                  <Button icon={<ReloadOutlined />} loading={busy} disabled={!projectId} onClick={() => void refreshDrafts()}>刷新</Button>
                </Space>
                {active ? (
                  <>
                    <Checkbox checked={chosenIds.length === active.changes.length}
                      indeterminate={chosenIds.length > 0 && chosenIds.length < active.changes.length} disabled={busy}
                      onChange={(event) => setChosenIds(event.target.checked ? active.changes.map(({ docId }) => docId) : [])}>
                      全选 · 已选 {chosenIds.length} 篇
                    </Checkbox>
                    <div style={{ maxHeight: '42vh', overflowY: 'auto' }}>
                      {active.changes.map((change) => (
                        <div key={change.docId} style={{ padding: '9px 0', borderBottom: '1px solid var(--gs-border)', overflowWrap: 'anywhere' }}>
                          <Checkbox checked={chosenIds.includes(change.docId)} disabled={busy} onChange={(event) =>
                            setChosenIds((ids) => event.target.checked ? [...ids, change.docId] : ids.filter((id) => id !== change.docId))}>
                            {change.currentTitle || change.currentFileName || '未命名文献'}
                          </Checkbox>
                          <div style={{ marginLeft: 24 }}>
                            {describeChange(change).map(({ label, from, to }) => (
                              <div key={label}><Typography.Text type="secondary">
                                {label === '文件夹' && active.folderMode === 'add' ? '加入文件夹' : label}　{from && (label !== '文件夹' || active.folderMode === 'move') ? from + ' → ' : ''}
                              </Typography.Text>{to}</div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <Space wrap>
                      <Button type="primary" disabled={!chosenIds.length} loading={busy} onClick={() => void finishDraft(true)}>应用选中项</Button>
                      <Button disabled={busy} onClick={() => void finishDraft(false)}>忽略此建议</Button>
                      {nextButton}
                    </Space>
                  </>
                ) : <><Typography.Text type="secondary">没有待审核的整理建议</Typography.Text>{nextButton}</>}
              </Space>
            ),
          },
        ]}
      />
    </Modal>
  )
}
