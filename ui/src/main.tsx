import { Button, FluentProvider, RendererProvider, Spinner, createDOMRenderer, webLightTheme } from '@fluentui/react-components';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Api } from './api';
import { App } from './App';
import { readHost } from './host';
import { Notice } from './Notice';
import { Session } from './session';
import { texts } from './texts';

const host = readHost();
const session = new Session(host);
const renderer = createDOMRenderer(document, { styleElementAttributes: { nonce: host.nonce } });
const root = createRoot(document.getElementById('root')!);

function show(content: ReactNode) {
  root.render(
    <StrictMode>
      <RendererProvider renderer={renderer} targetDocument={document}>
        <FluentProvider theme={webLightTheme}>{content}</FluentProvider>
      </RendererProvider>
    </StrictMode>,
  );
}

show(<Spinner label={texts.opening} />);
try {
  const user = await session.open();
  show(<App session={session} api={new Api(host, session)} user={user} />);
} catch (error) {
  // The issuer refused, or this address was opened without a sign-in under way. The start, not this address: it would
  // fail the same way.
  show(
    <Notice title={texts.failedTitle} body={texts.failedBody} detail={error instanceof Error ? error.message : String(error)}>
      <Button appearance="primary" onClick={() => window.location.replace(host.basePath)}>{texts.retry}</Button>
    </Notice>,
  );
}
