const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
let accessToken = null
let refreshInFlight = null

export function setAccessToken(token) {
  accessToken = token
}

export async function authRequest(path, { body, method = 'POST' } = {}) {
  const response = await fetch(`${API_URL}/api/auth${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })

  const data = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const detail = data?.message || data?.detail || Object.values(data?.errors || {}).flat()[0]
    throw new Error(detail || `Request failed (${response.status}). Please try again.`)
  }
  return data
}

export async function apiRequest(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${API_URL}/api${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const data = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const detail = data?.message || data?.detail || Object.values(data?.errors || {}).flat()[0]
    throw new Error(detail || `Request failed (${response.status}). Please try again.`)
  }
  return data
}

export async function fetchDevelopmentEmail(email) {
  const response = await fetch(`${API_URL}/api/auth/development-mailbox?email=${encodeURIComponent(email)}`, { credentials: 'include' })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.detail || 'The local development inbox is unavailable.')
  return data
}

export async function developmentMailboxEnabled() {
  const response = await fetch(`${API_URL}/api/auth/development-mailbox/status`)
  if (!response.ok) return false
  const data = await response.json().catch(() => null)
  return data?.enabled === true
}

export function readAuthResponse(path = '/refresh') {
  if (path === '/refresh' && refreshInFlight) return refreshInFlight
  const request = authRequest(path).then(data => {
    setAccessToken(data.accessToken)
    return data
  })
  if (path !== '/refresh') return request
  refreshInFlight = request.finally(() => { refreshInFlight = null })
  return refreshInFlight
}

export function clearAccessToken() {
  accessToken = null
}

export const apiBaseUrl = API_URL
