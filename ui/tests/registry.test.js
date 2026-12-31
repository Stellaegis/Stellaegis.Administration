import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codeFrom, gesturesOnCompartment, isCode } from '../src/registry.ts';

const every = ['compartments.rename', 'compartments.suspend', 'compartments.terminate', 'ownership.designate', 'ownership.rescue', 'directory.read'];

test('a compartment is offered what applies to it as it is, and nothing else', () => {
  assert.deepEqual(gesturesOnCompartment({ status: 'active', owner: null }, every), ['rename', 'designate', 'suspend', 'terminate']);
  assert.deepEqual(gesturesOnCompartment({ status: 'suspended', owner: 'a' }, every), ['rename', 'replace', 'resume', 'terminate']);
  assert.deepEqual(gesturesOnCompartment({ status: 'terminated', owner: 'a' }, every), []);
});

test('a gesture is offered to who may do it, and may read what it chooses from', () => {
  assert.deepEqual(gesturesOnCompartment({ status: 'active', owner: null }, ['compartments.suspend', 'ownership.designate']), ['suspend']);
  assert.deepEqual(gesturesOnCompartment({ status: 'active', owner: 'a' }, ['compartments.read']), []);
});

test('the code a name suggests is one the registry takes', () => {
  for (const [name, code] of [
    ['Société Dupont & Fils', 'societe-dupont-fils'],
    ['  3M France  ', 'm-france'],
    ['Cœur d’Alsace', 'coeur-d-alsace'],
    [`${'long '.repeat(20)}`, 'long-long-long-long-long-long-long-long-long-long-long-long-lon'],
  ]) {
    assert.equal(codeFrom(name), code);
    assert.ok(isCode(code), code);
  }
  assert.equal(codeFrom('日本'), '');
});

test('a code out of the grammar is refused before it is sent', () => {
  for (const code of ['', 'ab', '3acme', 'acme-', 'ac--me', 'Acme', 'acmé', 'a'.repeat(64)]) {
    assert.equal(isCode(code), false, code);
  }
  assert.ok(isCode('abc'));
  assert.ok(isCode('a'.repeat(63)));
});
