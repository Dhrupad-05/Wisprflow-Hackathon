/** Same-origin JSON transport for the existing FastAPI routes. */

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function timeoutSignal(ms: number): { signal: AbortSignal; done: () => void } {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, done: () => window.clearTimeout(timer) };
}

export async function apiGet<T>(path: string, timeoutMs = 15000): Promise<T> {
  const { signal, done } = timeoutSignal(timeoutMs);
  try {
    const response = await fetch(path, { signal, headers: { Accept: "application/json" } });
    if (!response.ok) throw new ApiError(response.status, `HTTP ${response.status}`);
    return (await response.json()) as T;
  } finally {
    done();
  }
}

export async function apiPost<T>(
  path: string,
  body: unknown,
  timeoutMs = 15000
): Promise<T> {
  const { signal, done } = timeoutSignal(timeoutMs);
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!response.ok) throw new ApiError(response.status, `HTTP ${response.status}`);
    return (await response.json()) as T;
  } finally {
    done();
  }
}

export async function apiPostBlob(
  path: string,
  body: unknown,
  timeoutMs = 15000
): Promise<Blob | null> {
  const { signal, done } = timeoutSignal(timeoutMs);
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    return response.ok ? await response.blob() : null;
  } finally {
    done();
  }
}
