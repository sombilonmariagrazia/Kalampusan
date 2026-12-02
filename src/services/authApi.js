const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
let accessToken = null
let refreshInFlight = null

async function readResponseBody(response) {
  if (response.status === 204) return null
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return { responseText: text }
  }
}

function getErrorMessage(data, status) {
  if (status >= 500) return 'The server could not complete the request. Check that the API is running and review its terminal logs.'
  const validationMessage = Object.values(data?.errors || {}).flat().find(Boolean)
  const message = data?.message || data?.detail || validationMessage || data?.responseText
  if (message) return message
  return `Request failed (${status}). Please try again.`
}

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

  const data = await readResponseBody(response)
  if (!response.ok) {
    throw new Error(getErrorMessage(data, response.status))
  }
  return data
}

export function fetchCurrentUser() {
  return authRequest('/me', { method: 'GET' })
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
  const data = await readResponseBody(response)
  if (!response.ok) {
    throw new Error(getErrorMessage(data, response.status))
  }
  return data
}

export async function fetchDevelopmentEmail(email) {
  const response = await fetch(`${API_URL}/api/auth/development-mailbox?email=${encodeURIComponent(email)}`, { credentials: 'include' })
  const data = await readResponseBody(response)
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
  const request = authRequest(path).then(async data => {
    setAccessToken(data.accessToken)
    const user = await fetchCurrentUser()
    return { accessToken: data.accessToken, user }
  })
  if (path !== '/refresh') return request
  refreshInFlight = request.finally(() => { refreshInFlight = null })
  return refreshInFlight
}

export function clearAccessToken() {
  accessToken = null
}

export const apiBaseUrl = API_URL
