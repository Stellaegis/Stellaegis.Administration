import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stateOf } from '../src/accounts.ts';

const now = new Date('2026-12-30T12:00:00Z');
const account = { isEnabled: true, isActivated: true, blockedUntil: null };

test('the state shown is the most serious one', () => {
  assert.equal(stateOf(account, now), 'active');
  assert.equal(stateOf({ ...account, isActivated: false }, now), 'awaitingActivation');
  assert.equal(stateOf({ ...account, blockedUntil: '2026-12-30T12:05:00Z' }, now), 'locked');
  assert.equal(stateOf({ ...account, isEnabled: false, isActivated: false, blockedUntil: '2026-12-30T12:05:00Z' }, now), 'blocked');
});

test('a lockout that has run out is not shown', () => {
  assert.equal(stateOf({ ...account, blockedUntil: '2026-12-30T11:55:00Z' }, now), 'active');
});
