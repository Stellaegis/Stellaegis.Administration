import assert from 'node:assert/strict';
import { test } from 'node:test';
import { configOf, domainsOf, faultsOf, formOf, keepsPassword, sameForm, withSecurity } from '../src/relay.ts';

const masked = '••••••••';
const stored = {
  transports: {
    default: {
      host: 'smtp.example.test',
      port: 587,
      security: 'startTls',
      auth: 'basic',
      onFromMismatch: 'degrade',
      credentials: { username: 'user', password: masked },
      fromPolicy: { kind: 'domainAuthorized', domains: ['example.test'] },
      defaultFrom: { address: 'noreply@example.test', name: 'Example' },
    },
    other: { host: 'other.example.test' },
  },
  fromAddresses: [{ address: 'billing@example.test', transport: 'other' }],
};

test('a relay read and saved unchanged is the same relay', () => {
  const config = configOf(formOf(stored), stored);
  assert.deepEqual(JSON.parse(JSON.stringify(config)), stored);
  assert.equal(faultsOf(formOf(stored), stored).size, 0);
});

test('a relay to set asks for its server, its account and its sender', () => {
  const form = formOf(null);
  assert.deepEqual([...faultsOf(form, null)].sort(), ['host', 'password', 'senderAddress', 'username']);
  assert.equal(form.port, '587');
});

test('another server, port or security asks for the password again, and never sends the mask in its place', () => {
  for (const change of [{ host: 'elsewhere.test' }, { port: '2525' }, { security: 'none' }]) {
    const form = { ...formOf(stored), ...change };
    assert.equal(keepsPassword(form, stored), false);
    assert.deepEqual([...faultsOf(form, stored)], ['password']);
    assert.equal(configOf(form, stored).transports.default.credentials.password, undefined);
    assert.equal(faultsOf({ ...form, password: 'new' }, stored).size, 0);
  }
  assert.equal(keepsPassword({ ...formOf(stored), host: ' SMTP.example.test ' }, stored), true);
});

test('the port follows the security while it is the usual one', () => {
  assert.equal(withSecurity(formOf(null), 'sslOnConnect').port, '465');
  assert.equal(withSecurity({ ...formOf(null), port: '2525' }, 'sslOnConnect').port, '2525');
});

test('the domain of the sender is taken when none is typed, and has to be among those typed', () => {
  const form = { ...formOf(stored), domains: '' };
  assert.deepEqual(domainsOf(form), ['example.test']);
  assert.deepEqual(domainsOf({ ...form, domains: '@One.test; two.test two.test' }), ['one.test', 'two.test']);
  assert.deepEqual([...faultsOf({ ...form, domains: 'one.test' }, stored)], ['senderDomain']);
  assert.equal(faultsOf({ ...form, domains: 'one.test', policy: 'ipUnrestricted' }, stored).size, 0);
});

test('what is not a server, a port or an address is said', () => {
  for (const [field, value, fault] of [
    ['host', 'smtp.example.test:587', 'host'], ['host', 'https://smtp.example.test', 'host'], ['port', '0', 'port'], ['port', '58.7', 'port'], ['port', '', 'port'],
    ['senderAddress', 'Jane <jane@example.test>', 'senderAddress'], ['returnAddress', 'bounces', 'returnAddress'],
  ]) {
    assert.ok(faultsOf({ ...formOf(stored), [field]: value, password: 'typed' }, stored).has(fault), `${field}: ${value}`);
  }
  assert.ok(!faultsOf({ ...formOf(stored), host: '2001:db8::25', password: 'typed' }, stored).has('host'));
});

test('a new certificate does not take the password of the former', () => {
  const withCertificate = JSON.parse(JSON.stringify(stored));
  withCertificate.transports.default.auth = 'clientCert';
  withCertificate.transports.default.credentials = { certificatePfxBase64: masked, certificatePassword: masked };
  const form = formOf(withCertificate);
  assert.equal(faultsOf(form, withCertificate).size, 0);
  assert.equal(configOf(form, withCertificate).transports.default.credentials.certificatePassword, masked);
  assert.equal(configOf({ ...form, certificate: 'AAAA' }, withCertificate).transports.default.credentials.certificatePassword, undefined);
});

test('a form changed is told from the one read', () => {
  assert.ok(sameForm(formOf(stored), formOf(stored)));
  assert.ok(!sameForm(formOf(stored), { ...formOf(stored), senderName: 'Other' }));
});
