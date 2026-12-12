/** Error from the API: HTTP status plus any per-field validation messages. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public fields: Record<string, string> = {},
  ) {
    super(message)
  }
}

interface ValidationIssue {
  loc: (string | number)[]
  msg: string
}

/**
 * Call the JSON API under /api with an optional bearer token. Non-2xx responses throw ApiError
 * with FastAPI's `detail` as the message; network failures throw ApiError with status 0.
 */
export async function request<T>(
  path: string,
  token: string | null,
  options: RequestInit = {},
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0)
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const fields: Record<string, string> = {}
    // 422 responses list one issue per invalid field; key each message by the field name.
    if (Array.isArray(body.detail)) {
      body.detail.forEach((issue: ValidationIssue) => {
        fields[String(issue.loc.at(-1))] = issue.msg.replace(/^Value error, /, '')
      })
    }
    // An expired or revoked token signs the user out (see SessionProvider).
    if (response.status === 401 && token) window.dispatchEvent(new CustomEvent('session-expired'))
    throw new ApiError(
      typeof body.detail === 'string'
        ? body.detail
        : Object.values(fields).join('. ') || 'The request could not be completed.',
      response.status,
      fields,
    )
  }
  return response.status === 204 ? (undefined as T) : response.json()
}

export const jsonBody = (value: unknown) => JSON.stringify(value)
