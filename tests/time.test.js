import { test, eq } from './harness.js';
import {
  parseDuration, parseStageTime, formatHHMM, formatHM, toTenths, formatTenths, durationFromTimes,
} from '../app/js/time.js';

test('parseDuration', () => {
  eq(parseDuration('1:30'), 90); eq(parseDuration('01:15'), 75);
  eq(parseDuration('1.5'), 90); eq(parseDuration('1,5'), 90);
  eq(parseDuration('0.6'), 36); eq(parseDuration('2'), 120);
  eq(parseDuration(''), null); eq(parseDuration('abc'), null); eq(parseDuration('1:75'), null);
});

test('parseStageTime (HH.MM teks dari Sheet)', () => {
  eq(parseStageTime('01.30'), 90); eq(parseStageTime('06.00'), 360);
  eq(parseStageTime('00.30'), 30); eq(parseStageTime('01.15'), 75); eq(parseStageTime(''), 0);
});

test('format', () => {
  eq(formatHHMM(75), '01:15'); eq(formatHHMM(525), '08:45'); eq(formatHHMM(0), '00:00');
  eq(formatHM(1290), '21:30'); eq(formatHM(65), '1:05');
  eq(toTenths(65), 11); eq(toTenths(36), 6); eq(toTenths(60), 10); eq(toTenths(3), 1); eq(toTenths(2), 0);
  eq(formatTenths(11), '1.1'); eq(formatTenths(2695), '269.5'); eq(formatTenths(0), '0.0');
});

test('durationFromTimes, termasuk lewat tengah malam', () => {
  eq(durationFromTimes('08:00', '09:15'), 75);
  eq(durationFromTimes('23:30', '00:30'), 60);
  eq(durationFromTimes('', '09:00'), null);
});
