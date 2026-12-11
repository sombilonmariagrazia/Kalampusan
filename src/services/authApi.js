const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
let accessToken = null
let refreshInFlight = null

export class ApiRequestError extends Error {
  constructor(message, response) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = response.status
    const retryAfter = Number(response.headers.get('Retry-After'))
    this.retryAfterSeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 0
  }
}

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
  const responseText = data?.responseText || ''
  const safeResponseText = responseText && !/(?:<!doctype\s+html|<html|Microsoft\.AspNetCore\.|System\.Text\.Json\.)/i.test(responseText) ? responseText : ''
  const message = data?.message || data?.detail || validationMessage || safeResponseText
  if (message) return message
  return `Request failed (${status}). Please try again.`
}

export function setAccessToken(token) {
  accessToken = token
}

async function apiFetch(path, options = {}) {
  const send = () => fetch(`${API_URL}/api${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...options.headers,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  })

  let response = await send()
  if (response.status === 401) {
    try {
      await readAuthResponse()
      response = await send()
    } catch {
      // Keep the original response so callers can show the API's 401 message.
    }
    if (response.status === 401) {
      window.dispatchEvent(new Event('kalampusan:session-expired'))
    }
  }
  return response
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
    throw new ApiRequestError(getErrorMessage(data, response.status), response)
  }
  return data
}

export function fetchCurrentUser() {
  return authRequest('/me', { method: 'GET' })
}

export async function apiRequest(path, { method = 'GET', body } = {}) {
  const response = await apiFetch(path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const data = await readResponseBody(response)
  if (!response.ok) {
    throw new Error(getErrorMessage(data, response.status))
  }
  return data
}

export async function fetchApiAsset(path) {
  const response = await apiFetch(path)
  if (response.status === 204) return ''
  if (!response.ok) throw new Error(`Could not load image (${response.status}).`)
  return URL.createObjectURL(await response.blob())
}

export async function fetchAuthAsset(path) {
  const response = await fetch(`${API_URL}/api/auth${path}`, {
    credentials: 'include',
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  })
  if (response.status === 401) {
    try {
      await readAuthResponse()
      return fetchAuthAsset(path)
    } catch { /* Preserve the original unauthorized response below. */ }
  }
  if (response.status === 204) return ''
  if (!response.ok) throw new Error(`Could not load image (${response.status}).`)
  return URL.createObjectURL(await response.blob())
}

export async function downloadApiFile(path, fallbackName, { method = 'GET', body } = {}) {
  const response = await apiFetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  if (!response.ok) {
    const data = await readResponseBody(response)
    throw new Error(getErrorMessage(data, response.status))
  }
  const blob = await response.blob()
  const disposition = response.headers.get('Content-Disposition') || ''
  const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || fallbackName
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function previewApiFile(path) {
  const previewWindow = window.open('about:blank', '_blank')
  if (!previewWindow) throw new Error('Allow pop-ups for this site to preview the booking confirmation.')
  previewWindow.opener = null
  try {
    const response = await apiFetch(path)
    if (!response.ok) {
      const data = await readResponseBody(response)
      throw new Error(getErrorMessage(data, response.status))
    }
    const url = URL.createObjectURL(await response.blob())
    previewWindow.location.href = url
    window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000)
  } catch (error) {
    previewWindow.close()
    throw error
  }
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
    const user = data.user ?? await fetchCurrentUser()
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
