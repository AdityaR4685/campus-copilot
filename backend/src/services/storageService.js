import { env } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { serviceUnavailable } from '../utils/errors.js';

export function sanitizeFileName(fileName) {
  const cleaned = (fileName || 'document.pdf')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_');
  return cleaned.slice(0, 120) || 'document.pdf';
}

export function buildStoragePath(userId, documentId, originalName) {
  return `${userId}/${documentId}/${sanitizeFileName(originalName)}`;
}

export async function uploadPdfToStorage({ storagePath, buffer, mimeType = 'application/pdf' }) {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.storage
    .from(env.storageBucket)
    .upload(storagePath, buffer, {
      contentType: mimeType,
      upsert: false,
    });

  if (error) {
    throw serviceUnavailable(`Failed to store PDF in private Storage bucket: ${error.message}`);
  }

  return storagePath;
}

export async function createSignedPdfUrl(storagePath, expiresInSeconds = 300) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage
    .from(env.storageBucket)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw serviceUnavailable(
      `Failed to generate signed document URL: ${error?.message || 'Unknown storage error'}`
    );
  }

  return data.signedUrl;
}

export async function deletePdfFromStorage(storagePath) {
  if (!storagePath) return;
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.storage.from(env.storageBucket).remove([storagePath]);
  if (error) {
    throw serviceUnavailable(`Failed to delete PDF from Storage bucket: ${error.message}`);
  }
}
