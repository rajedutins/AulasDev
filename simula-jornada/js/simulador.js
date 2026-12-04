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
const shiftMinutes = (code, daily) => ({ A: daily, B: daily, S: 240 })[code] ?? 0;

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
  $('team').innerHTML = table(['Nome', 'Turno', 'Rodízio', 'Ação'], team.map((person, index) =>
    `<tr><td>${esc(person.name)}</td><td>${person.shift === 'A' ? 'Manhã/tarde' : 'Tarde/noite'}</td>
      <td>${index + 1}º</td><td><button type="button" class="secondary" data-remove="${index}">Excluir</button></td></tr>`
  ));
  $('saturday-count').max = team.length || 1;
  clearReport();
}

function addPerson() {
  const name = $('nome').value.trim();
  if (!name) return;
  team.push({ name, shift: $('turno').value });
  $('nome').value = '';
  draw();
}

$('add').addEventListener('submit', event => {
  event.preventDefault();
  addPerson();
});
$('team').addEventListener('click', event => {
  if (!event.target.matches('[data-remove]')) return;
  team.splice(Number(event.target.dataset.remove), 1);
  draw();
});
$('config').addEventListener('input', clearReport);

function coverage(codes, ranges, end, need) {
  const counts = { A: 0, B: 0, S: 0 };
  for (const code of codes) {
    if (code in counts) counts[code]++;
  }

  let missing = 0;
  let lowest = codes.length;
  for (let minute = 480; minute < end; minute++) {
    let simultaneous = 0;
    for (const code of ['A', 'B', 'S']) {
      if (ranges[code].some(([start, finish]) => minute >= start && minute < finish)) {
        simultaneous += counts[code];
      }
    }
    lowest = Math.min(lowest, simultaneous);
    if (simultaneous < need) missing++;
  }
  return { counts, open: end - 480, missing, lowest };
}

function plan(first, last, anchor, saturdayCount, daily, minimum, ranges) {
  const days = [];
  const totals = team.map(() => 0);
  const worked = team.map(() => 0);
  let openMinutes = 0;
  let missingMinutes = 0;
  let deficitDays = 0;
  let turn = rotationWeek(anchor, addDays(monday(first), 5));

  for (let week = monday(first); week <= last; week = addDays(week, 7)) {
    const saturday = addDays(week, 5);
    const selected = new Set();
    if (!holidayName(saturday)) {
      for (let slot = 0; slot < saturdayCount; slot++) {
        selected.add(modulo(turn * saturdayCount + slot, team.length));
      }
      turn++;
    }
    const calendarWeek = (saturday - anchor) / oneWeek;

    for (let day = 0; day < 7; day++) {
      const date = addDays(week, day);
      if (date < first || date > last) continue;

      const holiday = holidayName(date);
      const codes = team.map((person, index) => {
        if (holiday) return 'H';
        if (day === 6) return 'F';
        if (day === 5) return selected.has(index) ? 'S' : 'F';
        const dayOff = person.shift === 'B' ? 4 : modulo(calendarWeek, 5);
        return selected.has(index) && day === dayOff ? 'F' : person.shift;
      });

      codes.forEach((code, index) => {
        if (code === 'F' || code === 'H') return;
        totals[index] += shiftMinutes(code, daily);
        worked[index]++;
      });

      const result = holiday || day === 6 ? null
        : coverage(codes, ranges, day === 5 ? 720 : 1320, day === 5 ? saturdayCount : minimum);
      if (result) {
        openMinutes += result.open;
        missingMinutes += result.missing;
        deficitDays += Number(result.missing > 0);
      }
      days.push({ date, holiday, codes, result });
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

function calendarTables(days, ranges, daily) {
  const labels = {
    A: `08:00 às ${time(540 + daily)}`,
    B: `${time(1260 - daily)} às 22:00`,
    S: '08:00 às 12:00',
    F: 'FOLGA',
    H: 'FERIADO'
  };
  return groupDays(days, monthKey).map(monthDays => {
    const headers = monthDays.map(({ date, holiday }) => {
      const title = holiday ? ` class="H" title="${esc(holiday)}"` : '';
      return `<span${title}>${date.getUTCDate()}<br>${weekday[date.getUTCDay()]}</span>`;
    });
    const rows = team.map((person, index) => {
      let daysWorked = 0;
      let minutes = 0;
      const cells = monthDays.map(({ codes, holiday }) => {
        const code = codes[index];
        if (ranges[code]) {
          daysWorked++;
          minutes += shiftMinutes(code, daily);
        }
        const label = holiday || (code === 'F' ? 'Folga' : ranges[code].map(range => range.map(time).join('–')).join(' / '));
        return `<td class="${code}" title="${esc(label)}">${labels[code]}</td>`;
      });
      return `<tr><td>${esc(person.name)}</td>${cells.join('')}<td>${daysWorked}</td><td>${fmt(minutes)}</td></tr>`;
    });
    return `<div class="calendar-group"><h3>${displayMonth.format(monthDays[0].date)}</h3>
      ${table(['Colaborador', ...headers, 'Dias', 'Horas'], rows, 'calendar')}</div>`;
  }).join('');
}

function workloadTables(days, daily) {
  const months = groupDays(days, monthKey);
  const weeks = groupDays(days, date => dateKey(monday(date)));
  const weeklyLabel = period =>
    `${displayDate.format(period[0].date)} a ${displayDate.format(period.at(-1).date)}`;

  return team.map((person, index) => {
    const rows = [];
    for (const week of weeks) {
      const total = week.reduce((sum, day) => sum + shiftMinutes(day.codes[index], daily), 0);
      rows.push(`<tr><td>Semana</td><td>${weeklyLabel(week)}</td><td>${fmt(total)}</td></tr>`);
    }
    for (const month of months) {
      const total = month.reduce((sum, day) => sum + shiftMinutes(day.codes[index], daily), 0);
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
      ...days.map(day => day.codes[index]), worked[index], fmt(totals[index])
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
  const { name, first, last, daily, minimum, saturdayCount, ranges } = settings;
  const percentage = openMinutes ? (openMinutes - missingMinutes) * 100 / openMinutes : 0;
  const saturdayRows = days.filter(day => day.date.getUTCDay() === 6).map(({ date, holiday, codes }) => {
    const names = team.filter((person, index) => codes[index] === 'S').map(person => esc(person.name));
    return `<tr><td>${displayDate.format(date)}</td><td>${holiday ? esc(holiday) : names.join(', ')}</td>
      <td>${holiday ? 'Fechado' : '08:00–12:00'}</td></tr>`;
  });
  const holidayRows = days.filter(day => day.holiday).map(({ date, holiday }) =>
    `<tr><td>${displayDate.format(date)}</td><td>${esc(holiday)}</td></tr>`
  );
  const coverageRows = days.filter(day => day.result).map(({ date, result }) => {
    const { counts, lowest, missing } = result;
    return `<tr><td>${displayDate.format(date)}</td><td>${counts.A}</td><td>${counts.B}</td><td>${counts.S}</td>
      <td>${lowest}</td><td class="${missing ? 'bad' : 'ok'}">${missing ? fmt(missing) : 'OK'}</td></tr>`;
  });

  $('out').innerHTML = `
    <div class="report-header">
      <p class="report-title">SIMULA JORNADA · Relatório de escala</p>
      <h2>${esc(name)}</h2>
      <p>${displayDate.format(first)} a ${displayDate.format(last)} · São Luís, MA</p>
      <p>${daily * 5 / 60} h semanais · Mínimo de ${minimum} de seg–sex · ${saturdayCount} por sábado</p>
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
      <p class="hint">Intervalo da manhã/tarde: 13:00 às 14:00 · Intervalo da tarde/noite: 16:00 às 17:00</p>
      ${calendarTables(days, ranges, daily)}
    </section>
    <section><h2>Rodízio de sábados</h2>
      ${saturdayRows.length ? table(['Data', 'Colaboradores / Feriado', 'Expediente'], saturdayRows) : '<p>Nenhum sábado no período.</p>'}
    </section>
    <section><h2>Feriados no período</h2>
      ${holidayRows.length ? table(['Data', 'Feriado'], holidayRows) : '<p>Nenhum feriado no período.</p>'}
    </section>
    <section><h2>Carga horária por colaborador</h2>
      <p class="hint">Semanas de segunda a domingo. Os totais incluem os dias dentro do período selecionado.</p>
      ${workloadTables(days, daily)}
    </section>
    <section><h2>Cobertura por dia</h2>
      ${coverageRows.length ? table(['Data', 'Turno A', 'Turno B', 'Sábado', 'Mínimo real', 'Tempo com déficit'], coverageRows) : '<p>Nenhum expediente no período.</p>'}
    </section>`;
  $('print-report').addEventListener('click', () => window.print());
  $('export-csv').addEventListener('click', () => exportCSV(report));
}

$('config').addEventListener('submit', event => {
  event.preventDefault();
  clearReport();
  addPerson();
  const first = new Date($('first').value);
  const last = new Date($('last').value);
  const anchor = new Date($('anchor').value);
  const saturdayCount = Number($('saturday-count').value);
  if (!team.length || saturdayCount > team.length) {
    $('status').textContent = 'Cadastre colaboradores suficientes para a quantidade escolhida por sábado.';
    return;
  }
  if (first > last || anchor.getUTCDay() !== 6) {
    $('status').textContent = first > last
      ? 'A data final deve ser igual ou posterior à inicial.'
      : 'A data de referência do rodízio deve cair em um sábado.';
    return;
  }
  const daily = Number($('hours').value);
  const minimum = Number($('min').value);
  const ranges = {
    A: [[480, 780], [840, 540 + daily]],
    B: [[1260 - daily, 960], [1020, 1320]],
    S: [[480, 720]]
  };
  const name = $('team-name').value.trim() || 'Equipe';
  const report = plan(first, last, anchor, saturdayCount, daily, minimum, ranges);
  renderReport(report, { name, first, last, daily, minimum, saturdayCount, ranges });
  $('status').textContent = 'Escala gerada com sucesso.';
});

draw();
$('status').textContent = 'Cadastre a equipe e informe o período para gerar a escala.';
