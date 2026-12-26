import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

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
      className="mb-5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Environment Setup Required</p>
            {missingFrontend && (
              <p className="text-muted">
                Frontend Supabase keys are missing. Copy <code>frontend/.env.example</code> to{' '}
                <code>frontend/.env</code> and set <code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>.
              </p>
            )}
            {backendUnreachable && (
              <p className="text-muted">
                Backend API is currently unreachable. Start the Express server on port 5000 (
                <code>cd backend && npm run dev</code>) or check <code>VITE_API_URL</code>.
              </p>
            )}
            {missingBackend && (
              <p className="text-muted">
                Backend is missing required variables:{' '}
                <code>{backendStatus.config.missing.join(', ')}</code>. Configure{' '}
                <code>backend/.env</code> to enable PDF ingestion, pgvector search, and Gemini AI.
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={checkBackendHealth}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium surface-card hover:opacity-90 shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Recheck
        </button>
      </div>
    </div>
  );
}
