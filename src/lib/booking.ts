/**
 * The mentee's booked session: one record, saved when they book, that every
 * page reads. Dates are real (the booking calendar starts today) and shown in
 * the mentee's own time zone.
 */
import { useEffect, useState } from "react";

const STORAGE_KEY = "mentorAI_bookedMentor";
const CHANGED_EVENT = "mentorAI:bookingChanged";

export const SESSION_MINUTES = 60;

export interface BookedSession {
  name: string;
  role: string;
  company: string;
  photo: string;
  /** Start time, ISO 8601 */
  startsAt: string;
  durationMin: number;
  /** Readable copies of startsAt, kept for pages that only show text */
  date: string;
  time: string;
}

export interface BookingMentor {
  name: string;
  role: string;
  company: string;
  photo: string;
}

// ── Formatting ──────────────────────────────────────────────

export const formatTime = (d: Date) =>
  d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** "Monday, December 28, 2026" */
export const formatLongDate = (d: Date) =>
  d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

/** "Mon, Dec 28" */
export const formatShortDate = (d: Date) =>
  d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

/** "PST" */
export const timeZoneName = () =>
  new Intl.DateTimeFormat("en-US", { timeZoneName: "short" })
    .formatToParts(new Date())
    .find((p) => p.type === "timeZoneName")?.value ?? "";

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Combine a calendar day with a slot such as "6:30 PM" */
export function atTime(day: Date, slot: string): Date {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(slot.trim());
  if (!match) return new Date(NaN);
  let hours = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hours += 12;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, Number(match[2]));
}

// ── Saved booking ───────────────────────────────────────────

export function saveBooking(mentor: BookingMentor, start: Date): BookedSession {
  const booking: BookedSession = {
    // Only what pages need, even if a full mentor profile is passed in
    name: mentor.name,
    role: mentor.role,
    company: mentor.company,
    photo: mentor.photo,
    startsAt: start.toISOString(),
    durationMin: SESSION_MINUTES,
    date: formatLongDate(start),
    time: formatTime(start),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(booking));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(CHANGED_EVENT));
  return booking;
}

export function loadBooking(): BookedSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const m = JSON.parse(raw) as Partial<BookedSession> & { mentorName?: string; mentorRole?: string; mentorCompany?: string; mentorPhoto?: string };
    const name = m.name ?? m.mentorName;
    if (!name) return null;
    // Bookings from older versions only saved text such as "April 14, 2026" and "6:30 PM"
    let start = m.startsAt ? new Date(m.startsAt) : new Date(NaN);
    if (Number.isNaN(start.getTime()) && m.date && m.time) {
      start = atTime(new Date(m.date.replace(/^\w+,\s*(?=\w+ \d)/, "")), m.time);
    }
    if (Number.isNaN(start.getTime())) return null;
    return {
      name,
      role: m.role ?? m.mentorRole ?? "Mentor",
      company: m.company ?? m.mentorCompany ?? "",
      photo: m.photo ?? m.mentorPhoto ?? "",
      startsAt: start.toISOString(),
      durationMin: m.durationMin ?? SESSION_MINUTES,
      date: formatLongDate(start),
      time: formatTime(start),
    };
  } catch {
    return null;
  }
}

// ── Live status ─────────────────────────────────────────────

export type SessionStatus = "upcoming" | "today" | "live" | "past";

/** Joining opens this many minutes before the start */
const JOIN_EARLY_MIN = 10;

export function sessionStatus(start: Date, durationMin: number, now: Date): SessionStatus {
  const end = start.getTime() + durationMin * 60_000;
  if (now.getTime() >= end) return "past";
  if (now.getTime() >= start.getTime() - JOIN_EARLY_MIN * 60_000) return "live";
  if (dayKey(start) === dayKey(now)) return "today";
  return "upcoming";
}

/** "Starts in 25 min", "Today", "Tomorrow", "In 5 days", "Live now", "Ended" */
export function relativeLabel(start: Date, durationMin: number, now: Date): string {
  const status = sessionStatus(start, durationMin, now);
  if (status === "past") return "Ended";
  if (status === "live") return now < start ? "Starting now" : "Live now";
  const minutes = Math.round((start.getTime() - now.getTime()) / 60_000);
  if (minutes < 60) return `Starts in ${minutes} min`;
  if (status === "today") {
    const hours = Math.round(minutes / 60);
    return `Today, in ${hours} hour${hours === 1 ? "" : "s"}`;
  }
  const days = Math.round((startOfDay(start).getTime() - startOfDay(now).getTime()) / 86_400_000);
  return days === 1 ? "Tomorrow" : `In ${days} days`;
}

// ── React hooks ─────────────────────────────────────────────

/** The current time, refreshed every `everyMs` so labels stay live */
export function useNow(everyMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

/** The saved booking, updated when it changes in this tab or another one */
export function useBooking(): BookedSession | null {
  const [booking, setBooking] = useState(loadBooking);
  useEffect(() => {
    const refresh = () => setBooking(loadBooking());
    window.addEventListener(CHANGED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(CHANGED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return booking;
}

// ── Availability for the booking calendar ───────────────────

const SLOT_POOL = ["9:00 AM", "10:00 AM", "12:00 PM", "12:30 PM", "3:00 PM", "6:00 PM", "6:30 PM", "7:00 PM", "7:30 PM"];
export const BOOKING_WINDOW_DAYS = 28;
/** The earliest slot that can be booked is this far ahead */
const MIN_NOTICE_MIN = 60;

/** Demo availability: the same day always gets the same slots */
function slotsFor(day: Date): string[] {
  let seed = day.getFullYear() * 400 + day.getMonth() * 32 + day.getDate();
  const next = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  next();
  if (next() < 0.3) return []; // mentor is busy
  const weekend = day.getDay() === 0 || day.getDay() === 6;
  return SLOT_POOL.filter(() => next() < (weekend ? 0.2 : 0.35));
}

/** Slots still bookable on `day`, given the current time */
export function availableSlots(day: Date, now: Date): string[] {
  const today = startOfDay(now);
  const last = new Date(today.getFullYear(), today.getMonth(), today.getDate() + BOOKING_WINDOW_DAYS);
  if (startOfDay(day) < today || startOfDay(day) > last) return [];
  const earliest = now.getTime() + MIN_NOTICE_MIN * 60_000;
  return slotsFor(day).filter((slot) => atTime(day, slot).getTime() >= earliest);
}
