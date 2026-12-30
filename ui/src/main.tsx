import { Button, RendererProvider, Spinner, createDOMRenderer } from '@fluentui/react-components';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Api } from './api';
import { App } from './App';
import { Appearance } from './Appearance';
import { readHost } from './host';
import { NoticePage } from './Notice';
import { Session } from './session';
import { TextsContext, languageOf, textsIn } from './texts';

const host = readHost();
const session = new Session(host);
const renderer = createDOMRenderer(document, { styleElementAttributes: { nonce: host.nonce } });
const root = createRoot(document.getElementById('root')!);

// The language of the page is the one the host chose for the request, until the account says its own.
let language = languageOf(document.documentElement.lang);

function show(content: ReactNode) {
  document.documentElement.lang = language;
  root.render(
    <StrictMode>
      <RendererProvider renderer={renderer} targetDocument={document}>
        <TextsContext value={textsIn(language)}>
          <Appearance accent={host.accentColor}>{content}</Appearance>
        </TextsContext>
      </RendererProvider>
    </StrictMode>,
  );
}

show(<Spinner label={textsIn(language).opening} />);
try {
  const user = await session.open();
  language = languageOf(user.profile.locale, language);
  show(<App host={host} session={session} api={new Api(host, session)} user={user} />);
} catch (error) {
  // The issuer refused, or this address was opened without a sign-in under way. The start, not this address: it would
  // fail the same way.
  const texts = textsIn(language);
  show(
    <NoticePage title={texts.failedTitle} body={texts.failedBody} detail={error instanceof Error ? error.message : String(error)}>
      <Button appearance="primary" onClick={() => window.location.replace(host.basePath)}>{texts.retry}</Button>
    </NoticePage>,
  );
}
