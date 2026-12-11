import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useForm } from 'react-hook-form';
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
import { isWholePositiveTaka } from '../../validation/common';
import { createProgram } from './programsApi';
import type { CreateProgramPayload, Program } from './types';

const courseDraftSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Every course name is required.')
    .max(150, 'Course name must not exceed 150 characters.'),
  fee: z
    .string()
    .trim()
    .refine((val) => /^\d+$/.test(val), 'Course fee must be a positive whole-Taka integer.')
    .refine((val) => isWholePositiveTaka(Number(val)), 'Course fee must be greater than 0 BDT.'),
});

const programSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Program name is required.')
      .max(150, 'Program name must not exceed 150 characters.'),
    batch: z.string().trim().max(80, 'Batch information must not exceed 80 characters.'),
    courses: z.array(courseDraftSchema).min(1, 'At least one course must be assigned.'),
  })
  .superRefine((data, ctx) => {
    const fullName = data.batch ? `${data.name} - ${data.batch}` : data.name;
    if (fullName.length > 150) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Program name and batch combined must not exceed 150 characters.',
        path: ['name'],
      });
    }

    const seen = new Set<string>();
    data.courses.forEach((course, idx) => {
      const lower = course.name.trim().toLowerCase();
      if (lower && seen.has(lower)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate course name "${course.name}" within the same program.`,
          path: ['courses', idx, 'name'],
        });
      }
      seen.add(lower);
    });
  });

type ProgramFormValues = z.infer<typeof programSchema>;

interface ProgramFormProps {
  onProgramCreated: (program: Program) => void;
}

export function ProgramForm({ onProgramCreated }: ProgramFormProps) {
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProgramFormValues>({
    resolver: zodResolver(programSchema),
    defaultValues: {
      name: '',
      batch: '',
      courses: [{ name: '', fee: '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'courses',
  });

  const {
    execute,
    isSubmitting,
    error: apiError,
    clearError,
  } = useAsyncAction(async (payload: CreateProgramPayload) => createProgram(payload));

  const onValidSubmit = handleSubmit(async (values) => {
    setSuccessMessage(null);
    clearError();

    const trimmedName = values.name.trim();
    const trimmedBatch = values.batch.trim();

    const created = await execute({
      name: trimmedName,
      ...(trimmedBatch ? { batch: trimmedBatch } : {}),
      courses: values.courses.map((c) => ({
        name: c.name.trim(),
        fee: Number(c.fee.trim()),
      })),
    });

    if (created) {
      onProgramCreated(created);
      reset({ name: '', batch: '', courses: [{ name: '', fee: '' }] });
      setSuccessMessage(
        `Program "${created.name}" created with ${created.courses.length} course(s).`,
      );
    }
  });

  const firstCourseError =
    errors.courses?.message ??
    errors.courses?.root?.message ??
    errors.courses?.find?.((item) => item?.name?.message || item?.fee?.message)?.name?.message ??
    errors.courses?.find?.((item) => item?.fee?.message)?.fee?.message ??
    null;

  const validationError = errors.name?.message ?? errors.batch?.message ?? firstCourseError ?? null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create Program with Courses</CardTitle>
        <CardDescription>
          Define program name, optional batch information, and one or more courses with whole-Taka
          fees.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={(e) => void onValidSubmit(e)} noValidate className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="program-name">Program Name *</Label>
              <Input
                id="program-name"
                type="text"
                placeholder="e.g., Web Development"
                maxLength={150}
                disabled={isSubmitting}
                {...register('name')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="program-batch">Batch Information (Optional)</Label>
              <Input
                id="program-batch"
                type="text"
                placeholder="e.g., Spring 2027 Batch"
                maxLength={80}
                disabled={isSubmitting}
                {...register('batch')}
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900">Courses &amp; Initial Fees</h4>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => append({ name: '', fee: '' })}
                disabled={isSubmitting}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />+ Add Course
              </Button>
            </div>

            <div className="space-y-3">
              {fields.map((field, index) => (
                <div
                  key={field.id}
                  className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12 sm:items-end"
                >
                  <div className="space-y-1.5 sm:col-span-6">
                    <Label htmlFor={`course-name-${index + 1}`}>Course #{index + 1} Name *</Label>
                    <Input
                      id={`course-name-${index + 1}`}
                      type="text"
                      placeholder="e.g., Frontend"
                      maxLength={150}
                      disabled={isSubmitting}
                      {...register(`courses.${index}.name`)}
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-4">
                    <Label htmlFor={`course-fee-${index + 1}`}>Fee (BDT) *</Label>
                    <Input
                      id={`course-fee-${index + 1}`}
                      type="text"
                      inputMode="numeric"
                      placeholder="e.g., 12000"
                      disabled={isSubmitting}
                      {...register(`courses.${index}.fee`)}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => remove(index)}
                      disabled={isSubmitting || fields.length <= 1}
                      className="w-full"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <ErrorAlert message={validationError ?? apiError} />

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
              {isSubmitting ? 'Creating Program...' : 'Create Program'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
