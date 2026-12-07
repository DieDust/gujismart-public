import { useEffect, useState } from 'react'
import { Alert, Button, Modal, Space, Typography, message } from 'antd'
import type { LibraryFolderRecoveryPreview } from '@shared/types'
import { getErrorMessage } from '@shared/errors'
import { LIBRARY_RELATIONS_CHANGED_EVENT } from '../utils/libraryEvents'

export default function LibraryFolderRecoveryModal({ onClose }: { onClose: () => void }) {
  const [preview, setPreview] = useState<LibraryFolderRecoveryPreview | null>(null)
  const [operation, setOperation] = useState<'scan' | 'apply' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => () => { void window.api.cancelLibraryFolderRecovery().catch(() => undefined) }, [])

  async function scan(): Promise<void> {
    setPreview(null)
    setError('')
    setOperation('scan')
    try {
      setPreview(await window.api.previewLibraryFolderRecovery())
    } catch (reason) {
      setError(getErrorMessage(reason, '无法扫描原始目录'))
    } finally {
      setOperation(null)
    }
  }

  async function apply(): Promise<void> {
    if (!preview?.additions) return
    setOperation('apply')
    setError('')
    try {
      const result = await window.api.applyLibraryFolderRecovery(preview.id)
      window.dispatchEvent(new Event(LIBRARY_RELATIONS_CHANGED_EVENT))
      message.success(`已为 ${result.applied} 篇文献补回目录归属`)
      onClose()
    } catch (reason) {
      setError(getErrorMessage(reason, '无法恢复导入目录'))
    } finally {
      setOperation(null)
    }
  }

  return (
    <Modal title="恢复导入目录" open width={650} onCancel={onClose} closable={operation !== 'apply'}
      maskClosable={operation !== 'apply'} keyboard={operation !== 'apply'}
      footer={(
        <Space wrap>
          <Button onClick={onClose} disabled={operation === 'apply'}>{operation === 'scan' ? '停止扫描' : '关闭'}</Button>
          <Button onClick={() => void scan()} disabled={operation !== null}>{preview ? '重新选择目录' : '选择原始目录'}</Button>
          {preview?.additions ? (
            <Button type="primary" loading={operation === 'apply'} onClick={() => void apply()}>恢复 {preview.additions} 篇</Button>
          ) : null}
        </Space>
      )}>
      <Space direction="vertical" style={{ width: '100%' }} size="middle">
        <Typography.Text>选择当年导入时的上级目录。软件会按文件内容匹配本项目已有的文献，确认后为它们补上原来的文件夹层级。</Typography.Text>
        {error ? <Alert type="error" showIcon message={error} /> : null}
        {operation === 'scan' ? <Typography.Text type="secondary" role="status">正在核对目录和文件内容…</Typography.Text> : null}
        {preview ? (
          <>
            <Typography.Text role="status">
              扫描 {preview.scannedFiles} 个文件，{preview.additions} 篇可恢复，{preview.alreadyAssigned} 篇已在对应目录。
            </Typography.Text>
            {preview.unmatchedFiles || preview.ambiguousFiles || preview.unreadableFiles ? (
              <Typography.Text type="secondary">
                {preview.unmatchedFiles} 个无匹配，{preview.ambiguousFiles} 个归属有歧义，{preview.unreadableFiles} 个无法核对。可缩小目录范围后再扫描。
              </Typography.Text>
            ) : null}
            {preview.examples.length > 0 ? (
              <div style={{ maxHeight: '38vh', overflowY: 'auto' }}>
                {preview.examples.map(({ docId, title, folderPath }) => (
                  <div key={docId} style={{ padding: '8px 0', borderBottom: '1px solid var(--gs-border)', overflowWrap: 'anywhere' }}>
                    <Typography.Text>{title || '未命名文献'}</Typography.Text>
                    <div><Typography.Text type="secondary">{folderPath.join(' / ')}</Typography.Text></div>
                  </div>
                ))}
              </div>
            ) : null}
            {preview.examples.length < preview.additions ? (
              <Typography.Text type="secondary">显示前 {preview.examples.length} 篇。确认后将恢复全部 {preview.additions} 篇匹配的文献。</Typography.Text>
            ) : null}
          </>
        ) : null}
      </Space>
    </Modal>
  )
}
