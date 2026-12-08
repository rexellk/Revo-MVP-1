export type Role = 'driver' | 'revivor';

export type ServiceId = 'oil' | 'brakes' | 'battery' | 'bulbs' | 'tires' | 'fluids';

/** id = identity (selfie match), ase = ASE certification, state = Michigan mechanic certification. */
export type CheckType = 'id' | 'ase' | 'state' | 'phone';

/** Car makes a Revivor specializes in. */
export type MakeId = 'honda' | 'toyota' | 'ford' | 'gm' | 'nissan' | 'korean' | 'subaru' | 'german';
export type CheckStatus = 'verified' | 'in_review' | 'not_started';

/** A single verification record. Only the REVO team can create or change these. */
export interface Verification {
  type: CheckType;
  status: CheckStatus;
  label: string; // e.g. "ASE Certified: Brakes (A5)"
  verifiedAt?: string; // ISO date
  verifiedBy?: string; // REVO team member
  documentName?: string;
}

export interface Listing {
  id: string;
  service: ServiceId;
  priceMin: number;
  priceMax: number;
  note?: string;
}

export interface Review {
  id: string;
  jobId: string;
  revivorId: string;
  authorName: string;
  rating: number;
  tags: string[];
  text: string;
  service: ServiceId;
  vehicle: string;
  date: string;
}

export interface WorkPhoto {
  id: string;
  caption: string;
  service: ServiceId;
  uri?: string;
}

export interface Revivor {
  id: string;
  name: string;
  initials: string;
  avatarTone: string;
  photoUri?: string;
  bio: string;
  yearsExperience: number;
  area: string;
  radiusMiles: number;
  distanceMiles: number;
  memberSince: string;
  verifications: Verification[];
  /** Car-make specialties. Empty = works on all makes. */
  specialties: MakeId[];
  listings: Listing[];
  workPhotos: WorkPhoto[];
  hasIntroVideo: boolean;
  confirmedJobs: number;
  avgReplyMins: number;
  availability: 'this_week' | 'flexible';
}

export type Message =
  | { id: string; kind: 'text'; from: Role; text: string; at: string }
  | { id: string; kind: 'system'; text: string; at: string };

export interface Conversation {
  id: string;
  revivorId: string;
  driverName: string;
  driverVehicle: string;
  messages: Message[];
  unread: number;
  blocked: boolean;
}

/** MVP3: when the driver's car is available. ISO timestamps. */
export interface TimeWindow {
  start: string;
  end: string;
}

export type JobRequestStatus = 'open' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';

/** Driver's "Anything already wrong?" sign-off, given before the mechanic starts. */
export interface Preexisting {
  checkEngine: boolean;
  warningLights: boolean;
  leak: boolean;
  recentWork: boolean;
  note: string | null;
}

/** A routine job a driver posts once; the first verified Revivor to accept it gets it. Lives in Supabase. */
export interface JobRequest {
  id: string;
  driverId: string | null;
  driverName: string;
  carMake: MakeId;
  carModel: string;
  carYear: number;
  /** License plate, e.g. "EVZ 4821". Optional. */
  carPlate: string | null;
  service: ServiceId;
  location: string;
  locationNote: string | null;
  /** Exact spot from the map pin. Null on sample jobs. */
  address: string | null;
  lat: number | null;
  lng: number | null;
  distanceMiles: number | null;
  windows: TimeWindow[];
  status: JobRequestStatus;
  acceptedBy: string | null;
  acceptedName: string | null;
  acceptedPhotoUrl: string | null;
  /** The driver window the Revivor committed to arriving in. */
  acceptedWindow: TimeWindow | null;
  acceptedAt: string | null;
  createdAt: string;
  preexisting: Preexisting | null;
  startedAt: string | null;
  completedAt: string | null;
  rating: number | null;
  /** Fixed when a mechanic accepts: what the driver's card is held for. */
  priceCents: number | null;
}

/** Payment hold (Stripe test mode). held = authorized, not charged. paid = captured. released = cancelled. */
export interface JobPayment {
  jobId: string;
  amountCents: number;
  status: 'pending' | 'held' | 'paid' | 'released';
  cardBrand: string | null;
  cardLast4: string | null;
  heldAt: string | null;
  paidAt: string | null;
  releasedAt: string | null;
}

// ---------- MVP3 trust layer ----------

export type PhotoKind = 'before' | 'after' | 'report' | 'response';

/** A timestamped photo in the private job-photos bucket. Only the job's driver and mechanic can see it. */
export interface JobPhoto {
  id: string;
  kind: PhotoKind;
  slot: string;
  url: string | null;
  takenAt: string;
}

export type ReportReason = 'came_back' | 'leak' | 'warning_light' | 'damage' | 'not_done' | 'other';
export type ReportStatus = 'reported' | 'responded' | 'fixed' | 'unresolved';
export type ReportOutcome = 'declined' | 'no_response' | 'not_fixed';

export interface JobReport {
  id: string;
  jobId: string;
  reason: ReportReason;
  note: string;
  /** Effective status: a report still waiting after its 48h deadline reads as unresolved / no_response. */
  status: ReportStatus;
  outcome: ReportOutcome | null;
  respondBy: string;
  response: string | null;
  respondedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

/** Public numbers, computed in the database. Fixed reports never count against a mechanic. */
export interface TrackRecord {
  userId: string;
  name: string;
  jobsCompleted: number;
  avgRating: number | null;
  ratingCount: number;
  unresolvedReports: number;
  fixedReports: number;
  suspended: boolean;
  stateCertified: boolean;
}
