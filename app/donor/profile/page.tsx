'use client';

import React, { useState, useEffect } from 'react';
import { useMockApp } from '@/context/MockAppContext';
import { Donor } from '@/types';
import PageHeader from '@/components/layout/PageHeader';
import StatusBadge from '@/components/common/StatusBadge';
import WalletAddress from '@/components/common/WalletAddress';
import { Save } from 'lucide-react';

export default function DonorProfilePage() {
  const { donors, activeDonorId, activeWallet, updateDonorProfile } = useMockApp();
  const donor =
    donors.find((d) => d.id === activeDonorId) ||
    donors.find(
      (d) => d.walletAddress.toLowerCase() === (activeWallet || '').toLowerCase()
    );

  const [name, setName] = useState('');
  const [organizationType, setOrganizationType] = useState<Donor['organizationType']>('Yayasan');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  useEffect(() => {
    if (donor) {
      setName(donor.name || '');
      setOrganizationType(donor.organizationType || 'Yayasan');
      setEmail(donor.email || '');
      setPhone(donor.phone || '');
    }
  }, [donor]);

  if (!donor) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateDonorProfile(donor.id, { name, organizationType, email, phone });
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title="Profil Organisasi Donatur"
        description="Informasi identitas yayasan atau lembaga donor yang terdaftar dan terverifikasi Kementerian."
      />

      <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-5 text-xs">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{donor.name}</h2>
            <p className="text-slate-500">{donor.organizationType}</p>
          </div>
          <StatusBadge status={donor.status} size="md" />
        </div>

        <div className="flex justify-between items-center py-1">
          <span className="text-slate-500">Wallet Terdaftar</span>
          <WalletAddress address={donor.walletAddress} />
        </div>

        <form onSubmit={handleSave} className="space-y-3 pt-2 border-t border-slate-100">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Nama Yayasan / Donatur</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Jenis Organisasi</label>
            <select
              value={organizationType}
              onChange={(e) =>
                setOrganizationType(e.target.value as Donor['organizationType'])
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="Yayasan">Yayasan</option>
              <option value="Korporasi / BUMN">Korporasi / BUMN</option>
              <option value="Kementerian">Kementerian</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Email Resmi</label>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Telepon</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Simpan Profil Donatur</span>
          </button>
        </form>
      </div>
    </div>
  );
}
