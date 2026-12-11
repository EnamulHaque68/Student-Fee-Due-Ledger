import { useCallback, useRef, useState } from 'react';

/**
 * Guards async mutations against rapid double-clicks using both synchronous ref and React state.
 */
export function useAsyncAction<TArgs extends unknown[], TResult>(
  action: (...args: TArgs) => Promise<TResult>,
) {
  const inFlightRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const execute = useCallback(
    async (...args: TArgs): Promise<TResult | undefined> => {
      if (inFlightRef.current) {
        return undefined;
      }

      inFlightRef.current = true;
      setIsSubmitting(true);
      setError(null);

      try {
        return await action(...args);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
        return undefined;
      } finally {
        inFlightRef.current = false;
        setIsSubmitting(false);
      }
    },
    [action],
  );

  return { execute, isSubmitting, error, clearError: () => setError(null) };
}
