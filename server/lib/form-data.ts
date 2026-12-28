// H3 keeps enqueueing Node request events after cancellation. Discard the
// remaining bytes instead, without delaying the error response.
async function drainUpload(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<void> {
  try {
    while (!(await reader.read()).done) {
      // Discard this chunk.
    }
  } catch {
    // The client may disconnect after receiving the rejection.
  } finally {
    reader.releaseLock();
  }
}

export async function readLimitedFormData(request: Request, maxBytes: number): Promise<FormData> {
  const declaredLength = Number(request.headers.get('content-length'));
  if (!request.body) {
    throw new Error('The upload request is empty.');
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let tooLarge = Number.isFinite(declaredLength) && declaredLength > maxBytes;
  try {
    while (!tooLarge) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.byteLength;
      tooLarge = total > maxBytes;
      if (!tooLarge) {
        chunks.push(value);
      }
    }
  } finally {
    if (tooLarge) {
      void drainUpload(reader);
    } else {
      reader.releaseLock();
    }
  }
  if (tooLarge) {
    throw new Error('The upload is too large. Reduce the total request size.');
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const headers = new Headers(request.headers);
  headers.delete('content-length');
  headers.delete('transfer-encoding');
  return new Request(request.url, { method: 'POST', headers, body }).formData();
}
