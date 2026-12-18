// Mentor role + 1:1 booking (0116, 0118). Mentors share set hours (weekly + specific dates) or an open calendar;
// students request a free time (held until the mentor answers). The mentor accepts, suggests another time or declines,
// and each booking has its own scheduling chat. Sessions run in a private in-app video room.
import { supabase } from '../lib/supabase';

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** The phone's time zone (IANA name), e.g. "Asia/Kolkata". */
export function deviceTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
}

export interface TeachTopic {
  topic: string;
  name: string;
  source: 'certified' | 'approved';
  pct: number | null;
}
export type MentorMode = 'hours' | 'open';
export interface MentorSettings {
  mode: MentorMode;
  /** Open-calendar daily window, minutes after midnight. */
  open_start: number;
  open_end: number;
  tz: string;
  lengths: number[];
  notice_hours: number;
  horizon_days: number;
  max_per_day: number;
  buffer_min: number;
  paused: boolean;
  paused_reason: string;
}
export interface HourBlock {
  dow: number;
  start: number;
  end: number;
}
export interface DateBlock {
  /** YYYY-MM-DD */
  day: string;
  start: number;
  end: number;
}
export interface MentorApplication {
  id: string;
  topics: string[];
  experience: string;
  links: { github?: string; linkedin?: string; portfolio?: string };
  why: string;
  hours_per_week: number;
  status: 'pending' | 'more_info' | 'approved' | 'rejected' | 'withdrawn';
  approved_topics: string[];
  admin_note: string;
  created_at: string;
  decided_at: string | null;
}
export interface MentorStanding {
  can_teach: boolean;
  topics: TeachTopic[];
  application: MentorApplication | null;
  settings: MentorSettings | null;
  hours: HourBlock[];
  dates: DateBlock[];
  days_off: string[];
  /** Proposed times waiting for my answer. */
  requests: number;
  completed: number;
}
export const myMentorStanding = () => rpc<MentorStanding>('my_mentor_standing');
export const saveMentorSettings = (p: Partial<MentorSettings> & { hours?: HourBlock[]; dates?: DateBlock[]; days_off?: string[] }) => rpc<void>('save_mentor_settings', { p });

export const submitMentorApplication = (a: { topics: string[]; experience: string; links: MentorApplication['links']; why: string; hours: number }) =>
  rpc<string>('submit_mentor_application', { p_topics: a.topics, p_experience: a.experience, p_links: a.links, p_why: a.why, p_hours: a.hours });
export const withdrawMentorApplication = () => rpc<void>('withdraw_mentor_application');

export interface GridSlot {
  at: string;
  busy: boolean;
}
export interface Availability {
  mentor: { id: string; name: string; username: string; college: string | null } | null;
  can_teach: boolean;
  topics: TeachTopic[];
  tz: string;
  lengths: number[];
  minutes: number;
  mode: MentorMode;
  paused: boolean;
  set_up: boolean;
  notice_hours: number;
  rating: { avg: number | null; count: number } | null;
  completed: number;
  grid: GridSlot[];
}
export const mentorAvailability = (mentorId: string, minutes?: number) => rpc<Availability>('mentor_availability', { p_mentor: mentorId, p_minutes: minutes ?? null });

export const bookMentor = (b: { mentor: string; at: string; minutes: number; topic: string; agenda: string; link?: string }) =>
  rpc<string>('book_mentor', { p_mentor: b.mentor, p_at: b.at, p_minutes: b.minutes, p_topic: b.topic, p_agenda: b.agenda, p_link: b.link ?? '', p_tz: deviceTz() });
export const suggestMentorTimes = (b: { mentor: string; times: string[]; minutes: number; topic: string; agenda: string; link?: string }) =>
  rpc<string>('suggest_mentor_times', { p_mentor: b.mentor, p_times: b.times, p_minutes: b.minutes, p_topic: b.topic, p_agenda: b.agenda, p_link: b.link ?? '', p_tz: deviceTz() });

export type BookingStatus = 'pending' | 'confirmed' | 'declined' | 'expired' | 'cancelled' | 'completed' | 'no_show' | 'missed';
export interface Booking {
  id: string;
  role: 'mentor' | 'learner';
  mentor_id: string;
  learner_id: string;
  other_id: string;
  other_name: string;
  other_username: string;
  starts_at: string | null;
  minutes: number;
  topic: string | null;
  topic_name: string | null;
  agenda: string;
  link: string;
  status: BookingStatus;
  kind: 'slot' | 'request';
  proposals: string[] | null;
  proposed_by_me: boolean;
  cancelled_by_me: boolean;
  cancel_reason: string;
  no_show_by: 'mentor' | 'learner' | null;
  created_at: string;
  joined: boolean;
  /** The mentor opened the scheduling chat (only then can the student write). */
  chat_open: boolean;
  rated: boolean;
}
export const myBookings = () => rpc<Booking[]>('my_bookings');
export const bookingDetail = (id: string) => rpc<Booking | null>('booking_detail', { p_id: id });
export const acceptBookingTime = (id: string, at: string) => rpc<void>('accept_booking_time', { p_id: id, p_at: at });
export const declineBookingTimes = (id: string, reason = '') => rpc<void>('decline_booking_times', { p_id: id, p_reason: reason });
export const proposeBookingTimes = (id: string, times: string[]) => rpc<void>('propose_booking_times', { p_id: id, p_times: times });
export const moveBooking = (id: string, at: string) => rpc<void>('move_booking', { p_id: id, p_at: at });
export const cancelBooking = (id: string, reason = '') => rpc<void>('cancel_booking', { p_id: id, p_reason: reason });
export interface BookingMessage {
  id: number;
  /** null = a system line ("X requested Sat 7:00 PM"). */
  sender_id: string | null;
  body: string;
  at: string;
}
export const bookingMessages = (id: string) => rpc<BookingMessage[]>('booking_messages_list', { p_id: id });
export const openBookingChat = (id: string) => rpc<void>('open_booking_chat', { p_id: id });
export const sendBookingMessage = (id: string, body: string) => rpc<number>('send_booking_message', { p_id: id, p_body: body });
export const finishBooking = (id: string, outcome: 'completed' | 'no_show') => rpc<void>('finish_booking', { p_id: id, p_outcome: outcome });

/** Proposed times are waiting for this person to answer. */
export const needsMyAnswer = (b: Booking) => !!b.proposals?.length && !b.proposed_by_me && (b.status === 'pending' || b.status === 'confirmed');
/** The session room is open: 10 minutes before the start until 15 after the end. */
export function roomOpen(b: Booking, now = Date.now()) {
  if (b.status !== 'confirmed' || !b.starts_at) return false;
  const t = new Date(b.starts_at).getTime();
  return now >= t - 10 * 60_000 && now <= t + (b.minutes + 15) * 60_000;
}
export const sessionRoom = (b: Booking) => `booking_${b.id}`;

export const STATUS_LABEL: Record<BookingStatus, string> = {
  pending: 'Waiting for an answer',
  confirmed: 'Confirmed',
  declined: 'Declined',
  expired: 'Expired',
  cancelled: 'Cancelled',
  completed: 'Completed',
  no_show: 'No-show',
  missed: 'Missed',
};

// Time formatting in the viewer's own time zone.
export const fmtDay = (iso: string | Date) => new Date(iso).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtTime = (iso: string | Date) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const fmtWhen = (iso: string | Date) => `${fmtDay(iso)} · ${fmtTime(iso)}`;
export const dayKey = (iso: string | Date) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** "in 2 h", "in 3 days", "now". */
export function countdown(iso: string, now = Date.now()) {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return 'now';
  const m = Math.round(ms / 60_000);
  if (m < 60) return `in ${m} min`;
  const h = Math.round(m / 60);
  if (h < 36) return `in ${h} h`;
  return `in ${Math.round(h / 24)} days`;
}

// Admin
export interface AdminApplication extends MentorApplication {
  user_id: string;
  name: string;
  username: string;
  college: string | null;
  rep: number;
  joined: string;
  topic_names: string[];
  certs: { name: string; pct: number }[];
  posts: number;
  previous: number;
  updated_at: string;
}
export const adminMentorApplications = (status: 'open' | 'approved' | 'rejected' = 'open') => rpc<AdminApplication[]>('admin_mentor_applications', { p_status: status });
export const adminReviewMentorApplication = (id: string, decision: 'approve' | 'more_info' | 'reject', topics: string[] | null, note: string) =>
  rpc<void>('admin_review_mentor_application', { p_id: id, p_decision: decision, p_topics: topics, p_note: note });
export interface AdminMentor {
  id: string;
  name: string;
  username: string;
  topics: TeachTopic[];
  paused: boolean;
  set_up: boolean;
  upcoming: number;
  completed: number;
  no_shows: number;
}
export const adminMentors = () => rpc<AdminMentor[]>('admin_mentors');
export const adminRevokeMentor = (user: string, topic: string | null, note: string) => rpc<void>('admin_revoke_mentor', { p_user: user, p_topic: topic, p_note: note });
export interface AdminBooking {
  id: string;
  mentor: string;
  learner: string;
  starts_at: string | null;
  minutes: number;
  topic_name: string | null;
  status: BookingStatus;
  kind: 'slot' | 'request';
  no_show_by: string | null;
  created_at: string;
}
export const adminBookings = () => rpc<AdminBooking[]>('admin_bookings', { p_limit: 200 });
