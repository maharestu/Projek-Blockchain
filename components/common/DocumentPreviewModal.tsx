'use client';

import React from 'react';
import { StudentDocument } from '@/types';
import { X, Download, FileText, AlertCircle } from 'lucide-react';

interface DocumentPreviewModalProps {
  document: StudentDocument | null;
  onClose: () => void;
}

export default function DocumentPreviewModal({
  document,
  onClose,
}: DocumentPreviewModalProps) {
  if (!document) return null;

  const isImage =
    document.mimeType?.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|gif)$/i.test(document.fileName);
  const isPdf =
    document.mimeType === 'application/pdf' ||
    /\.pdf$/i.test(document.fileName);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-sm truncate">
                {document.name}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {document.fileName} • Diunggah {document.uploadedAt}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {document.dataUrl && (
              <a
                href={document.dataUrl}
                download={document.fileName}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
              aria-label="Tutup pratinjau"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-4 bg-slate-100 flex items-center justify-center min-h-[360px]">
          {!document.dataUrl ? (
            <div className="max-w-md text-center space-y-2 p-6 bg-white rounded-2xl border border-slate-200">
              <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
              <p className="text-xs font-bold text-slate-900">
                Isi Berkas Belum Tersimpan
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Berkas ini diunggah sebelum fitur pratinjau file aktif atau mahasiswa belum memilih file fisik. Minta mahasiswa mengunggah ulang dokumen jika diperlukan.
              </p>
            </div>
          ) : isImage ? (
            <img
              src={document.dataUrl}
              alt={document.name}
              className="max-w-full max-h-[70vh] rounded-xl shadow-sm object-contain bg-white"
            />
          ) : isPdf ? (
            <iframe
              src={document.dataUrl}
              title={document.name}
              className="w-full h-[70vh] rounded-xl border border-slate-200 bg-white"
            />
          ) : (
            <div className="text-center space-y-3 p-6 bg-white rounded-2xl border border-slate-200">
              <FileText className="w-10 h-10 text-blue-600 mx-auto" />
              <p className="text-xs font-semibold text-slate-800">
                Format berkas tidak mendukung pratinjau langsung di browser.
              </p>
              <a
                href={document.dataUrl}
                download={document.fileName}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
              >
                <Download className="w-4 h-4" />
                <span>Unduh {document.fileName}</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
