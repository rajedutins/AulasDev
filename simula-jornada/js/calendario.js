const oneDay = 86400000;
const oneWeek = 7 * oneDay;
const addDays = (date, days) => new Date(date.valueOf() + days * oneDay);
const dateKey = date => date.toISOString().slice(0, 10);
const monday = date => addDays(date, -((date.getUTCDay() + 6) % 7));

const fixedHolidays = {
  '01-01': 'Confraternização Universal',
  '04-21': 'Tiradentes',
  '05-01': 'Dia do Trabalho',
  '06-29': 'São Pedro',
  '07-28': 'Adesão do Maranhão à Independência do Brasil',
  '09-07': 'Independência do Brasil',
  '09-08': 'Natividade de Nossa Senhora / Aniversário de São Luís',
  '10-12': 'Nossa Senhora Aparecida',
  '11-02': 'Finados',
  '11-15': 'Proclamação da República',
  '12-08': 'Nossa Senhora da Conceição',
  '12-25': 'Natal'
};

const goodFridayByYear = new Map();

function goodFriday(year) {
  // Computus gregoriano de Meeus/Jones/Butcher.
  const goldenNumber = year % 19;
  const century = Math.floor(year / 100);
  const yearInCentury = year % 100;
  const leapCenturies = Math.floor(century / 4);
  const lunarCorrection = Math.floor((century - Math.floor((century + 8) / 25) + 1) / 3);
  const epact = (19 * goldenNumber + century - leapCenturies - lunarCorrection + 15) % 30;
  const weekdayOffset = (32 + 2 * (century % 4) + 2 * Math.floor(yearInCentury / 4) - epact - yearInCentury % 4) % 7;
  const correction = Math.floor((goldenNumber + 11 * epact + 22 * weekdayOffset) / 451);
  const easter = epact + weekdayOffset - 7 * correction + 114;
  return dateKey(addDays(new Date(Date.UTC(year, Math.floor(easter / 31) - 1, easter % 31 + 1)), -2));
}

function holidayName(date) {
  const year = date.getUTCFullYear();
  const key = dateKey(date);
  const monthDay = key.slice(5);
  if (monthDay === '11-20' && year >= 2024) return 'Dia da Consciência Negra';
  if (!goodFridayByYear.has(year)) goodFridayByYear.set(year, goodFriday(year));
  if (key === goodFridayByYear.get(year)) return 'Paixão de Cristo / Sexta-feira Santa';
  return fixedHolidays[monthDay];
}

// Conta sábados de funcionamento entre a referência e o sábado consultado.
function rotationWeek(anchor, saturday) {
  const first = anchor < saturday ? anchor : saturday;
  const last = anchor < saturday ? saturday : anchor;
  let weeks = 0;
  for (let day = first; day < last; day = addDays(day, 7)) {
    if (!holidayName(day)) weeks++;
  }
  return anchor <= saturday ? weeks : -weeks;
}
