import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gesturesOn, openApplications, stateOf, subjectOf } from '../src/accounts.ts';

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

const every = ['users.create', 'users.recover', 'users.block'];

test('an account is offered what applies to it as it is, and nothing else', () => {
  const jane = { ...account, emailVerified: true, mfaEnabled: true };
  assert.deepEqual(gesturesOn(jane, every, now), ['password', 'secondFactor', 'signOut', 'block']);
  assert.deepEqual(gesturesOn({ ...jane, emailVerified: false, mfaEnabled: false }, every, now), ['signOut', 'block']);
  assert.deepEqual(gesturesOn({ ...jane, isActivated: false, emailVerified: false, mfaEnabled: false }, every, now), ['activation', 'block']);
  assert.deepEqual(gesturesOn({ ...jane, isEnabled: false, mfaEnabled: false }, every, now), ['unblock']);
  assert.ok(gesturesOn({ ...jane, blockedUntil: '2026-12-30T12:05:00Z' }, every, now).includes('unlock'));
});

test('a gesture is offered to who may do it', () => {
  assert.deepEqual(gesturesOn({ ...account, emailVerified: true, mfaEnabled: true }, ['users.block'], now), ['block']);
  assert.deepEqual(gesturesOn({ ...account, emailVerified: true, mfaEnabled: true }, ['users.read'], now), []);
});

test('the registry knows a person without the hyphens of their account', () => {
  assert.equal(subjectOf('6F9619FF-8B86-D011-B42D-00CF4FC964FF'), '6f9619ff8b86d011b42d00cf4fc964ff');
});

test('an application open is told once, by its last access', () => {
  const access = (clientName, createdAt) => ({ authorizationId: createdAt, clientName, createdAt });
  const shown = openApplications([
    access('Administration', '2026-12-30T12:10:00Z'),
    access('Bureau', '2026-12-30T12:05:00.5+00:00'),
    access('Administration', '2026-12-30T12:20:00Z'),
  ]);
  assert.deepEqual(shown.map(({ clientName, createdAt }) => [clientName, createdAt]).sort(), [
    ['Administration', '2026-12-30T12:20:00Z'],
    ['Bureau', '2026-12-30T12:05:00.5+00:00'],
  ]);
});
