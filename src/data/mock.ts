import type { Conversation, InspectionItem, Job, MakeId, RepairOrder, Review, Revivor, ServiceId } from './types';

// Light jobs only: REVO starts with basic maintenance, not big repairs.
export const SERVICES: Record<ServiceId, { name: string; short: string; icon: string }> = {
  oil: { name: 'Oil Change & Filter', short: 'Oil change', icon: 'oil' },
  brakes: { name: 'Brake Pad Replacement', short: 'Brake pads', icon: 'car-brake-alert' },
  battery: { name: 'Battery Replacement', short: 'Battery', icon: 'car-battery' },
  bulbs: { name: 'Bulb Replacement', short: 'Bulbs', icon: 'lightbulb-on-outline' },
  tires: { name: 'Tire Swap', short: 'Tire swap', icon: 'tire' },
  fluids: { name: 'Fluid Service', short: 'Fluids', icon: 'car-coolant-level' },
};

/** Typical Ann Arbor price per light job, shown on the job board when a Revivor hasn't set their own. */
export const TYPICAL_PRICES: Record<ServiceId, { min: number; max: number }> = {
  oil: { min: 60, max: 90 },
  fluids: { min: 50, max: 80 },
  brakes: { min: 140, max: 200 },
  battery: { min: 40, max: 70 },
  bulbs: { min: 20, max: 50 },
  tires: { min: 40, max: 80 },
};

export const SERVICE_ORDER: ServiceId[] = ['oil', 'fluids', 'brakes', 'battery', 'bulbs', 'tires'];

/** Car-make specialty tags, in filter order. */
export const MAKES: Record<MakeId, { name: string; short: string }> = {
  honda: { name: 'Honda / Acura', short: 'Honda' },
  toyota: { name: 'Toyota / Lexus', short: 'Toyota' },
  ford: { name: 'Ford / Lincoln', short: 'Ford' },
  gm: { name: 'GM (Chevy, GMC, Buick)', short: 'GM' },
  nissan: { name: 'Nissan / Infiniti', short: 'Nissan' },
  korean: { name: 'Hyundai / Kia', short: 'Hyundai / Kia' },
  subaru: { name: 'Subaru', short: 'Subaru' },
  german: { name: 'German (VW, Audi, BMW, Mercedes)', short: 'German' },
};
export const MAKE_ORDER: MakeId[] = ['honda', 'toyota', 'ford', 'gm', 'nissan', 'korean', 'subaru', 'german'];

/** The multi-point inspection every repair order includes. */
export const INSPECTION_POINTS: { id: string; label: string }[] = [
  { id: 'tires', label: 'Tires and tread' },
  { id: 'brakes', label: 'Brakes (visual)' },
  { id: 'fluids', label: 'Fluid levels' },
  { id: 'lights', label: 'Lights and signals' },
  { id: 'battery', label: 'Battery and terminals' },
  { id: 'wipers', label: 'Wipers' },
  { id: 'belts', label: 'Belts and hoses' },
  { id: 'leaks', label: 'Leaks under the car' },
];

/** MVP3: where the driver's car is. Distance is a fixed prototype value, not GPS. */
export const AREAS: { label: string; miles: number }[] = [
  { label: 'Central Campus, Ann Arbor', miles: 1.5 },
  { label: 'Downtown Ann Arbor', miles: 0.9 },
  { label: 'Kerrytown, Ann Arbor', miles: 1.2 },
  { label: 'Burns Park, Ann Arbor', miles: 1.8 },
  { label: 'North Campus, Ann Arbor', miles: 3.1 },
  { label: 'Ypsilanti', miles: 6.4 },
];

export const DRIVER = {
  name: 'Alex Thompson',
  firstName: 'Alex',
  initials: 'AT',
  vehicle: '2017 Honda Civic',
  make: 'honda' as MakeId,
  model: 'Civic',
  year: 2017,
  city: 'Ann Arbor, MI',
};

// Sample portraits (randomuser.me, free to use) so demo screenshots show real faces.
const portrait = (set: 'men' | 'women', n: number) => `https://randomuser.me/api/portraits/${set}/${n}.jpg`;

export const REVIVORS: Revivor[] = [
  {
    id: 'sammy',
    name: 'Sammy L.',
    initials: 'SL',
    avatarTone: '#861A13',
    photoUri: portrait('men', 32),
    bio: 'Nine years at an independent shop in Ypsilanti before going on my own. I explain what I see before I touch anything, and I will show you the old parts when I am done.',
    yearsExperience: 9,
    area: 'Ann Arbor & Ypsilanti',
    radiusMiles: 12,
    distanceMiles: 2.4,
    memberSince: '2026-05-14',
    verifications: [
      { type: 'id', status: 'verified', label: 'Government ID matched to selfie', verifiedAt: '2026-05-16', verifiedBy: 'REVO team' },
      { type: 'ase', status: 'verified', label: 'ASE Certified: Brakes (A5)', verifiedAt: '2026-05-18', verifiedBy: 'REVO team', documentName: 'ASE_A5_certificate.pdf' },
      { type: 'ase', status: 'verified', label: 'ASE Certified: Engine Performance (A8)', verifiedAt: '2026-05-18', verifiedBy: 'REVO team', documentName: 'ASE_A8_certificate.pdf' },
      { type: 'state', status: 'verified', label: 'Michigan certified mechanic: Brakes, Engine Tune-up', verifiedAt: '2026-05-19', verifiedBy: 'REVO team', documentName: 'MI_mechanic_certificate.pdf' },
      { type: 'phone', status: 'verified', label: 'Phone number confirmed', verifiedAt: '2026-05-14', verifiedBy: 'REVO team' },
    ],
    specialties: ['honda', 'toyota', 'ford'],
    listings: [
      { id: 'l1', service: 'oil', priceMin: 65, priceMax: 90, note: 'Synthetic or conventional. Parts included.' },
      { id: 'l2', service: 'brakes', priceMin: 140, priceMax: 190, note: 'Per axle, pads included.' },
      { id: 'l3', service: 'battery', priceMin: 40, priceMax: 60, note: 'Labor only, bring or buy battery.' },
    ],
    workPhotos: [
      { id: 'w1', caption: 'Front pads, 2015 Civic', service: 'brakes' },
      { id: 'w2', caption: 'Oil + filter, 2019 RAV4', service: 'oil' },
      { id: 'w3', caption: 'Rotor check before pads', service: 'brakes' },
      { id: 'w4', caption: 'Battery swap, 2016 Escape', service: 'battery' },
    ],
    hasIntroVideo: true,
    confirmedJobs: 18,
    avgReplyMins: 12,
    availability: 'this_week',
  },
  {
    id: 'dana',
    name: 'Dana R.',
    initials: 'DR',
    avatarTone: '#243472',
    photoUri: portrait('women', 44),
    bio: 'Seven years as a service tech at a VW and Audi dealer. German cars are picky about oil specs and bulbs, so I bring the right parts the first time.',
    yearsExperience: 7,
    area: 'Ann Arbor',
    radiusMiles: 10,
    distanceMiles: 1.9,
    memberSince: '2026-06-10',
    verifications: [
      { type: 'id', status: 'verified', label: 'Government ID matched to selfie', verifiedAt: '2026-06-11', verifiedBy: 'REVO team' },
      { type: 'ase', status: 'verified', label: 'ASE Certified: Maintenance & Light Repair (G1)', verifiedAt: '2026-06-12', verifiedBy: 'REVO team', documentName: 'ASE_G1_certificate.pdf' },
      { type: 'state', status: 'verified', label: 'Michigan certified mechanic: Engine Tune-up', verifiedAt: '2026-06-12', verifiedBy: 'REVO team', documentName: 'MI_mechanic_certificate.pdf' },
      { type: 'phone', status: 'verified', label: 'Phone number confirmed', verifiedAt: '2026-06-10', verifiedBy: 'REVO team' },
    ],
    specialties: ['german'],
    listings: [
      { id: 'l1', service: 'oil', priceMin: 90, priceMax: 120, note: 'European-spec synthetic (VW 502/504, MB 229.5), filter included.' },
      { id: 'l2', service: 'bulbs', priceMin: 25, priceMax: 60, note: 'Halogen or LED, bulb included.' },
      { id: 'l3', service: 'battery', priceMin: 50, priceMax: 80, note: 'Includes battery registration on newer VW/Audi/BMW.' },
    ],
    workPhotos: [
      { id: 'w1', caption: 'Oil service, 2018 Jetta', service: 'oil' },
      { id: 'w2', caption: 'Headlight bulb, 2017 A4', service: 'bulbs' },
      { id: 'w3', caption: 'Battery + coding, 2019 330i', service: 'battery' },
    ],
    hasIntroVideo: true,
    confirmedJobs: 23,
    avgReplyMins: 9,
    availability: 'this_week',
  },
  {
    id: 'marcus',
    name: 'Marcus D.',
    initials: 'MD',
    avatarTone: '#0E0F39',
    photoUri: portrait('men', 75),
    bio: 'Former dealership tech, 14 years on Toyota and Honda. I do weekend jobs around Ann Arbor. Clean work, no upsells.',
    yearsExperience: 14,
    area: 'Ann Arbor',
    radiusMiles: 8,
    distanceMiles: 3.1,
    memberSince: '2026-06-02',
    verifications: [
      { type: 'id', status: 'verified', label: 'Government ID matched to selfie', verifiedAt: '2026-06-03', verifiedBy: 'REVO team' },
      { type: 'ase', status: 'verified', label: 'ASE Master Technician', verifiedAt: '2026-06-05', verifiedBy: 'REVO team', documentName: 'ASE_master.pdf' },
      { type: 'state', status: 'verified', label: 'Michigan master mechanic', verifiedAt: '2026-06-05', verifiedBy: 'REVO team', documentName: 'MI_master_mechanic.pdf' },
      { type: 'phone', status: 'verified', label: 'Phone number confirmed', verifiedAt: '2026-06-02', verifiedBy: 'REVO team' },
    ],
    specialties: ['toyota', 'honda'],
    listings: [
      { id: 'l1', service: 'oil', priceMin: 70, priceMax: 95, note: 'Parts included.' },
      { id: 'l2', service: 'battery', priceMin: 45, priceMax: 55 },
      { id: 'l3', service: 'bulbs', priceMin: 20, priceMax: 45 },
      { id: 'l4', service: 'fluids', priceMin: 50, priceMax: 80, note: 'Coolant, brake and washer fluid top-off or flush.' },
    ],
    workPhotos: [
      { id: 'w1', caption: 'Battery + terminals, 2017 Civic', service: 'battery' },
      { id: 'w2', caption: 'Headlight bulb, 2018 Camry', service: 'bulbs' },
      { id: 'w3', caption: 'Oil change, 2020 CR-V', service: 'oil' },
    ],
    hasIntroVideo: false,
    confirmedJobs: 11,
    avgReplyMins: 35,
    availability: 'flexible',
  },
  {
    id: 'jeremy',
    name: 'Jeremy K.',
    initials: 'JK',
    avatarTone: '#6A140E',
    photoUri: portrait('men', 46),
    bio: 'Washtenaw Community College automotive program grad, ASE certified in maintenance and light repair. I work at a local shop and take small jobs on my days off.',
    yearsExperience: 3,
    area: 'Ypsilanti',
    radiusMiles: 10,
    distanceMiles: 5.8,
    memberSince: '2026-07-20',
    verifications: [
      { type: 'id', status: 'verified', label: 'Government ID matched to selfie', verifiedAt: '2026-07-21', verifiedBy: 'REVO team' },
      { type: 'ase', status: 'verified', label: 'ASE Certified: Maintenance & Light Repair (G1)', verifiedAt: '2026-07-24', verifiedBy: 'REVO team', documentName: 'ASE_G1_certificate.pdf' },
      { type: 'state', status: 'in_review', label: 'Proof uploaded, REVO is checking it' },
      { type: 'phone', status: 'verified', label: 'Phone number confirmed', verifiedAt: '2026-07-20', verifiedBy: 'REVO team' },
    ],
    specialties: ['ford', 'gm', 'korean'],
    listings: [
      { id: 'l1', service: 'oil', priceMin: 55, priceMax: 75, note: 'Parts included.' },
      { id: 'l2', service: 'bulbs', priceMin: 15, priceMax: 35 },
      { id: 'l3', service: 'tires', priceMin: 40, priceMax: 60, note: 'Seasonal swap, on your rims.' },
    ],
    workPhotos: [
      { id: 'w1', caption: 'Tire swap, 2014 Focus', service: 'tires' },
      { id: 'w2', caption: 'Oil change, 2016 Elantra', service: 'oil' },
    ],
    hasIntroVideo: true,
    confirmedJobs: 4,
    avgReplyMins: 20,
    availability: 'this_week',
  },
  {
    id: 'ryan',
    name: 'Ryan F.',
    initials: 'RF',
    avatarTone: '#5C5F7E',
    photoUri: portrait('men', 22),
    bio: 'Just joined REVO. Six years doing maintenance for a delivery fleet in Detroit. Happy to walk you through the job before I start.',
    yearsExperience: 6,
    area: 'Ann Arbor',
    radiusMiles: 15,
    distanceMiles: 4.2,
    memberSince: '2026-09-15',
    verifications: [
      { type: 'id', status: 'verified', label: 'Government ID matched to selfie', verifiedAt: '2026-09-16', verifiedBy: 'REVO team' },
      { type: 'ase', status: 'verified', label: 'ASE Certified: Brakes (A5)', verifiedAt: '2026-09-18', verifiedBy: 'REVO team', documentName: 'ASE_A5_certificate.pdf' },
      { type: 'state', status: 'not_started', label: 'No proof uploaded yet' },
      { type: 'phone', status: 'verified', label: 'Phone number confirmed', verifiedAt: '2026-09-15', verifiedBy: 'REVO team' },
    ],
    specialties: ['ford', 'gm'],
    listings: [
      { id: 'l1', service: 'oil', priceMin: 50, priceMax: 70, note: 'Parts included.' },
      { id: 'l2', service: 'brakes', priceMin: 120, priceMax: 170, note: 'Per axle.' },
    ],
    workPhotos: [
      { id: 'w1', caption: 'Fleet van brake job', service: 'brakes' },
      { id: 'w2', caption: 'Oil service, Transit 250', service: 'oil' },
      { id: 'w3', caption: 'Pads + rotors, F-150', service: 'brakes' },
    ],
    hasIntroVideo: true,
    confirmedJobs: 0,
    avgReplyMins: 15,
    availability: 'flexible',
  },
  {
    // Not verified (no ASE certificate yet): must never appear in driver search.
    id: 'tom',
    name: 'Tom B.',
    initials: 'TB',
    avatarTone: '#5C5F7E',
    bio: 'Pending verification.',
    yearsExperience: 2,
    area: 'Ann Arbor',
    radiusMiles: 10,
    distanceMiles: 1.2,
    memberSince: '2026-09-21',
    verifications: [
      { type: 'id', status: 'in_review', label: 'Government ID in review' },
      { type: 'ase', status: 'not_started', label: 'No ASE certificate uploaded' },
      { type: 'state', status: 'not_started', label: 'No proof uploaded yet' },
      { type: 'phone', status: 'verified', label: 'Phone number confirmed', verifiedAt: '2026-09-21', verifiedBy: 'REVO team' },
    ],
    specialties: [],
    listings: [{ id: 'l1', service: 'oil', priceMin: 30, priceMax: 40 }],
    workPhotos: [],
    hasIntroVideo: false,
    confirmedJobs: 0,
    avgReplyMins: 0,
    availability: 'flexible',
  },
];

export const REVIEWS: Review[] = [
  { id: 'r1', jobId: 'past1', revivorId: 'sammy', authorName: 'Priya S.', rating: 5, tags: ['Explained the work', 'On time'], text: 'Showed me my old pads next to the new ones before he left. First time I actually understood what I paid for.', service: 'brakes', vehicle: '2015 Honda Civic', date: '2026-09-02' },
  { id: 'r2', jobId: 'past2', revivorId: 'sammy', authorName: 'Daniel K.', rating: 5, tags: ['Price matched chat', 'Clean work'], text: 'Price was exactly what we agreed on in chat. Done in my apartment lot in 40 minutes.', service: 'oil', vehicle: '2019 Toyota RAV4', date: '2026-08-21' },
  { id: 'r3', jobId: 'past3', revivorId: 'sammy', authorName: 'Megan R.', rating: 4, tags: ['Explained the work'], text: 'Ran about 20 minutes late but texted me in the app. Great work otherwise.', service: 'battery', vehicle: '2016 Ford Escape', date: '2026-08-09' },
  { id: 'r4', jobId: 'past4', revivorId: 'dana', authorName: 'Jordan P.', rating: 5, tags: ['Explained the work', 'Clean work'], text: 'Knew exactly which oil my Jetta needs. The quick-lube place had been putting in the wrong spec for a year.', service: 'oil', vehicle: '2018 Volkswagen Jetta', date: '2026-09-14' },
  { id: 'r5', jobId: 'past5', revivorId: 'dana', authorName: 'Hannah L.', rating: 5, tags: ['Price matched chat'], text: 'Replaced the battery on my BMW and registered it so it charges right. Dealer quoted triple.', service: 'battery', vehicle: '2019 BMW 330i', date: '2026-09-03' },
  { id: 'r6', jobId: 'past6', revivorId: 'marcus', authorName: 'Chris L.', rating: 5, tags: ['No upsell', 'Clean work'], text: 'Told me my brakes were fine and I did not need anything extra. Rare.', service: 'oil', vehicle: '2020 Honda CR-V', date: '2026-09-06' },
  { id: 'r7', jobId: 'past7', revivorId: 'marcus', authorName: 'Aisha N.', rating: 5, tags: ['On time'], text: 'Swapped my headlight in ten minutes and cleaned the lens too.', service: 'bulbs', vehicle: '2018 Toyota Camry', date: '2026-08-30' },
  { id: 'r8', jobId: 'past8', revivorId: 'jeremy', authorName: 'Sam T.', rating: 5, tags: ['Explained the work', 'Friendly'], text: 'Young but very careful. Double checked every lug nut.', service: 'tires', vehicle: '2014 Ford Focus', date: '2026-09-10' },
  { id: 'r9', jobId: 'past9', revivorId: 'jeremy', authorName: 'Olivia W.', rating: 4, tags: ['Price matched chat'], text: 'Good oil change, took a bit longer than expected.', service: 'oil', vehicle: '2016 Hyundai Elantra', date: '2026-08-28' },
];

const inspection = (attention: string[] = []): InspectionItem[] =>
  INSPECTION_POINTS.map((p) => ({ ...p, result: attention.includes(p.id) ? 'attention' : 'ok' }));

const SAMMY_RO: RepairOrder = {
  number: 'RO-4821',
  completedAt: '2026-09-20T10:04:00',
  workDone: 'Drained engine oil and replaced the oil filter. Refilled with 4.4 qt 0W-20 full synthetic and checked for leaks.',
  parts: 'Oil filter (Honda 15400-PLM-A02), 4.4 qt 0W-20 full synthetic',
  mileage: 61240,
  finalPrice: 75,
  inspection: inspection(['wipers']),
  notes: 'Wiper blades are streaking. Cheap fix, worth replacing before winter.',
};

const MARCUS_RO: RepairOrder = {
  number: 'RO-3307',
  completedAt: '2026-09-12T17:40:00',
  workDone: 'Replaced the passenger-side low-beam headlight bulb and cleaned the lens. Tested all exterior lights.',
  parts: 'H11 low-beam bulb',
  mileage: 60870,
  finalPrice: 30,
  inspection: inspection(),
};

export const SEED_JOBS: Job[] = [
  { id: 'job-sammy-1', conversationId: 'c-sammy', revivorId: 'sammy', driverName: DRIVER.name, service: 'oil', vehicle: DRIVER.vehicle, date: '2026-09-20', status: 'awaiting_confirmation', proposedBy: 'revivor', reviewed: false, repairOrder: SAMMY_RO },
  { id: 'job-marcus-1', conversationId: 'c-marcus', revivorId: 'marcus', driverName: DRIVER.name, service: 'bulbs', vehicle: DRIVER.vehicle, date: '2026-09-12', status: 'confirmed', proposedBy: 'revivor', reviewed: false, repairOrder: MARCUS_RO },
];

export const SEED_CONVERSATIONS: Conversation[] = [
  {
    id: 'c-sammy',
    revivorId: 'sammy',
    driverName: DRIVER.name,
    driverVehicle: DRIVER.vehicle,
    unread: 1,
    phoneShared: { driver: false, revivor: false },
    blocked: false,
    messages: [
      {
        id: 'm0',
        kind: 'intake',
        from: 'driver',
        intake: { need: 'Oil change', symptoms: ['Due for an oil change'], warningLights: ['Oil change reminder'], since: 'This week', vehicle: DRIVER.vehicle },
        at: '2026-09-18T14:00:00',
      },
      { id: 'm1', kind: 'text', from: 'driver', text: 'Hi Sammy, do you do oil changes on a 2017 Civic? I can do Saturday morning.', at: '2026-09-18T14:02:00' },
      { id: 'm2', kind: 'text', from: 'revivor', text: 'Yes! 0W-20 synthetic, $75 with parts. Saturday 9am works. Where are you parked?', at: '2026-09-18T14:15:00' },
      { id: 'm3', kind: 'text', from: 'driver', text: 'Apartment lot on Packard. Deal, see you then.', at: '2026-09-18T14:20:00' },
      { id: 'm4', kind: 'text', from: 'revivor', text: 'All done. Your filter was pretty dirty, good timing. The repair order is in the app, mind confirming the job?', at: '2026-09-20T10:05:00' },
      { id: 'm5', kind: 'system', text: 'Sammy filed a repair order: Oil change on your 2017 Honda Civic, Sep 20.', at: '2026-09-20T10:05:30', jobId: 'job-sammy-1' },
    ],
  },
  {
    id: 'c-marcus',
    revivorId: 'marcus',
    driverName: DRIVER.name,
    driverVehicle: DRIVER.vehicle,
    unread: 0,
    phoneShared: { driver: false, revivor: false },
    blocked: false,
    messages: [
      { id: 'm1', kind: 'text', from: 'driver', text: 'My passenger headlight is out. Can you swap it this week?', at: '2026-09-10T18:40:00' },
      { id: 'm2', kind: 'text', from: 'revivor', text: 'Sure, $30 including the bulb. Friday after 5?', at: '2026-09-10T19:05:00' },
      { id: 'm3', kind: 'text', from: 'driver', text: 'Perfect, thank you!', at: '2026-09-10T19:07:00' },
      { id: 'm4', kind: 'system', text: 'Job confirmed by both of you: Bulb replacement, Sep 12.', at: '2026-09-12T17:45:00', jobId: 'job-marcus-1' },
    ],
  },
];
