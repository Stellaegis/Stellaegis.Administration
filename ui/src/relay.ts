import type { Api } from './api';

export type Security = 'none' | 'startTls' | 'sslOnConnect';
export type Authentication = 'basic' | 'clientCert' | 'none';
export type SenderPolicy = 'domainAuthorized' | 'mailboxBound' | 'ipUnrestricted';
export type Mismatch = 'degrade' | 'reject';

type Address = { address: string; name?: string | null };

/** One way out, as `messaging/config` writes it. */
export type Transport = {
  host: string;
  port: number;
  security: Security;
  auth: Authentication;
  fromPolicy?: { kind: SenderPolicy; domains: string[] } | null;
  defaultFrom?: Address | null;
  envelopeFrom?: string | null;
  onFromMismatch: Mismatch;
  /** A secret stored comes back masked, never as it is. */
  credentials?: { username?: string | null; password?: string | null; certificatePfxBase64?: string | null; certificatePassword?: string | null } | null;
};

export type RelayConfig = { transports: Record<string, Transport>; fromAddresses: unknown[]; defaultFrom?: Address | null };

/** `GET messaging/config`: the relay, and whether it is set here or deployed with the host. */
export type Relay = { editable: boolean; config: RelayConfig | null };

export type TrialResult = { outcome: 'accepted' | 'refused' | 'unreachable' | 'noAnswer'; from: Address; answer?: string | null };

export const readRelay = (api: Api, signal: AbortSignal) => api.get<Relay>('/messaging/config', signal);
export const saveRelay = (api: Api, config: RelayConfig) => api.put('/messaging/config', config);
export const removeRelay = (api: Api) => api.delete('/messaging/config');
export const tryRelay = (api: Api, to: string) => api.post<TrialResult>('/messaging/config/trial', { to });

/** What the screen edits: the transport every mail takes unless it names another. The secrets are what was typed, never what is stored. */
export type RelayForm = {
  host: string;
  port: string;
  security: Security;
  auth: Authentication;
  username: string;
  password: string;
  certificate: string;
  certificatePassword: string;
  senderAddress: string;
  senderName: string;
  policy: SenderPolicy;
  domains: string;
  mismatch: Mismatch;
  returnAddress: string;
};

const PORTS: Record<Security, string> = { startTls: '587', sslOnConnect: '465', none: '25' };

export function formOf(config: RelayConfig | null): RelayForm {
  const transport = config?.transports.default;
  const sender = transport?.defaultFrom ?? config?.defaultFrom;
  return {
    host: transport?.host ?? '',
    port: String(transport?.port ?? PORTS.startTls),
    security: transport?.security ?? 'startTls',
    auth: transport?.auth ?? 'basic',
    username: transport?.credentials?.username ?? '',
    password: '',
    certificate: '',
    certificatePassword: '',
    senderAddress: sender?.address ?? '',
    senderName: sender?.name ?? '',
    // Without a policy, a relay takes any sender: a configuration that says none is shown as it behaves.
    policy: transport ? (transport.fromPolicy?.kind ?? 'ipUnrestricted') : 'domainAuthorized',
    domains: (transport?.fromPolicy?.domains ?? []).join(', '),
    mismatch: transport?.onFromMismatch ?? 'degrade',
    returnAddress: transport?.envelopeFrom ?? '',
  };
}

/** Another security, and its usual port when the port was the usual one of the former. */
export function withSecurity(form: RelayForm, security: Security): RelayForm {
  return { ...form, security, port: form.port.trim() === PORTS[form.security] ? PORTS[security] : form.port };
}

export const domainOf = (address: string) => /@([^@\s]+)$/.exec(address.trim())?.[1]?.toLowerCase() ?? '';

/** The domains typed, or that of the sender when there is none. */
export function domainsOf(form: RelayForm): string[] {
  const typed = form.domains.split(/[\s,;]+/).map((domain) => domain.replace(/^@/, '').toLowerCase()).filter(Boolean);
  const own = domainOf(form.senderAddress);
  return typed.length > 0 ? [...new Set(typed)] : own ? [own] : [];
}

/** Whether the password stored was given for this server: another one does not receive it, and it is typed again. */
export function keepsPassword(form: RelayForm, stored: RelayConfig | null): boolean {
  const transport = stored?.transports.default;
  return Boolean(transport?.credentials?.password)
    && transport?.host.toLowerCase() === form.host.trim().toLowerCase()
    && transport.port === Number(form.port)
    && transport.security === form.security;
}

export type Fault = 'host' | 'port' | 'username' | 'password' | 'certificate' | 'senderAddress' | 'senderDomain' | 'returnAddress';

const isAddress = (value: string) => /^[^\s@<>,;]+@[^\s@<>,;]+$/.test(value.trim());

/** What keeps the form from being saved. The routes check again. */
export function faultsOf(form: RelayForm, stored: RelayConfig | null): Set<Fault> {
  const faults = new Set<Fault>();
  if (!/^[^\s:/@]+$/.test(form.host.trim()) && !/^[0-9a-f:]+$/i.test(form.host.trim())) {
    faults.add('host');
  }
  const port = Number(form.port);
  if (!form.port.trim() || !Number.isInteger(port) || port < 1 || port > 65535) {
    faults.add('port');
  }
  if (form.auth === 'basic') {
    if (!form.username.trim()) {
      faults.add('username');
    }
    if (!form.password && !keepsPassword(form, stored)) {
      faults.add('password');
    }
  }
  if (form.auth === 'clientCert' && !form.certificate && !stored?.transports.default?.credentials?.certificatePfxBase64) {
    faults.add('certificate');
  }
  if (!isAddress(form.senderAddress)) {
    faults.add('senderAddress');
  } else if (form.policy === 'domainAuthorized' && !domainsOf(form).includes(domainOf(form.senderAddress))) {
    faults.add('senderDomain');
  }
  if (form.returnAddress.trim() && !isAddress(form.returnAddress)) {
    faults.add('returnAddress');
  }
  return faults;
}

/** The configuration to save: the transport of the form, and everything else as it was read. */
export function configOf(form: RelayForm, stored: RelayConfig | null): RelayConfig {
  const former = stored?.transports.default?.credentials;
  const credentials =
    form.auth === 'basic'
      ? { username: form.username.trim(), password: form.password || (keepsPassword(form, stored) ? former?.password : undefined) }
      : form.auth === 'clientCert'
        ? {
            certificatePfxBase64: form.certificate || former?.certificatePfxBase64,
            // The password of the file goes with the file: a new one without a password does not take the former's.
            certificatePassword: form.certificatePassword || (form.certificate ? undefined : former?.certificatePassword),
          }
        : undefined;
  return {
    ...stored,
    fromAddresses: stored?.fromAddresses ?? [],
    transports: {
      ...stored?.transports,
      default: {
        host: form.host.trim(),
        port: Number(form.port),
        security: form.security,
        auth: form.auth,
        credentials,
        fromPolicy: { kind: form.policy, domains: form.policy === 'domainAuthorized' ? domainsOf(form) : [] },
        defaultFrom: { address: form.senderAddress.trim(), name: form.senderName.trim() || undefined },
        envelopeFrom: form.returnAddress.trim() || undefined,
        onFromMismatch: form.mismatch,
      },
    },
  };
}

export const sameForm = (a: RelayForm, b: RelayForm) => (Object.keys(a) as (keyof RelayForm)[]).every((key) => a[key] === b[key]);
