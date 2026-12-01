const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';

export type SupabaseCollection =
  | 'campuses'
  | 'donors'
  | 'students'
  | 'programs'
  | 'applications'
  | 'transactions'
  | 'cancellations'
  | 'activities';

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function getHeaders(prefer?: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
  };
  if (prefer) {
    headers['Prefer'] = prefer;
  }
  return headers;
}

export async function fetchAllSupabaseCollections(): Promise<
  Record<SupabaseCollection, unknown[]> | null
> {
  if (!isSupabaseConfigured()) return null;

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/educhain_records?select=collection,id,data&order=updated_at.desc`,
    {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    throw new Error(`Supabase fetch failed: ${res.status}`);
  }

  const rows = (await res.json()) as Array<{
    collection: SupabaseCollection;
    id: string;
    data: unknown;
  }>;

  const grouped: Record<SupabaseCollection, unknown[]> = {
    campuses: [],
    donors: [],
    students: [],
    programs: [],
    applications: [],
    transactions: [],
    cancellations: [],
    activities: [],
  };

  for (const row of rows) {
    if (grouped[row.collection]) {
      grouped[row.collection].push(row.data);
    }
  }

  return grouped;
}

export async function upsertSupabaseRecord<T extends { id: string }>(
  collection: SupabaseCollection,
  record: T
): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    await fetch(
      `${SUPABASE_URL}/rest/v1/educhain_records?on_conflict=collection,id`,
      {
        method: 'POST',
        headers: getHeaders('resolution=merge-duplicates,return=minimal'),
        body: JSON.stringify({
          collection,
          id: record.id,
          data: record,
          updated_at: new Date().toISOString(),
        }),
      }
    );
  } catch {
    // Abaikan error jaringan sementara agar UI tidak crash
  }
}
