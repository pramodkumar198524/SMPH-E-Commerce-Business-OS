import { ComponentType, lazy } from 'react';

const RELOAD_FLAG_KEY = 'vb_chunk_reload_once_v1';

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const msg = error instanceof Error ? error.message : String(error);
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('loading chunk') ||
    lower.includes('loading css chunk')
  );
}

export async function importWithRetry<T>(
  importer: () => Promise<T>,
  retries = 2,
  delayMs = 350,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const mod = await importer();
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem(RELOAD_FLAG_KEY);
        } catch {
          // ignore storage errors
        }
      }
      return mod;
    } catch (error) {
      lastError = error;
      if (!isChunkLoadError(error) || attempt === retries) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)));
    }
  }
  throw lastError;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await importWithRetry(importer, 2, 350);
    } catch (error) {
      if (typeof window !== 'undefined' && isChunkLoadError(error)) {
        try {
          const alreadyReloaded = window.sessionStorage.getItem(RELOAD_FLAG_KEY) === '1';
          if (!alreadyReloaded) {
            window.sessionStorage.setItem(RELOAD_FLAG_KEY, '1');
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
        } catch {
          // Fall through to ErrorBoundary if sessionStorage is blocked
        }
      }
      throw error;
    }
  });
}

export function prefetchSafely(importer: () => Promise<unknown>): void {
  void importWithRetry(importer, 1, 500).catch(() => {
    // Ignore speculative prefetch failures quietly
  });
}
