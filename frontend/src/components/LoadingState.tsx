import { Skeleton } from './ui/skeleton';

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = 'Loading...' }: LoadingStateProps) {
  return (
    <div role="status" className="space-y-2.5 py-2 text-sm text-slate-500">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 animate-ping rounded-full bg-blue-600" aria-hidden="true" />
        <span>{message}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-3" aria-hidden="true">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-4/6" />
      </div>
    </div>
  );
}
