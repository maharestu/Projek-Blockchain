'use client';

import React, { useState, useEffect } from 'react';
import { useMockApp } from '@/context/MockAppContext';
import { Student } from '@/types';
import PageHeader from '@/components/layout/PageHeader';
import StatusBadge from '@/components/common/StatusBadge';
import WalletAddress from '@/components/common/WalletAddress';
import { Save } from 'lucide-react';

export default function StudentProfilePage() {
  const { students, campuses, activeStudentId, activeWallet, updateStudentProfile } =
    useMockApp();
  const student =
    students.find((s) => s.id === activeStudentId) ||
    students.find(
      (s) => s.walletAddress.toLowerCase() === (activeWallet || '').toLowerCase()
    );
  const campus = campuses.find((c) => c.id === student?.campusId);

  const [name, setName] = useState('');
  const [nim, setNim] = useState('');
  const [major, setMajor] = useState('');
  const [degree, setDegree] = useState<Student['degree']>('S1');
  const [gpa, setGpa] = useState(3.5);
  const [email, setEmail] = useState('');

  useEffect(() => {
    if (student) {
      setName(student.name || '');
      setNim(student.nim || '');
      setMajor(student.major || '');
      setDegree(student.degree || 'S1');
      setGpa(student.gpa || 0);
      setEmail(student.email || '');
    }
  }, [student]);

  if (!student) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateStudentProfile(student.id, { name, nim, major, degree, gpa, email });
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title="Profil Mahasiswa"
        description="Data akademik dan alamat wallet yang didaftarkan oleh perguruan tinggi Anda."
      />

      <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-5 text-xs">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{student.name}</h2>
            <p className="text-slate-500">
              {campus?.name || 'Kampus Mitra'} • NIM {student.nim}
            </p>
          </div>
          <StatusBadge status={student.status} size="md" />
        </div>

        <div className="flex justify-between items-center py-1">
          <span className="text-slate-500">Wallet Terdaftar</span>
          <WalletAddress address={student.walletAddress} />
        </div>

        <form onSubmit={handleSave} className="space-y-3 pt-2 border-t border-slate-100">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Nama Lengkap</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">NIM</label>
              <input
                required
                value={nim}
                onChange={(e) => setNim(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Program Studi</label>
              <input
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Jenjang</label>
              <select
                value={degree}
                onChange={(e) => setDegree(e.target.value as Student['degree'])}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="D3">D3</option>
                <option value="D4">D4</option>
                <option value="S1">S1</option>
                <option value="S2">S2</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">IPK</label>
              <input
                type="number"
                step="0.01"
                max="4"
                value={gpa}
                onChange={(e) => setGpa(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Email</label>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Simpan Profil Mahasiswa</span>
          </button>
        </form>
      </div>
    </div>
  );
}
