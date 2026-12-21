// Pure reminder logic, kept separate so it can be tested without Firebase.
export function istNow(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(now).map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/** Reminders go out on the configured dates, from 8 am India time. */
export const isDue = (reminderDates, now = new Date()) => {
  const { date, hour } = istNow(now);
  return reminderDates.includes(date) && hour >= 8 && hour < 21;
};

export function composeReminder(offerings, members, deadline, date) {
  const open = offerings.filter((o) => o.status === 'PENDING' || o.status === 'PARTIAL');
  if (!open.length) return null;
  const days = Math.round((Date.parse(deadline) - Date.parse(date)) / 86400000);
  const overdue = open.filter((o) => (o.expectedDate && o.expectedDate < date) || date > deadline).length;
  const byMember = members
    .map((m) => [m.name, open.filter((o) => o.memberId === m.id).length])
    .filter(([, n]) => n)
    .map(([name, n]) => `${name}: ${n}`)
    .join(', ');
  return {
    title: days > 0 ? `${days} ദിവസം ബാക്കി – ശേഖരണം` : 'ഇന്ന് അവസാന തീയതി!',
    body: `${open.length} ഓഫർ ബാക്കി${overdue ? `, ${overdue} വൈകി` : ''}. ${byMember}`,
  };
}
