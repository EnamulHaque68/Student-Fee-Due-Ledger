import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BranchProvider } from '../features/branches/BranchContext';
import { MainLayout } from '../layouts/MainLayout';
import { createAppQueryClient } from '../lib/queryClient';
import { OverviewPage } from '../pages/OverviewPage';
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

describe('App shell, error boundary, setup screen, dashboard, and Dhaka timezone helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('catches uncaught render errors in ErrorBoundary and recovers on retry', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { rerender } = render(
      <ErrorBoundary>
        <Bomb shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('alert')).toHaveTextContent('Simulated UI render failure');

    rerender(
      <ErrorBoundary>
        <Bomb shouldThrow={false} />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));

    expect(screen.getByText('Recovered screen content')).toBeInTheDocument();
  });

  it('renders global branch selector, navy sidebar destinations, and setup tabs in MainLayout', async () => {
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
      <QueryClientProvider client={createAppQueryClient()}>
        <MemoryRouter initialEntries={['/setup']}>
          <BranchProvider>
            <Routes>
              <Route element={<MainLayout />}>
                <Route path="/setup" element={<SetupPage />} />
              </Route>
            </Routes>
          </BranchProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Setup Management' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Student Admission' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Student List' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Student Details' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Daily Collection' })).toBeInTheDocument();

    const select = (await screen.findByLabelText(/Active Branch:/i)) as HTMLSelectElement;
    expect(select.value).toBe('b1');
    fireEvent.change(select, { target: { value: 'b2' } });
    expect(select.value).toBe('b2');
    expect(localStorage.getItem('ledger_active_branch_id')).toBe('b2');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Setup Management' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Add New Branch' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Branches' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Programs' })).toBeInTheDocument();
  });

  it('formats Asia/Dhaka date and timestamp identically regardless of input offset', () => {
    const estInstant = '2026-12-10T13:30:00-05:00';
    const utcInstant = '2026-12-10T18:30:00Z';

    expect(getTodayDhakaDate(new Date(estInstant))).toBe('2026-12-11');
    expect(getTodayDhakaDate(new Date(utcInstant))).toBe('2026-12-11');
    expect(formatDhakaDateTime(estInstant)).toBe(formatDhakaDateTime(utcInstant));
    expect(formatDhakaDateTime(utcInstant)).toContain('11 Dec 2026');
  });

  it('renders SaaS Dashboard KPIs, Recharts analytics, recent payments, branch card, and sidebar toggle', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/branches')) {
        return jsonResponse([
          { id: 'b1', code: '001', name: 'Dhaka Main', createdAt: '2026-12-11T00:00:00Z' },
        ]);
      }
      if (url.endsWith('/students')) {
        return jsonResponse([
          {
            id: 's1',
            name: 'MD Enamul Haque',
            mobile: '01711000111',
            branchId: 'b1',
            branchName: 'Dhaka Main',
            programId: 'p1',
            programName: 'Fullstack',
            totalPayable: 15000,
            totalPaid: 10000,
            due: 5000,
            admittedAt: '2026-12-11T01:00:00Z',
          },
        ]);
      }
      if (url.endsWith('/programs')) {
        return jsonResponse([
          { id: 'p1', name: 'Fullstack', createdAt: '2026-12-11T00:00:00Z', courses: [] },
        ]);
      }
      if (url.includes('/branches/b1/collections?date=')) {
        return jsonResponse({
          branchId: 'b1',
          branchName: 'Dhaka Main',
          branchCode: '001',
          date: '2026-12-11',
          timezone: 'Asia/Dhaka',
          grossCollection: 10000,
          totalReversal: 0,
          netCollection: 10000,
          paymentCount: 1,
          reversalCount: 0,
          payments: [
            {
              paymentId: 'pay1',
              receiptNumber: '0010000001',
              studentId: 's1',
              studentName: 'MD Enamul Haque',
              studentMobile: '01711000111',
              amount: 10000,
              receivedAt: '2026-12-11T02:00:00Z',
              isReversed: false,
            },
          ],
          reversals: [],
        });
      }
      if (url.endsWith('/health')) {
        return jsonResponse({
          status: 'Healthy',
          timestampDhaka: '2026-12-11T08:00:00+06:00',
          checks: { postgresql: { status: 'Healthy' }, redis: { status: 'Healthy' } },
        });
      }
      return jsonResponse({});
    });

    render(
      <QueryClientProvider client={createAppQueryClient()}>
        <MemoryRouter initialEntries={['/']}>
          <BranchProvider>
            <Routes>
              <Route element={<MainLayout />}>
                <Route path="/" element={<OverviewPage />} />
              </Route>
            </Routes>
          </BranchProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Total Students')).toBeInTheDocument();
    expect(screen.getByText('Total Collection')).toBeInTheDocument();
    expect(screen.getByText('Total Due')).toBeInTheDocument();
    expect(screen.getByText(/Today's Payment Count/i)).toBeInTheDocument();
    expect(screen.getByText('Collection Analytics')).toBeInTheDocument();
    expect(screen.getByText('Selected Cashier Branch')).toBeInTheDocument();
    expect(screen.getByText('Quick Actions')).toBeInTheDocument();
    expect(await screen.findByText('0010000001')).toBeInTheDocument();
    expect(screen.getByText('Collected')).toBeInTheDocument();

    const toggleBtn = screen.getByRole('button', { name: 'Toggle navigation menu' });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
  });
});
