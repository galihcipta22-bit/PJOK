import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  const isBrowserExtensionNoise = (
    message: unknown,
    filename?: string,
    stack?: string
  ) => {
    const msg = String(message ?? '');
    const src = String(filename ?? '');
    const stk = String(stack ?? '');
    return (
      src.startsWith('chrome-extension://') ||
      src.startsWith('moz-extension://') ||
      stk.includes('chrome-extension://') ||
      stk.includes('moz-extension://') ||
      msg.includes('Failed to connect to MetaMask')
    );
  };

  window.addEventListener(
    'error',
    (event) => {
      const err = event.error as
        | { message?: unknown; stack?: string }
        | undefined;
      if (
        isBrowserExtensionNoise(
          event.message || err?.message,
          event.filename,
          err?.stack
        )
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );

  window.addEventListener(
    'unhandledrejection',
    (event) => {
      const reason = event.reason as
        | { message?: unknown; stack?: string }
        | string
        | undefined;
      const msg =
        typeof reason === 'object' && reason !== null
          ? reason.message
          : reason;
      const stack =
        typeof reason === 'object' && reason !== null ? reason.stack : '';
      if (isBrowserExtensionNoise(msg, undefined, stack)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
}

createRoot(document.getElementById('root')!).render(<App />);
