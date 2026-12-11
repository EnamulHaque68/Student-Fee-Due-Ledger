import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BranchProvider } from '../branches/BranchContext';
import { AdmissionForm } from './AdmissionForm';

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => body,
  } as Response);
}

describe('AdmissionForm', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('filters courses by program, previews MidpointAwayFromZero discount, and saves admission', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/branches')) {
        return jsonResponse([
          { id: 'b1', code: '01', name: 'Dhaka Main', createdAt: '2026-12-11T00:00:00Z' },
        ]);
      }

      if (url.endsWith('/programs')) {
        return jsonResponse([
          {
            id: 'p1',
            name: 'Web Development',
            createdAt: '2026-12-11T00:00:00Z',
            courses: [
              { id: 'c1', name: 'MidpointCourse', fee: 875, updatedAt: '2026-12-11T00:00:00Z' },
            ],
          },
          {
            id: 'p2',
            name: 'Data Track',
            createdAt: '2026-12-11T00:00:00Z',
            courses: [{ id: 'c2', name: 'Python', fee: 10000, updatedAt: '2026-12-11T00:00:00Z' }],
          },
        ]);
      }

      if (url.endsWith('/students') && init?.method === 'POST') {
        return jsonResponse(
          {
            id: 's1',
            branchId: 'b1',
            branchName: 'Dhaka Main',
            programId: 'p1',
            programName: 'Web Development',
            name: 'Nadia Rahman',
            mobile: '01711223344',
            discountPercent: 10,
            totalFee: 875,
            totalDiscount: 88,
            totalPayable: 787,
            totalPaid: 0,
            due: 787,
            admittedAt: '2026-12-11T03:00:00Z',
            courses: [
              {
                courseId: 'c1',
                courseName: 'MidpointCourse',
                fee: 875,
                discount: 88,
                payable: 787,
              },
            ],
          },
          201,
        );
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    render(
      <MemoryRouter>
        <BranchProvider>
          <AdmissionForm />
        </BranchProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByLabelText(/MidpointCourse/i)).toBeInTheDocument();

    // Switch program to verify course list filters
    fireEvent.change(screen.getByLabelText(/Program \*/i), { target: { value: 'p2' } });
    expect(screen.getByLabelText(/Python/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/MidpointCourse/i)).not.toBeInTheDocument();

    // Switch back to p1, fill fields, select course, set 10% discount
    fireEvent.change(screen.getByLabelText(/Program \*/i), { target: { value: 'p1' } });
    fireEvent.change(screen.getByLabelText(/Student Name/i), { target: { value: 'Nadia Rahman' } });
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), { target: { value: '01711223344' } });
    fireEvent.click(screen.getByLabelText(/MidpointCourse/i));
    fireEvent.change(screen.getByLabelText(/Discount %/i), { target: { value: '10' } });

    // Live fee preview must show 875 fee, 88 discount, 787 payable
    const preview = screen.getByRole('region', { name: /Live Fee Preview/i });
    expect(preview).toHaveTextContent('৳ 875');
    expect(preview).toHaveTextContent('৳ 88');
    expect(preview).toHaveTextContent('৳ 787');

    fireEvent.click(screen.getByRole('button', { name: /Save Admission/i }));

    const snapshot = await screen.findByRole('region', { name: /Saved Admission Snapshot/i });
    expect(snapshot).toHaveTextContent('Nadia Rahman');
    expect(snapshot).toHaveTextContent('৳ 88');
    expect(snapshot).toHaveTextContent('৳ 787');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('rejects excess discount decimals client-side and supports 100% zero-payable preview', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/branches')) {
        return jsonResponse([
          { id: 'b1', code: '01', name: 'Dhaka Main', createdAt: '2026-12-11T00:00:00Z' },
        ]);
      }

      if (url.endsWith('/programs')) {
        return jsonResponse([
          {
            id: 'p1',
            name: 'Web Development',
            createdAt: '2026-12-11T00:00:00Z',
            courses: [
              { id: 'c1', name: 'Frontend', fee: 12000, updatedAt: '2026-12-11T00:00:00Z' },
            ],
          },
        ]);
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    render(
      <MemoryRouter>
        <BranchProvider>
          <AdmissionForm />
        </BranchProvider>
      </MemoryRouter>,
    );

    await screen.findByLabelText(/Frontend/i);
    fireEvent.change(screen.getByLabelText(/Student Name/i), { target: { value: 'Test' } });
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), { target: { value: '01711111111' } });
    fireEvent.click(screen.getByLabelText(/Frontend/i));
    fireEvent.change(screen.getByLabelText(/Discount %/i), { target: { value: '12.345' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Admission/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/at most 2 decimal places/i);
    });

    fireEvent.change(screen.getByLabelText(/Discount %/i), { target: { value: '100' } });
    const preview = screen.getByRole('region', { name: /Live Fee Preview/i });
    expect(preview).toHaveTextContent('৳ 12,000');
    expect(preview).toHaveTextContent('৳ 0');
  });
});
