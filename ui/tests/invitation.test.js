import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWaiting, linkTo } from '../src/invitation.ts';
import { isOpen, isToCollect } from '../src/request.ts';
import { givenBy } from '../src/roles.ts';

const now = new Date('2026-12-30T12:00:00Z');
const later = '2027-01-06T12:00:00Z';
const earlier = '2026-12-29T12:00:00Z';

test('an invitation waits until it is accepted, withdrawn or expired', () => {
  const invitation = { acceptedAt: null, revokedAt: null, expiresAt: later };
  assert.ok(isWaiting(invitation, now));
  assert.ok(!isWaiting({ ...invitation, acceptedAt: earlier }, now));
  assert.ok(!isWaiting({ ...invitation, revokedAt: earlier }, now));
  assert.ok(!isWaiting({ ...invitation, expiresAt: earlier }, now));
});

test('a link is collected once, after the request is validated and before it expires', () => {
  const act = { invitation: { delivery: 'hand' }, validatedBy: 'x', rejectedBy: null, consumedAt: null, expiresAt: later };
  assert.ok(isToCollect(act, now) && !isOpen(act, now));
  assert.ok(!isToCollect({ ...act, validatedBy: null }, now));
  assert.ok(!isToCollect({ ...act, rejectedBy: 'x' }, now));
  assert.ok(!isToCollect({ ...act, consumedAt: earlier }, now));
  assert.ok(!isToCollect({ ...act, expiresAt: earlier }, now));
});

test('no link is collected for an invitation sent, nor for another kind of request', () => {
  const act = { validatedBy: 'x', rejectedBy: null, consumedAt: null, expiresAt: later };
  assert.ok(!isToCollect({ ...act, invitation: { delivery: 'email' } }, now));
  assert.ok(!isToCollect({ ...act, invitation: null }, now));
});

test('the roles offered are those of the platform that the roles of the caller let them give', () => {
  const role = (name, assignable = {}, scope = 'platform') => ({ name, scope, assignable: { compartment: 'none', platform: false, roles: [], ...assignable } });
  const roles = [role('super', { platform: true }), role('security', { compartment: 'all', roles: ['support', 'clerk'] }), role('support'), role('clerk', {}, 'compartment')];
  const names = (held) => givenBy(held, roles).map(({ name }) => name);
  assert.deepEqual(names(['super']), ['super', 'security', 'support']);
  assert.deepEqual(names(['security']), ['support']);
  assert.deepEqual(names(['support']), []);
});

test('the link carries the token whole', () => {
  assert.equal(linkTo('https://identity.acme.test/invitation', 'a+b/c'), 'https://identity.acme.test/invitation?token=a%2Bb%2Fc');
});
