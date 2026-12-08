import type { ReactNode } from 'react';

type Props = { code: number | string; title: string; message: string; children?: ReactNode };

// One page for every error. Unstyled on purpose: design it with .error-page, .error-code in theme.css.
// Messages are fixed text; never show error details, stack traces or the requested URL here.
export default function ErrorPage({ code, title, message, children }: Props) {
  return (
    <main id="content" className="page error-page">
      <p className="error-code">{code}</p>
      <h1>{title}</h1>
      <p>{message}</p>
      {children ?? <p><a href="/">Back to the home page</a></p>}
    </main>
  );
}
