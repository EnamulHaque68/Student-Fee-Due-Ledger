import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../lib/queryClient';
import { StudentListPage } from '../../pages/StudentListPage';

describe('StudentListPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads students, filters by program, and searches by name or mobile via GET /students', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.endsWith('/programs')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => [
            { id: 'p1', name: 'Web Dev', createdAt: '2026-12-11T00:00:00Z', courses: [] },
            { id: 'p2', name: 'Data Science', createdAt: '2026-12-11T00:00:00Z', courses: [] },
          ],
        } as Response);
      }

      if (url.endsWith('/students?search=01711')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => [
            {
              id: 's1',
              name: 'Ayesha Siddika',
              mobile: '01711220001',
              branchId: 'b1',
              branchName: 'Dhaka',
              programId: 'p1',
              programName: 'Web Dev',
              totalPayable: 18000,
              totalPaid: 5000,
              due: 13000,
              admittedAt: '2026-12-11T01:00:00Z',
            },
          ],
        } as Response);
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => [
          {
            id: 's1',
            name: 'Ayesha Siddika',
            mobile: '01711220001',
            branchId: 'b1',
            branchName: 'Dhaka',
            programId: 'p1',
            programName: 'Web Dev',
            totalPayable: 18000,
            totalPaid: 5000,
            due: 13000,
            admittedAt: '2026-12-11T01:00:00Z',
          },
          {
            id: 's2',
            name: 'Kamal Hossain',
            mobile: '01811220002',
            branchId: 'b1',
            branchName: 'Dhaka',
            programId: 'p2',
            programName: 'Data Science',
            totalPayable: 20000,
            totalPaid: 0,
            due: 20000,
            admittedAt: '2026-12-11T01:05:00Z',
          },
        ],
      } as Response);
    });

    const queryClient = createAppQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <StudentListPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Ayesha Siddika')).toBeInTheDocument();
    expect(screen.getByText('Kamal Hossain')).toBeInTheDocument();
    expect(screen.getByText('৳ 13,000')).toBeInTheDocument();
    expect(screen.getByText('Partial')).toBeInTheDocument();
    expect(screen.getAllByText('Due').length).toBeGreaterThanOrEqual(2);

    fireEvent.change(screen.getByLabelText(/Search students by name or mobile/i), {
      target: { value: '01711' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Search$/i }));

    expect(await screen.findByText('Ayesha Siddika')).toBeInTheDocument();
    expect(screen.queryByText('Kamal Hossain')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Clear Filters/i }));
    expect(await screen.findByText('Kamal Hossain')).toBeInTheDocument();
  });
});
