import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Button } from './ui/button.jsx';

export function ConfigBanner() {
  const { isConfigured, backendStatus, checkBackendHealth } = useAuth();

  const missingFrontend = !isConfigured;
  const missingBackend = backendStatus?.config && !backendStatus.config.ready;
  const backendUnreachable = backendStatus?.status === 'unreachable';

  if (!missingFrontend && !missingBackend && !backendUnreachable) {
    return null;
  }

  return (
    <div
      role="alert"
      className="mb-5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-foreground">Environment Setup Required</p>
            {missingFrontend && (
              <p className="text-xs text-muted-foreground">
                Frontend Supabase keys are missing. Copy <code>frontend/.env.example</code> to{' '}
                <code>frontend/.env</code> and set <code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>.
              </p>
            )}
            {backendUnreachable && (
              <p className="text-xs text-muted-foreground">
                Backend API is currently unreachable. Start the Express server on port 5000 (
                <code>cd backend && npm run dev</code>) or check <code>VITE_API_URL</code>.
              </p>
            )}
            {missingBackend && (
              <p className="text-xs text-muted-foreground">
                Backend is missing required variables:{' '}
                <code>{backendStatus.config.missing.join(', ')}</code>. Configure{' '}
                <code>backend/.env</code> to enable PDF ingestion, pgvector search, and Gemini AI.
              </p>
            )}
          </div>
        </div>
        <Button
          variant="outline"
          size="xs"
          onClick={checkBackendHealth}
          className="shrink-0"
        >
          <RefreshCw className="h-3 w-3" />
          Recheck
        </Button>
      </div>
    </div>
  );
}
