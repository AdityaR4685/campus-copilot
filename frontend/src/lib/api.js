import { supabase } from './supabase.js';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
).replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function getAccessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

export async function apiRequest(path, options = {}) {
  const token = await getAccessToken();
  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
    const errPayload = data?.error || {};
    throw new ApiError(
      errPayload.message || `Request failed with status ${response.status}`,
      response.status,
      errPayload.code || 'API_ERROR',
      errPayload.details
    );
  }

  return data;
}

/**
 * Uploads FormData via XMLHttpRequest to provide real upload progress percentages.
 */
export async function uploadFormWithProgress({ path, formData, onProgress, signal }) {
  const token = await getAccessToken();

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}${path}`);

    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    const handleAbort = () => {
      xhr.abort();
      const err = new Error('Upload cancelled.');
      err.name = 'AbortError';
      reject(err);
    };

    if (signal) {
      if (signal.aborted) {
        handleAbort();
        return;
      }
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      if (signal) signal.removeEventListener('abort', handleAbort);
      let data = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        data = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
        return;
      }

      const errPayload = data?.error || {};
      reject(
        new ApiError(
          errPayload.message || `Upload failed with status ${xhr.status}`,
          xhr.status,
          errPayload.code || 'UPLOAD_ERROR',
          errPayload.details
        )
      );
    };

    xhr.onerror = () => {
      if (signal) signal.removeEventListener('abort', handleAbort);
      reject(
        new ApiError(
          'Network error while uploading PDF. Please check your connection and backend server.',
          0,
          'NETWORK_ERROR'
        )
      );
    };

    xhr.send(formData);
  });
}

/**
 * Streams Server-Sent Events (SSE) from POST /api/chat/stream.
 */
export async function streamChatRequest({
  conversationId,
  message,
  documentId,
  onMeta,
  onToken,
  onDone,
  signal,
}) {
  const token = await getAccessToken();
  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}/chat/stream`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      conversationId: conversationId || undefined,
      message,
      documentId: documentId || null,
    }),
    signal,
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => null);
    const errPayload = errData?.error || {};
    throw new ApiError(
      errPayload.message || `Chat request failed (${response.status})`,
      response.status,
      errPayload.code || 'CHAT_ERROR',
      errPayload.details
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const processEventBlock = (block) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const payload = JSON.parse(dataLines.join('\n'));

    if (eventName === 'meta' && onMeta) onMeta(payload);
    if (eventName === 'token' && onToken) onToken(payload);
    if (eventName === 'done' && onDone) onDone(payload);
    if (eventName === 'error') {
      throw new ApiError(
        payload.message || 'Streaming error',
        500,
        payload.code || 'STREAM_ERROR'
      );
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || '';
    for (const block of blocks) {
      if (block.trim()) processEventBlock(block);
    }
  }

  if (buffer.trim()) {
    processEventBlock(buffer);
  }
}
