'use client';

import React, { useState, useEffect } from 'react';
import { useMockApp } from '@/context/MockAppContext';
import PageHeader from '@/components/layout/PageHeader';
import StatusBadge from '@/components/common/StatusBadge';
import WalletAddress from '@/components/common/WalletAddress';
import { Save } from 'lucide-react';

export default function CampusProfilePage() {
  const { campuses, activeCampusId, activeWallet, updateCampusProfile } = useMockApp();
  const campus =
    campuses.find((c) => c.id === activeCampusId) ||
    campuses.find(
      (c) => c.walletAddress.toLowerCase() === (activeWallet || '').toLowerCase()
    );

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [city, setCity] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  useEffect(() => {
    if (campus) {
      setName(campus.name || '');
      setCode(campus.code || '');
      setCity(campus.city || '');
      setEmail(campus.email || '');
      setPhone(campus.phone || '');
    }
  }, [campus]);

  if (!campus) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateCampusProfile(campus.id, { name, code, city, email, phone });
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title="Profil Perguruan Tinggi"
        description="Identitas resmi institusi kampus validator dan penyalur beasiswa."
      />

      <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-5 text-xs">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{campus.name}</h2>
            <p className="text-slate-500">
              Kode: {campus.code} • {campus.city}
            </p>
          </div>
          <StatusBadge status={campus.status} size="md" />
        </div>

        <div className="flex justify-between items-center py-1">
          <span className="text-slate-500">Wallet Institusi</span>
          <WalletAddress address={campus.walletAddress} />
        </div>

        <form onSubmit={handleSave} className="space-y-3 pt-2 border-t border-slate-100">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Nama Resmi Kampus</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Kode Kampus</label>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Kota</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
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
            <span>Simpan Profil Kampus</span>
          </button>
        </form>
      </div>
    </div>
  );
}
