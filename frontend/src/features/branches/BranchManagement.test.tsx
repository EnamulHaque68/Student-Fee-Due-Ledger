import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BranchProvider } from './BranchContext';
import { BranchManagement } from './BranchManagement';
import { MainLayout } from '../../layouts/MainLayout';

function renderWithProvider() {
  return render(
    <BranchProvider>
      <MemoryRouter>
        <MainLayout />
        <BranchManagement />
      </MemoryRouter>
    </BranchProvider>,
  );
}

describe('BranchManagement', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('shows empty state initially and creates a branch via POST /branches', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => [],
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          id: '11111111-1111-1111-1111-111111111111',
          code: '001',
          name: 'Dhaka Main',
          createdAt: '2026-12-11T01:00:00Z',
        }),
      } as Response);

    renderWithProvider();

    expect(await screen.findByText(/No branches have been added yet/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Branch Name/i), { target: { value: 'Dhaka Main' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Branch/i }));

    expect(
      await screen.findByText(/Branch "Dhaka Main" \(Code 001\) created successfully/i),
    ).toBeInTheDocument();
    expect(screen.getByText('001XXXXXXX')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Active Branch/i })).toHaveTextContent(
      '[001] Dhaka Main',
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('validates invalid branch code client-side and renders server 409 error cleanly', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => [],
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        headers: new Headers({ 'content-type': 'application/problem+json' }),
        json: async () => ({
          title: 'Conflict',
          status: 409,
          detail: "A branch named 'Dhaka Main' already exists.",
          code: 'DUPLICATE_BRANCH_NAME',
        }),
      } as Response);

    renderWithProvider();
    await screen.findByText(/No branches have been added yet/i);

    fireEvent.change(screen.getByLabelText(/Branch Name/i), { target: { value: 'Dhaka Main' } });
    fireEvent.change(screen.getByLabelText(/Branch Code/i), { target: { value: '000' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Branch/i }));

    expect(
      await screen.findByText(/Branch code must be a three-digit number between 001 and 999/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Branch Code/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Branch/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        "A branch named 'Dhaka Main' already exists.",
      );
    });
  });
});
