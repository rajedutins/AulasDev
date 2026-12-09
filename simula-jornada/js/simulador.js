const $ = id => document.getElementById(id);
const team = [];
const esc = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const pad = number => String(number).padStart(2, '0');
const fmt = minutes => Math.floor(minutes / 60) + 'h' + pad(minutes % 60);
const time = minutes => pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60);
const displayDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' });
const displayMonth = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const weekday = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const modulo = (number, divisor) => ((number % divisor) + divisor) % divisor;
const opening = 7 * 60;
const weekdayClosing = 22 * 60;
const saturdayClosing = 19 * 60;
const saturdayMinutes = 8 * 60;
const saturdayLabel = 'TRABALHA';
const timeFields = ['entrada', 'saida-almoco', 'retorno-almoco'];
const weeklyHoursField = $('weekly-hours');
let weeklyHours = Number(weeklyHoursField.value);
const formTimes = () => timeFields.map(field => Number($(field).value));

const timeOptions = ['<option value="">Selecione</option>'];
for (let minute = opening; minute <= weekdayClosing; minute += 30) {
  timeOptions.push(`<option value="${minute}">${time(minute)}</option>`);
}
for (const field of timeFields) $(field).innerHTML = timeOptions.join('');

function makeShift(ranges) {
  return {
    ranges,
    minutes: ranges.reduce((total, [start, end]) => total + end - start, 0),
    label: `${time(ranges[0][0])} às ${time(ranges.at(-1)[1])}`
  };
}

const shiftDetails = shift => shift.ranges.map(([start, end]) => `${time(start)} às ${time(end)}`).join(' / ');

const now = new Date();
const year = now.getFullYear();
const month = now.getMonth();
$('first').value = dateKey(new Date(Date.UTC(year, month, 1)));
$('last').value = dateKey(new Date(Date.UTC(year, month + 1, 0)));

function table(headers, rows, className = '') {
  return `<div class="scroll"><table class="${className}"><thead><tr>
    ${headers.map(label => `<th scope="col">${label}</th>`).join('')}
    </tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

function clearReport() {
  $('out').innerHTML = '';
  $('status').textContent = 'Gere a escala para atualizar o relatório.';
}

function draw() {
  let position = 0;
  $('team').innerHTML = table(['Nome', 'Sexo', 'Jornada', 'Intervalo', 'Horas por dia', 'Rodízio', 'Ação'], team.map((person, index) =>
    `<tr><td>${esc(person.name)}</td><td>${person.sex}</td><td>${person.weekday.label}</td>
      <td>${person.lunch}</td><td>${fmt(person.weekday.minutes)}</td>
      <td>${person.saturday ? `${++position}º` : 'Sem horário aos sábados'}</td>
      <td><button type="button" class="secondary" data-remove="${index}">Excluir</button></td></tr>`
  ));
  $('saturday-count').max = position || 1;
  clearReport();
}

function calculateShift([start, lunchStart, lunchEnd], hours) {
  const dailyMinutes = hours * 60 / 5;
  if (!start || !lunchStart || !lunchEnd) return {};
  if (!(start < lunchStart && lunchStart < lunchEnd)) {
    return { error: 'Selecione os horários em ordem crescente, da entrada ao retorno do intervalo.' };
  }
  if (lunchStart - start >= dailyMinutes) {
    return { error: 'Antecipe a saída para intervalo para que haja tempo de trabalho após o retorno.' };
  }
  const end = start + dailyMinutes + (lunchEnd - lunchStart);
  if (end > weekdayClosing) {
    return { error: `A saída calculada ultrapassa as 22:00. Ajuste a entrada ou o intervalo para completar ${fmt(dailyMinutes)}.` };
  }
  return { end, ranges: [[start, lunchStart], [lunchEnd, end]] };
}

function personShifts(ranges) {
  const weekday = makeShift(ranges);
  const saturdayRanges = ranges.map(([from, to]) => [from, Math.min(to, saturdayClosing)])
    .filter(([from, to]) => from < to);
  const saturday = saturdayRanges.length ? { ranges: saturdayRanges, minutes: saturdayMinutes } : null;
  const lunch = `${time(ranges[0][1])} às ${time(ranges[1][0])}`;
  return { weekday, saturday, lunch };
}

function addPerson() {
  const name = $('nome').value.trim();
  const sex = $('sexo').value;
  const times = formTimes();
  const { ranges, error } = calculateShift(times, weeklyHours);
  if (!name || !sex || !ranges) {
    $('team-status').textContent = error || 'Preencha o nome, o sexo e os três horários.';
    return false;
  }
  team.push({ name, sex, times, ...personShifts(ranges) });
  $('add').reset();
  $('team-status').textContent = '';
  draw();
  return true;
}

$('add').addEventListener('submit', event => {
  event.preventDefault();
  addPerson();
});
function updateShiftPreview() {
  const { end, error } = calculateShift(formTimes(), weeklyHours);
  $('saida').value = end ? time(end) : '—';
  $('team-status').textContent = error || '';
}

$('add').addEventListener('change', event => {
  if (timeFields.includes(event.target.id)) updateShiftPreview();
});
weeklyHoursField.addEventListener('change', () => {
  const selectedHours = Number(weeklyHoursField.value);
  const shifts = team.map(person => calculateShift(person.times, selectedHours));
  const invalidIndex = shifts.findIndex(shift => shift.error);
  if (invalidIndex !== -1) {
    weeklyHoursField.value = weeklyHours;
    $('team-status').textContent = `${team[invalidIndex].name}: ${shifts[invalidIndex].error}`;
    return;
  }
  weeklyHours = selectedHours;
  team.forEach((person, index) => Object.assign(person, personShifts(shifts[index].ranges)));
  updateShiftPreview();
  draw();
});
$('team').addEventListener('click', event => {
  if (!event.target.matches('[data-remove]')) return;
  team.splice(Number(event.target.dataset.remove), 1);
  draw();
});
$('config').addEventListener('input', clearReport);

function coverage(shifts, end, need) {
  const changes = new Int32Array(end - opening + 1);
  let scheduled = 0;
  for (const shift of shifts) {
    if (!shift) continue;
    scheduled++;
    for (const [start, finish] of shift.ranges) {
      changes[start - opening]++;
      changes[finish - opening]--;
    }
  }

  let missing = 0;
  let simultaneous = 0;
  let lowest = scheduled;
  for (let minute = 0; minute < changes.length - 1; minute++) {
    simultaneous += changes[minute];
    lowest = Math.min(lowest, simultaneous);
    if (simultaneous < need) missing++;
  }
  return { scheduled, open: end - opening, missing, lowest };
}

function plan(first, last, anchor, saturdayCount, minimum) {
  const days = [];
  const totals = team.map(() => 0);
  const worked = team.map(() => 0);
  let openMinutes = 0;
  let missingMinutes = 0;
  let deficitDays = 0;
  let turn = rotationWeek(anchor, addDays(monday(first), 5));
  const eligible = team.filter(person => person.saturday);

  for (let week = monday(first); week <= last; week = addDays(week, 7)) {
    const saturday = addDays(week, 5);
    const selected = new Set();
    if (!holidayName(saturday)) {
      for (let slot = 0; slot < saturdayCount; slot++) {
        selected.add(eligible[modulo(turn * saturdayCount + slot, eligible.length)]);
      }
      turn++;
    }
    const calendarWeek = (saturday - anchor) / oneWeek;

    for (let day = 0; day < 7; day++) {
      const date = addDays(week, day);
      if (date < first || date > last) continue;

      const holiday = holidayName(date);
      const shifts = team.map(person => {
        if (holiday || day === 6) return null;
        if (day === 5) return selected.has(person) ? person.saturday : null;
        if (!selected.has(person)) return person.weekday;

        const restBeforeSaturday = 1440 - person.weekday.ranges.at(-1)[1] + person.saturday.ranges[0][0];
        const dayOff = restBeforeSaturday < 11 * 60 ? 4 : modulo(calendarWeek, 5);
        return day === dayOff ? null : person.weekday;
      });

      shifts.forEach((shift, index) => {
        if (!shift) return;
        totals[index] += shift.minutes;
        worked[index]++;
      });

      const result = holiday || day === 6 ? null
        : coverage(shifts, day === 5 ? saturdayClosing : weekdayClosing, day === 5 ? saturdayCount : minimum);
      if (result) {
        openMinutes += result.open;
        missingMinutes += result.missing;
        deficitDays += Number(result.missing > 0);
      }
      days.push({ date, holiday, shifts, result });
    }
  }
  return { days, totals, worked, openMinutes, missingMinutes, deficitDays };
}

function groupDays(days, periodKey) {
  const periods = new Map();
  for (const day of days) {
    const key = periodKey(day.date);
    if (!periods.has(key)) periods.set(key, []);
    periods.get(key).push(day);
  }
  return [...periods.values()];
}

const monthKey = date => dateKey(date).slice(0, 7);

function calendarTables(days) {
  return groupDays(days, monthKey).map(monthDays => {
    const headers = monthDays.map(({ date, holiday }) => {
      const title = holiday ? ` class="H" title="${esc(holiday)}"` : '';
      return `<span${title}>${date.getUTCDate()}<br>${weekday[date.getUTCDay()]}</span>`;
    });
    const rows = team.map((person, index) => {
      let daysWorked = 0;
      let minutes = 0;
      const cells = monthDays.map(({ date, shifts, holiday }) => {
        const shift = shifts[index];
        if (shift) {
          daysWorked++;
          minutes += shift.minutes;
        }
        const style = holiday ? 'H' : !shift ? 'F' : date.getUTCDay() === 6 ? 'S' : 'shift';
        const label = shift ? (style === 'S' ? saturdayLabel : shift.label) : holiday ? 'FERIADO' : 'FOLGA';
        const detail = style === 'shift' ? shiftDetails(shift) : holiday || label;
        return `<td class="${style}" title="${esc(detail)}">${label}</td>`;
      });
      return `<tr><td>${esc(person.name)}</td>${cells.join('')}<td>${daysWorked}</td><td>${fmt(minutes)}</td></tr>`;
    });
    return `<div class="calendar-group"><h3>${displayMonth.format(monthDays[0].date)}</h3>
      ${table(['Colaborador', ...headers, 'Dias', 'Horas'], rows, 'calendar')}</div>`;
  }).join('');
}

function workloadTables(days) {
  const months = groupDays(days, monthKey);
  const weeks = groupDays(days, date => dateKey(monday(date)));
  const weeklyLabel = period =>
    `${displayDate.format(period[0].date)} a ${displayDate.format(period.at(-1).date)}`;

  return team.map((person, index) => {
    const rows = [];
    for (const week of weeks) {
      const total = week.reduce((sum, day) => sum + (day.shifts[index]?.minutes ?? 0), 0);
      rows.push(`<tr><td>Semana</td><td>${weeklyLabel(week)}</td><td>${fmt(total)}</td></tr>`);
    }
    for (const month of months) {
      const total = month.reduce((sum, day) => sum + (day.shifts[index]?.minutes ?? 0), 0);
      rows.push(`<tr class="monthly-total"><td>Total mensal</td>
        <td>${displayMonth.format(month[0].date)}</td><td>${fmt(total)}</td></tr>`);
    }
    return `<div class="workload"><h3>${esc(person.name)}</h3>
      ${table(['Apuração', 'Período', 'Horas planejadas'], rows)}</div>`;
  }).join('');
}

function exportCSV({ days, worked, totals }) {
  const quote = value => '"' + String(value).replace(/"/g, '""') + '"';
  const rows = [
    ['Colaborador', ...days.map(day => dateKey(day.date)), 'Dias', 'Horas'],
    ...team.map((person, index) => [
      /^[=+@-]/.test(person.name) ? "'" + person.name : person.name,
      ...days.map(({ date, shifts, holiday }) => {
        const shift = shifts[index];
        if (!shift) return holiday ? 'FERIADO' : 'FOLGA';
        return date.getUTCDay() === 6 ? saturdayLabel : shiftDetails(shift);
      }),
      worked[index], fmt(totals[index])
    ])
  ];
  const csv = rows.map(row => row.map(quote).join(';')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  link.download = `escala-${dateKey(days[0].date)}-a-${dateKey(days.at(-1).date)}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function renderReport(report, settings) {
  const { days, totals, worked, openMinutes, missingMinutes, deficitDays } = report;
  const { name, first, last, minimum, saturdayCount } = settings;
  const percentage = openMinutes ? (openMinutes - missingMinutes) * 100 / openMinutes : 0;
  const saturdayRows = days.filter(day => day.date.getUTCDay() === 6).flatMap(({ date, holiday, shifts }) => {
    const label = displayDate.format(date);
    if (holiday) return [`<tr><td>${label}</td><td>${esc(holiday)}</td><td>Fechado</td></tr>`];
    return shifts.flatMap((shift, index) => shift
      ? [`<tr><td>${label}</td><td>${esc(team[index].name)}</td><td>${saturdayLabel}</td></tr>`]
      : []);
  });
  const holidayRows = days.filter(day => day.holiday).map(({ date, holiday }) =>
    `<tr><td>${displayDate.format(date)}</td><td>${esc(holiday)}</td></tr>`
  );
  const coverageRows = days.filter(day => day.result).map(({ date, result }) => {
    const { scheduled, lowest, missing } = result;
    return `<tr><td>${displayDate.format(date)}</td><td>${scheduled}</td>
      <td>${lowest}</td><td class="${missing ? 'bad' : 'ok'}">${missing ? fmt(missing) : 'OK'}</td></tr>`;
  });

  $('out').innerHTML = `
    <div class="report-header">
      <p class="report-title">SIMULA JORNADA · Relatório de escala</p>
      <h2>${esc(name)}</h2>
      <p>${displayDate.format(first)} a ${displayDate.format(last)} · São Luís, MA</p>
      <p>Jornada semanal de referência: ${weeklyHours} horas</p>
      <p>Seg–sex 07:00–22:00 · Sáb 07:00–19:00 · Domingo fechado</p>
      <p>Mínimo simultâneo de ${minimum} de seg–sex · ${saturdayCount} aos sábados</p>
    </div>
    <section>
      <h2>Dashboard</h2>
      <div class="cards">
        <div>Colaboradores<strong>${team.length}</strong></div>
        <div>Horas planejadas<strong>${fmt(totals.reduce((sum, value) => sum + value, 0))}</strong></div>
        <div>Jornadas<strong>${worked.reduce((sum, value) => sum + value, 0)}</strong></div>
        <div>Cobertura<strong>${openMinutes ? percentage.toFixed(1).replace('.', ',') + '%' : '—'}</strong></div>
        <div>Dias com déficit<strong>${deficitDays}</strong></div>
      </div>
      <p>Cobertura do horário operacional (minuto a minuto)</p>
      <div class="bar" aria-hidden="true"><i style="width:${percentage}%"></i></div>
      <p class="${deficitDays ? 'bad' : 'ok'}">${openMinutes
        ? (deficitDays ? 'Há dias com cobertura abaixo do mínimo.' : 'Cobertura mínima atendida.')
        : 'Nenhum expediente no período.'}</p>
      <div class="actions"><button id="print-report">Imprimir / Salvar PDF</button>
        <button id="export-csv">Exportar CSV</button></div>
    </section>
    <section>
      <h2>Calendário da equipe</h2>
      ${calendarTables(days)}
    </section>
    <section><h2>Rodízio de sábados</h2>
      ${saturdayRows.length ? table(['Data', 'Colaborador / Feriado', 'Situação'], saturdayRows) : '<p>Nenhum sábado no período.</p>'}
    </section>
    <section><h2>Feriados no período</h2>
      ${holidayRows.length ? table(['Data', 'Feriado'], holidayRows) : '<p>Nenhum feriado no período.</p>'}
    </section>
    <section><h2>Carga horária por colaborador</h2>
      <p class="hint">Semanas de segunda a domingo. Os totais incluem os dias dentro do período selecionado.</p>
      ${workloadTables(days)}
    </section>
    <section><h2>Cobertura por dia</h2>
      ${coverageRows.length ? table(['Data', 'Colaboradores escalados', 'Mínimo real', 'Tempo com déficit'], coverageRows) : '<p>Nenhum expediente no período.</p>'}
    </section>`;
  $('print-report').addEventListener('click', () => window.print());
  $('export-csv').addEventListener('click', () => exportCSV(report));
}

$('config').addEventListener('submit', event => {
  event.preventDefault();
  clearReport();
  if ($('nome').value.trim() && !addPerson()) {
    $('status').textContent = 'Confira os dados do colaborador antes de gerar a escala.';
    return;
  }
  const first = new Date($('first').value);
  const last = new Date($('last').value);
  const anchor = new Date($('anchor').value);
  const saturdayCount = Number($('saturday-count').value);
  if (saturdayCount > team.filter(person => person.saturday).length) {
    $('status').textContent = 'Cadastre colaboradores com horários compatíveis com o expediente de sábado.';
    return;
  }
  if (first > last || anchor.getUTCDay() !== 6) {
    $('status').textContent = first > last
      ? 'A data final deve ser igual ou posterior à inicial.'
      : 'A data de referência do rodízio deve cair em um sábado.';
    return;
  }
  const minimum = Number($('min').value);
  const name = $('team-name').value.trim() || 'Equipe';
  const report = plan(first, last, anchor, saturdayCount, minimum);
  renderReport(report, { name, first, last, minimum, saturdayCount });
  $('status').textContent = 'Escala gerada com sucesso.';
});

draw();
$('status').textContent = 'Cadastre a equipe e informe o período para gerar a escala.';
