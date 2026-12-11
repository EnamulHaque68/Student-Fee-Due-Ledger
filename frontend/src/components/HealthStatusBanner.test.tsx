import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HealthStatusBanner } from './HealthStatusBanner';

describe('HealthStatusBanner', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays backend and dependency health status from /health', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        status: 'Healthy',
        timestampUtc: '2026-12-11T01:00:00Z',
        timestampDhaka: '2026-12-11 07:00:00 +06:00',
        totalDurationMs: 4.2,
        checks: {
          postgresql: { status: 'Healthy', description: 'PostgreSQL connection verified.' },
          redis: { status: 'Healthy', description: 'Redis PING succeeded.' },
        },
      }),
    } as Response);

    render(<HealthStatusBanner />);

    expect(await screen.findByText(/Overall API:/i)).toBeInTheDocument();
    expect(screen.getByText(/PostgreSQL connection verified/i)).toBeInTheDocument();
    expect(screen.getByText(/Redis PING succeeded/i)).toBeInTheDocument();
  });

  it('displays readable error message when backend is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    render(<HealthStatusBanner />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/Cannot connect to backend server/i);
  });
});
