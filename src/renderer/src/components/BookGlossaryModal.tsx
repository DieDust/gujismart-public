import { useEffect, useState } from 'react'
import { Button, Empty, Input, Modal, Popconfirm, Space, Switch, Tag, Typography, message } from 'antd'
import { getErrorMessage } from '@shared/errors'
import type { TranslationGlossaryTerm } from '@shared/types'

interface Props {
  docId: string
  projectId?: string | null
  onClose: () => void
}

type Edit = { id?: string; source: string; target: string }

export default function BookGlossaryModal({ docId, projectId, onClose }: Props) {
  const [terms, setTerms] = useState<TranslationGlossaryTerm[]>([])
  const [edit, setEdit] = useState<Edit | null>(null)
  const [working, setWorking] = useState(false)
  const [extracting, setExtracting] = useState(false)

  useEffect(() => {
    let open = true
    window.api.listTranslationGlossaryTerms({ scope: 'book', docId, includeDisabled: true })
      .then((items) => { if (open) setTerms(items) })
      .catch((error) => { if (open) message.error(getErrorMessage(error, '无法读取本书术语')) })
    return () => { open = false }
  }, [docId])

  async function save(term: Edit, enabled?: boolean): Promise<void> {
    setWorking(true)
    try {
      const current = terms.find((item) => item.id === term.id)
      const saved = await window.api.upsertTranslationGlossaryTerm({
        scope: 'book', docId, id: term.id, sourceTerm: term.source, targetTerm: term.target,
        enabled: enabled ?? (current ? Boolean(current.enabled) : true), note: current?.note,
      })
      setTerms((items) => [saved, ...items.filter((item) => item.id !== saved.id)])
      setEdit(null)
    } catch (error) {
      message.error(getErrorMessage(error, '无法保存本书术语'))
    } finally {
      setWorking(false)
    }
  }

  async function remove(term: TranslationGlossaryTerm): Promise<void> {
    setWorking(true)
    try {
      await window.api.deleteTranslationGlossaryTerm(term.id)
      setTerms((items) => items.filter((item) => item.id !== term.id))
    } catch (error) {
      message.error(getErrorMessage(error, '无法删除本书术语'))
    } finally {
      setWorking(false)
    }
  }

  async function extract(): Promise<void> {
    setExtracting(true)
    try {
      const result = await window.api.prepareBookTranslationGlossary(docId, projectId)
      setTerms(await window.api.listTranslationGlossaryTerms({ scope: 'book', docId, includeDisabled: true }))
      message.success(result.reused ? '已沿用此书的抽样术语' : '已新增 ' + result.added + ' 条术语')
    } catch (error) {
      message.error(getErrorMessage(error, '自动提取术语失败'))
    } finally {
      setExtracting(false)
    }
  }

  return (
    <Modal title="本书术语表" open footer={null} width={700} onCancel={onClose}>
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Typography.Text type="secondary">整书翻译会抽样补充术语。手工确认的译名优先用于本书后续翻译。</Typography.Text>
        <Space wrap>
          <Button type="primary" disabled={working || extracting} onClick={() => setEdit({ source: '', target: '' })}>添加术语</Button>
          <Button disabled={working} loading={extracting} onClick={() => void extract()}>从本书提取术语</Button>
        </Space>
        {edit ? (
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <Input aria-label="原词" placeholder="原词" maxLength={160} value={edit.source}
              onChange={(event) => setEdit({ ...edit, source: event.target.value })} style={{ width: 176 }} />
            <Input aria-label="统一译名" placeholder="统一译名" maxLength={160} value={edit.target}
              onChange={(event) => setEdit({ ...edit, target: event.target.value })} style={{ width: 176 }} />
            <Button type="primary" loading={working} disabled={!edit.source.trim() || !edit.target.trim() || extracting}
              onClick={() => void save(edit)}>保存术语</Button>
            <Button onClick={() => setEdit(null)}>取消</Button>
          </div>
        ) : null}
        {terms.length ? (
          <div style={{ maxHeight: '50vh', overflow: 'auto' }}>
            {terms.map((term) => (
              <div key={term.id} style={{
                display: 'grid', gridTemplateColumns: 'minmax(100px, 1fr) minmax(100px, 1fr) auto',
                padding: '10px 4px', gap: 8, borderBottom: '1px solid var(--gs-border)', alignItems: 'center',
              }}>
                <Typography.Text style={{ overflowWrap: 'anywhere' }}>{term.source_term}</Typography.Text>
                <Typography.Text style={{ overflowWrap: 'anywhere' }}>{term.target_term}</Typography.Text>
                <Space wrap>
                  {term.origin === 'ai' ? <Tag>自动提取</Tag> : null}
                  <Switch aria-label={'启用术语 ' + term.source_term} size="small" checked={Boolean(term.enabled)} disabled={working || extracting}
                    onChange={(enabled) => void save({ id: term.id, source: term.source_term, target: term.target_term }, enabled)} />
                  <Button type="text" size="small" disabled={working || extracting}
                    onClick={() => setEdit({ id: term.id, source: term.source_term, target: term.target_term })}>编辑</Button>
                  <Popconfirm title="删除此术语？" okText="删除" cancelText="取消" onConfirm={() => void remove(term)}>
                    <Button danger type="text" size="small" disabled={working || extracting}>删除</Button>
                  </Popconfirm>
                </Space>
              </div>
            ))}
          </div>
        ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="本书还没有术语" />}
      </Space>
    </Modal>
  )
}
