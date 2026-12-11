import { useCallback, useEffect, useState } from 'react';
import { getPrograms } from './programsApi';
import type { Course, Program } from './types';

export function usePrograms() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reloadPrograms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await getPrograms();
      setPrograms(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load programs.');
    } finally {
      setLoading(false);
    }
  }, []);

  const appendProgram = useCallback((created: Program) => {
    setPrograms((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
  }, []);

  const applyCourseUpdate = useCallback((updatedCourse: Course) => {
    setPrograms((prev) =>
      prev.map((program) => ({
        ...program,
        courses: program.courses.map((course) =>
          course.id === updatedCourse.id ? updatedCourse : course,
        ),
      })),
    );
  }, []);

  useEffect(() => {
    void reloadPrograms();
  }, [reloadPrograms]);

  return {
    programs,
    loading,
    error,
    reloadPrograms,
    appendProgram,
    applyCourseUpdate,
  };
}
