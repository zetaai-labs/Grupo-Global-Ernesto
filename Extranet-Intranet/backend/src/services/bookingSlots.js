/**
 * Free times for bookings. Working hours are in the director's own time zone (Madrid by default), so a
 * colleague in India sees the same moments, shown in their own local time by the browser.
 */

/** Minutes the time zone is ahead of UTC at that instant (Madrid: 60 in winter, 120 in summer). */
export function zoneOffsetMinutes(instant, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(instant).map((part) => [part.type, part.value]))
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second))
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000)
}

/** The instant when the clock in `timeZone` shows `date` (YYYY-MM-DD) at `minutes` after midnight. */
export function zonedInstant(date, minutes, timeZone) {
  const [year, month, day] = date.split('-').map(Number)
  const guess = Date.UTC(year, month - 1, day, 0, minutes)
  let instant = new Date(guess - zoneOffsetMinutes(new Date(guess), timeZone) * 60000)
  // Around a clock change the first guess can be an hour off; one more pass settles it.
  instant = new Date(guess - zoneOffsetMinutes(instant, timeZone) * 60000)
  return instant
}

/** Day of the week (1 Monday … 7 Sunday) of a calendar date. */
export function isoWeekday(date) {
  const [year, month, day] = date.split('-').map(Number)
  return ((new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7) + 1
}

/** YYYY-MM-DD, `days` after the given date. */
export function addDays(date, days) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

/** Today's date in a time zone. */
export function todayIn(timeZone, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export const toMinutes = (time) => {
  const [hours, minutes] = String(time).split(':').map(Number)
  return hours * 60 + (minutes || 0)
}

const overlaps = (start, end, busy) => busy.some((slot) => slot.start < end && slot.end > start)

/**
 * Free slots for one director over `days` days from `fromDate` (a date in their time zone).
 * host: { timezone, work_days, day_start, day_end, slot_minutes }; busy: [{ start: Date, end: Date }].
 * Returns [{ date, slots: [{ start, end }] }] with ISO times. Slots sooner than `noticeMinutes` are left out.
 */
export function freeSlots(host, { fromDate, days = 7, busy = [], now = new Date(), noticeMinutes = 60 }) {
  const zone = host.timezone || 'Europe/Madrid'
  const length = Number(host.slot_minutes) || 30
  const first = toMinutes(host.day_start)
  const last = toMinutes(host.day_end)
  const workDays = (host.work_days || []).map(Number)
  const earliest = new Date(now.getTime() + noticeMinutes * 60000)
  const result = []
  for (let offset = 0; offset < days; offset += 1) {
    const date = addDays(fromDate, offset)
    const slots = []
    if (workDays.includes(isoWeekday(date))) {
      for (let minute = first; minute + length <= last; minute += length) {
        const start = zonedInstant(date, minute, zone)
        const end = new Date(start.getTime() + length * 60000)
        if (start < earliest || overlaps(start, end, busy)) continue
        slots.push({ start: start.toISOString(), end: end.toISOString() })
      }
    }
    result.push({ date, slots })
  }
  return result
}
