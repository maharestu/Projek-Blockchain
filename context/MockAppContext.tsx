'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { ethers } from 'ethers';
import {
  formatSepoliaEth,
  GAS_BUFFER_PER_TX,
  getConfiguredContractAddress,
  getScholarshipContractReadOnly,
  getScholarshipContractWithSigner,
  getSepoliaSigner,
  SCHOLARSHIP_CONTRACT_ABI,
} from '@/lib/sepolia';
import {
  fetchAllSupabaseCollections,
  isSupabaseConfigured,
  upsertSupabaseRecord,
} from '@/lib/supabase';
import {
  UserRole,
  Campus,
  Donor,
  Student,
  ScholarshipProgram,
  ScholarshipApplication,
  MockTransaction,
  CancellationRequest,
  ActivityLog,
  ProgramStatus,
  StudentDocument,
} from '@/types';
import {
  ADMIN_WALLET,
  INITIAL_CAMPUSES,
  INITIAL_DONORS,
  INITIAL_STUDENTS,
  INITIAL_PROGRAMS,
  INITIAL_APPLICATIONS,
  INITIAL_TRANSACTIONS,
  INITIAL_CANCELLATION_REQUESTS,
  INITIAL_ACTIVITIES,
} from '@/data/mockStore';

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

interface MockAppContextType {
  // State
  campuses: Campus[];
  donors: Donor[];
  students: Student[];
  programs: ScholarshipProgram[];
  applications: ScholarshipApplication[];
  transactions: MockTransaction[];
  cancellationRequests: CancellationRequest[];
  activities: ActivityLog[];
  toasts: ToastMessage[];

  // Active Demo Session
  currentRole: UserRole | null;
  activeWallet: string | null;
  activeCampusId: string;
  activeDonorId: string;
  activeStudentId: string;

  // Helpers
  formatRupiah: (amount: number) => string;
  notify: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  isSyncingPrograms: boolean;
  syncOnChainPrograms: () => Promise<void>;

  // Auth
  loginByWallet: (wallet: string) => Promise<{
    success: boolean;
    role?: UserRole;
    reason?: 'unregistered' | 'inactive';
  }>;
  logout: () => void;

  // Admin Actions
  addCampus: (campus: Omit<Campus, 'id' | 'registeredAt' | 'status'>) => Promise<boolean>;
  toggleCampusStatus: (campusId: string, reason: string) => void;
  addDonor: (donor: Omit<Donor, 'id' | 'registeredAt' | 'status'>) => Promise<boolean>;
  toggleDonorStatus: (donorId: string, reason: string) => void;
  verifyProgram: (programId: string, approved: boolean, reason?: string) => Promise<boolean>;
  decideCancellation: (requestId: string, approved: boolean, reason: string) => void;

  // Donor Actions
  createProgram: (
    data: Omit<
      ScholarshipProgram,
      'id' | 'donorId' | 'escrowDeposited' | 'allocatedToCampus' | 'disbursedToStudents' | 'createdAt'
    >
  ) => Promise<boolean>;
  submitProgramForVerification: (programId: string) => void;
  depositToEscrow: (programId: string, amount: number) => Promise<boolean>;
  decideRecipient: (applicationId: string, approved: boolean, note: string) => void;
  requestCancellation: (programId: string, reason: string) => void;
  settleRemainingFunds: (programId: string, action: 'refund' | 'transfer', note: string) => void;

  // Campus Actions
  addStudent: (student: Omit<Student, 'id' | 'registeredAt' | 'status'>) => Promise<boolean>;
  toggleStudentStatus: (studentId: string, reason: string) => void;
  verifyApplication: (
    applicationId: string,
    decision: 'valid' | 'revision' | 'reject',
    checklist: ScholarshipApplication['checklist'],
    note: string
  ) => void;
  recommendRecipient: (applicationId: string, note: string) => void;
  disburseFunds: (applicationId: string, amount: number) => Promise<boolean>;

  // Profile Updates
  updateCampusProfile: (campusId: string, updates: Partial<Campus>) => void;
  updateDonorProfile: (donorId: string, updates: Partial<Donor>) => void;
  updateStudentProfile: (studentId: string, updates: Partial<Student>) => void;

  // Student Actions
  submitApplication: (
    programId: string,
    essay: string,
    documents: Omit<StudentDocument, 'id' | 'uploadedAt' | 'verified'>[]
  ) => boolean;
  reviseApplication: (
    applicationId: string,
    essay: string,
    documents: Omit<StudentDocument, 'id' | 'uploadedAt' | 'verified'>[]
  ) => boolean;
}

const MockAppContext = createContext<MockAppContextType | undefined>(undefined);

const STORAGE_KEY = 'educhain_app_state_v2';

export function MockAppProvider({ children }: { children: React.ReactNode }) {
  const [campuses, setCampuses] = useState<Campus[]>(INITIAL_CAMPUSES);
  const [donors, setDonors] = useState<Donor[]>(INITIAL_DONORS);
  const [students, setStudents] = useState<Student[]>(INITIAL_STUDENTS);
  const [programs, setPrograms] = useState<ScholarshipProgram[]>(INITIAL_PROGRAMS);
  const [applications, setApplications] = useState<ScholarshipApplication[]>(INITIAL_APPLICATIONS);
  const [transactions, setTransactions] = useState<MockTransaction[]>(INITIAL_TRANSACTIONS);
  const [cancellationRequests, setCancellationRequests] = useState<CancellationRequest[]>(
    INITIAL_CANCELLATION_REQUESTS
  );
  const [activities, setActivities] = useState<ActivityLog[]>(INITIAL_ACTIVITIES);

  const [currentRole, setCurrentRole] = useState<UserRole | null>(null);
  const [activeWallet, setActiveWallet] = useState<string | null>(null);
  const [activeCampusId, setActiveCampusId] = useState<string>('');
  const [activeDonorId, setActiveDonorId] = useState<string>('');
  const [activeStudentId, setActiveStudentId] = useState<string>('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSyncingPrograms, setIsSyncingPrograms] = useState(false);

  // Hydrate session (and local-only fallback collections if Supabase is not configured)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!isSupabaseConfigured()) {
          if (parsed.campuses) setCampuses(parsed.campuses);
          if (parsed.donors) setDonors(parsed.donors);
          if (parsed.students) setStudents(parsed.students);
          if (parsed.programs) setPrograms(parsed.programs);
          if (parsed.applications) setApplications(parsed.applications);
          if (parsed.transactions) setTransactions(parsed.transactions);
          if (parsed.cancellationRequests) setCancellationRequests(parsed.cancellationRequests);
          if (parsed.activities) setActivities(parsed.activities);
        }
        if (parsed.currentRole) setCurrentRole(parsed.currentRole);
        if (parsed.activeWallet) setActiveWallet(parsed.activeWallet);
        if (parsed.activeCampusId) setActiveCampusId(parsed.activeCampusId);
        if (parsed.activeDonorId) setActiveDonorId(parsed.activeDonorId);
        if (parsed.activeStudentId) setActiveStudentId(parsed.activeStudentId);
      }
    } catch {
      // fallback to initial
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // Persist session (and local-only fallback collections if Supabase is not configured)
  useEffect(() => {
    if (!isHydrated) return;
    try {
      const payload = isSupabaseConfigured()
        ? {
            currentRole,
            activeWallet,
            activeCampusId,
            activeDonorId,
            activeStudentId,
          }
        : {
            campuses,
            donors,
            students,
            programs,
            applications,
            transactions,
            cancellationRequests,
            activities,
            currentRole,
            activeWallet,
            activeCampusId,
            activeDonorId,
            activeStudentId,
          };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, [
    isHydrated,
    campuses,
    donors,
    students,
    programs,
    applications,
    transactions,
    cancellationRequests,
    activities,
    currentRole,
    activeWallet,
    activeCampusId,
    activeDonorId,
    activeStudentId,
  ]);

  const formatRupiah = (amount: number) => formatSepoliaEth(amount);

  const notify = (toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const syncOnChainPrograms = async () => {
    setIsSyncingPrograms(true);
    try {
      // 1. Sinkronkan data bersama dari Supabase (jika dikonfigurasi)
      let remoteDonorsList: Donor[] = donors;
      if (isSupabaseConfigured()) {
        const remote = await fetchAllSupabaseCollections();
        if (remote) {
          if (remote.campuses.length > 0) setCampuses(remote.campuses as Campus[]);
          if (remote.donors.length > 0) {
            remoteDonorsList = remote.donors as Donor[];
            setDonors(remoteDonorsList);
          }
          if (remote.students.length > 0) setStudents(remote.students as Student[]);
          if (remote.programs.length > 0) setPrograms(remote.programs as ScholarshipProgram[]);
          if (remote.applications.length > 0)
            setApplications(remote.applications as ScholarshipApplication[]);
          if (remote.transactions.length > 0)
            setTransactions(remote.transactions as MockTransaction[]);
          if (remote.cancellations.length > 0)
            setCancellationRequests(remote.cancellations as CancellationRequest[]);
          if (remote.activities.length > 0)
            setActivities(remote.activities as ActivityLog[]);
        }
      }

      if (!getConfiguredContractAddress()) return;
      const contract = await getScholarshipContractReadOnly();
      if (!contract) return;

      const nextId = Number(await contract.nextScholarshipId());
      if (!Number.isFinite(nextId) || nextId <= 1) return;

      const statusMap: Record<number, ProgramStatus> = {
        0: 'Menunggu Verifikasi', // On-chain Draft -> menunggu verifikasi Admin
        1: 'Dibuka', // On-chain Verified -> dibuka untuk pendaftaran
        2: 'Dibuka', // Fundraising
        3: 'Seleksi', // Selection
        4: 'Aktif', // Disbursing
        5: 'Selesai', // Completed
        6: 'Dibatalkan', // Cancelled
        7: 'Ditolak', // Rejected
      };

      const fetchedPrograms: ScholarshipProgram[] = [];
      const discoveredDonors: Donor[] = [];

      for (let i = 1; i < nextId; i++) {
        try {
          const raw = await contract.scholarships(i);
          const onChainId = Number(raw.id ?? raw[0]);
          if (!onChainId) continue;

          const donorAddr = String(raw.donor ?? raw[1]);
          const allCampusesAllowed = Boolean(raw.allCampusesAllowed ?? raw[2]);
          const metadataURI = String(raw.metadataURI ?? raw[3] ?? '');
          const targetWei = raw.targetAmount ?? raw[4] ?? BigInt(0);
          const fundedWei = raw.totalFunded ?? raw[5] ?? BigInt(0);
          const committedWei = raw.totalCommitted ?? raw[6] ?? BigInt(0);
          const disbursedWei = raw.totalDisbursed ?? raw[7] ?? BigInt(0);
          const startUnix = Number(raw.startTime ?? raw[8] ?? 0);
          const endUnix = Number(raw.endTime ?? raw[9] ?? 0);
          const maxRecipients = Number(raw.maxRecipients ?? raw[10] ?? 1);
          const statusCode = Number(raw.status ?? raw[11] ?? 0);

          let meta: {
            title?: string;
            description?: string;
            category?: string;
            targetDegree?: string;
            criteria?: string;
            amountPerRecipient?: number;
            scholarshipPeriod?: string;
            requirements?: string[];
            requiredDocuments?: string[];
            targetCampusIds?: string[];
          } = {};

          try {
            meta = JSON.parse(metadataURI);
          } catch {
            meta = { title: metadataURI || `Program Beasiswa #${onChainId}` };
          }

          const totalBudget = Number(ethers.formatEther(targetWei));
          const quota = maxRecipients > 0 ? maxRecipients : 1;
          const amountPerRecipient =
            meta.amountPerRecipient ?? Number((totalBudget / quota).toFixed(6));

          const matchedDonor = remoteDonorsList.find(
            (d) => d.walletAddress.trim().toLowerCase() === donorAddr.toLowerCase()
          );
          const donorId =
            matchedDonor?.id || `donor-${donorAddr.slice(2, 8).toLowerCase()}`;
          if (
            !matchedDonor &&
            !discoveredDonors.some(
              (d) => d.walletAddress.toLowerCase() === donorAddr.toLowerCase()
            )
          ) {
            discoveredDonors.push({
              id: donorId,
              name: `Donatur (${donorAddr.slice(0, 6)}...${donorAddr.slice(-4)})`,
              organizationType: 'Yayasan',
              walletAddress: donorAddr,
              email: '-',
              phone: '-',
              status: 'Aktif',
              registeredAt: new Date().toISOString().slice(0, 10),
            });
          }

          const startStr = startUnix
            ? new Date(startUnix * 1000).toISOString().slice(0, 10)
            : new Date().toISOString().slice(0, 10);
          const endStr = endUnix
            ? new Date(endUnix * 1000).toISOString().slice(0, 10)
            : new Date().toISOString().slice(0, 10);

          fetchedPrograms.push({
            id: `onchain-prog-${onChainId}`,
            onChainId,
            donorId,
            title: meta.title || `Program Beasiswa #${onChainId}`,
            category: meta.category || 'Beasiswa Sepolia',
            description: meta.description || 'Program beasiswa tercatat di jaringan Sepolia.',
            targetCampusIds: allCampusesAllowed
              ? ['ALL']
              : meta.targetCampusIds && meta.targetCampusIds.length > 0
              ? meta.targetCampusIds
              : ['ALL'],
            targetDegree: meta.targetDegree || 'S1 / D4',
            criteria: meta.criteria || 'Mahasiswa aktif terdaftar kampus mitra',
            quota,
            amountPerRecipient,
            totalBudget,
            escrowDeposited: Number(ethers.formatEther(fundedWei)),
            allocatedToCampus: Number(ethers.formatEther(committedWei)),
            disbursedToStudents: Number(ethers.formatEther(disbursedWei)),
            assetSymbol: 'SepoliaETH',
            openDate: startStr,
            closeDate: endStr,
            selectionDate: endStr,
            announcementDate: endStr,
            scholarshipPeriod: meta.scholarshipPeriod || '2026/2027',
            requirements: meta.requirements || ['Mahasiswa aktif terdaftar di kampus mitra'],
            requiredDocuments: meta.requiredDocuments || ['Transkrip Nilai Resmi'],
            status: statusMap[statusCode] || 'Menunggu Verifikasi',
            createdAt: startStr,
          });
        } catch {
          // skip unreadable index
        }
      }

      if (discoveredDonors.length > 0) {
        setDonors((prev) => {
          const merged = [...prev];
          for (const d of discoveredDonors) {
            if (
              !merged.some(
                (x) => x.walletAddress.toLowerCase() === d.walletAddress.toLowerCase()
              )
            ) {
              merged.push(d);
            }
          }
          return merged;
        });
      }

      if (fetchedPrograms.length > 0) {
        setPrograms((prev) => {
          const nonOnChain = prev.filter((p) => !p.onChainId);
          const mergedOnChain = fetchedPrograms.reverse().map((fp) => {
            const existing = prev.find(
              (p) => p.id === fp.id || p.onChainId === fp.onChainId
            );
            if (!existing) return fp;
            return {
              ...fp,
              donorId: existing.donorId || fp.donorId,
              escrowDeposited: Math.max(fp.escrowDeposited, existing.escrowDeposited),
              allocatedToCampus: Math.max(fp.allocatedToCampus, existing.allocatedToCampus),
              disbursedToStudents: Math.max(
                fp.disbursedToStudents,
                existing.disbursedToStudents
              ),
              status: existing.status === 'Dibatalkan' ? 'Dibatalkan' : fp.status,
            };
          });
          return [...mergedOnChain, ...nonOnChain];
        });
      }
    } catch {
      // ignore RPC errors on background sync
    } finally {
      setIsSyncingPrograms(false);
    }
  };

  useEffect(() => {
    if (!isHydrated) return;
    void syncOnChainPrograms();

    if (!isSupabaseConfigured()) return;
    const interval = setInterval(() => {
      void syncOnChainPrograms();
    }, 15000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated]);

  // Pastikan activeCampusId / activeDonorId / activeStudentId selalu cocok dengan activeWallet
  useEffect(() => {
    if (!activeWallet) return;
    const norm = activeWallet.trim().toLowerCase();
    if (currentRole === 'campus') {
      const match = campuses.find((c) => c.walletAddress.trim().toLowerCase() === norm);
      if (match && match.id !== activeCampusId) setActiveCampusId(match.id);
    } else if (currentRole === 'donor') {
      const match = donors.find((d) => d.walletAddress.trim().toLowerCase() === norm);
      if (match && match.id !== activeDonorId) setActiveDonorId(match.id);
    } else if (currentRole === 'student') {
      const match = students.find((s) => s.walletAddress.trim().toLowerCase() === norm);
      if (match && match.id !== activeStudentId) setActiveStudentId(match.id);
    }
  }, [activeWallet, currentRole, campuses, donors, students, activeCampusId, activeDonorId, activeStudentId]);

  const addActivity = (
    actorRole: UserRole,
    actorName: string,
    action: string,
    target: string,
    category: ActivityLog['category']
  ) => {
    const now = new Date();
    const timestamp = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`;
    const newAct: ActivityLog = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp,
      actorRole,
      actorName,
      action,
      target,
      category,
    };
    setActivities((prev) => [newAct, ...prev]);
    void upsertSupabaseRecord('activities', newAct);
  };

  const genSimHash = () =>
    '0x' +
    Array.from({ length: 34 }, () => Math.floor(Math.random() * 16).toString(16)).join('') +
    'sim';

  // Auth lookup by wallet (Supabase + lokal + on-chain Sepolia untuk multi-device)
  const loginByWallet = async (wallet: string) => {
    const trimmed = wallet.trim();
    const normalized = trimmed.toLowerCase();

    if (normalized === ADMIN_WALLET.toLowerCase()) {
      setCurrentRole('admin');
      setActiveWallet(ADMIN_WALLET);
      return { success: true, role: 'admin' as UserRole };
    }

    let lookupCampuses = campuses;
    let lookupDonors = donors;
    let lookupStudents = students;

    if (isSupabaseConfigured()) {
      try {
        const remote = await fetchAllSupabaseCollections();
        if (remote) {
          if (remote.campuses.length > 0) {
            lookupCampuses = remote.campuses as Campus[];
            setCampuses(lookupCampuses);
          }
          if (remote.donors.length > 0) {
            lookupDonors = remote.donors as Donor[];
            setDonors(lookupDonors);
          }
          if (remote.students.length > 0) {
            lookupStudents = remote.students as Student[];
            setStudents(lookupStudents);
          }
        }
      } catch {
        // fallback ke state lokal
      }
    }

    const foundCampus = lookupCampuses.find(
      (c) => c.walletAddress.trim().toLowerCase() === normalized
    );
    if (foundCampus) {
      if (foundCampus.status === 'Nonaktif') {
        return { success: false, reason: 'inactive' as const };
      }
      setCurrentRole('campus');
      setActiveWallet(foundCampus.walletAddress.trim());
      setActiveCampusId(foundCampus.id);
      return { success: true, role: 'campus' as UserRole };
    }

    const foundDonor = lookupDonors.find(
      (d) => d.walletAddress.trim().toLowerCase() === normalized
    );
    if (foundDonor) {
      if (foundDonor.status === 'Nonaktif') {
        return { success: false, reason: 'inactive' as const };
      }
      setCurrentRole('donor');
      setActiveWallet(foundDonor.walletAddress.trim());
      setActiveDonorId(foundDonor.id);
      return { success: true, role: 'donor' as UserRole };
    }

    const foundStudent = lookupStudents.find(
      (s) => s.walletAddress.trim().toLowerCase() === normalized
    );
    if (foundStudent) {
      if (foundStudent.status === 'Nonaktif') {
        return { success: false, reason: 'inactive' as const };
      }
      setCurrentRole('student');
      setActiveWallet(foundStudent.walletAddress.trim());
      setActiveStudentId(foundStudent.id);
      return { success: true, role: 'student' as UserRole };
    }

    // Fallback: cek langsung di Smart Contract Sepolia agar login lintas-device berfungsi
    try {
      const contract = await getScholarshipContractReadOnly();
      if (contract) {
        const userInfo = await contract.getUser(trimmed);
        const registered = Boolean(userInfo?.registered ?? userInfo?.[3]);
        const active = Boolean(userInfo?.active ?? userInfo?.[2]);
        const roleHash = String(userInfo?.role ?? userInfo?.[1] ?? '');

        if (registered) {
          if (!active) {
            return { success: false, reason: 'inactive' as const };
          }

          const ADMIN_ROLE_HASH = ethers.id('ADMIN_ROLE');
          const DONOR_ROLE_HASH = ethers.id('DONOR_ROLE');
          const CAMPUS_ROLE_HASH = ethers.id('CAMPUS_ROLE');
          const STUDENT_ROLE_HASH = ethers.id('STUDENT_ROLE');

          if (roleHash === ADMIN_ROLE_HASH) {
            setCurrentRole('admin');
            setActiveWallet(trimmed);
            return { success: true, role: 'admin' as UserRole };
          }

          if (roleHash === CAMPUS_ROLE_HASH) {
            const newId = `campus-${trimmed.slice(2, 8).toLowerCase()}`;
            const newCampus: Campus = {
              id: newId,
              name: `Kampus (${trimmed.slice(0, 6)}...${trimmed.slice(-4)})`,
              code: 'ON-CHAIN',
              walletAddress: trimmed,
              email: '-',
              phone: '-',
              city: 'Sepolia Terverifikasi',
              status: 'Aktif',
              registeredAt: new Date().toISOString().slice(0, 10),
            };
            setCampuses((prev) =>
              prev.some((c) => c.walletAddress.toLowerCase() === normalized)
                ? prev
                : [newCampus, ...prev]
            );
            void upsertSupabaseRecord('campuses', newCampus);
            setCurrentRole('campus');
            setActiveWallet(trimmed);
            setActiveCampusId(newId);
            return { success: true, role: 'campus' as UserRole };
          }

          if (roleHash === DONOR_ROLE_HASH) {
            const newId = `donor-${trimmed.slice(2, 8).toLowerCase()}`;
            const newDonor: Donor = {
              id: newId,
              name: `Donatur (${trimmed.slice(0, 6)}...${trimmed.slice(-4)})`,
              organizationType: 'Yayasan',
              walletAddress: trimmed,
              email: '-',
              phone: '-',
              status: 'Aktif',
              registeredAt: new Date().toISOString().slice(0, 10),
            };
            setDonors((prev) =>
              prev.some((d) => d.walletAddress.toLowerCase() === normalized)
                ? prev
                : [newDonor, ...prev]
            );
            void upsertSupabaseRecord('donors', newDonor);
            setCurrentRole('donor');
            setActiveWallet(trimmed);
            setActiveDonorId(newId);
            return { success: true, role: 'donor' as UserRole };
          }

          if (roleHash === STUDENT_ROLE_HASH) {
            let campusWallet = '';
            try {
              campusWallet = String(await contract.studentCampus(trimmed));
            } catch {
              // ignore
            }
            const matchedCampus = campuses.find(
              (c) => c.walletAddress.toLowerCase() === campusWallet.toLowerCase()
            );
            const campusId =
              matchedCampus?.id ||
              (campusWallet && campusWallet !== ethers.ZeroAddress
                ? `campus-${campusWallet.slice(2, 8).toLowerCase()}`
                : 'campus-onchain');

            if (
              !matchedCampus &&
              campusWallet &&
              campusWallet !== ethers.ZeroAddress
            ) {
              const newCampus: Campus = {
                id: campusId,
                name: `Kampus (${campusWallet.slice(0, 6)}...${campusWallet.slice(-4)})`,
                code: 'ON-CHAIN',
                walletAddress: campusWallet,
                email: '-',
                phone: '-',
                city: 'Sepolia Terverifikasi',
                status: 'Aktif',
                registeredAt: new Date().toISOString().slice(0, 10),
              };
              setCampuses((prev) => [newCampus, ...prev]);
              void upsertSupabaseRecord('campuses', newCampus);
            }

            const newId = `student-${trimmed.slice(2, 8).toLowerCase()}`;
            const newStudent: Student = {
              id: newId,
              name: `Mahasiswa (${trimmed.slice(0, 6)}...${trimmed.slice(-4)})`,
              nim: '-',
              campusId,
              major: '-',
              degree: 'S1',
              semester: 1,
              gpa: 0,
              email: '-',
              walletAddress: trimmed,
              status: 'Aktif',
              registeredAt: new Date().toISOString().slice(0, 10),
            };
            setStudents((prev) =>
              prev.some((s) => s.walletAddress.toLowerCase() === normalized)
                ? prev
                : [newStudent, ...prev]
            );
            void upsertSupabaseRecord('students', newStudent);
            setCurrentRole('student');
            setActiveWallet(trimmed);
            setActiveStudentId(newId);
            return { success: true, role: 'student' as UserRole };
          }
        }
      }
    } catch {
      // Abaikan jika contract belum dikonfigurasi atau RPC gagal
    }

    return { success: false, reason: 'unregistered' as const };
  };

  const logout = () => {
    setCurrentRole(null);
    setActiveWallet(null);
  };

  // ==================== ADMIN ACTIONS ====================
  const addCampus = async (campus: Omit<Campus, 'id' | 'registeredAt' | 'status'>): Promise<boolean> => {
    const trimmedWallet = campus.walletAddress.trim();
    if (getConfiguredContractAddress()) {
      try {
        const contract = await getScholarshipContractWithSigner();
        const existing = await contract.getUser(trimmedWallet);
        const alreadyReg = Boolean(existing?.registered ?? existing?.[3]);
        if (!alreadyReg) {
          const tx = await contract.addCampus(trimmedWallet);
          notify({
            type: 'info',
            title: 'Mendaftarkan Kampus di Sepolia',
            description: 'Menunggu konfirmasi transaksi MetaMask...',
          });
          await tx.wait();
        }
      } catch (err: unknown) {
        const e = err as { code?: string | number; shortMessage?: string; message?: string };
        notify({
          type: 'error',
          title: 'Registrasi On-Chain Gagal',
          description:
            e?.code === 'ACTION_REJECTED' || e?.code === 4001
              ? 'Transaksi MetaMask dibatalkan.'
              : e?.shortMessage || e?.message || 'Gagal mendaftarkan kampus di Sepolia.',
        });
        return false;
      }
    }

    const newCampus: Campus = {
      ...campus,
      walletAddress: trimmedWallet,
      id: `campus-${Date.now()}`,
      status: 'Aktif',
      registeredAt: new Date().toISOString().slice(0, 10),
    };
    setCampuses((prev) => [newCampus, ...prev]);
    void upsertSupabaseRecord('campuses', newCampus);
    addActivity('admin', 'Kementerian / Admin', 'Mendaftarkan akun kampus baru', campus.name, 'Akun');
    notify({
      type: 'success',
      title: 'Kampus Berhasil Ditambahkan',
      description: `${campus.name} kini terdaftar di Sepolia dan dapat login dari device mana pun.`,
    });
    return true;
  };

  const toggleCampusStatus = (campusId: string, reason: string) => {
    setCampuses((prev) =>
      prev.map((c) => {
        if (c.id !== campusId) return c;
        const nextStatus = c.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
        addActivity(
          'admin',
          'Kementerian / Admin',
          `${nextStatus === 'Nonaktif' ? 'Menonaktifkan' : 'Mengaktifkan'} akun kampus (${reason})`,
          c.name,
          'Akun'
        );
        notify({
          type: nextStatus === 'Nonaktif' ? 'warning' : 'success',
          title: `Status Kampus Diperbarui: ${nextStatus}`,
          description: `${c.name} — Alasan: ${reason}`,
        });
        const updated = { ...c, status: nextStatus } as Campus;
        void upsertSupabaseRecord('campuses', updated);
        return updated;
      })
    );
  };

  const addDonor = async (donor: Omit<Donor, 'id' | 'registeredAt' | 'status'>): Promise<boolean> => {
    const trimmedWallet = donor.walletAddress.trim();
    if (getConfiguredContractAddress()) {
      try {
        const contract = await getScholarshipContractWithSigner();
        const existing = await contract.getUser(trimmedWallet);
        const alreadyReg = Boolean(existing?.registered ?? existing?.[3]);
        if (!alreadyReg) {
          const tx = await contract.addDonor(trimmedWallet);
          notify({
            type: 'info',
            title: 'Mendaftarkan Donatur di Sepolia',
            description: 'Menunggu konfirmasi transaksi MetaMask...',
          });
          await tx.wait();
        }
      } catch (err: unknown) {
        const e = err as { code?: string | number; shortMessage?: string; message?: string };
        notify({
          type: 'error',
          title: 'Registrasi On-Chain Gagal',
          description:
            e?.code === 'ACTION_REJECTED' || e?.code === 4001
              ? 'Transaksi MetaMask dibatalkan.'
              : e?.shortMessage || e?.message || 'Gagal mendaftarkan donatur di Sepolia.',
        });
        return false;
      }
    }

    const newDonor: Donor = {
      ...donor,
      walletAddress: trimmedWallet,
      id: `donor-${Date.now()}`,
      status: 'Aktif',
      registeredAt: new Date().toISOString().slice(0, 10),
    };
    setDonors((prev) => [newDonor, ...prev]);
    void upsertSupabaseRecord('donors', newDonor);
    addActivity('admin', 'Kementerian / Admin', 'Mendaftarkan akun donatur baru', donor.name, 'Akun');
    notify({
      type: 'success',
      title: 'Donatur Berhasil Ditambahkan',
      description: `${donor.name} kini terdaftar di Sepolia dan dapat login dari device mana pun.`,
    });
    return true;
  };

  const toggleDonorStatus = (donorId: string, reason: string) => {
    setDonors((prev) =>
      prev.map((d) => {
        if (d.id !== donorId) return d;
        const nextStatus = d.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
        addActivity(
          'admin',
          'Kementerian / Admin',
          `${nextStatus === 'Nonaktif' ? 'Menonaktifkan' : 'Mengaktifkan'} akun donatur (${reason})`,
          d.name,
          'Akun'
        );
        notify({
          type: nextStatus === 'Nonaktif' ? 'warning' : 'success',
          title: `Status Donatur Diperbarui: ${nextStatus}`,
          description: `${d.name} — Alasan: ${reason}`,
        });
        const updated = { ...d, status: nextStatus } as Donor;
        void upsertSupabaseRecord('donors', updated);
        return updated;
      })
    );
  };

  const verifyProgram = async (
    programId: string,
    approved: boolean,
    reason?: string
  ): Promise<boolean> => {
    const targetProg = programs.find((p) => p.id === programId);
    if (!targetProg) return false;

    if (getConfiguredContractAddress() && targetProg.onChainId) {
      try {
        const contract = await getScholarshipContractWithSigner();
        const tx = approved
          ? await contract.verifyScholarship(targetProg.onChainId)
          : await contract.rejectScholarship(
              targetProg.onChainId,
              reason || 'Ditolak oleh Admin'
            );
        notify({
          type: 'info',
          title: approved
            ? 'Memverifikasi Program di Sepolia'
            : 'Menolak Program di Sepolia',
          description: 'Menunggu konfirmasi transaksi MetaMask...',
        });
        await tx.wait();
      } catch (err: unknown) {
        const e = err as { code?: string | number; shortMessage?: string; message?: string };
        notify({
          type: 'error',
          title: 'Verifikasi On-Chain Gagal',
          description:
            e?.code === 'ACTION_REJECTED' || e?.code === 4001
              ? 'Transaksi MetaMask dibatalkan.'
              : e?.shortMessage || e?.message || 'Gagal memperbarui status program di Sepolia.',
        });
        return false;
      }
    }

    setPrograms((prev) =>
      prev.map((p) => {
        if (p.id !== programId) return p;
        const nextStatus: ProgramStatus = approved ? 'Dibuka' : 'Ditolak';
        addActivity(
          'admin',
          'Kementerian / Admin',
          approved
            ? 'Menyetujui & membuka program beasiswa'
            : `Menolak program (${reason || '-'})`,
          p.title,
          'Program'
        );
        notify({
          type: approved ? 'success' : 'error',
          title: approved ? 'Program Disetujui & Dibuka' : 'Program Ditolak',
          description: `${p.title}${reason ? ` — ${reason}` : ''}`,
        });
        const updated: ScholarshipProgram = {
          ...p,
          status: nextStatus,
          rejectionReason: approved ? undefined : reason,
        };
        void upsertSupabaseRecord('programs', updated);
        return updated;
      })
    );
    return true;
  };

  const decideCancellation = (requestId: string, approved: boolean, reason: string) => {
    const req = cancellationRequests.find((r) => r.id === requestId);
    if (!req) return;

    setCancellationRequests((prev) =>
      prev.map((r) => {
        if (r.id !== requestId) return r;
        const updated: CancellationRequest = {
          ...r,
          status: approved ? 'Disetujui' : 'Ditolak',
          adminDecisionNote: reason,
          decidedAt: new Date().toISOString().slice(0, 10),
        };
        void upsertSupabaseRecord('cancellations', updated);
        return updated;
      })
    );

    if (approved) {
      setPrograms((prev) =>
        prev.map((p) => {
          if (p.id !== req.programId) return p;
          const updated: ScholarshipProgram = { ...p, status: 'Dibatalkan' };
          void upsertSupabaseRecord('programs', updated);
          return updated;
        })
      );
    }

    const prog = programs.find((p) => p.id === req.programId);
    addActivity(
      'admin',
      'Kementerian / Admin',
      approved ? 'Menyetujui pembatalan program (Simulasi)' : 'Menolak permintaan pembatalan',
      prog?.title || req.programId,
      'Pembatalan'
    );
    notify({
      type: approved ? 'warning' : 'info',
      title: approved ? 'Pembatalan Program Disetujui' : 'Permintaan Pembatalan Ditolak',
      description: `Dana yang sudah menjadi hak penerima tetap terlindungi. Catatan: ${reason}`,
    });
  };

  // ==================== DONOR ACTIONS ====================
  const createProgram = async (
    data: Omit<
      ScholarshipProgram,
      'id' | 'donorId' | 'escrowDeposited' | 'allocatedToCampus' | 'disbursedToStudents' | 'createdAt'
    >
  ): Promise<boolean> => {
    const donor = donors.find((d) => d.id === activeDonorId);
    let createdOnChainId: number | undefined;

    if (getConfiguredContractAddress() && data.status !== 'Draft') {
      try {
        const contract = await getScholarshipContractWithSigner();
        const metadataJson = JSON.stringify({
          title: data.title,
          description: data.description,
          category: data.category,
          targetDegree: data.targetDegree,
          criteria: data.criteria,
          amountPerRecipient: data.amountPerRecipient,
          scholarshipPeriod: data.scholarshipPeriod,
          requirements: data.requirements,
          requiredDocuments: data.requiredDocuments,
          targetCampusIds: data.targetCampusIds,
        });

        const startUnix = Math.floor(new Date(data.openDate).getTime() / 1000);
        const endUnix = Math.max(
          startUnix + 86400,
          Math.floor(new Date(data.closeDate).getTime() / 1000)
        );
        const allCampusesAllowed = data.targetCampusIds.includes('ALL');
        const allowedCampusWallets = allCampusesAllowed
          ? []
          : data.targetCampusIds
              .map((cid) => campuses.find((c) => c.id === cid)?.walletAddress)
              .filter((w): w is string => Boolean(w));

        const tx = await contract.createScholarship(
          metadataJson,
          ethers.parseEther(data.totalBudget.toString()),
          startUnix,
          endUnix,
          BigInt(data.quota),
          allCampusesAllowed,
          allowedCampusWallets
        );

        notify({
          type: 'info',
          title: 'Menyimpan Program ke Sepolia',
          description: 'Menunggu konfirmasi transaksi MetaMask...',
        });
        await tx.wait();
        const nextId = Number(await contract.nextScholarshipId());
        createdOnChainId = nextId - 1;
      } catch (err: unknown) {
        const e = err as { code?: string | number; shortMessage?: string; message?: string };
        notify({
          type: 'error',
          title: 'Pembuatan Program On-Chain Gagal',
          description:
            e?.code === 'ACTION_REJECTED' || e?.code === 4001
              ? 'Transaksi MetaMask dibatalkan.'
              : e?.shortMessage || e?.message || 'Gagal membuat program di Smart Contract Sepolia.',
        });
        return false;
      }
    }

    const newProg: ScholarshipProgram = {
      ...data,
      id: createdOnChainId ? `onchain-prog-${createdOnChainId}` : `prog-${Date.now()}`,
      onChainId: createdOnChainId,
      donorId: activeDonorId,
      escrowDeposited: 0,
      allocatedToCampus: 0,
      disbursedToStudents: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setPrograms((prev) => [newProg, ...prev]);
    void upsertSupabaseRecord('programs', newProg);
    addActivity(
      'donor',
      donor?.name || 'Donatur',
      data.status === 'Draft' ? 'Menyimpan draft program beasiswa' : 'Mengajukan verifikasi program baru',
      data.title,
      'Program'
    );
    notify({
      type: 'success',
      title: data.status === 'Draft' ? 'Draft Program Disimpan' : 'Program Diajukan ke Admin (Sepolia)',
      description: `${data.title} berhasil dibuat.`,
    });
    return true;
  };

  const submitProgramForVerification = (programId: string) => {
    const donor = donors.find((d) => d.id === activeDonorId);
    setPrograms((prev) =>
      prev.map((p) => {
        if (p.id !== programId) return p;
        const updated: ScholarshipProgram = { ...p, status: 'Menunggu Verifikasi' };
        void upsertSupabaseRecord('programs', updated);
        addActivity('donor', donor?.name || 'Donatur', 'Mengajukan verifikasi program', p.title, 'Program');
        notify({
          type: 'success',
          title: 'Diajukan ke Kementerian',
          description: `${p.title} kini menunggu verifikasi Admin.`,
        });
        return updated;
      })
    );
  };

  const depositToEscrow = async (programId: string, amount: number): Promise<boolean> => {
    const donor = donors.find((d) => d.id === activeDonorId);
    const prog = programs.find((p) => p.id === programId);
    if (!prog || !donor) return false;

    const contractAddr = getConfiguredContractAddress();
    if (!contractAddr) {
      notify({
        type: 'error',
        title: 'Alamat Smart Contract Sepolia Belum Diatur',
        description:
          'Deploy contracts/contract.sol ke jaringan Sepolia lalu masukkan alamat kontraknya di menu Pengaturan Admin (/admin/settings).',
      });
      return false;
    }

    try {
      const signer = await getSepoliaSigner();
      const valueWei = ethers.parseEther(amount.toString());

      let txResponse: ethers.TransactionResponse;
      if (prog.onChainId) {
        const contract = new ethers.Contract(
          contractAddr,
          SCHOLARSHIP_CONTRACT_ABI,
          signer
        );
        const rawProg = await contract.scholarships(prog.onChainId);
        const onChainStatus = Number(rawProg?.status ?? rawProg?.[11] ?? 0);

        if (onChainStatus === 0) {
          notify({
            type: 'error',
            title: 'Program Belum Diverifikasi Admin',
            description:
              'Program masih berstatus Draft di Smart Contract Sepolia. Admin harus menyetujui program terlebih dahulu di /admin/program-verification.',
          });
          return false;
        }

        if (onChainStatus === 1) {
          notify({
            type: 'info',
            title: 'Membuka Tahap Pendanaan (1/2)',
            description:
              'Program sudah diverifikasi Admin. Konfirmasi di MetaMask untuk membuka tahap pendanaan...',
          });
          const openTx = await contract.openFundraising(prog.onChainId);
          await openTx.wait();
        }

        txResponse = await contract.fundScholarship(prog.onChainId, {
          value: valueWei,
        });
      } else {
        txResponse = await signer.sendTransaction({
          to: contractAddr,
          value: valueWei,
        });
      }

      notify({
        type: 'info',
        title: 'Transaksi Sepolia Dikirim',
        description: 'Menunggu konfirmasi block di jaringan Sepolia...',
      });

      const receipt = await txResponse.wait();
      const confirmedHash = receipt?.hash || txResponse.hash;

      setPrograms((prev) =>
        prev.map((p) => {
          if (p.id !== programId) return p;
          const updated = { ...p, escrowDeposited: p.escrowDeposited + amount };
          void upsertSupabaseRecord('programs', updated);
          return updated;
        })
      );

      const newTx: MockTransaction = {
        id: `tx-${Date.now()}`,
        type: 'Deposit Escrow',
        programId,
        fromName: donor.name,
        fromWallet: await signer.getAddress(),
        toName: `Escrow ${prog.title}`,
        toWallet: contractAddr,
        amount,
        date: new Date().toISOString().slice(0, 10),
        txHash: confirmedHash,
        status: 'Terkonfirmasi (Sepolia)',
        note: `Deposit SepoliaETH ke smart contract escrow`,
      };
      setTransactions((prev) => [newTx, ...prev]);
      void upsertSupabaseRecord('transactions', newTx);
      addActivity(
        'donor',
        donor.name,
        `Deposit escrow ${formatRupiah(amount)} (Sepolia)`,
        prog.title,
        'Dana'
      );
      notify({
        type: 'success',
        title: 'Deposit Sepolia Berhasil',
        description: `${formatRupiah(amount)} telah masuk ke escrow ${prog.title}.`,
      });
      return true;
    } catch (err: unknown) {
      const e = err as { code?: string | number; shortMessage?: string; message?: string };
      notify({
        type: 'error',
        title: 'Transaksi Sepolia Gagal',
        description:
          e?.code === 'ACTION_REJECTED' || e?.code === 4001
            ? 'Anda membatalkan transaksi di MetaMask.'
            : e?.shortMessage || e?.message || 'Gagal mengirim SepoliaETH.',
      });
      return false;
    }
  };

  const decideRecipient = (applicationId: string, approved: boolean, note: string) => {
    const app = applications.find((a) => a.id === applicationId);
    if (!app) return;
    const prog = programs.find((p) => p.id === app.programId);
    const donor = donors.find((d) => d.id === (prog?.donorId || activeDonorId));
    const campus = campuses.find((c) => c.id === app.campusId);
    const student = students.find((s) => s.id === app.studentId);

    const recipientAmount = app.recommendedAmount || prog?.amountPerRecipient || 0;
    const totalAllocationWithGas = Number((recipientAmount + GAS_BUFFER_PER_TX).toFixed(6));

    if (approved && prog) {
      const availableEscrow = prog.escrowDeposited - prog.allocatedToCampus;
      if (availableEscrow + 1e-9 < totalAllocationWithGas) {
        notify({
          type: 'error',
          title: 'Saldo Escrow Program Tidak Mencukupi',
          description: `Dibutuhkan ${formatRupiah(totalAllocationWithGas)} (${formatRupiah(recipientAmount)} + cadangan gas ${formatRupiah(GAS_BUFFER_PER_TX)}), sedangkan sisa escrow: ${formatRupiah(availableEscrow)}.`,
        });
        return;
      }

      // Allocate funds (principal + gas buffer) from escrow to campus wallet
      setPrograms((prev) =>
        prev.map((p) => {
          if (p.id !== prog.id) return p;
          const updated = {
            ...p,
            allocatedToCampus: Number(
              (p.allocatedToCampus + totalAllocationWithGas).toFixed(6)
            ),
          };
          void upsertSupabaseRecord('programs', updated);
          return updated;
        })
      );

      if (campus && donor) {
        const txAlloc: MockTransaction = {
          id: `tx-${Date.now()}`,
          type: 'Alokasi ke Kampus',
          programId: prog.id,
          fromName: `Escrow ${prog.title}`,
          fromWallet:
            getConfiguredContractAddress() ||
            `0xEs${prog.id.slice(-4)}000000000000000000000000000000`,
          toName: campus.name,
          toWallet: campus.walletAddress,
          amount: totalAllocationWithGas,
          date: new Date().toISOString().slice(0, 10),
          txHash: genSimHash(),
          status: 'Terkonfirmasi (Sepolia)',
          note: `Alokasi ${formatRupiah(recipientAmount)} untuk ${student?.name} + cadangan gas ${formatRupiah(GAS_BUFFER_PER_TX)}`,
        };
        setTransactions((prev) => [txAlloc, ...prev]);
        void upsertSupabaseRecord('transactions', txAlloc);
      }
    }

    setApplications((prev) =>
      prev.map((a) => {
        if (a.id !== applicationId) return a;
        const updated: ScholarshipApplication = {
          ...a,
          status: approved ? 'Disetujui Donatur' : 'Ditolak Donatur',
          donorNote: note,
          timeline: [
            ...a.timeline,
            {
              status: approved ? 'Disetujui Donatur' : 'Ditolak Donatur',
              date: new Date().toISOString().slice(0, 10),
              actor: donor?.name || 'Donatur',
              note,
            },
          ],
        };
        void upsertSupabaseRecord('applications', updated);
        return updated;
      })
    );

    addActivity(
      'donor',
      donor?.name || 'Donatur',
      approved ? 'Menyetujui calon penerima & mengalokasikan dana (Simulasi)' : 'Menolak rekomendasi calon penerima',
      student?.name || applicationId,
      'Verifikasi'
    );
    notify({
      type: approved ? 'success' : 'warning',
      title: approved ? 'Penerima Disetujui & Dana Dialokasikan (Simulasi)' : 'Calon Penerima Ditolak',
      description: `${student?.name} — ${prog?.title}`,
    });
  };

  const requestCancellation = (programId: string, reason: string) => {
    const prog = programs.find((p) => p.id === programId);
    const donor = donors.find((d) => d.id === activeDonorId);
    if (!prog || !donor) return;

    const uncommitted = Math.max(0, prog.escrowDeposited - prog.allocatedToCampus);

    if (prog.status === 'Draft' || prog.status === 'Menunggu Verifikasi') {
      setPrograms((prev) =>
        prev.map((p) => {
          if (p.id !== programId) return p;
          const updated: ScholarshipProgram = { ...p, status: 'Dibatalkan' };
          void upsertSupabaseRecord('programs', updated);
          return updated;
        })
      );
      addActivity('donor', donor.name, 'Membatalkan program sebelum dibuka', prog.title, 'Pembatalan');
      notify({
        type: 'info',
        title: 'Program Dibatalkan',
        description: `${prog.title} dibatalkan sebelum masa pendaftaran dibuka.`,
      });
      return;
    }

    const newReq: CancellationRequest = {
      id: `cancel-${Date.now()}`,
      programId,
      donorId: donor.id,
      reason,
      programStage: prog.status,
      allocatedFunds: prog.allocatedToCampus,
      disbursedFunds: prog.disbursedToStudents,
      uncommittedFunds: uncommitted,
      impactSummary: `Dana hak penerima (${formatRupiah(prog.allocatedToCampus)}) tetap terlindungi. Sisa belum terikat kewajiban: ${formatRupiah(uncommitted)}.`,
      status: 'Menunggu Admin',
      requestedAt: new Date().toISOString().slice(0, 10),
    };
    setCancellationRequests((prev) => [newReq, ...prev]);
    void upsertSupabaseRecord('cancellations', newReq);
    addActivity('donor', donor.name, 'Mengajukan pembatalan program ke Admin', prog.title, 'Pembatalan');
    notify({
      type: 'warning',
      title: 'Permintaan Pembatalan Dikirim ke Admin',
      description: 'Karena pendaftaran sudah dibuka, pembatalan memerlukan persetujuan Kementerian/Admin.',
    });
  };

  const settleRemainingFunds = (programId: string, action: 'refund' | 'transfer', note: string) => {
    const prog = programs.find((p) => p.id === programId);
    const donor = donors.find((d) => d.id === activeDonorId);
    if (!prog || !donor) return;

    const remaining = Math.max(0, prog.escrowDeposited - prog.allocatedToCampus);
    if (remaining <= 0) {
      notify({ type: 'info', title: 'Tidak Ada Sisa Dana', description: 'Seluruh dana escrow telah dialokasikan.' });
      return;
    }

    setPrograms((prev) =>
      prev.map((p) => {
        if (p.id !== programId) return p;
        const updated = { ...p, escrowDeposited: p.escrowDeposited - remaining };
        void upsertSupabaseRecord('programs', updated);
        return updated;
      })
    );

    const tx: MockTransaction = {
      id: `tx-${Date.now()}`,
      type: 'Refund Donatur',
      programId,
      fromName: `Escrow ${prog.title}`,
      fromWallet:
        getConfiguredContractAddress() ||
        `0xEs${prog.id.slice(-4)}000000000000000000000000000000`,
      toName: action === 'refund' ? donor.name : 'Pool Program Berikutnya',
      toWallet: donor.walletAddress,
      amount: remaining,
      date: new Date().toISOString().slice(0, 10),
      txHash: genSimHash(),
      status: 'Terkonfirmasi (Sepolia)',
      note: `${action === 'refund' ? 'Refund sisa dana' : 'Pengalihan sisa dana'}: ${note}`,
    };
    setTransactions((prev) => [tx, ...prev]);
    void upsertSupabaseRecord('transactions', tx);
    notify({
      type: 'success',
      title: action === 'refund' ? 'Refund Sisa Dana Berhasil (Simulasi)' : 'Pengalihan Dana Berhasil (Simulasi)',
      description: `${formatRupiah(remaining)} telah diproses sesuai persetujuan donatur.`,
    });
  };

  // ==================== CAMPUS ACTIONS ====================
  const addStudent = async (student: Omit<Student, 'id' | 'registeredAt' | 'status'>): Promise<boolean> => {
    const trimmedWallet = student.walletAddress.trim();
    if (getConfiguredContractAddress()) {
      try {
        const contract = await getScholarshipContractWithSigner();
        const existing = await contract.getUser(trimmedWallet);
        const alreadyReg = Boolean(existing?.registered ?? existing?.[3]);
        if (!alreadyReg) {
          const tx = await contract.addStudent(trimmedWallet);
          notify({
            type: 'info',
            title: 'Mendaftarkan Mahasiswa di Sepolia',
            description: 'Menunggu konfirmasi transaksi MetaMask...',
          });
          await tx.wait();
        }
      } catch (err: unknown) {
        const e = err as { code?: string | number; shortMessage?: string; message?: string };
        notify({
          type: 'error',
          title: 'Registrasi On-Chain Gagal',
          description:
            e?.code === 'ACTION_REJECTED' || e?.code === 4001
              ? 'Transaksi MetaMask dibatalkan.'
              : e?.shortMessage || e?.message || 'Gagal mendaftarkan mahasiswa di Sepolia.',
        });
        return false;
      }
    }

    const campus = campuses.find((c) => c.id === student.campusId);
    const newStudent: Student = {
      ...student,
      walletAddress: trimmedWallet,
      id: `student-${Date.now()}`,
      status: 'Aktif',
      registeredAt: new Date().toISOString().slice(0, 10),
    };
    setStudents((prev) => [newStudent, ...prev]);
    void upsertSupabaseRecord('students', newStudent);
    addActivity('campus', campus?.name || 'Kampus', 'Mendaftarkan wallet mahasiswa baru', student.name, 'Akun');
    notify({
      type: 'success',
      title: 'Mahasiswa Berhasil Didaftarkan',
      description: `${student.name} (${student.nim}) kini terdaftar di Sepolia dan dapat login dari device mana pun.`,
    });
    return true;
  };

  const toggleStudentStatus = (studentId: string, reason: string) => {
    const campus = campuses.find((c) => c.id === activeCampusId);
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id !== studentId) return s;
        const nextStatus = s.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
        addActivity(
          'campus',
          campus?.name || 'Kampus',
          `${nextStatus === 'Nonaktif' ? 'Menonaktifkan' : 'Mengaktifkan'} akun mahasiswa (${reason})`,
          s.name,
          'Akun'
        );
        notify({
          type: nextStatus === 'Nonaktif' ? 'warning' : 'success',
          title: `Status Mahasiswa: ${nextStatus}`,
          description: `${s.name} — ${reason}`,
        });
        return { ...s, status: nextStatus };
      })
    );
  };

  const verifyApplication = (
    applicationId: string,
    decision: 'valid' | 'revision' | 'reject',
    checklist: ScholarshipApplication['checklist'],
    note: string
  ) => {
    const campus = campuses.find((c) => c.id === activeCampusId);
    const statusMap = {
      valid: 'Diverifikasi Kampus' as const,
      revision: 'Perlu Perbaikan' as const,
      reject: 'Ditolak Kampus' as const,
    };
    const nextStatus = statusMap[decision];

    setApplications((prev) =>
      prev.map((a) => {
        if (a.id !== applicationId) return a;
        const student = students.find((s) => s.id === a.studentId);
        addActivity(
          'campus',
          campus?.name || 'Kampus',
          `Memperbarui status verifikasi menjadi ${nextStatus}`,
          student?.name || applicationId,
          'Verifikasi'
        );
        const updated: ScholarshipApplication = {
          ...a,
          status: nextStatus,
          checklist,
          campusNote: note,
          documents: a.documents.map((d) => ({ ...d, verified: decision === 'valid' })),
          timeline: [
            ...a.timeline,
            {
              status: nextStatus,
              date: new Date().toISOString().slice(0, 10),
              actor: campus?.name || 'Kampus',
              note,
            },
          ],
        };
        void upsertSupabaseRecord('applications', updated);
        return updated;
      })
    );

    notify({
      type: decision === 'valid' ? 'success' : decision === 'revision' ? 'warning' : 'error',
      title: `Status Diperbarui: ${nextStatus}`,
      description: note || 'Catatan verifikasi kampus telah disimpan.',
    });
  };

  const recommendRecipient = (applicationId: string, note: string) => {
    const campus = campuses.find((c) => c.id === activeCampusId);
    const app = applications.find((a) => a.id === applicationId);
    if (!app) return;
    const prog = programs.find((p) => p.id === app.programId);
    const student = students.find((s) => s.id === app.studentId);

    setApplications((prev) =>
      prev.map((a) => {
        if (a.id !== applicationId) return a;
        const updated: ScholarshipApplication = {
          ...a,
          status: 'Menunggu Persetujuan Donatur',
          recommendedAmount: prog?.amountPerRecipient || 0,
          campusNote: note || a.campusNote,
          timeline: [
            ...a.timeline,
            {
              status: 'Direkomendasikan ke Donatur',
              date: new Date().toISOString().slice(0, 10),
              actor: campus?.name || 'Kampus',
              note,
            },
          ],
        };
        void upsertSupabaseRecord('applications', updated);
        return updated;
      })
    );

    addActivity(
      'campus',
      campus?.name || 'Kampus',
      'Mengirim rekomendasi calon penerima ke Donatur',
      student?.name || applicationId,
      'Verifikasi'
    );
    notify({
      type: 'success',
      title: 'Rekomendasi Dikirim ke Donatur',
      description: `${student?.name} kini menunggu persetujuan akhir dari penyelenggara.`,
    });
  };

  const disburseFunds = async (applicationId: string, amount: number): Promise<boolean> => {
    const app = applications.find((a) => a.id === applicationId);
    if (!app || app.status !== 'Disetujui Donatur') {
      notify({
        type: 'error',
        title: 'Tidak Dapat Menyalurkan Dana',
        description: 'Hanya penerima yang telah disetujui donatur yang dapat menerima penyaluran.',
      });
      return false;
    }

    const prog =
      programs.find((p) => p.id === app.programId) ||
      (app.programId.startsWith('onchain-prog-')
        ? programs.find(
            (p) => p.onChainId === Number(app.programId.replace('onchain-prog-', ''))
          )
        : undefined);
    const campus = campuses.find((c) => c.id === app.campusId) ||
      campuses.find((c) => c.id === activeCampusId) || {
        id: app.campusId,
        name: 'Kampus Penyalur',
        walletAddress: activeWallet || '',
      };
    const matchedStudent =
      students.find((s) => s.id === app.studentId) ||
      (app.studentWallet
        ? students.find(
            (s) => s.walletAddress.toLowerCase() === app.studentWallet!.toLowerCase()
          )
        : undefined) ||
      (app.studentId.startsWith('student-0x') ||
      (app.studentId.startsWith('student-') && app.studentId.length === 14)
        ? students.find((s) =>
            s.walletAddress
              .toLowerCase()
              .startsWith(`0x${app.studentId.slice(8).toLowerCase()}`)
          )
        : undefined);

    const student =
      matchedStudent ||
      (app.studentWallet
        ? {
            id: app.studentId,
            name: app.studentName || 'Mahasiswa Penerima',
            walletAddress: app.studentWallet,
          }
        : undefined);

    if (!prog || !student?.walletAddress) {
      notify({
        type: 'error',
        title: 'Data Program atau Wallet Mahasiswa Tidak Ditemukan',
        description: !prog
          ? `Program (${app.programId}) belum tersinkron. Klik Sync Sepolia.`
          : `Profil & wallet mahasiswa (${app.studentId}) belum ada di Supabase. Minta mahasiswa buka menu Profil lalu simpan atau daftarkan ulang.`,
      });
      return false;
    }

    const alreadyDisbursedToStudent = transactions
      .filter(
        (t) =>
          t.type === 'Penyaluran ke Mahasiswa' &&
          t.programId === prog.id &&
          t.toWallet.toLowerCase() === student.walletAddress.toLowerCase()
      )
      .reduce((acc, t) => acc + t.amount, 0);

    const maxAllocationForStudent = app.recommendedAmount || prog.amountPerRecipient;
    const remainingStudentObligation = maxAllocationForStudent - alreadyDisbursedToStudent;

    if (amount > remainingStudentObligation + 1e-9) {
      notify({
        type: 'error',
        title: 'Melebihi Alokasi Penerima',
        description: `Sisa kewajiban untuk ${student.name} adalah ${formatRupiah(remainingStudentObligation)}.`,
      });
      return false;
    }

    const remainingProgramAllocation = prog.allocatedToCampus - prog.disbursedToStudents;
    if (amount > remainingProgramAllocation + 1e-9) {
      notify({
        type: 'error',
        title: 'Saldo Alokasi Kampus Tidak Cukup',
        description: `Saldo tersedia pada program ini: ${formatRupiah(remainingProgramAllocation)}.`,
      });
      return false;
    }

    try {
      const signer = await getSepoliaSigner();
      const valueWei = ethers.parseEther(amount.toString());

      const txResponse = await signer.sendTransaction({
        to: student.walletAddress,
        value: valueWei,
      });

      notify({
        type: 'info',
        title: 'Mengirim SepoliaETH ke Mahasiswa',
        description: 'Menunggu konfirmasi transaksi di jaringan Sepolia...',
      });

      const receipt = await txResponse.wait();
      const confirmedHash = receipt?.hash || txResponse.hash;

      setPrograms((prev) =>
        prev.map((p) => {
          if (p.id !== prog.id) return p;
          const updated = { ...p, disbursedToStudents: p.disbursedToStudents + amount };
          void upsertSupabaseRecord('programs', updated);
          return updated;
        })
      );

      const tx: MockTransaction = {
        id: `tx-${Date.now()}`,
        type: 'Penyaluran ke Mahasiswa',
        programId: prog.id,
        fromName: campus.name,
        fromWallet: await signer.getAddress(),
        toName: student.name,
        toWallet: student.walletAddress,
        amount,
        date: new Date().toISOString().slice(0, 10),
        txHash: confirmedHash,
        status: 'Terkonfirmasi (Sepolia)',
        note: `Penyaluran SepoliaETH beasiswa ${prog.title}`,
      };
      setTransactions((prev) => [tx, ...prev]);
      void upsertSupabaseRecord('transactions', tx);

      addActivity(
        'campus',
        campus.name,
        `Menyalurkan ${formatRupiah(amount)} (Sepolia)`,
        student.name,
        'Dana'
      );
      notify({
        type: 'success',
        title: 'Penyaluran SepoliaETH Berhasil',
        description: `${formatRupiah(amount)} telah dikirim ke wallet ${student.name}.`,
      });
      return true;
    } catch (err: unknown) {
      const e = err as { code?: string | number; shortMessage?: string; message?: string };
      notify({
        type: 'error',
        title: 'Penyaluran SepoliaETH Gagal',
        description:
          e?.code === 'ACTION_REJECTED' || e?.code === 4001
            ? 'Anda membatalkan transaksi di MetaMask.'
            : e?.shortMessage || e?.message || 'Gagal mengirim SepoliaETH ke wallet mahasiswa.',
      });
      return false;
    }
  };

  // ==================== PROFILE UPDATES ====================
  const updateCampusProfile = (campusId: string, updates: Partial<Campus>) => {
    setCampuses((prev) =>
      prev.map((c) => {
        if (c.id !== campusId) return c;
        const updated = { ...c, ...updates };
        void upsertSupabaseRecord('campuses', updated);
        return updated;
      })
    );
    notify({
      type: 'success',
      title: 'Profil Kampus Diperbarui',
      description: 'Perubahan nama dan informasi kampus telah disimpan ke Supabase.',
    });
  };

  const updateDonorProfile = (donorId: string, updates: Partial<Donor>) => {
    setDonors((prev) =>
      prev.map((d) => {
        if (d.id !== donorId) return d;
        const updated = { ...d, ...updates };
        void upsertSupabaseRecord('donors', updated);
        return updated;
      })
    );
    notify({
      type: 'success',
      title: 'Profil Yayasan / Donatur Diperbarui',
      description: 'Perubahan nama dan informasi donatur telah disimpan ke Supabase.',
    });
  };

  const updateStudentProfile = (studentId: string, updates: Partial<Student>) => {
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id !== studentId) return s;
        const updated = { ...s, ...updates };
        void upsertSupabaseRecord('students', updated);
        return updated;
      })
    );
    notify({
      type: 'success',
      title: 'Profil Mahasiswa Diperbarui',
      description: 'Perubahan nama dan data mahasiswa telah disimpan ke Supabase.',
    });
  };

  // ==================== STUDENT ACTIONS ====================
  const submitApplication = (
    programId: string,
    essay: string,
    docs: Omit<StudentDocument, 'id' | 'uploadedAt' | 'verified'>[]
  ) => {
    const student = students.find((s) => s.id === activeStudentId);
    const prog = programs.find((p) => p.id === programId);
    if (!student || !prog) return false;

    if (student.status !== 'Aktif') {
      notify({ type: 'error', title: 'Akun Nonaktif', description: 'Akun Anda tidak dapat mengajukan beasiswa.' });
      return false;
    }

    const isEligibleCampus =
      prog.targetCampusIds.includes('ALL') || prog.targetCampusIds.includes(student.campusId);
    if (!isEligibleCampus) {
      notify({
        type: 'error',
        title: 'Kampus Tidak Memenuhi Syarat',
        description: 'Program ini tidak mencakup perguruan tinggi Anda.',
      });
      return false;
    }

    const existing = applications.find(
      (a) => a.programId === programId && a.studentId === student.id
    );
    if (existing) {
      notify({ type: 'warning', title: 'Sudah Mendaftar', description: 'Anda sudah mengajukan pada program ini.' });
      return false;
    }

    const nowDate = new Date().toISOString().slice(0, 10);
    const newApp: ScholarshipApplication = {
      id: `app-${Date.now()}`,
      programId,
      studentId: student.id,
      studentWallet: student.walletAddress,
      studentName: student.name,
      campusId: student.campusId,
      submittedAt: nowDate,
      motivationEssay: essay,
      documents: docs.map((d, idx) => ({
        ...d,
        id: `doc-${Date.now()}-${idx}`,
        uploadedAt: nowDate,
        verified: false,
      })),
      status: 'Diajukan',
      checklist: {
        activeStatus: false,
        gpaVerified: false,
        documentsComplete: false,
      },
      timeline: [
        {
          status: 'Diajukan',
          date: nowDate,
          actor: student.name,
          note: 'Pengajuan dikirim untuk verifikasi kampus',
        },
      ],
    };

    setApplications((prev) => [newApp, ...prev]);
    void upsertSupabaseRecord('applications', newApp);
    addActivity('student', student.name, 'Mengajukan pendaftaran beasiswa', prog.title, 'Program');
    notify({
      type: 'success',
      title: 'Pengajuan Beasiswa Terkirim',
      description: 'Berkas Anda kini menunggu proses verifikasi akademik oleh pihak kampus.',
    });
    return true;
  };

  const reviseApplication = (
    applicationId: string,
    essay: string,
    docs: Omit<StudentDocument, 'id' | 'uploadedAt' | 'verified'>[]
  ) => {
    const app = applications.find((a) => a.id === applicationId);
    const student = students.find((s) => s.id === activeStudentId);
    if (!app || app.status !== 'Perlu Perbaikan') {
      notify({
        type: 'error',
        title: 'Dokumen Terkunci',
        description: 'Perbaikan dokumen hanya diizinkan saat status pengajuan "Perlu Perbaikan".',
      });
      return false;
    }

    const nowDate = new Date().toISOString().slice(0, 10);
    setApplications((prev) =>
      prev.map((a) => {
        if (a.id !== applicationId) return a;
        const updated: ScholarshipApplication = {
          ...a,
          motivationEssay: essay,
          documents: docs.map((d, idx) => ({
            ...d,
            id: `doc-${Date.now()}-${idx}`,
            uploadedAt: nowDate,
            verified: false,
          })),
          status: 'Diajukan',
          timeline: [
            ...a.timeline,
            {
              status: 'Diajukan (Perbaikan)',
              date: nowDate,
              actor: student?.name || 'Mahasiswa',
              note: 'Dokumen perbaikan telah diunggah ulang',
            },
          ],
        };
        void upsertSupabaseRecord('applications', updated);
        return updated;
      })
    );

    notify({
      type: 'success',
      title: 'Perbaikan Dokumen Terkirim',
      description: 'Berkas diperbarui dan dikirim ulang ke validator kampus.',
    });
    return true;
  };

  return (
    <MockAppContext.Provider
      value={{
        campuses,
        donors,
        students,
        programs,
        applications,
        transactions,
        cancellationRequests,
        activities,
        toasts,
        currentRole,
        activeWallet,
        activeCampusId,
        activeDonorId,
        activeStudentId,
        formatRupiah,
        notify,
        dismissToast,
        isSyncingPrograms,
        syncOnChainPrograms,
        loginByWallet,
        logout,
        addCampus,
        toggleCampusStatus,
        addDonor,
        toggleDonorStatus,
        verifyProgram,
        decideCancellation,
        createProgram,
        submitProgramForVerification,
        depositToEscrow,
        decideRecipient,
        requestCancellation,
        settleRemainingFunds,
        addStudent,
        toggleStudentStatus,
        verifyApplication,
        recommendRecipient,
        disburseFunds,
        updateCampusProfile,
        updateDonorProfile,
        updateStudentProfile,
        submitApplication,
        reviseApplication,
      }}
    >
      {children}
    </MockAppContext.Provider>
  );
}

export function useMockApp() {
  const ctx = useContext(MockAppContext);
  if (!ctx) {
    throw new Error('useMockApp must be used inside MockAppProvider');
  }
  return ctx;
}
