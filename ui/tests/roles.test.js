import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isReadable } from '../src/request.ts';
import { byApplication, changesIn, nameOfApplication, placeOf, sameAssignable, titlesOf } from '../src/roles.ts';

const applications = [
  { application: 'stellaegis', names: { en: 'Stellaegis' } },
  { application: 'payroll', names: { en: 'Payroll', fr: 'Paie' } },
  { application: 'invoicing', names: { de: 'Rechnungen' } },
];
const nameOf = (code) => nameOfApplication(code, applications, 'fr');
const role = (name, displayName, application) => ({ name, displayName, application });

test('an application is named in the language of the screens, else in English, else as it can', () => {
  assert.deepEqual(['payroll', 'stellaegis', 'invoicing', 'unknown'].map(nameOf), ['Paie', 'Stellaegis', 'Rechnungen', 'unknown']);
});

test('two roles of one title are told apart by their application, the others keep theirs', () => {
  const titles = titlesOf([role('payroll_clerk', 'Comptable', 'payroll'), role('invoicing_clerk', 'Comptable', 'invoicing'), role('clerks', 'Comptable', null), role('support', 'Support', 'stellaegis')], nameOf, 'Propriétaire');
  assert.deepEqual([...titles.values()], ['Comptable (Paie)', 'Comptable (Rechnungen)', 'Comptable (clerks)', 'Support']);
});

test('the role of the owner is named by the screens, and lends its name to no other', () => {
  const titles = titlesOf([role('owner', 'Owner', null), role('invoicing_owner', 'Owner', 'invoicing')], nameOf, 'Propriétaire');
  assert.deepEqual([...titles.values()], ['Propriétaire', 'Owner']);
});

test('the base comes first, the applications by their name, what belongs to none last', () => {
  const groups = byApplication([{ application: null }, { application: 'invoicing' }, { application: 'payroll' }, { application: 'stellaegis' }, { application: 'payroll' }], nameOf);
  assert.deepEqual(groups.map(({ application, items }) => [application, items.length]), [['stellaegis', 1], ['payroll', 2], ['invoicing', 1], [null, 1]]);
});

test('a role that is not of the platform is held in the application, in the applications, or in a compartment', () => {
  const roles = [{ application: 'stellaegis' }, { application: null }, { application: 'payroll' }];
  assert.equal(placeOf(roles, false), 'application');
  assert.equal(placeOf([...roles, { application: 'invoicing' }], false), 'applications');
  assert.equal(placeOf(roles, true), 'compartment');
});

test('a definition says what it adds and what it takes away, one operation of two applications counted twice', () => {
  const held = (application, operation) => ({ application, operation });
  const changes = changesIn([held('payroll', 'documents.read'), held('payroll', 'payslips.write')], [held('payroll', 'documents.read'), held('invoicing', 'documents.read')], nameOf);
  assert.deepEqual(changes, [
    { application: 'payroll', added: ['payslips.write'], removed: [], kept: ['documents.read'] },
    { application: 'invoicing', added: [], removed: ['documents.read'], kept: [] },
  ]);
});

test('the roles a role gives are compared whatever their order', () => {
  const assigns = (roles, compartment = 'none') => ({ compartment, platform: false, roles });
  assert.ok(sameAssignable(assigns(['a', 'b']), assigns(['b', 'a'])));
  assert.ok(!sameAssignable(assigns(['a']), assigns(['a'], 'all')));
});

test('a request whose content is not told is not agreed to on the screen', () => {
  const request = (kind, more = {}) => ({ kind, definition: null, invitation: null, ...more });
  assert.ok(isReadable(request('platform_role')));
  assert.ok(!isReadable(request('role_definition')));
  assert.ok(isReadable(request('role_definition', { definition: {} })));
  assert.ok(!isReadable(request('operator_invitation')));
  assert.ok(isReadable(request('operator_invitation', { invitation: {} })));
  assert.ok(!isReadable(request('something_new')));
});
