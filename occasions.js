// The looks of the app through the year. Colours live in style.css under [data-occasion].
export const OCCASIONS = {
  everyday: { name: 'Every day', lettering: ['everyday', 1396, 291, 'Dear you'], stamp: 'plane', shower: ['heart', 'plane'] },
  christmas: { name: 'Christmas', lettering: ['christmas', 1394, 232, 'Merry Christmas'], stamp: 'pudding', shower: ['snowflake', 'star'] },
  newyear: { name: 'New Year', lettering: ['newyear', 1397, 228, 'Happy New Year'], stamp: 'fizz', shower: ['star', 'fizz'] },
  valentine: { name: 'Valentine’s', lettering: ['valentine', 1397, 222, 'My Valentine'], stamp: 'lips', shower: ['heart', 'lips'] },
  birthday: { name: 'Birthday', lettering: ['birthday', 1398, 254, 'Happy birthday'], stamp: 'cake', shower: ['balloon', 'cake', 'gift'] },
  anniversary: { name: 'Anniversary', lettering: ['anniversary', 1396, 208, 'Happy anniversary'], stamp: 'ring', shower: ['ring', 'heart', 'fizz'] },
};
export const SANTA = ['santa', 1597, 342, 'Dear Santa'];

export const STICKERS = ['heart', 'lips', 'star', 'sun', 'moon', 'flower', 'strawberry', 'cat', 'tea', 'plane', 'balloon', 'cake', 'gift', 'fizz', 'ring', 'snowflake', 'pudding', 'hat'];
export const STAMPS = ['plane', 'heart', 'lips', 'sun', 'moon', 'flower', 'cat', 'tea', 'cake', 'fizz', 'ring', 'pudding', 'snowflake'];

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
const isDay = (text, now) => Boolean(text) && inYear(now.getFullYear(), text).toDateString() === now.toDateString();

// `dates` holds the shared days above, and the birthdays of a and b as MM-DD.
export function occasionOn(now, dates) {
  if (isDay(dates.a, now) || isDay(dates.b, now)) return 'birthday';
  if (Object.keys(SHARED).some((id) => isDay(dates[id], now))) return 'anniversary';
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
    const date = next(dates[id]);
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
