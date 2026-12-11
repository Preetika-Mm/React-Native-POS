
import type { Sale } from '../db/types';
export const money = (n: number) => '₹' + (Number.isInteger(n) ? String(n) : n.toFixed(2));
export const parseSqlDate = (s: string) => new Date(s.replace(' ', 'T') + 'Z');
export function dayLabel(d: Date) {
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
export const timeLabel = (d: Date) =>
  d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
export const dateTimeLabel = (d: Date) =>
  d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) + ', ' + timeLabel(d);
const toDate = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const dueDateLabel = (ymd: string) =>
  toDate(ymd).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
export const addDaysLabel = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
export function dueInfo(due: string | null) {
  if (!due) return { text: '', overdue: false, days: 0 };
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((toDate(due).getTime() - today.getTime()) / 86400000);
  if (days < 0) return { text: `Overdue ${-days} ${-days === 1 ? 'day' : 'days'}`, overdue: true, days };
  if (days === 0) return { text: 'Due today', overdue: false, days };
  return { text: `Due in ${days} ${days === 1 ? 'day' : 'days'}`, overdue: false, days };
}
export const LATE_FEE_PER_DAY = 5; 
export function overdueDays(due: string | null) {
  if (!due) return 0;
  const days = dueInfo(due).days; 
  return days < 0 ? -days : 0;
}
export const lateFeeFor = (due: string | null) => overdueDays(due) * LATE_FEE_PER_DAY;
export const feeOf = (s: Sale) => (s.paid_at ? s.late_fee : lateFeeFor(s.due_date));