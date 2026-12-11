import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatBirthDateInput,
  isAtLeast18,
  parseBirthDate,
  validateAdultBirthDate,
} from '../auth-validation.ts';

const REFERENCE_TODAY = new Date(2026, 11, 11); // 2026-12-11 (month is 0-indexed)

test('validateAdultBirthDate rejects one day younger than 18', () => {
  const result = validateAdultBirthDate('12.12.2008', REFERENCE_TODAY);
  assert.equal(result.isoDate, null);
  assert.ok(result.error?.includes('18'));
});

test('validateAdultBirthDate accepts exact 18th birthday', () => {
  const result = validateAdultBirthDate('11.12.2008', REFERENCE_TODAY);
  assert.equal(result.error, null);
  assert.equal(result.isoDate, '2008-12-11');
});

test('validateAdultBirthDate accepts older than 18', () => {
  const result = validateAdultBirthDate('15.05.2000', REFERENCE_TODAY);
  assert.equal(result.error, null);
  assert.equal(result.isoDate, '2000-05-15');
});

test('validateAdultBirthDate rejects invalid or missing birth dates', () => {
  for (const invalid of ['', '   ', '30.02.2005', '29.02.2001', '32.01.2000', '15/05/2000', '31.12.1899']) {
    const result = validateAdultBirthDate(invalid, REFERENCE_TODAY);
    assert.equal(result.isoDate, null, `Expected null isoDate for "${invalid}"`);
    assert.ok(result.error, `Expected error for "${invalid}"`);
  }
});

test('validateAdultBirthDate rejects future birth dates', () => {
  for (const future of ['12.12.2026', '01.01.2027']) {
    const result = validateAdultBirthDate(future, REFERENCE_TODAY);
    assert.equal(result.isoDate, null);
    assert.equal(result.error, 'Doğum tarihi gelecekte bir tarih olamaz.');
  }
});

test('formatBirthDateInput inserts dots as DD.MM.YYYY', () => {
  assert.equal(formatBirthDateInput('11122008'), '11.12.2008');
  assert.equal(formatBirthDateInput('11a12b200899'), '11.12.2008');
  assert.equal(formatBirthDateInput('111'), '11.1');
});

test('parseBirthDate and isAtLeast18 evaluate day, month, and year accurately', () => {
  assert.deepEqual(parseBirthDate('29.02.2004'), { year: 2004, month: 2, day: 29 });
  assert.equal(parseBirthDate('29.02.2003'), null);
  assert.equal(isAtLeast18({ year: 2008, month: 12, day: 11 }, { year: 2026, month: 12, day: 11 }), true);
  assert.equal(isAtLeast18({ year: 2008, month: 12, day: 12 }, { year: 2026, month: 12, day: 11 }), false);
});
