import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import { linkSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const collectionPath = '/api/dashboard-shares'
const maxBodyBytes = 5 * 1024 * 1024

export function dashboardShareApi() {
  const handleRequest = (request, response, next) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith(`${collectionPath}/`) && url.pathname !== collectionPath) {
      next()
      return
    }

    void routeRequest(request, response, url.pathname).catch(() => {
      if (!response.headersSent) sendJson(response, 500, { error: 'share-storage-failed' })
    })
  }

  return {
    name: 'metricdeck-dashboard-share-api',
    configureServer(server) {
      server.middlewares.use(handleRequest)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handleRequest)
    }
  }
}

async function routeRequest(request, response, pathname) {
  const id = pathname.slice(collectionPath.length + 1)
  const isCollection = pathname === collectionPath
  if (request.method === 'POST' && isCollection) {
    const body = await readJsonBody(request)
    if (!body || !isShareSnapshot(body.snapshot) || !isManageKey(body.manageKey)) {
      sendJson(response, 400, { error: 'invalid-share' })
      return
    }
    try {
      saveShare(body.snapshot.id, body.snapshot, body.manageKey, false)
    } catch (error) {
      if (error.code === 'EEXIST') {
        sendJson(response, 409, { error: 'share-already-exists' })
        return
      }
      throw error
    }
    sendJson(response, 201, { id: body.snapshot.id })
    return
  }

  if (!isValidId(id)) {
    sendJson(response, 404, { error: 'share-not-found' })
    return
  }

  if (request.method === 'GET') {
    const record = readShare(id)
    if (!record) {
      sendJson(response, 200, { snapshot: null })
      return
    }
    sendJson(response, 200, { snapshot: record.snapshot })
    return
  }

  if (request.method === 'PUT') {
    const body = await readJsonBody(request)
    // Read after the body is complete so a concurrent revoke cannot be undone
    // by a request that started while the share still existed.
    const record = readShare(id)
    if (!record) {
      sendJson(response, 404, { error: 'share-not-found' })
      return
    }
    if (!hasValidManagementKey(request, record.manageKeyHash)) {
      sendJson(response, 403, { error: 'share-management-denied' })
      return
    }
    if (!body || body.snapshot?.id !== id || !isShareSnapshot(body.snapshot)) {
      sendJson(response, 400, { error: 'invalid-share' })
      return
    }
    saveShare(id, body.snapshot, request.headers['x-share-key'], true)
    response.writeHead(204)
    response.end()
    return
  }

  if (request.method === 'DELETE') {
    const record = readShare(id)
    if (!record) {
      sendJson(response, 404, { error: 'share-not-found' })
      return
    }
    if (!hasValidManagementKey(request, record.manageKeyHash)) {
      sendJson(response, 403, { error: 'share-management-denied' })
      return
    }
    rmSync(shareFilePath(id), { force: true })
    response.writeHead(204)
    response.end()
    return
  }

  response.setHeader('Allow', isCollection ? 'POST' : 'GET, PUT, DELETE')
  sendJson(response, 405, { error: 'method-not-allowed' })
}

async function readJsonBody(request) {
  const chunks = []
  let bodyBytes = 0
  for await (const chunk of request) {
    bodyBytes += chunk.length
    if (bodyBytes > maxBodyBytes) return null
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return null
  }
}

function isShareSnapshot(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    value.version === 1 && isValidId(value.id) && typeof value.title === 'string' &&
    typeof value.generatedAt === 'string' && Number.isFinite(Date.parse(value.generatedAt)) &&
    (value.refreshStatus === undefined || ['static', 'connecting', 'live', 'fallback', 'stopped'].includes(value.refreshStatus)) &&
    typeof value.dateRange === 'string' && isRecord(value.dataset) &&
    Array.isArray(value.dataset.kpis) && value.dataset.kpis.every(metric =>
      isRecord(metric) && typeof metric.id === 'string') &&
    isRecord(value.dataset.trend) && Array.isArray(value.dataset.trend.points) &&
    Array.isArray(value.layout) && isRecord(value.filters) &&
    Array.isArray(value.filters.selectedMetricIds) &&
    value.filters.selectedMetricIds.every(metricId => typeof metricId === 'string') &&
    (value.filters.derivedDateRange === undefined || isRecord(value.filters.derivedDateRange) &&
      typeof value.filters.derivedDateRange.startDate === 'string' && typeof value.filters.derivedDateRange.endDate === 'string') &&
    (value.filters.focusedTrendMetricId === undefined || typeof value.filters.focusedTrendMetricId === 'string') &&
    (value.filters.focusedBusinessEventId === undefined || typeof value.filters.focusedBusinessEventId === 'string'))
}

function isValidId(value) {
  return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value)
}

function isRecord(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isManageKey(value) {
  return typeof value === 'string' && value.length >= 32 && value.length <= 256
}

function hasValidManagementKey(request, expectedHash) {
  const key = request.headers['x-share-key']
  if (typeof key !== 'string' || !isManageKey(key)) return false
  const actualHash = createHash('sha256').update(key).digest()
  const expected = Buffer.from(expectedHash, 'hex')
  return expected.length === actualHash.length && timingSafeEqual(actualHash, expected)
}

function saveShare(id, snapshot, manageKey, allowReplace) {
  const filePath = shareFilePath(id)
  mkdirSync(storageDirectory(), { recursive: true })
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`
  try {
    const previous = allowReplace ? readShare(id) : null
    if (allowReplace && !previous) throw new Error('share-not-found')
    const manageKeyHash = previous
      ? previous.manageKeyHash
      : createHash('sha256').update(manageKey).digest('hex')
    writeFileSync(temporaryPath, JSON.stringify({ snapshot, manageKeyHash }), { mode: 0o600 })
    if (allowReplace) renameSync(temporaryPath, filePath)
    else linkSync(temporaryPath, filePath)
  } finally {
    rmSync(temporaryPath, { force: true })
  }
}

function readShare(id) {
  try {
    const record = JSON.parse(readFileSync(shareFilePath(id), 'utf8'))
    return record && isShareSnapshot(record.snapshot) &&
      typeof record.manageKeyHash === 'string' && /^[a-f0-9]{64}$/.test(record.manageKeyHash)
      ? record
      : null
  } catch {
    return null
  }
}

function shareFilePath(id) {
  return path.join(storageDirectory(), `${id}.json`)
}

function storageDirectory() {
  return path.resolve(process.env.METRICDECK_SHARE_DATA_DIR || '.metricdeck-share-data')
}

function sendJson(response, statusCode, value) {
  response.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(value))
}
