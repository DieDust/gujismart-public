const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { buildSync } = require('esbuild')

const root = path.resolve(__dirname, '..')
const settingsIpc = fs.readFileSync(path.join(root, 'src/main/ipc/settings.ts'), 'utf8')
const smoke = fs.readFileSync(path.join(root, 'scripts/electron-smoke.js'), 'utf8')

assert.ok(settingsIpc.includes('getPackagedBuildCreatedAt'), 'update checks must read the packaged build timestamp')
assert.ok(smoke.includes('while (await dismissOneBlockingModal(window))'), 'smoke must dismiss every stacked blocking modal')

const bundle = buildSync({
  entryPoints: [path.join(root, 'src/main/app-update.ts')],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
}).outputFiles[0].text
const bundledModule = { exports: {} }
new Function('module', 'exports', bundle)(bundledModule, bundledModule.exports)
const { checkForAppUpdate, getAppUpdateDownloadUrl } = bundledModule.exports

async function run() {
  const repo = 'DieDust/gujismart-public'
  const api = `https://api.github.com/repos/${repo}/releases/latest`
  const asset = `https://github.com/${repo}/releases/download/v1.3.0/GujiSmart-1.3.0-Setup-x64.exe`
  const publishedAt = '2026-12-03T12:00:00Z'
  const payload = {
    tag_name: 'v1.3.0',
    published_at: publishedAt,
    html_url: 'https://unrelated.invalid/release',
    assets: [
      { name: 'GujiSmart-1.3.0-Setup-x64.exe', browser_download_url: asset, digest: `sha256:${'1'.repeat(64)}` },
      { name: 'GujiSmart-1.3.0-Portable-x64.exe', browser_download_url: 'https://unrelated.invalid/GujiSmart-1.3.0-Portable-x64.exe' },
    ],
  }
  const originalFetch = global.fetch
  try {
    const requests = []
    global.fetch = async (url) => {
      requests.push(url)
      if (url === api) throw new Error('simulated network outage')
      if (url.startsWith('https://gh-proxy.com/')) return new Response('<html>proxy sign-in</html>')
      return Response.json(payload)
    }
    const check = await checkForAppUpdate('1.2.35', 'auto', null)
    assert.deepEqual(requests, [api, `https://gh-proxy.com/${api}`, `https://gh-proxy.org/${api}`])
    assert.equal(check.hasUpdate, true)
    assert.equal(check.source, 'gh-proxy.org')
    assert.equal(check.releaseUrl, `https://github.com/${repo}/releases/tag/v1.3.0`)
    assert.deepEqual(check.assets.map((item) => item.url), [asset])
    assert.equal(check.assets[0].sha256, undefined)

    requests.length = 0
    const direct = await checkForAppUpdate('1.2.35', 'github', null)
    assert.deepEqual(requests, [api])
    assert.match(direct.error, /更新线路/)

    global.fetch = async () => Response.json(payload)
    const official = await checkForAppUpdate('1.2.35', 'github', null)
    assert.equal(official.assets[0].sha256, '1'.repeat(64))
    assert.equal((await checkForAppUpdate('1.3.1', 'github', null)).hasUpdate, false)
    assert.equal((await checkForAppUpdate('1.2.35', 'github', Date.parse(publishedAt) + 1)).hasUpdate, false)

    requests.length = 0
    global.fetch = async (url, init) => {
      requests.push(url)
      assert.equal(init.method, 'HEAD')
      if (url === asset) return new Response(null, { status: 302, headers: { Location: 'https://release-assets.githubusercontent.com/fixture' } })
      if (url.startsWith('https://gh-proxy.org/')) return new Response(null, { headers: { 'Content-Type': 'application/octet-stream' } })
      if (url.startsWith('https://gh-proxy.com/')) return new Response(null, { headers: { 'Content-Type': 'text/html' } })
      return new Response(null, { status: 503 })
    }
    assert.equal(await getAppUpdateDownloadUrl(asset, 'auto'), `https://gh-proxy.org/${asset}`)
    assert.deepEqual(requests, [asset, 'https://release-assets.githubusercontent.com/fixture', `https://gh-proxy.com/${asset}`, `https://gh-proxy.org/${asset}`])
    requests.length = 0
    assert.equal(await getAppUpdateDownloadUrl(asset, 'gh-proxy.com'), `https://gh-proxy.com/${asset}`)
    await assert.rejects(getAppUpdateDownloadUrl(asset.replace('DieDust', 'unrelated'), 'auto'), /正式发布/)
    assert.deepEqual(requests, [])
    console.log('App update regression passed.')
  } finally {
    global.fetch = originalFetch
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1 })
