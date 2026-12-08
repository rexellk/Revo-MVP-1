import type { JobRequest, MakeId, Preexisting, ServiceId, TimeWindow } from '../data/types';
import { supabase } from './supabase';

// MVP3 job requests (table public.job_requests, see supabase/migrations/20261118000000_job_requests.sql).
// Drivers post; verified Revivors accept through the accept_job_request() function, which only
// succeeds for the first Revivor. The trust layer (photos, reports, track record) is in ./trust.ts. RLS decides who sees what, so the queries below don't filter by role.

export interface NewJobRequest {
  driverName: string;
  carMake: MakeId;
  carModel: string;
  carYear: number;
  carPlate: string | null;
  service: ServiceId;
  location: string;
  locationNote: string | null;
  address: string;
  lat: number;
  lng: number;
  distanceMiles: number;
  windows: TimeWindow[];
}

/** Error code the database raises when someone else accepted the job first. */
export const ALREADY_TAKEN = 'job_already_taken';

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Your session ended. Sign in again with your phone number.');
  return data.session.user.id;
}

export async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

type Row = {
  id: string;
  driver_id: string | null;
  driver_name: string;
  car_make: MakeId;
  car_model: string;
  car_year: number;
  car_plate: string | null;
  service: ServiceId;
  location: string;
  location_note: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  distance_miles: number | string | null;
  windows: TimeWindow[];
  status: JobRequest['status'];
  accepted_by: string | null;
  accepted_name: string | null;
  accepted_photo_path: string | null;
  accepted_window: TimeWindow | null;
  accepted_at: string | null;
  created_at: string;
  preexisting: { check_engine: boolean; warning_lights: boolean; leak: boolean; recent_work: boolean; note: string | null } | null;
  started_at: string | null;
  completed_at: string | null;
  rating: number | null;
  price_cents: number | null;
};

const toPreexisting = (p: Row['preexisting']): Preexisting | null =>
  p ? { checkEngine: p.check_engine, warningLights: p.warning_lights, leak: p.leak, recentWork: p.recent_work, note: p.note } : null;

async function toRequests(rows: Row[]): Promise<JobRequest[]> {
  // One batch call for every accepted mechanic's photo.
  const paths = [...new Set(rows.map((r) => r.accepted_photo_path).filter((p): p is string => !!p))];
  const urls: Record<string, string> = {};
  if (paths.length) {
    const { data } = await supabase.storage.from('profile-photos').createSignedUrls(paths, 60 * 60 * 24);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
  }
  return rows.map((r) => ({
    id: r.id,
    driverId: r.driver_id,
    driverName: r.driver_name,
    carMake: r.car_make,
    carModel: r.car_model,
    carYear: r.car_year,
    carPlate: r.car_plate,
    service: r.service,
    location: r.location,
    locationNote: r.location_note,
    address: r.address,
    lat: r.lat,
    lng: r.lng,
    distanceMiles: r.distance_miles == null ? null : Number(r.distance_miles),
    windows: r.windows,
    status: r.status,
    acceptedBy: r.accepted_by,
    acceptedName: r.accepted_name,
    acceptedPhotoUrl: r.accepted_photo_path ? (urls[r.accepted_photo_path] ?? null) : null,
    acceptedWindow: r.accepted_window,
    acceptedAt: r.accepted_at,
    createdAt: r.created_at,
    preexisting: toPreexisting(r.preexisting),
    startedAt: r.started_at,
    completedAt: r.completed_at,
    rating: r.rating,
    priceCents: r.price_cents,
  }));
}

/** Driver: requests I posted, newest first. Cancelled ones are hidden unless a mechanic had accepted (payment released). */
export async function fetchMyRequests(): Promise<JobRequest[]> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('job_requests')
    .select('*')
    .eq('driver_id', userId)
    .or('status.neq.cancelled,accepted_by.not.is.null')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return toRequests((data ?? []) as Row[]);
}

/** Revivor: open requests (newest first), my active jobs (by window), and my completed jobs (newest first). */
export async function fetchBoard(): Promise<{ open: JobRequest[]; mine: JobRequest[]; done: JobRequest[] }> {
  const userId = await requireUserId();
  const { data, error } = await supabase.from('job_requests').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  const all = await toRequests((data ?? []) as Row[]);
  const byMe = all.filter((r) => r.acceptedBy === userId);
  return {
    open: all.filter((r) => r.status === 'open' && r.driverId !== userId),
    mine: byMe
      .filter((r) => r.status === 'accepted' || r.status === 'in_progress')
      .sort((a, b) => (a.acceptedWindow?.start ?? '').localeCompare(b.acceptedWindow?.start ?? '')),
    // Finished jobs, plus jobs the driver cancelled after I accepted (their payment shows "Released").
    done: byMe
      .filter((r) => r.status === 'completed' || r.status === 'cancelled')
      .sort((a, b) => (b.completedAt ?? b.acceptedAt ?? '').localeCompare(a.completedAt ?? a.acceptedAt ?? '')),
  };
}

/** Driver: one request I posted (or null if it isn't mine / doesn't exist). */
export async function fetchRequest(id: string): Promise<JobRequest | null> {
  const { data, error } = await supabase.from('job_requests').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? (await toRequests([data as Row]))[0] : null;
}

/** Returns the new request's id. */
export async function postRequest(input: NewJobRequest): Promise<string> {
  const userId = await requireUserId();
  const { data, error } = await supabase.from('job_requests').insert({
    driver_id: userId,
    driver_name: input.driverName,
    car_make: input.carMake,
    car_model: input.carModel,
    car_year: input.carYear,
    car_plate: input.carPlate,
    service: input.service,
    location: input.location,
    location_note: input.locationNote,
    address: input.address,
    lat: input.lat,
    lng: input.lng,
    distance_miles: input.distanceMiles,
    windows: input.windows,
  }).select('id').single();
  if (error) throw new Error(`Could not post your job: ${error.message}`);
  return data.id as string;
}

/**
 * DEMO ONLY: a seeded mechanic accepts my own open request (database function demo_accept_job_request),
 * so one person can demo the whole driver side. Real accepts still win if they come first.
 */
export async function demoAccept(id: string): Promise<void> {
  const { error } = await supabase.rpc('demo_accept_job_request', { request_id: id });
  if (error && error.message !== ALREADY_TAKEN) throw new Error(error.hint ?? error.message);
}

/** "$65–$90". */
export const priceRange = (p: { min: number; max: number }) => (p.min === p.max ? `$${p.min}` : `$${p.min}–$${p.max}`);

/** Throws an Error whose message is ALREADY_TAKEN when another Revivor got there first. */
export async function acceptRequest(id: string, windowIndex: number): Promise<void> {
  const { error } = await supabase.rpc('accept_job_request', { request_id: id, window_index: windowIndex });
  if (error) throw new Error(error.message === ALREADY_TAKEN ? ALREADY_TAKEN : (error.hint ?? error.message));
}

export async function cancelRequest(id: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_job_request', { request_id: id });
  if (error) throw new Error(error.hint ?? error.message);
}

// ---------- windows ----------

export const overlaps = (a: TimeWindow, b: TimeWindow) => a.start < b.end && b.start < a.end;

function dayLabel(d: Date) {
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === tomorrow.toDateString()) return 'Tomorrow';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function hourLabel(d: Date, withMeridiem: boolean) {
  const h = d.getHours() % 12 || 12;
  const m = d.getMinutes();
  const time = m ? `${h}:${String(m).padStart(2, '0')}` : `${h}`;
  return withMeridiem ? `${time} ${d.getHours() < 12 ? 'AM' : 'PM'}` : time;
}

/** "Today 2 to 6 PM", "Tomorrow 9 AM to 12 PM". */
export function fmtWindow(w: TimeWindow) {
  const s = new Date(w.start);
  const e = new Date(w.end);
  const sameHalf = s.getHours() < 12 === e.getHours() < 12;
  return `${dayLabel(s)} ${hourLabel(s, !sameHalf)} to ${hourLabel(e, true)}`;
}

/** "8 min ago", "2 hr ago". */
export function fmtAgo(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  return hrs < 24 ? `${hrs} hr ago` : `${Math.round(hrs / 24)} d ago`;
}
