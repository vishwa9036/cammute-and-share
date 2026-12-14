let memoryAuthToken: string | null = null;

export function setApiAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getApiAuthToken(): string | null {
  return memoryAuthToken;
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }

  const res = await fetch(path, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data as T;
}

export interface FileUploadPayload {
  fileName: string;
  mimeType: string;
  dataBase64: string;
  sizeBytes: number;
}

export function fileToUploadPayload(
  file: File,
  allowPdf = true
): Promise<FileUploadPayload> {
  return new Promise((resolve, reject) => {
    const allowed = allowPdf
      ? ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
      : ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowed.includes(file.type)) {
      reject(
        new Error(
          allowPdf
            ? 'Unsupported file type. Please upload JPG, PNG, WebP, or PDF.'
            : 'Profile photo must be JPG, PNG, or WebP.'
        )
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('File size must be 5 MB or less.'));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Failed to read file'));
        return;
      }
      resolve({
        fileName: file.name,
        mimeType: file.type,
        dataBase64: result,
        sizeBytes: file.size,
      });
    };
    reader.onerror = () => reject(new Error('Unable to read selected file'));
    reader.readAsDataURL(file);
  });
}

export async function fetchAuthorizedAssetUrl(path: string): Promise<{ url: string; mimeType: string }> {
  const headers: Record<string, string> = {};
  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }
  const res = await fetch(path, {
    credentials: 'include',
    headers,
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Unable to load private document');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  return { url, mimeType: blob.type || 'application/octet-stream' };
}
