import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProgramManagement } from './ProgramManagement';

describe('ProgramManagement', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a program with multiple courses and updates a course fee', async () => {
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
          id: 'p1',
          name: 'Web Development - Spring 2027 Batch',
          createdAt: '2026-12-11T02:00:00Z',
          courses: [
            { id: 'c1', name: 'Backend', fee: 15000, updatedAt: '2026-12-11T02:00:00Z' },
            { id: 'c2', name: 'Frontend', fee: 12000, updatedAt: '2026-12-11T02:00:00Z' },
          ],
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          id: 'c2',
          name: 'Frontend',
          fee: 14000,
          updatedAt: '2026-12-11T02:05:00Z',
        }),
      } as Response);

    render(<ProgramManagement />);

    expect(await screen.findByText(/No programs have been created yet/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Program Name/i), {
      target: { value: 'Web Development' },
    });
    fireEvent.change(screen.getByLabelText(/Batch Information/i), {
      target: { value: 'Spring 2027 Batch' },
    });

    fireEvent.change(screen.getByLabelText(/Course #1 Name/i), {
      target: { value: 'Frontend' },
    });
    fireEvent.change(screen.getByLabelText(/^Fee \(BDT\) \*/i), {
      target: { value: '12000' },
    });

    fireEvent.click(screen.getByRole('button', { name: /\+ Add Course/i }));
    fireEvent.change(screen.getByLabelText(/Course #2 Name/i), {
      target: { value: 'Backend' },
    });
    const feeInputs = screen.getAllByLabelText(/Fee \(BDT\) \*/i);
    fireEvent.change(feeInputs[1], { target: { value: '15000' } });

    fireEvent.click(screen.getByRole('button', { name: /Create Program/i }));

    expect(
      await screen.findByText(
        /Program "Web Development - Spring 2027 Batch" created with 2 course/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Program Details: Web Development - Spring 2027 Batch/i),
    ).toBeInTheDocument();

    // Update Frontend course fee (includes confirmation dialog)
    const editButtons = screen.getAllByRole('button', { name: /Edit Fee/i });
    fireEvent.click(editButtons[1]); // Frontend row
    fireEvent.change(screen.getByLabelText(/New fee for Frontend/i), {
      target: { value: '14000' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Fee/i }));

    expect(await screen.findByText(/Confirm Course Fee Update/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Fee Update/i }));

    expect(
      await screen.findByText(/Updated "Frontend" fee to ৳ 14,000 for future admissions/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('rejects fractional course fees client-side and renders server 409 error', async () => {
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
          detail: "A program named 'Web Development' already exists.",
          code: 'DUPLICATE_PROGRAM_NAME',
        }),
      } as Response);

    render(<ProgramManagement />);
    await screen.findByText(/No programs have been created yet/i);

    fireEvent.change(screen.getByLabelText(/Program Name/i), {
      target: { value: 'Web Development' },
    });
    fireEvent.change(screen.getByLabelText(/Course #1 Name/i), {
      target: { value: 'Frontend' },
    });
    fireEvent.change(screen.getByLabelText(/^Fee \(BDT\) \*/i), {
      target: { value: '1200.5' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create Program/i }));

    expect(
      await screen.findByText(/fee must be a positive whole-Taka integer/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Fee \(BDT\) \*/i), {
      target: { value: '1200' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create Program/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        "A program named 'Web Development' already exists.",
      );
    });
  });
});
