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

describe('StudentDetailsPage & PaymentForm', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('prevents rapid double-click duplicate payment, renders receipt, and refreshes ledger', async () => {
    let paidTotal = 0;
    let paymentCalls = 0;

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
          totalFee: 15000,
          totalDiscount: 0,
          totalPayable: 15000,
          totalPaid: paidTotal,
          due: 15000 - paidTotal,
          admittedAt: '2026-12-11T01:00:00Z',
          courses: [
            { courseId: 'c1', courseName: 'Backend', fee: 15000, discount: 0, payable: 15000 },
          ],
          payments:
            paidTotal > 0
              ? [
                  {
                    id: 'pay1',
                    branchId: 'b1',
                    branchCode: '001',
                    branchName: 'Dhaka',
                    receiptNumber: '0010000001',
                    amount: paidTotal,
                    receivedAt: '2026-12-11T02:00:00Z',
                    isReversed: false,
                    reversal: null,
                  },
                ]
              : [],
        });
      }

      if (url.endsWith('/students/s1/payments') && init?.method === 'POST') {
        paymentCalls++;
        paidTotal = 10000;
        return new Promise<Response>((resolve) =>
          setTimeout(() => {
            resolve({
              ok: true,
              status: 201,
              headers: new Headers({ 'content-type': 'application/json' }),
              json: async () => ({
                id: 'pay1',
                studentId: 's1',
                studentName: 'MD Enamul Haque',
                branchId: 'b1',
                branchCode: '001',
                branchName: 'Dhaka',
                receiptNumber: '0010000001',
                amount: 10000,
                receivedAt: '2026-12-11T02:00:00Z',
                receivedAtDhakaDate: '11-12-2026',
                totalPayable: 15000,
                totalPaid: 10000,
                dueAfterPayment: 5000,
                instituteName: 'Onnorokom Projukti',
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

    expect(await screen.findByText('MD Enamul Haque')).toBeInTheDocument();
    expect(await screen.findByRole('option', { name: /\[001\] Dhaka/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Amount \(BDT\)/i), { target: { value: '10000' } });

    const submitButton = screen.getByRole('button', { name: /Record Payment/i });
    // Rapid double click
    fireEvent.click(submitButton);
    fireEvent.click(submitButton);

    const receiptCard = await screen.findByRole('region', { name: /Payment Receipt/i });
    expect(receiptCard).toHaveTextContent('Onnorokom Projukti');
    expect(receiptCard).toHaveTextContent('0010000001');
    expect(receiptCard).toHaveTextContent('11-12-2026');
    expect(receiptCard).toHaveTextContent('৳ 10,000');

    await waitFor(() => {
      expect(screen.getByRole('region', { name: /Payment History/i })).toHaveTextContent(
        '0010000001',
      );
    });
    expect(paymentCalls).toBe(1);
  });

  it('displays server 422 overpayment error clearly', async () => {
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
          totalFee: 5000,
          totalDiscount: 0,
          totalPayable: 5000,
          totalPaid: 0,
          due: 5000,
          admittedAt: '2026-12-11T01:00:00Z',
          courses: [
            { courseId: 'c1', courseName: 'Backend', fee: 5000, discount: 0, payable: 5000 },
          ],
          payments: [],
        });
      }
      if (url.endsWith('/students/s1/payments') && init?.method === 'POST') {
        return jsonResponse(
          {
            title: 'Unprocessable Entity',
            status: 422,
            detail: 'Payment amount (6000 BDT) exceeds remaining due (5000 BDT).',
            code: 'OVERPAYMENT_NOT_ALLOWED',
          },
          422,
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

    expect(await screen.findByRole('option', { name: /\[001\] Dhaka/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Amount \(BDT\)/i), { target: { value: '6000' } });
    fireEvent.click(screen.getByRole('button', { name: /Record Payment/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Payment amount (6000 BDT) exceeds remaining due (5000 BDT).',
    );
  });
});
