import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeComplaintDescriptionInput } from '../utils/complaintDescription.js';

test('normalizes supported category and reporter-provided details', () => {
  assert.deepEqual(
    normalizeComplaintDescriptionInput({
      category: 'overflowing-public-dustbins',
      title: '  Bin overflowing  ',
      additionalInfo: '  Near the bus stop  ',
    }),
    {
      value: {
        category: 'Overflowing Public Dustbins',
        title: 'Bin overflowing',
        description: '',
        additionalInfo: 'Near the bus stop',
      },
    }
  );
});

test('rejects unsupported categories and empty details', () => {
  assert.match(
    normalizeComplaintDescriptionInput({ category: 'unknown', title: 'A report' }).error,
    /supported complaint category/
  );
  assert.match(
    normalizeComplaintDescriptionInput({ category: 'road' }).error,
    /short observation/
  );
});

test('rejects overlong or non-text reporter details', () => {
  const maxLengthDescription = normalizeComplaintDescriptionInput({
    category: 'road',
    description: 'x'.repeat(1000),
  });
  assert.equal(maxLengthDescription.value.description.length, 1000);

  assert.match(
    normalizeComplaintDescriptionInput({
      category: 'road',
      description: 'x'.repeat(1001),
    }).error,
    /1000 characters/
  );
  assert.match(
    normalizeComplaintDescriptionInput({
      category: 'road',
      title: 7,
    }).error,
    /must be text/
  );
});
