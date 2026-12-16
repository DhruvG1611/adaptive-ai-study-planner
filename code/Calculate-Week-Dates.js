
const timezone = "Asia/Kolkata";

// Get today's date in the specified timezone.
const parts = new Intl.DateTimeFormat("en-US", {
  timeZone: timezone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
}).formatToParts(new Date());

const dateParts = {};

for (const part of parts) {
  if (part.type !== "literal") {
    dateParts[part.type] = part.value;
  }
}

const todayString =
  `${dateParts.year}-${dateParts.month}-${dateParts.day}`;

// Use UTC for reliable date arithmetic.
const today = new Date(`${todayString}T00:00:00.000Z`);

function addDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

// Find Monday of the current calendar week.
const weekday = today.getUTCDay();
const daysSinceMonday = (weekday + 6) % 7;

const currentMonday = addDays(today, -daysSinceMonday);

// Upcoming full Monday-Sunday week.
const planningMonday = addDays(currentMonday, 7);
const planningSunday = addDays(planningMonday, 6);

// Determine the latest fully completed week.
// On Sunday, the current week has just finished.
// On other days, use the previous completed week.
const completedMonday =
  weekday === 0
    ? currentMonday
    : addDays(currentMonday, -7);

const completedSunday = addDays(completedMonday, 6);

return [{
  json: {
    timezone,
    current_date: todayString,

    completed_week: {
      week_starting: formatDate(completedMonday),
      week_ending: formatDate(completedSunday)
    },

    planning_week: {
      week_starting: formatDate(planningMonday),
      week_ending: formatDate(planningSunday)
    }
  }
}];
