/**
 * Which session on this browser is a guest visit ("Explore as guest"). A guest is
 * looking around, so the welcome step (resume, CGPA, programme) is not forced on
 * them; it stays open at /welcome. Keyed by the session's subject, so a student
 * who signs in afterwards on the same browser is asked as usual.
 */
const KEY = "ai.guest";
let marked: string | null = null;

export function markGuestVisit(subject: string): void {
  marked = subject;
  try {
    localStorage.setItem(KEY, subject);
  } catch {
    // Storage switched off: remembered until the page closes.
  }
}

export function isGuestVisit(subject: string): boolean {
  if (subject === marked) return true;
  try {
    return localStorage.getItem(KEY) === subject;
  } catch {
    return false;
  }
}
