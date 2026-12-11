interface ErrorAlertProps {
  message: string | null;
  onRetry?: () => void;
}

export function ErrorAlert({ message, onRetry }: ErrorAlertProps) {
  if (!message) {
    return null;
  }

  return (
    <div role="alert" className="alert-error">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn-secondary" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
