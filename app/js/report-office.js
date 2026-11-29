import { sortEntries } from './report-personal.js';
import { formatHHMM } from './time.js';

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST',
  'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

function ldgText(e) {
  if (e.ldgDay == null && e.ldgNight == null) return '';
  return `${(Number(e.ldgDay) || 0) + (Number(e.ldgNight) || 0)}x`;
}

function route(e) {
  const from = String(e.from || '').trim();
  const to = String(e.to || '').trim();
  return from && to ? `${from}-${to}` : from || to;
}

/** Instructor Log (Form 141D-01-010) for one month: only entries flown as instructor. */
export function buildOfficeReport(entries, yearMonth, rowsPerPage = 30) {
  const [year, month] = yearMonth.split('-');
  const list = sortEntries(entries).filter((e) => e.role === 'instructor' && String(e.date).startsWith(yearMonth));
  let flightMin = 0;
  let simMin = 0;
  const rows = list.map((e) => {
    const isSim = e.kind === 'sim';
    if (isSim) simMin += Number(e.durationMin) || 0; else flightMin += Number(e.durationMin) || 0;
    return {
      date: String(e.date).slice(8, 10),
      acReg: isSim ? e.device : e.reg,
      student: e.student || '',
      route: route(e),
      stage: e.stage || '',
      ldg: ldgText(e),
      flight: isSim ? '' : formatHHMM(e.durationMin),
      sim: isSim ? formatHHMM(e.durationMin) : '',
      remark: e.officeRemark || '',
    };
  });
  const pages = [];
  for (let i = 0; i < rows.length; i += rowsPerPage) pages.push(rows.slice(i, i + rowsPerPage));
  if (pages.length === 0) pages.push([]);
  return {
    monthName: MONTHS[Number(month) - 1],
    year,
    pages,
    totalFlight: formatHHMM(flightMin),
    totalSim: formatHHMM(simMin),
  };
}
