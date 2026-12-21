import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS server module
import { composeReminder, isDue } from '../server/reminder.js';

describe('scheduled reminders', () => {
  const dates = ['2027-01-07', '2027-01-14'];
  it('is due only on reminder dates from 8 am India time', () => {
    expect(isDue(dates, new Date('2027-01-07T02:00:00Z'))).toBe(false); // 07:30 IST
    expect(isDue(dates, new Date('2027-01-07T02:45:00Z'))).toBe(true); // 08:15 IST
    expect(isDue(dates, new Date('2027-01-08T05:00:00Z'))).toBe(false);
  });
  it('summarises pending offerings per member', () => {
    const msg = composeReminder(
      [{ status: 'PENDING', memberId: 'a', expectedDate: '2027-01-01' }, { status: 'RECEIVED', memberId: 'a' }],
      [{ id: 'a', name: 'രാജൻ' }], '2027-01-14', '2027-01-07');
    expect(msg.body).toContain('1 ഓഫർ ബാക്കി, 1 വൈകി. രാജൻ: 1');
    expect(composeReminder([], [], '2027-01-14', '2027-01-07')).toBeNull();
  });
});
