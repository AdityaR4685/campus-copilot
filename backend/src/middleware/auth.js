import { getSupabaseAdmin } from '../config/supabase.js';
import { unauthorized } from '../utils/errors.js';

/**
 * Factory creating Express auth middleware (injectable verifier for unit testing).
 */
export function createAuthMiddleware(verifyToken) {
  return async function requireAuth(req, _res, next) {
    try {
      const authHeader = req.headers.authorization || '';
      const [scheme, token] = authHeader.split(' ');

      if (scheme !== 'Bearer' || !token) {
        return next(unauthorized('Missing or invalid Authorization Bearer token.'));
      }

      const user = await verifyToken(token.trim());
      if (!user || !user.id) {
        return next(unauthorized('Invalid or expired session token.'));
      }

      req.user = user;
      req.accessToken = token.trim();
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export async function verifySupabaseToken(token) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    throw unauthorized('Invalid or expired authentication session.');
  }
  return {
    id: data.user.id,
    email: data.user.email,
    fullName:
      data.user.user_metadata?.full_name ||
      data.user.user_metadata?.name ||
      '',
  };
}

export const requireAuth = createAuthMiddleware(verifySupabaseToken);
