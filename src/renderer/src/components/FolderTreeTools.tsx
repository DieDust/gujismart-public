import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, Dropdown, Modal, Select, message } from 'antd'
import { MoreOutlined } from '@ant-design/icons'
import type { Folder, FolderBatchPayload } from '@shared/types'
import { flattenVisibleFolders, type FolderTreeNode } from '../utils/folders'

function restore(key: string): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) || '[]')
    if (Array.isArray(saved)) return new Set(saved.filter((v): v is string => typeof v === 'string'))
  } catch { /* Invalid or unavailable storage starts with a closed tree. */ }
  return new Set()
}

// Persist expanded branches only. New branches stay closed, even after imports.
export function useFolderExpansion<T extends Folder>(tree: FolderTreeNode<T>[], current?: string | null) {
  const project = tree[0]?.library_project_id
  const key = project ? `gujismart.library.folderExpanded.v1.${project}` : ''
  const [saved, setSaved] = useState(() => ({ key, ids: restore(key) }))
  const expanded = useMemo(() => saved.key === key ? saved.ids : restore(key), [key, saved])
  const all = useMemo(() => flattenVisibleFolders(tree, []), [tree])
  const parents = useMemo(() => new Map(all.map((f) => [f.id, f.parent_id])), [all])
  const branches = useMemo(() => all.filter((f) => f.children.length).map((f) => f.id), [all])
  const visible = useMemo(() => flattenVisibleFolders(tree, branches.filter((id) => !expanded.has(id))), [tree, branches, expanded])
  const setOpen = useCallback((ids: string[], open: boolean) => {
    if (!key) return
    setSaved((prev) => {
      const next = new Set(prev.key === key ? prev.ids : restore(key))
      for (const id of ids) {
        if (open) next.add(id)
        else next.delete(id)
      }
      return { key, ids: next }
    })
  }, [key])
  useEffect(() => {
    if (!key || key !== saved.key) return
    try { localStorage.setItem(key, JSON.stringify([...saved.ids])) } catch { /* session only */ }
  }, [key, saved])
  // A refresh with the same path must not reopen a manually collapsed parent.
  const chain = useMemo(() => {
    const path = new Set<string>()
    let parent = current && parents.get(current)
    while (parent && !path.has(parent)) {
      path.add(parent)
      parent = parents.get(parent)
    }
    return JSON.stringify([...path])
  }, [current, parents])
  useEffect(() => {
    if (chain !== '[]') setOpen(JSON.parse(chain), true)
  }, [chain, current, setOpen])
  return { expanded, setOpen, visible, all, branches, project }
}

type Tree = ReturnType<typeof useFolderExpansion<Folder>>
export function useFolderBatch(tree: Tree, refresh: (change: FolderBatchPayload) => Promise<void>) {
  const { project, visible, all, branches, setOpen } = tree
  const [mode, setMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [moving, setMoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [target, setTarget] = useState('')
  const anchor = useRef<string | null>(null)
  const reset = useCallback(() => {
    setSelected(new Set())
    setMode(false)
    setMoving(false)
    anchor.current = null
  }, [])
  useEffect(reset, [project, reset])
  const ids = all.filter((f) => selected.has(f.id)).map((f) => f.id)
  function toggle(id: string, range = false) {
    if (busy) return
    const start = range ? visible.findIndex((f) => f.id === anchor.current) : -1
    const end = visible.findIndex((f) => f.id === id)
    setMode(true)
    setSelected((prev) => {
      const next = new Set(prev)
      if (start >= 0 && end >= 0) {
        for (let i = Math.min(start, end); i <= Math.max(start, end); i++) next.add(visible[i].id)
      } else if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    if (start < 0) anchor.current = id
  }
  async function apply(change: FolderBatchPayload) {
    setBusy(true)
    try {
      await window.api.batchFolders(change)
    } catch (e) {
      message.error(e instanceof Error ? e.message : '未能更新文件夹')
      return
    } finally { setBusy(false) }
    if (change.action === 'move' && change.parentId) setOpen([change.parentId], true)
    if (change.action === 'delete') setOpen(change.ids, false)
    reset()
    try { await refresh(change) } catch { message.warning('已保存，请刷新文献库') }
  }
  const options = useMemo(() => {
    if (!moving) return []
    const blocked = new Set(selected)
    const choices = [{ value: '', label: '顶层文件夹' }]
    const path: string[] = []
    for (const row of all) {
      path.length = row.depth
      path.push(row.name)
      if (row.parent_id && blocked.has(row.parent_id)) blocked.add(row.id)
      if (!blocked.has(row.id)) choices.push({ value: row.id, label: path.join(' / ') })
    }
    return choices
  }, [all, selected, moving])
  const actions = <Dropdown trigger={['click']} disabled={busy} menu={{
    items: [
      { key: 'select', label: mode ? '退出多选' : '多选文件夹' },
      { key: 'expand', label: '全部展开', disabled: !branches.length },
      { key: 'collapse', label: '全部收起', disabled: !branches.length },
    ],
    onClick: ({ key }) => {
      if (key === 'select') { if (mode) reset(); else setMode(true) }
      else setOpen(branches, key === 'expand')
    },
  }}>
    <Button size="small" type="text" aria-label="文件夹操作" icon={<MoreOutlined />} />
  </Dropdown>
  const tools = mode ? <div className="folder-batch-tools">
    <div><span>已选 {ids.length} 项</span>
      <Button size="small" type="text" disabled={busy} onClick={reset}>完成</Button>
    </div>
    <div>
      <Button size="small" type="text" disabled={busy} onClick={() => {
        const picked = visible.every((f) => selected.has(f.id))
        setSelected(picked ? new Set() : new Set(visible.map((f) => f.id)))
        anchor.current = null
      }}>{visible.every((f) => selected.has(f.id)) ? '清空' : '全选可见'}</Button>
      <Button size="small" disabled={!ids.length || busy} onClick={() => { setTarget(''); setMoving(true) }}>移动</Button>
      <Dropdown trigger={['click']} disabled={!ids.length || busy} menu={{
        items: [
          { key: 'open', label: '展开所选' }, { key: 'close', label: '收起所选' },
          { key: 'delete', danger: true, label: '删除所选文件夹' },
        ],
        onClick: ({ key }) => {
          if (key !== 'delete') { setOpen(ids, key === 'open'); return }
          Modal.confirm({
            title: `删除 ${ids.length} 个文件夹？`,
            content: '仅删除所选文件夹和归类关系，不删除文献或磁盘原件。未选中的直接子文件夹将移到顶层。',
            okText: '删除文件夹', okType: 'danger', cancelText: '取消',
            onOk: () => apply({ action: 'delete', projectId: project, ids }),
          })
        },
      }}>
        <Button size="small" aria-label="所选文件夹操作" icon={<MoreOutlined />} />
      </Dropdown>
    </div>
    <Modal title={`移动 ${ids.length} 个文件夹`} open={moving} okText="移动" cancelText="取消"
      confirmLoading={busy} onCancel={() => setMoving(false)}
      onOk={() => apply({ action: 'move', projectId: project, ids, parentId: target || null })}>
      <p>同时选择父子文件夹时，保留原有层级。</p>
      <Select style={{ width: '100%' }} showSearch optionFilterProp="label" options={options}
        value={target} onChange={setTarget} aria-label="移动到文件夹" />
    </Modal>
  </div> : null
  return { actions, tools, selected, mode, toggle, busy }
}
