export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!error || typeof error !== 'object') {
    return fallback;
  }

  const data = (error as { data?: unknown }).data;
  if (!data || typeof data !== 'object') {
    return fallback;
  }

  const payload = data as { error?: unknown; errors?: unknown; message?: unknown };
  if (Array.isArray(payload.errors)) {
    const messages = payload.errors.filter(
      (message): message is string => typeof message === 'string',
    );
    if (messages.length) {
      return messages.join(' ');
    }
  }

  for (const value of [payload.message, payload.error]) {
    if (typeof value === 'string' && value) {
      return value;
    }
  }

  return fallback;
}
