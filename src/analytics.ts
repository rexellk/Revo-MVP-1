// Thin analytics wrapper. MVP1 logs to the console; swap the body for PostHog
// (posthog.capture(event, props)) once the backend is in place.
// These events are how the MVP1 hypothesis gets measured:
//   profile_viewed -> profile_section_seen -> message_started -> job_confirmed
export type TrackEvent =
  | 'profile_viewed'
  | 'profile_section_seen'
  | 'credential_opened'
  | 'intro_video_opened'
  | 'work_photo_opened'
  | 'message_started'
  | 'message_sent'
  | 'intake_sent'
  | 'job_marked'
  | 'job_confirmed'
  | 'review_submitted'
  | 'phone_shared'
  | 'user_reported'
  | 'user_blocked'
  | 'revivor_onboarding_submitted'
  | 'listing_created'
  | 'request_posted'
  | 'request_cancelled'
  | 'request_accepted'
  | 'job_signed_off'
  | 'job_photo_added'
  | 'job_started'
  | 'job_finished'
  | 'job_rated'
  | 'problem_reported'
  | 'report_responded'
  | 'report_confirmed'
  | 'payment_hold_started'
  | 'job_confirmed_paid'
  | 'job_cancelled';

export const eventLog: { event: TrackEvent; props?: Record<string, unknown>; at: string }[] = [];

export function track(event: TrackEvent, props?: Record<string, unknown>) {
  const entry = { event, props, at: new Date().toISOString() };
  eventLog.push(entry);
  if (__DEV__) console.log('[track]', event, props ?? {});
}
