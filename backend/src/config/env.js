import dotenv from 'dotenv';

dotenv.config();

const parsePositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseBoundedFloat = (value, fallback, min = 0, max = 1) => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
};

const maxFileSizeMb = parsePositiveInt(process.env.MAX_FILE_SIZE_MB, 20);
const supabaseSecretKey = (
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  ''
).trim();
const supabasePublishableKey = (
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  ''
).trim();

export const env = {
  port: parsePositiveInt(process.env.PORT, 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseSecretKey,
  supabaseServiceRoleKey: supabaseSecretKey,
  supabasePublishableKey,
  supabaseAnonKey: supabasePublishableKey,
  storageBucket: (process.env.SUPABASE_STORAGE_BUCKET || 'study-materials').trim(),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
  geminiEmbeddingModel: (process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001').trim(),
  embeddingDimensions: parsePositiveInt(process.env.EMBEDDING_DIMENSIONS, 768),
  ragSimilarityThreshold: parseBoundedFloat(process.env.RAG_SIMILARITY_THRESHOLD, 0.62, 0, 1),
  maxFileSizeMb,
  maxFileSizeBytes: maxFileSizeMb * 1024 * 1024,
};

const PLACEHOLDER_PATTERNS = [
  /^your[-_]/i,
  /your-project-id/i,
  /^changeme/i,
  /^replace[-_]/i,
];

const isConfiguredValue = (val) => {
  if (!val || typeof val !== 'string') return false;
  return !PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(val.trim()));
};

export function getConfigStatus() {
  const checks = {
    SUPABASE_URL: isConfiguredValue(env.supabaseUrl),
    SUPABASE_SECRET_KEY: isConfiguredValue(env.supabaseSecretKey),
    GEMINI_API_KEY: isConfiguredValue(env.geminiApiKey),
  };

  const missing = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([key]) => key);

  return {
    supabaseConfigured: checks.SUPABASE_URL && checks.SUPABASE_SECRET_KEY,
    supabasePublicKeyConfigured: isConfiguredValue(env.supabasePublishableKey),
    geminiConfigured: checks.GEMINI_API_KEY,
    ready: missing.length === 0,
    missing,
  };
}
