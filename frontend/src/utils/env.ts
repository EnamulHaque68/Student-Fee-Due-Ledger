export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  const base =
    configured && configured.trim().length > 0 ? configured.trim() : 'http://localhost:8080';
  return base.replace(/\/+$/, '');
}
