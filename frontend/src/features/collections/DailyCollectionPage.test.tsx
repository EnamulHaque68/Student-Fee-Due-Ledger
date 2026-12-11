import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BranchProvider } from '../branches/BranchContext';
import { DailyCollectionPage } from '../../pages/DailyCollectionPage';

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => body,
  } as Response);
}

describe('DailyCollectionPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('loads branch daily collection report and displays gross, reversals, and net collection', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.endsWith('/branches')) {
        return jsonResponse([
          { id: 'b1', code: '001', name: 'Dhaka', createdAt: '2026-12-11T00:00:00Z' },
          { id: 'b2', code: '002', name: 'Chattogram', createdAt: '2026-12-11T00:00:00Z' },
        ]);
      }

      if (url.includes('/branches/b1/collections?date=')) {
        return jsonResponse({
          branchId: 'b1',
          branchName: 'Dhaka',
          branchCode: '001',
          date: '2026-12-11',
          timezone: 'Asia/Dhaka',
          grossCollection: 15000,
          totalReversal: 5000,
          netCollection: 10000,
          paymentCount: 2,
          reversalCount: 1,
          payments: [
            {
              paymentId: 'p1',
              receiptNumber: '0010000001',
              studentId: 's1',
              studentName: 'MD Enamul Haque',
              studentMobile: '01711000111',
              amount: 5000,
              receivedAt: '2026-12-11T02:00:00Z',
              isReversed: true,
            },
            {
              paymentId: 'p2',
              receiptNumber: '0010000002',
              studentId: 's2',
              studentName: 'Nadia Rahman',
              studentMobile: '01711000222',
              amount: 10000,
              receivedAt: '2026-12-11T03:00:00Z',
              isReversed: false,
            },
          ],
          reversals: [
            {
              reversalId: 'r1',
              paymentId: 'p1',
              receiptNumber: '0010000001',
              studentId: 's1',
              studentName: 'MD Enamul Haque',
              amount: 5000,
              reason: 'Incorrect payment amount',
              originalReceivedAt: '2026-12-11T02:00:00Z',
              reversedAt: '2026-12-11T04:00:00Z',
            },
          ],
        });
      }

      if (url.includes('/branches/b2/collections?date=')) {
        return jsonResponse({
          branchId: 'b2',
          branchName: 'Chattogram',
          branchCode: '002',
          date: '2026-12-11',
          timezone: 'Asia/Dhaka',
          grossCollection: 0,
          totalReversal: 0,
          netCollection: 0,
          paymentCount: 0,
          reversalCount: 0,
          payments: [],
          reversals: [],
        });
      }

      throw new Error(`Unexpected URL: ${url}`);
    });

    render(
      <BranchProvider>
        <MemoryRouter>
          <DailyCollectionPage />
        </MemoryRouter>
      </BranchProvider>,
    );

    const summary = await screen.findByRole('region', { name: /Collection Summary/i });
    expect(summary).toHaveTextContent('৳ 15,000');
    expect(summary).toHaveTextContent('৳ 5,000');
    expect(summary).toHaveTextContent('৳ 10,000');

    expect(screen.getByRole('region', { name: /Collected Payments/i })).toHaveTextContent(
      '0010000002',
    );
    expect(screen.getByRole('region', { name: /Reversals Processed/i })).toHaveTextContent(
      'Incorrect payment amount',
    );

    // Switch branch to Chattogram -> shows empty collection state
    fireEvent.change(screen.getByLabelText(/Branch \*/i), { target: { value: 'b2' } });
    expect(
      await screen.findByText(/No payments collected on this business date/i),
    ).toBeInTheDocument();
  });
});
