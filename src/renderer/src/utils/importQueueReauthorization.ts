import type { ImportSelectionBatchItem } from '@shared/types'

const RELATIVE_PATH_LABEL = 'relative:'

export function getImportItemLabel(item: ImportSelectionBatchItem): string {
  return item.relativeDisplayPath
    ? RELATIVE_PATH_LABEL + item.relativeDisplayPath.trim().replace(/\\/g, '/').toLocaleLowerCase()
    : item.displayName
}

function normalizeLabel(value: string): string {
  const normalizedPath = value.trim().replace(/\\/g, '/')
  return (normalizedPath.split('/').pop() || normalizedPath).toLocaleLowerCase()
}

function consumeLabel(labels: string[], displayName: string): boolean {
  const normalized = normalizeLabel(displayName)
  const index = labels.findIndex((label) => normalizeLabel(label) === normalized)
  if (index < 0) return false
  labels.splice(index, 1)
  return true
}

export function getPendingImportDisplayLabels(
  pendingGrantIds: string[],
  displayNames?: Map<string, string>,
): string[] {
  if (!displayNames) return []
  return pendingGrantIds
    .map((grantId) => displayNames.get(grantId) || '')
    .filter(Boolean)
}

export function matchReauthorizedItems(
  requiredLabels: string[],
  items: ImportSelectionBatchItem[],
): { matchedItems: ImportSelectionBatchItem[]; remainingLabels: string[] } {
  const remainingLabels = [...requiredLabels]
  const matchedItems = items.filter((item) => {
    const exactIndex = item.relativeDisplayPath ? remainingLabels.indexOf(getImportItemLabel(item)) : -1
    const index = exactIndex >= 0 ? exactIndex : remainingLabels.findIndex((label) => (
      !label.startsWith(RELATIVE_PATH_LABEL) && normalizeLabel(label) === normalizeLabel(item.displayName)
    ))
    if (index < 0) return false
    remainingLabels.splice(index, 1)
    return true
  })
  return { matchedItems, remainingLabels }
}

export function matchReauthorizedSources(
  requiredLabels: string[],
  sources: Array<{ sourceId: string; displayName: string }>,
): { allowedSourceIds: Set<string>; remainingLabels: string[] } {
  const remainingLabels = [...requiredLabels]
  const allowedSourceIds = new Set<string>()
  for (const source of sources) {
    if (consumeLabel(remainingLabels, source.displayName)) allowedSourceIds.add(source.sourceId)
  }
  return { allowedSourceIds, remainingLabels }
}

export function transitionAuthorizationJobs<T extends { id: number }>(
  jobs: T[],
  replacedJobId: number,
  transition: { replacementEstablished: boolean; remainingJob?: T },
): T[] {
  if (!transition.replacementEstablished) return [...jobs]
  const remaining = jobs.filter((job) => job.id !== replacedJobId)
  return transition.remainingJob ? [transition.remainingJob, ...remaining] : remaining
}
