// A file on its way to the server: ask for a place, put the bytes there, say that they are there.
import type { ApiClient } from './client.ts';
import { isApiError } from './errors.ts';
import type { Schema } from './types.ts';
import { uuidv4 } from './uuid.ts';

/** Resolves with the file's id, to be named in a story or report. */
export async function uploadFile(
  api: ApiClient,
  file: { blob: Blob; name: string },
  purpose: Schema<'UploadPurpose'>,
): Promise<string> {
  const slot = await api.post('/uploads', {
    body: {
      name: file.name.slice(0, 200) || 'photo.jpg',
      mime: file.blob.type as Schema<'UploadMime'>,
      bytes: file.blob.size,
      purpose,
    },
  });
  const { method, url, headers, fields } = slot.upload;
  let body: Blob | FormData = file.blob;
  if (method === 'POST') {
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => form.append(k, v));
    form.append('file', file.blob, file.name);
    body = form;
  }
  // eslint-disable-next-line no-restricted-globals -- straight to the storage, never with our sign-in
  const res = await fetch(url, { method, headers, body, credentials: 'omit' });
  if (!res.ok) throw new Error(`Upload: HTTP ${res.status}`);
  await api.post('/uploads/{file_id}/complete', { params: { path: { file_id: slot.file_id } } });
  return slot.file_id;
}

/** What a draft remembers of being sent, so that a second try is recognised as the same one. */
export interface Trace {
  key?: string;
  /** Ids on the server of files that are up already, by their id on this phone. */
  files?: Readonly<Record<string, string>>;
}

/** The key a draft will be sent under, settled before it is sent: a held request carries the same one. */
export function keyFor(trace: Trace, keep: (trace: Trace) => void): string {
  const key = trace.key ?? uuidv4();
  keep({ ...trace, key });
  return key;
}

/**
 * Sends a text with its files once, however often the person has to press. Key and file ids stay with
 * the draft (`keep`), so a try after a lost answer is the same request, and the server answers it
 * with what it already has.
 */
export async function sendOnce<T>(
  api: ApiClient,
  files: readonly { id: string; blob: Blob; name: string }[],
  purpose: Schema<'UploadPurpose'>,
  trace: Trace,
  keep: (trace: Trace) => void,
  post: (key: string, ids: string[]) => Promise<T>,
): Promise<T> {
  const key = trace.key ?? uuidv4();
  let up = trace.files ?? {};
  keep({ key, files: up });
  const ids: string[] = [];
  for (const f of files) {
    const id = up[f.id] ?? (await uploadFile(api, f, purpose));
    up = { ...up, [f.id]: id };
    keep({ key, files: up });
    ids.push(id);
  }
  try {
    return await post(key, ids);
  } catch (e) {
    // A refusal ends this key: nothing lies under it, or an earlier wording has arrived. After a
    // lost answer it stays, because the text may be there already.
    if (isApiError(e) && e.status === 422) keep({});
    throw e;
  }
}
