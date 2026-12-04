import { APP_UPDATE_ENDPOINTS, getAppUpdateRequestUrl, type AppUpdateEndpoint, type AppUpdateRoute } from '../shared/app-update-routes'
import type { AppUpdateAsset, AppUpdateInfo } from '../shared/types'

const REPO = 'DieDust/gujismart-public'
const RELEASES_URL = `https://github.com/${REPO}/releases`
const LATEST_RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`
const REQUEST_TIMEOUT_MS = 4_000

function stringField(record: Record<string, unknown>, key: string): string {
  return typeof record[key] === 'string' ? record[key].trim() : ''
}

function objectRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function versionParts(value: string): number[] | undefined {
  const core = value.trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/i)
  return core?.slice(1).map((part) => Number(part || 0))
}

function isLaterVersion(version: string, current: string): boolean {
  const latest = versionParts(version)
  const installed = versionParts(current)
  if (!latest || !installed) return false
  for (let index = 0; index < latest.length; index += 1) {
    if (latest[index] !== installed[index]) return latest[index] > installed[index]
  }
  return false
}

function isReleaseNewerThanBuild(publishedAt: string, buildCreatedAt: number | null): boolean {
  if (buildCreatedAt === null) return true
  const published = Date.parse(publishedAt)
  return Number.isFinite(published) && published > buildCreatedAt
}

function readReleaseAssets(payload: unknown, tag: string, version: string, endpoint: AppUpdateEndpoint): AppUpdateAsset[] {
  const rawAssets = Array.isArray(payload) ? payload : []
  const assets: AppUpdateAsset[] = []
  for (const kind of ['Setup', 'Portable']) {
    const name = `GujiSmart-${version}-${kind}-x64.exe`
    const url = `${RELEASES_URL}/download/${tag}/${name}`
    const asset = rawAssets.map(objectRecord).find((item) => item?.name === name && item.browser_download_url === url)
    if (!asset) continue
    const digest = stringField(asset, 'digest').match(/^sha256:([0-9a-f]{64})$/i)
    assets.push({
      name,
      url,
      size: typeof asset.size === 'number' && Number.isSafeInteger(asset.size) && asset.size > 0 ? asset.size : undefined,
      contentType: stringField(asset, 'content_type') || undefined,
      sha256: endpoint === 'github' ? digest?.[1] : undefined,
    })
  }
  return assets
}

export async function checkForAppUpdate(currentVersion: string, route: AppUpdateRoute, buildCreatedAt: number | null): Promise<AppUpdateInfo> {
  const checkedAt = new Date().toISOString()
  const endpoints = route === 'auto' ? APP_UPDATE_ENDPOINTS : [route]
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(getAppUpdateRequestUrl(LATEST_RELEASE_API, endpoint), {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': `GujiSmart/${currentVersion}` },
        redirect: 'error',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (!response.ok) continue
      const payload = objectRecord(await response.json())
      if (!payload || payload.draft === true || payload.prerelease === true) continue
      const tag = stringField(payload, 'tag_name')
      if (!/^v?\d+\.\d+\.\d+$/.test(tag)) continue
      const latestVersion = tag.replace(/^v/, '')
      const publishedAt = stringField(payload, 'published_at')
      const assets = readReleaseAssets(payload.assets, tag, latestVersion, endpoint)
      const hasUpdate = isLaterVersion(latestVersion, currentVersion) && isReleaseNewerThanBuild(publishedAt, buildCreatedAt)
      if (hasUpdate && assets.length === 0) continue
      return {
        currentVersion,
        latestVersion,
        hasUpdate,
        releaseUrl: `${RELEASES_URL}/tag/${tag}`,
        releaseName: stringField(payload, 'name') || undefined,
        publishedAt: publishedAt || undefined,
        body: stringField(payload, 'body') || undefined,
        source: endpoint,
        assets,
        checkedAt,
      }
    } catch {
      // Try the next endpoint if the current one fails or returns non-JSON content.
    }
  }
  return {
    currentVersion,
    latestVersion: currentVersion,
    hasUpdate: false,
    releaseUrl: RELEASES_URL,
    assets: [],
    checkedAt,
    error: '暂时无法读取 GujiSmart 的正式发布信息。请切换更新线路后重试。',
  }
}

function isReleaseAssetUrl(value: string): boolean {
  if (typeof value !== 'string' || value.trim() !== value || !value.startsWith(`${RELEASES_URL}/download/`)) return false
  const path = value.slice(`${RELEASES_URL}/download/`.length)
  return /^v?(\d+\.\d+\.\d+)\/GujiSmart-\1-(?:Setup|Portable)-x64\.exe$/.test(path)
}

async function isDownloadReachable(url: string, endpoint: AppUpdateEndpoint): Promise<boolean> {
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  try {
    for (let hop = 0; hop < 4; hop += 1) {
      const response = await fetch(url, { method: 'HEAD', redirect: 'manual', signal })
      if (response.ok) {
        const contentType = response.headers.get('content-type') || ''
        return /^(?:application\/octet-stream|application\/x-msdownload|application\/vnd.microsoft.portable-executable)\b/i.test(contentType)
      }
      const location = response.headers.get('location')
      if (!location || response.status < 300 || response.status >= 400) return false
      const next = new URL(location, url)
      const allowedHosts = ['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com', endpoint]
      if (next.protocol !== 'https:' || !allowedHosts.includes(next.host) || next.username || next.password) return false
      url = next.href
    }
  } catch {
    return false
  }
  return false
}

export async function getAppUpdateDownloadUrl(url: string, route: AppUpdateRoute): Promise<string> {
  if (!isReleaseAssetUrl(url)) throw new Error('安装包地址不属于 GujiSmart 的正式发布。')
  if (route !== 'auto') return getAppUpdateRequestUrl(url, route)
  for (const endpoint of APP_UPDATE_ENDPOINTS) {
    const downloadUrl = getAppUpdateRequestUrl(url, endpoint)
    if (await isDownloadReachable(downloadUrl, endpoint)) return downloadUrl
  }
  throw new Error('各条线路暂时无法连接。可以从下载菜单手动选择线路。')
}
