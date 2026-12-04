import { useState } from 'react'
import { Button, Dropdown, Space, message } from 'antd'
import { APP_UPDATE_ENDPOINTS, getAppUpdateEndpointLabel, normalizeAppUpdateRoute, type AppUpdateEndpoint } from '@shared/app-update-routes'
import { getErrorMessage } from '@shared/errors'
import type { AppUpdateAsset, AppUpdateInfo } from '@shared/types'

export default function AppUpdateDownloads({ info }: { info: AppUpdateInfo }) {
  const [openingAsset, setOpeningAsset] = useState('')

  const openDownload = async (asset: AppUpdateAsset, endpoint?: AppUpdateEndpoint) => {
    setOpeningAsset(asset.name)
    try {
      await window.api.openUpdateDownload(asset.url, endpoint)
    } catch (error: unknown) {
      message.error(getErrorMessage(error, '无法打开更新下载'))
    } finally {
      setOpeningAsset('')
    }
  }

  if (!info.assets.length) {
    return <Button size="small" href={info.releaseUrl} target="_blank" rel="noreferrer">查看发布页</Button>
  }

  return <Space wrap>
    {info.assets.map((asset) => {
      const menuItems = APP_UPDATE_ENDPOINTS.map((endpoint) => ({ key: String(endpoint), label: getAppUpdateEndpointLabel(endpoint) }))
      if (asset.sha256) menuItems.push({ key: 'sha256', label: '复制 GitHub SHA-256' })
      return <Dropdown.Button key={asset.name} size="small" loading={openingAsset === asset.name} disabled={Boolean(openingAsset && openingAsset !== asset.name)}
        onClick={() => void openDownload(asset)} menu={{ items: menuItems, onClick: ({ key }) => {
          if (key === 'sha256' && asset.sha256) {
            void navigator.clipboard.writeText(asset.sha256).then(() => message.success('已复制校验值')).catch(() => message.error('复制校验值失败'))
            return
          }
          const endpoint = normalizeAppUpdateRoute(key)
          if (endpoint !== 'auto') void openDownload(asset, endpoint)
        } }}>
        {asset.name.endsWith('-Setup-x64.exe') ? '下载安装版' : '下载便携版'}
      </Dropdown.Button>
    })}
  </Space>
}
