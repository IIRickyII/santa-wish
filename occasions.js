// The looks of the app through the year. Colours live in style.css under [data-occasion].
export const OCCASIONS = {
  everyday: { name: 'Every day', lettering: ['everyday', 1396, 291, 'Dear you'], stamp: 'plane', shower: ['heart', 'plane'] },
  christmas: { name: 'Christmas', lettering: ['christmas', 1394, 232, 'Merry Christmas'], stamp: 'pudding', shower: ['snowflake', 'star'] },
  newyear: { name: 'New Year', lettering: ['newyear', 1397, 228, 'Happy New Year'], stamp: 'fizz', shower: ['star', 'fizz'] },
  valentine: { name: 'Valentine’s', lettering: ['valentine', 1397, 222, 'My Valentine'], stamp: 'lips', shower: ['heart', 'lips'] },
  birthday: { name: 'Birthday', lettering: ['birthday', 1398, 254, 'Happy birthday'], stamp: 'cake', shower: ['balloon', 'cake', 'gift'] },
  anniversary: { name: 'Anniversary', lettering: ['anniversary', 1396, 208, 'Happy anniversary'], stamp: 'ring', shower: ['ring', 'heart', 'fizz'] },
  miss: { name: 'Missing you', lettering: ['miss', 1395, 240, 'Missing you'], stamp: 'globe', shower: ['heart', 'plane'] },
  hugs: { name: 'Sending hugs', lettering: ['hugs', 1394, 218, 'Sending hugs'], stamp: 'teddy', shower: ['teddy', 'heart'] },
  thanks: { name: 'Thank you', lettering: ['thanks', 1397, 347, 'Thank you'], stamp: 'tulip', shower: ['tulip', 'flower'] },
  sorry: { name: 'Sorry', lettering: ['sorry', 1396, 309, 'So sorry'], stamp: 'cloud', shower: ['two-hearts', 'cloud'] },
  proud: { name: 'So proud', lettering: ['proud', 1398, 401, 'So proud'], stamp: 'crown', shower: ['star', 'crown'] },
  luck: { name: 'Good luck', lettering: ['luck', 1396, 227, 'Good luck'], stamp: 'rainbow', shower: ['star', 'rainbow'] },
  getwell: { name: 'Get well', lettering: ['getwell', 1393, 180, 'Get well soon'], stamp: 'tea', shower: ['sunflower', 'tea'] },
  morning: { name: 'Good morning', lettering: ['morning', 1396, 276, 'Good morning'], stamp: 'coffee', shower: ['sun', 'croissant'] },
  night: { name: 'Good night', lettering: ['night', 1394, 261, 'Good night'], stamp: 'moon', shower: ['moon', 'star'] },
  visit: { name: 'See you soon', lettering: ['visit', 1398, 271, 'See you soon'], stamp: 'suitcase', shower: ['plane', 'suitcase'] },
  sunny: { name: 'On holiday', lettering: ['sunny', 1395, 233, 'Hello sunshine'], stamp: 'wave', shower: ['sun', 'ice-cream'] },
  easter: { name: 'Easter', lettering: ['easter', 1397, 202, 'Happy Easter'], stamp: 'easter-egg', shower: ['easter-egg', 'bunny'] },
  halloween: { name: 'Halloween', lettering: ['halloween', 1396, 214, 'Happy Halloween'], stamp: 'pumpkin', shower: ['ghost', 'pumpkin'] },
  diwali: { name: 'Diwali', lettering: ['diwali', 1392, 221, 'Happy Diwali'], stamp: 'diya', shower: ['diya', 'sparkles'] },
  eid: { name: 'Eid', lettering: ['eid', 1397, 274, 'Eid Mubarak'], stamp: 'lantern', shower: ['lantern', 'star'] },
  holi: { name: 'Holi', lettering: ['holi', 1397, 265, 'Happy Holi'], stamp: 'butterfly', shower: ['flower', 'sparkles'] },
};
export const SANTA = ['santa', 1597, 342, 'Dear Santa'];

// The days the two of them share, saved as YYYY-MM-DD.
const SHARED = {
  firstDate: { name: 'Your first date', since: 'since your first date', stamp: 'tea' },
  engagement: { name: 'Your engagement', since: 'since you got engaged', stamp: 'ring' },
  wedding: { name: 'Your wedding day', since: 'married', stamp: 'fizz' },
};

const inYear = (year, text) => {
  const [month, day] = text.split('-').slice(-2).map(Number);
  return new Date(year, month - 1, day);
};
// What was saved under Us. Anything that isn't a name or a date is left out.
export function readUs(raw) {
  const match = (value, shape) => (typeof value === 'string' && shape.test(value) ? value : '');
  const name = (value) => (typeof value === 'string' ? value.trim().slice(0, 24) : '');
  return {
    paid: raw?.paid === true,
    names: { a: name(raw?.names?.a), b: name(raw?.names?.b) },
    a: match(raw?.a, /^\d\d-\d\d$/),
    b: match(raw?.b, /^\d\d-\d\d$/),
    ...Object.fromEntries(Object.keys(SHARED).map((id) => [id, match(raw?.[id], /^\d{4}-\d\d-\d\d$/)])),
  };
}

const hasBegun = (text, now) => Number(text.slice(0, 4)) <= now.getFullYear(); // a wedding can still be years away
const isDay = (text, now) => Boolean(text) && inYear(now.getFullYear(), text).toDateString() === now.toDateString();

// `dates` holds the shared days above, and the birthdays of a and b as MM-DD.
export function occasionOn(now, dates) {
  if (isDay(dates.a, now) || isDay(dates.b, now)) return 'birthday';
  if (Object.keys(SHARED).some((id) => dates[id] && hasBegun(dates[id], now) && isDay(dates[id], now))) return 'anniversary';
  const [month, day] = [now.getMonth() + 1, now.getDate()];
  if ((month === 12 && day === 31) || (month === 1 && day <= 2)) return 'newyear';
  if (month === 12) return 'christmas';
  if (month === 2 && day >= 7 && day <= 14) return 'valentine';
  return 'everyday';
}

// `theirName` is how the other one is called. `own` marks the days that belong to just these two.
export function comingUp(now, dates, me, theirName) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const them = me === 'a' ? 'b' : 'a';
  const next = (text) => {
    const date = inYear(today.getFullYear(), text);
    return date < today ? inYear(today.getFullYear() + 1, text) : date;
  };
  const birthday = (text, name) => (text ? [{ occasion: 'birthday', stamp: 'cake', date: next(text), name, own: true }] : []);
  const shared = Object.entries(SHARED).filter(([id]) => dates[id]).map(([id, { name, since, stamp }]) => {
    const date = hasBegun(dates[id], today) ? next(dates[id]) : inYear(Number(dates[id].slice(0, 4)), dates[id]);
    const years = date.getFullYear() - Number(dates[id].slice(0, 4));
    return { occasion: 'anniversary', stamp, date, name: years > 0 ? `${years} ${years === 1 ? 'year' : 'years'} ${since}` : name, own: true };
  });
  return [
    ...birthday(dates[them], theirName ? `${theirName}’s birthday` : 'Their birthday'),
    ...birthday(dates[me], 'Your birthday'),
    ...shared,
    { occasion: 'valentine', stamp: 'lips', date: next('02-14'), name: 'Valentine’s Day' },
    { occasion: 'christmas', stamp: 'pudding', date: next('12-25'), name: 'Christmas' },
    { occasion: 'newyear', stamp: 'fizz', date: next('01-01'), name: 'New Year' },
  ].map((day) => ({ ...day, days: Math.round((day.date - today) / 86_400_000) })).sort((x, y) => x.days - y.days);
}
