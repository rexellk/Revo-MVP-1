import type { JobPhoto, JobReport, PhotoKind, Preexisting, ReportReason, ServiceId, TrackRecord } from '../data/types';
import { supabase } from './supabase';
import { stamp, upload } from './verification';

// MVP3 trust layer (see supabase/migrations/20261118010000_trust_layer.sql). REVO takes no liability;
// trust comes from proof (sign-off, before/after photos) and a public track record. Payment is held
// separately (src/lib/payments.ts).
// Every state change is a database function. RLS limits photos and reports to the job's driver and mechanic.

const BUCKET = 'job-photos';
export const REPORT_WINDOW_DAYS = 30;
export const SUSPEND_AT = 3;

// ---------- required photos (mirrors private.required_slots) ----------

export const SLOT_META: Record<string, { label: string; hint: string; icon: string }> = {
  odometer: { label: 'Odometer', hint: 'Mileage before you start', icon: 'counter' },
  dashboard: { label: 'Dashboard', hint: 'Ignition on, so any warning lights show', icon: 'car-speed-limiter' },
  dipstick: { label: 'Dipstick', hint: 'New oil at the right level', icon: 'oil-level' },
  drain_plug: { label: 'Drain plug', hint: 'Back in and tightened', icon: 'screw-machine-flat-top' },
  oil_filter: { label: 'Oil filter', hint: 'New filter installed', icon: 'filter-outline' },
  main_part: { label: 'Main part', hint: 'The new part, installed', icon: 'cog-outline' },
  receipt: { label: 'Parts receipt', hint: 'Receipt for the parts you bought', icon: 'receipt' },
};

const MAIN_PART: Partial<Record<ServiceId, string>> = {
  brakes: 'New brake pads installed',
  battery: 'New battery installed',
  bulbs: 'New bulb, lit',
  tires: 'Tires mounted and torqued',
  fluids: 'Fluid levels after the service',
};

export function requiredSlots(service: ServiceId, kind: 'before' | 'after'): string[] {
  if (kind === 'before') return ['odometer', 'dashboard'];
  return service === 'oil' ? ['dipstick', 'drain_plug', 'oil_filter', 'receipt'] : ['main_part', 'receipt'];
}

export const slotHint = (service: ServiceId, slot: string) => (slot === 'main_part' ? (MAIN_PART[service] ?? SLOT_META.main_part.hint) : SLOT_META[slot]?.hint ?? '');

// ---------- reports ----------

export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: 'came_back', label: 'The problem came back' },
  { id: 'leak', label: 'Leak after the job' },
  { id: 'warning_light', label: 'New warning light' },
  { id: 'damage', label: 'Damage to my car' },
  { id: 'not_done', label: 'Work wasn’t done' },
  { id: 'other', label: 'Something else' },
];
export const reasonLabel = (r: ReportReason) => REPORT_REASONS.find((x) => x.id === r)?.label ?? r;

type ReportRow = {
  id: string;
  job_id: string;
  reason: ReportReason;
  note: string;
  status: JobReport['status'];
  outcome: JobReport['outcome'];
  respond_by: string;
  response: string | null;
  responded_at: string | null;
  resolved_at: string | null;
  created_at: string;
};

/** A report still waiting after its 48 hours counts as unresolved (the database counts it the same way). */
function toReport(r: ReportRow): JobReport {
  const expired = r.status === 'reported' && new Date(r.respond_by).getTime() <= Date.now();
  return {
    id: r.id,
    jobId: r.job_id,
    reason: r.reason,
    note: r.note,
    status: expired ? 'unresolved' : r.status,
    outcome: expired ? 'no_response' : r.outcome,
    respondBy: r.respond_by,
    response: r.response,
    respondedAt: r.responded_at,
    resolvedAt: r.resolved_at,
    createdAt: r.created_at,
  };
}

/** Every report I can see (as driver or mechanic), keyed by job id. */
export async function fetchReportsByJob(): Promise<Record<string, JobReport>> {
  const { data, error } = await supabase.from('job_reports').select('*');
  if (error) throw new Error(error.message);
  return Object.fromEntries((data as ReportRow[]).map((r) => [r.job_id, toReport(r)]));
}

// ---------- one job: photos + report ----------

export interface JobProof {
  photos: JobPhoto[];
  report: JobReport | null;
}

export async function fetchJobProof(jobId: string): Promise<JobProof> {
  const [{ data: ps, error: pe }, { data: rep, error: re }] = await Promise.all([
    supabase.from('job_photos').select('id, kind, slot, path, taken_at').eq('job_id', jobId).order('taken_at'),
    supabase.from('job_reports').select('*').eq('job_id', jobId).maybeSingle(),
  ]);
  if (pe) throw new Error(pe.message);
  if (re) throw new Error(re.message);
  const rows = (ps ?? []) as { id: string; kind: PhotoKind; slot: string; path: string; taken_at: string }[];
  const urls: Record<string, string> = {};
  if (rows.length) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls([...new Set(rows.map((r) => r.path))], 60 * 60);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
  }
  return {
    photos: rows.map((r) => ({ id: r.id, kind: r.kind, slot: r.slot, url: urls[r.path] ?? null, takenAt: r.taken_at })),
    report: rep ? toReport(rep as ReportRow) : null,
  };
}

/** Latest photo per slot for a kind (a retake replaces the earlier one). */
export function latestBySlot(photos: JobPhoto[], kind: PhotoKind): Record<string, JobPhoto> {
  const out: Record<string, JobPhoto> = {};
  for (const p of photos) if (p.kind === kind) out[p.slot] = p;
  return out;
}

// ---------- actions (all database functions) ----------

async function call(fn: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.hint ?? error.message);
  return data;
}

export const signOff = (jobId: string, p: Preexisting) =>
  call('sign_off_preexisting', {
    request_id: jobId,
    check_engine: p.checkEngine,
    warning_lights: p.warningLights,
    leak: p.leak,
    recent_work: p.recentWork,
    note: p.note,
  });

/** Uploads into job-photos/<job id>/ and records it with a timestamp. */
export async function addJobPhoto(jobId: string, kind: 'before' | 'after', slot: string, uri: string): Promise<void> {
  const path = await upload(BUCKET, jobId, `${kind}-${slot}-${stamp()}`, uri);
  await call('add_job_photo', { request_id: jobId, kind, slot, path });
}

export const startJob = (jobId: string) => call('start_job', { request_id: jobId });
export const finishJob = (jobId: string) => call('finish_job', { request_id: jobId });
export const rateJob = (jobId: string, stars: number) => call('rate_job', { request_id: jobId, stars });

const uploadAll = (jobId: string, prefix: string, uris: string[]) =>
  Promise.all(uris.map((uri, i) => upload(BUCKET, jobId, `${prefix}-${stamp()}-${i + 1}`, uri)));

export async function reportProblem(jobId: string, reason: ReportReason, note: string, uris: string[]): Promise<void> {
  const paths = await uploadAll(jobId, 'report', uris);
  await call('report_problem', { request_id: jobId, reason, note, photo_paths: paths });
}

export async function respondToReport(jobId: string, reportId: string, message: string, uris: string[], decline: boolean): Promise<void> {
  const paths = await uploadAll(jobId, 'response', uris);
  await call('respond_to_report', { report_id: reportId, message, photo_paths: paths, decline });
}

export const confirmFix = (reportId: string, fixed: boolean) => call('confirm_report_fix', { report_id: reportId, fixed });

/** DEMO ONLY: skip past the mechanic's 48 hours. */
export const fastForwardReport = (reportId: string) => call('demo_fast_forward_report', { report_id: reportId });

// ---------- track record ----------

type TrackRow = {
  user_id: string;
  display_name: string;
  jobs_completed: number;
  avg_rating: number | string | null;
  rating_count: number;
  unresolved_reports: number;
  fixed_reports: number;
  suspended: boolean;
  state_certified: boolean;
};

/** Track records for every verified Revivor (and me), computed in the database. */
export async function fetchTrackRecords(): Promise<TrackRecord[]> {
  const { data, error } = await supabase.rpc('revivor_track_records');
  if (error) throw new Error(error.message);
  return ((data ?? []) as TrackRow[]).map((r) => ({
    userId: r.user_id,
    name: r.display_name,
    jobsCompleted: r.jobs_completed,
    avgRating: r.avg_rating == null ? null : Number(r.avg_rating),
    ratingCount: r.rating_count,
    unresolvedReports: r.unresolved_reports,
    fixedReports: r.fixed_reports,
    suspended: r.suspended,
    stateCertified: r.state_certified,
  }));
}

/** "Nov 18, 2:14 PM". */
export const fmtStamp = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** "41 hr left", "35 min left". */
export function timeLeft(iso: string) {
  const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (mins <= 0) return 'time is up';
  return mins < 60 ? `${mins} min left` : `${Math.round(mins / 60)} hr left`;
}

export const daysLeftToReport = (completedAt: string) =>
  Math.ceil(REPORT_WINDOW_DAYS - (Date.now() - new Date(completedAt).getTime()) / 86400000);
