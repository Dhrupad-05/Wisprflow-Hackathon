import { Button } from "../ui/Button";

export function ErrorState({
  message,
  actionLabel,
  onRetry,
}: {
  message: string;
  actionLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="error-state" role="alert">
      <p className="error-state__text">{message}</p>
      {actionLabel && onRetry ? (
        <Button small onClick={onRetry}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}
