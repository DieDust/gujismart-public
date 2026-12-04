export const APP_UPDATE_ENDPOINTS = ['github', 'gh-proxy.com', 'gh-proxy.org'] as const
export type AppUpdateEndpoint = typeof APP_UPDATE_ENDPOINTS[number]
export type AppUpdateRoute = 'auto' | AppUpdateEndpoint

export function normalizeAppUpdateRoute(value: unknown): AppUpdateRoute {
  return APP_UPDATE_ENDPOINTS.find((endpoint) => endpoint === value) ?? 'auto'
}

export function getAppUpdateEndpointLabel(endpoint: AppUpdateEndpoint): string {
  return endpoint === 'github' ? 'GitHub 直连' : `代理 ${endpoint}`
}

export function getAppUpdateRequestUrl(githubUrl: string, endpoint: AppUpdateEndpoint): string {
  return endpoint === 'github' ? githubUrl : `https://${endpoint}/${githubUrl}`
}
