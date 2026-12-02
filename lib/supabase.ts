const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY?.trim() ||
  '';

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
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

function getHeaders(prefer?: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: SUPABASE_KEY,
    'Content-Type': 'application/json',
  };
  if (SUPABASE_KEY.startsWith('eyJ')) {
    headers['Authorization'] = `Bearer ${SUPABASE_KEY}`;
  }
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
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  try {
    const res = await fetch(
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

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error(`Supabase upsert error (${collection}/${record.id}):`, res.status, errText);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`Supabase network error (${collection}/${record.id}):`, err);
    return false;
  }
}
