export interface HarpyHttpSuccess<T = unknown> {
  ok: true;
  status: number;
  data: T;
}

export interface HarpyHttpFailure {
  ok: false;
  status: number;
  errorPayload: unknown;
}

export type HarpyHttpResult<T = unknown> =
  | HarpyHttpSuccess<T>
  | HarpyHttpFailure;

const DEFAULT_TIMEOUT_MS = 10_000;

export function getHarpyApiBaseUrl(): string {
  return (process.env.HARPY_API_BASE_URL ?? "http://localhost:3000").replace(
    /\/+$/,
    ""
  );
}

export async function fetchHarpyJson<T = unknown>(
  path: string,
  init?: RequestInit
): Promise<HarpyHttpResult<T>> {
  const baseUrl = getHarpyApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;

  const response = await fetch(url, {
    ...init,
    headers: {
      accept: "application/json",
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
  });

  const rawText = await response.text();
  let parsed: unknown = rawText;
  try {
    parsed = rawText ? (JSON.parse(rawText) as unknown) : null;
  } catch {
    parsed = { raw: rawText };
  }

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      errorPayload: parsed,
    };
  }

  return {
    ok: true,
    status: response.status,
    data: parsed as T,
  };
}
