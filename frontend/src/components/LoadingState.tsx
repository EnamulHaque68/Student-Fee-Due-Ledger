interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = 'Loading...' }: LoadingStateProps) {
  return (
    <div role="status" aria-live="polite" className="loading-state">
      {message}
    </div>
  );
}
