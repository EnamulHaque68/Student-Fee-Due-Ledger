import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BranchProvider } from '../branches/BranchContext';
import { StudentDetailsPage } from '../../pages/StudentDetailsPage';

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({
      'content-type': status >= 400 ? 'application/problem+json' : 'application/json',
    }),
    json: async () => body,
  } as Response);
}

describe('StudentDetailsPage Reversal & Audit Flow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('requires reason, prevents double-click on Confirm Reversal, restores due, and renders audit trail', async () => {
    let reversed = false;
    let reversalCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.endsWith('/branches')) {
        return jsonResponse([
          { id: 'b1', code: '001', name: 'Dhaka', createdAt: '2026-12-11T00:00:00Z' },
        ]);
      }

      if (url.endsWith('/students/s1') && (!init?.method || init.method === 'GET')) {
        return jsonResponse({
          id: 's1',
          name: 'MD Enamul Haque',
          mobile: '01711000111',
          branchId: 'b1',
          branchName: 'Dhaka',
          programId: 'p1',
          programName: 'Web Dev',
          discountPercent: 0,
          totalFee: 10000,
          totalDiscount: 0,
          totalPayable: 10000,
          totalPaid: reversed ? 0 : 5000,
          due: reversed ? 10000 : 5000,
          admittedAt: '2026-12-11T01:00:00Z',
          courses: [
            { courseId: 'c1', courseName: 'Backend', fee: 10000, discount: 0, payable: 10000 },
          ],
          payments: [
            {
              id: 'pay1',
              branchId: 'b1',
              branchCode: '001',
              branchName: 'Dhaka',
              receiptNumber: '0010000001',
              amount: 5000,
              receivedAt: '2026-12-11T02:00:00Z',
              isReversed: reversed,
              reversal: reversed
                ? {
                    id: 'rev1',
                    reason: 'Incorrect payment amount',
                    reversedAt: '2026-12-11T03:00:00Z',
                  }
                : null,
            },
          ],
        });
      }

      if (url.endsWith('/payments/pay1/reversal') && init?.method === 'POST') {
        reversalCalls++;
        reversed = true;
        return new Promise<Response>((resolve) =>
          setTimeout(() => {
            resolve({
              ok: true,
              status: 201,
              headers: new Headers({ 'content-type': 'application/json' }),
              json: async () => ({
                id: 'rev1',
                paymentId: 'pay1',
                studentId: 's1',
                branchId: 'b1',
                branchCode: '001',
                branchName: 'Dhaka',
                receiptNumber: '0010000001',
                amount: 5000,
                reason: 'Incorrect payment amount',
                reversedAt: '2026-12-11T03:00:00Z',
                studentDueAfterReversal: 10000,
              }),
            } as Response);
          }, 30),
        );
      }

      throw new Error(`Unexpected URL: ${url}`);
    });

    render(
      <BranchProvider>
        <MemoryRouter initialEntries={['/students/s1']}>
          <Routes>
            <Route path="/students/:studentId" element={<StudentDetailsPage />} />
          </Routes>
        </MemoryRouter>
      </BranchProvider>,
    );

    const reverseBtn = await screen.findByRole('button', { name: /^Reverse$/i });
    fireEvent.click(reverseBtn);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('0010000001');
    expect(dialog).toHaveTextContent('৳ 5,000');

    // Empty reason validation
    const confirmBtn = screen.getByRole('button', { name: /Confirm Reversal/i });
    fireEvent.click(confirmBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Reversal reason is required/i);

    fireEvent.change(screen.getByLabelText(/Reversal Reason/i), {
      target: { value: 'Incorrect payment amount' },
    });

    // Rapid double click sends only 1 reversal request
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const auditTrail = await screen.findByRole('region', { name: /Reversal Audit Trail/i });
    expect(auditTrail).toHaveTextContent('0010000001');
    expect(auditTrail).toHaveTextContent('Incorrect payment amount');
    expect(screen.queryByRole('button', { name: /^Reverse$/i })).not.toBeInTheDocument();
    expect(reversalCalls).toBe(1);
  });

  it('displays server 409 Conflict error clearly inside reversal modal', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/branches')) {
        return jsonResponse([
          { id: 'b1', code: '001', name: 'Dhaka', createdAt: '2026-12-11T00:00:00Z' },
        ]);
      }
      if (url.endsWith('/students/s1') && (!init?.method || init.method === 'GET')) {
        return jsonResponse({
          id: 's1',
          name: 'MD Enamul Haque',
          mobile: '01711000111',
          branchId: 'b1',
          branchName: 'Dhaka',
          programId: 'p1',
          programName: 'Web Dev',
          discountPercent: 0,
          totalFee: 10000,
          totalDiscount: 0,
          totalPayable: 10000,
          totalPaid: 5000,
          due: 5000,
          admittedAt: '2026-12-11T01:00:00Z',
          courses: [
            { courseId: 'c1', courseName: 'Backend', fee: 10000, discount: 0, payable: 10000 },
          ],
          payments: [
            {
              id: 'pay1',
              branchId: 'b1',
              branchCode: '001',
              branchName: 'Dhaka',
              receiptNumber: '0010000001',
              amount: 5000,
              receivedAt: '2026-12-11T02:00:00Z',
              isReversed: false,
              reversal: null,
            },
          ],
        });
      }
      if (url.endsWith('/payments/pay1/reversal') && init?.method === 'POST') {
        return jsonResponse(
          {
            title: 'Conflict',
            status: 409,
            detail: "Payment 'pay1' has already been reversed.",
            code: 'PAYMENT_ALREADY_REVERSED',
          },
          409,
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(
      <BranchProvider>
        <MemoryRouter initialEntries={['/students/s1']}>
          <Routes>
            <Route path="/students/:studentId" element={<StudentDetailsPage />} />
          </Routes>
        </MemoryRouter>
      </BranchProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /^Reverse$/i }));
    fireEvent.change(screen.getByLabelText(/Reversal Reason/i), {
      target: { value: 'Duplicate attempt' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Reversal/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Payment 'pay1' has already been reversed.",
    );
  });
});
