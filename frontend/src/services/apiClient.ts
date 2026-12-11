import { ApiError, type ProblemDetails } from '../types/api';
import { getApiBaseUrl } from '../utils/env';

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      'Unable to reach the backend server. Please verify that the API service is running.',
      0,
      'NETWORK_ERROR',
    );
  }

  if (!response.ok) {
    let problem: ProblemDetails | null = null;
    try {
      problem = (await response.json()) as ProblemDetails;
    } catch {
      problem = null;
    }

    const message =
      problem?.detail ?? problem?.title ?? `Request failed with status ${response.status}.`;
    throw new ApiError(message, response.status, problem?.code ?? 'HTTP_ERROR', problem?.errors);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
