import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Plus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ErrorAlert } from '../../components/ErrorAlert';
import { Button } from '../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { createBranch } from './branchesApi';
import type { Branch } from './types';

const branchSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Branch name is required.')
    .max(120, 'Branch name must not exceed 120 characters.'),
  code: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || (/^\d{3}$/.test(val) && val !== '000'),
      'Branch code must be a three-digit number between 001 and 999 (or leave blank to auto-assign).',
    ),
});

type BranchFormValues = z.infer<typeof branchSchema>;

interface BranchFormProps {
  onBranchCreated: (branch: Branch) => void;
}

export function BranchForm({ onBranchCreated }: BranchFormProps) {
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BranchFormValues>({
    resolver: zodResolver(branchSchema),
    defaultValues: { name: '', code: '' },
  });

  const {
    execute,
    isSubmitting,
    error: apiError,
    clearError,
  } = useAsyncAction(async (trimmedName: string, trimmedCode: string) => {
    return createBranch({
      name: trimmedName,
      ...(trimmedCode ? { code: trimmedCode } : {}),
    });
  });

  const onValidSubmit = handleSubmit(async (values) => {
    setSuccessMessage(null);
    clearError();

    const created = await execute(values.name.trim(), values.code.trim());
    if (created) {
      onBranchCreated(created);
      reset({ name: '', code: '' });
      setSuccessMessage(`Branch "${created.name}" (Code ${created.code}) created successfully.`);
    }
  });

  const validationMessage = errors.name?.message ?? errors.code?.message ?? null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add New Branch</CardTitle>
        <CardDescription>
          Leave Branch Code blank to automatically assign the next sequential 3-digit receipt prefix
          (001–999).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void onValidSubmit(e)} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="branch-name">Branch Name *</Label>
              <Input
                id="branch-name"
                type="text"
                placeholder="e.g., Dhaka Main"
                maxLength={120}
                disabled={isSubmitting}
                {...register('name')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="branch-code">Branch Code (Optional, 001–999)</Label>
              <Input
                id="branch-code"
                type="text"
                placeholder="Auto"
                maxLength={3}
                disabled={isSubmitting}
                {...register('code')}
              />
            </div>
          </div>

          <ErrorAlert message={validationMessage ?? apiError} />

          {successMessage && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
          )}

          <div>
            <Button type="submit" disabled={isSubmitting}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {isSubmitting ? 'Creating Branch...' : 'Create Branch'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
