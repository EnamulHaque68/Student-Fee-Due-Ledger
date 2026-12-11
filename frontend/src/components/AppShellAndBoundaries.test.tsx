import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BranchProvider } from '../features/branches/BranchContext';
import { MainLayout } from '../layouts/MainLayout';
import { SetupPage } from '../pages/SetupPage';
import { formatDhakaDateTime, getTodayDhakaDate } from '../utils/dhakaTime';
import { ErrorBoundary } from './ErrorBoundary';

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => body,
  } as Response);
}

function Bomb({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Simulated UI render failure');
  }
  return <div>Recovered screen content</div>;
}

describe('App shell, error boundary, setup screen, and Dhaka timezone helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('catches uncaught render errors in ErrorBoundary and recovers on retry', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let broken = true;

    const { rerender } = render(
      <ErrorBoundary>
        <Bomb shouldThrow={broken} />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('alert')).toHaveTextContent('Simulated UI render failure');

    broken = false;
    rerender(
      <ErrorBoundary>
        <Bomb shouldThrow={false} />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));

    expect(screen.getByText('Recovered screen content')).toBeInTheDocument();
  });

  it('renders global branch selector and five navigation links in MainLayout', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/branches')) {
        return jsonResponse([
          { id: 'b1', code: '001', name: 'Dhaka', createdAt: '2026-12-11T00:00:00Z' },
          { id: 'b2', code: '002', name: 'Sylhet', createdAt: '2026-12-11T00:00:00Z' },
        ]);
      }
      if (url.endsWith('/programs')) {
        return jsonResponse([]);
      }
      return jsonResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/setup']}>
        <BranchProvider>
          <Routes>
            <Route element={<MainLayout />}>
              <Route path="/setup" element={<SetupPage />} />
            </Route>
          </Routes>
        </BranchProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Setup (Admin)' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admission' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Student List' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Daily Collection' })).toBeInTheDocument();

    const select = (await screen.findByLabelText(/Active Branch:/i)) as HTMLSelectElement;
    expect(select.value).toBe('b1');
    fireEvent.change(select, { target: { value: 'b2' } });
    expect(select.value).toBe('b2');
    expect(localStorage.getItem('ledger_active_branch_id')).toBe('b2');

    // SetupPage renders both Branch Management and Program & Course Management sections
    expect(await screen.findByRole('heading', { name: 'Setup (Admin)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Add New Branch' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Branches' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Programs' })).toBeInTheDocument();
  });

  it('formats Asia/Dhaka date and timestamp identically regardless of input offset', () => {
    const estInstant = '2026-12-10T13:30:00-05:00'; // 18:30Z = 2026-12-11 00:30 +06:00
    const utcInstant = '2026-12-10T18:30:00Z';

    expect(getTodayDhakaDate(new Date(estInstant))).toBe('2026-12-11');
    expect(getTodayDhakaDate(new Date(utcInstant))).toBe('2026-12-11');
    expect(formatDhakaDateTime(estInstant)).toBe(formatDhakaDateTime(utcInstant));
    expect(formatDhakaDateTime(utcInstant)).toContain('11 Dec 2026');
  });
});
