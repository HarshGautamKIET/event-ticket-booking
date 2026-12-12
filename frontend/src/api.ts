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
    if (Array.isArray(body.detail)) {
      body.detail.forEach((issue: ValidationIssue) => {
        fields[String(issue.loc.at(-1))] = issue.msg.replace(/^Value error, /, '')
      })
    }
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
