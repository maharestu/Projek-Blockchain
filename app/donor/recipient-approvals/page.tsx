'use client';

import React, { useState } from 'react';
import { useMockApp } from '@/context/MockAppContext';
import { GAS_BUFFER_PER_TX } from '@/lib/sepolia';
import { ScholarshipApplication, StudentDocument } from '@/types';
import PageHeader from '@/components/layout/PageHeader';
import StatusBadge from '@/components/common/StatusBadge';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import EmptyState from '@/components/common/EmptyState';
import DocumentPreviewModal from '@/components/common/DocumentPreviewModal';
import { CheckCircle2, XCircle, UserCheck, FileText, Eye } from 'lucide-react';

export default function DonorRecipientApprovalsPage() {
  const {
    programs,
    applications,
    students,
    campuses,
    activeDonorId,
    activeWallet,
    formatRupiah,
    decideRecipient,
  } = useMockApp();

  const [previewDoc, setPreviewDoc] = useState<StudentDocument | null>(null);
  const [decisionTarget, setDecisionTarget] = useState<{
    app: ScholarshipApplication;
    approve: boolean;
  } | null>(null);

  const fallbackDonorId = activeWallet
    ? `donor-${activeWallet.slice(2, 8).toLowerCase()}`
    : '';
  const myProgramIds = programs
    .filter(
      (p) =>
        p.donorId === activeDonorId ||
        (fallbackDonorId && p.donorId === fallbackDonorId)
    )
    .map((p) => p.id);

  const recommendedApps = applications.filter(
    (a) =>
      myProgramIds.includes(a.programId) &&
      [
        'Direkomendasikan ke Donatur',
        'Menunggu Persetujuan Donatur',
        'Disetujui Donatur',
        'Ditolak Donatur',
      ].includes(a.status)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Persetujuan Calon Penerima"
        description="Seleksi joint: tinjau calon penerima yang sudah diverifikasi dan direkomendasikan kampus, lalu berikan persetujuan akhir."
      />

      <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start gap-2.5">
        <FileText className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
        <span>
          <strong>Tinjauan Kelayakan:</strong> Donatur dapat meninjau esai dan berkas kandidat yang telah divalidasi dan direkomendasikan kampus sebelum memberikan persetujuan akhir.
        </span>
      </div>

      {recommendedApps.length === 0 ? (
        <EmptyState
          title="Belum Ada Rekomendasi Penerima"
          description="Kampus belum mengirimkan rekomendasi calon penerima untuk program Anda."
          icon={UserCheck}
        />
      ) : (
        <div className="space-y-4">
          {recommendedApps.map((app) => {
            const prog = programs.find((p) => p.id === app.programId);
            const student = students.find((s) => s.id === app.studentId);
            const campus = campuses.find((c) => c.id === app.campusId);
            const isPending =
              app.status === 'Menunggu Persetujuan Donatur' ||
              app.status === 'Direkomendasikan ke Donatur';

            return (
              <div
                key={app.id}
                className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <StatusBadge status={app.status} />
                      <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                        {prog?.title}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-slate-900">
                      {student?.name} ({student?.nim})
                    </h2>
                    <p className="text-xs text-slate-500">
                      {campus?.name} • {student?.degree} {student?.major} • IPK {student?.gpa}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="text-[11px] text-slate-400 block">
                      Hak Penerima (+{GAS_BUFFER_PER_TX} ETH Gas Buffer)
                    </span>
                    <strong className="text-base font-extrabold text-blue-700">
                      {formatRupiah(
                        Number(
                          (
                            (app.recommendedAmount || prog?.amountPerRecipient || 0) +
                            GAS_BUFFER_PER_TX
                          ).toFixed(6)
                        )
                      )}
                    </strong>
                    <span className="block text-[10px] text-slate-500">
                      Mahasiswa terima utuh:{' '}
                      {formatRupiah(app.recommendedAmount || prog?.amountPerRecipient || 0)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1">
                    <strong className="text-emerald-900 block">
                      Status Verifikasi Kampus (Tervalidasi):
                    </strong>
                    <p className="text-emerald-800">{app.campusNote || 'Memenuhi syarat akademik.'}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <strong className="text-slate-800 block">Esai Singkat Pelamar:</strong>
                    <p className="text-slate-600 line-clamp-3">{app.motivationEssay}</p>
                  </div>
                </div>

                {/* Berkas Lampiran Mahasiswa */}
                <div className="space-y-2">
                  <strong className="text-slate-800 text-xs block">
                    Berkas Lampiran Mahasiswa ({app.documents.length}):
                  </strong>
                  {app.documents.length === 0 ? (
                    <p className="text-xs text-slate-400">Tidak ada berkas terlampir.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {app.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 truncate">{doc.name}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {doc.fileName}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold border border-blue-200 cursor-pointer shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Lihat Berkas</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {app.donorNote && (
                  <p className="text-xs text-slate-600 bg-slate-100 rounded-xl p-3">
                    <strong>Catatan Keputusan Donatur:</strong> {app.donorNote}
                  </p>
                )}

                {isPending && (
                  <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => setDecisionTarget({ app, approve: false })}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Tolak</span>
                    </button>
                    <button
                      onClick={() => setDecisionTarget({ app, approve: true })}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Setujui & Alokasikan Dana</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(decisionTarget)}
        title={
          decisionTarget?.approve
            ? 'Setujui Penerima & Alokasikan Dana?'
            : 'Tolak Rekomendasi Penerima?'
        }
        description={
          decisionTarget?.approve
            ? 'Dana alokasi akan dikunci dari saldo escrow program menuju wallet kampus untuk disalurkan kepada mahasiswa.'
            : 'Mahasiswa tidak akan ditetapkan sebagai penerima bantuan pada program ini.'
        }
        confirmLabel={decisionTarget?.approve ? 'Setujui Penerima' : 'Tolak Penerima'}
        variant={decisionTarget?.approve ? 'primary' : 'danger'}
        requireReason
        onConfirm={(note) => {
          if (decisionTarget) {
            decideRecipient(decisionTarget.app.id, decisionTarget.approve, note);
          }
          setDecisionTarget(null);
        }}
        onCancel={() => setDecisionTarget(null)}
      />

      <DocumentPreviewModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
}
