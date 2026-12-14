import React, { useEffect, useState } from 'react';
import { ExternalLink, FileText, Loader2, Shield, User, X } from 'lucide-react';
import { fetchAuthorizedAssetUrl } from '../lib/api';

interface PrivateAvatarProps {
  src?: string | null;
  name: string;
  sizeClass?: string;
}

export function PrivateAvatar({ src, name, sizeClass = 'w-14 h-14' }: PrivateAvatarProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string>('');

  useEffect(() => {
    let revokedUrl = '';
    let active = true;

    if (!src) {
      setResolvedUrl('');
      return;
    }

    if (src.startsWith('/api/driver/documents/')) {
      fetchAuthorizedAssetUrl(src)
        .then(({ url }) => {
          if (!active) {
            URL.revokeObjectURL(url);
            return;
          }
          revokedUrl = url;
          setResolvedUrl(url);
        })
        .catch(() => {
          if (active) setResolvedUrl('');
        });
    } else {
      setResolvedUrl(src);
    }

    return () => {
      active = false;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [src]);

  if (resolvedUrl) {
    return (
      <img
        src={resolvedUrl}
        alt={name}
        className={`${sizeClass} rounded-xl object-cover border border-neutral-200 dark:border-neutral-800 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-xl bg-[#F9C935] text-neutral-950 font-extrabold flex items-center justify-center border border-neutral-950/10 shrink-0`}
    >
      {name ? name.charAt(0).toUpperCase() : <User className="w-5 h-5" />}
    </div>
  );
}

interface PrivateDocPreviewModalProps {
  docId: string | null;
  title: string;
  onClose: () => void;
}

export function PrivateDocPreviewModal({ docId, title, onClose }: PrivateDocPreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [asset, setAsset] = useState<{ url: string; mimeType: string } | null>(null);

  useEffect(() => {
    if (!docId) {
      setAsset(null);
      return;
    }
    let active = true;
    let objectUrl = '';
    setLoading(true);
    setError('');

    fetchAuthorizedAssetUrl(`/api/driver/documents/${docId}/file`)
      .then((res) => {
        if (!active) {
          URL.revokeObjectURL(res.url);
          return;
        }
        objectUrl = res.url;
        setAsset(res);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || 'Unable to load private document');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [docId]);

  if (!docId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Shield className="w-4 h-4 text-[#F9C935] shrink-0" />
            <h3 className="text-sm font-bold text-neutral-950 dark:text-white truncate">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document preview"
            className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 bg-neutral-50 dark:bg-neutral-950 min-h-[300px] flex items-center justify-center">
          {loading && (
            <div className="flex items-center gap-2 text-xs text-neutral-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading protected document...
            </div>
          )}
          {error && !loading && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 text-center">{error}</p>
          )}
          {asset && !loading && !error && (
            asset.mimeType.startsWith('image/') ? (
              <img
                src={asset.url}
                alt={title}
                className="max-h-[70vh] w-auto rounded-xl border border-neutral-200 dark:border-neutral-800 object-contain"
              />
            ) : asset.mimeType === 'application/pdf' ? (
              <div className="w-full space-y-3">
                <iframe
                  src={asset.url}
                  title={title}
                  className="w-full h-[60vh] rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white"
                />
                <div className="flex justify-end">
                  <a
                    href={asset.url}
                    download={title}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F9C935] text-neutral-950 text-xs font-bold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Download PDF
                  </a>
                </div>
              </div>
            ) : (
              <div className="text-center space-y-3">
                <FileText className="w-10 h-10 text-neutral-400 mx-auto" />
                <a
                  href={asset.url}
                  download={title}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F9C935] text-neutral-950 text-xs font-bold"
                >
                  Download Document
                </a>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
