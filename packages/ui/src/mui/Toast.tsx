import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Snackbar, Alert, type AlertColor } from '@mui/material';

interface ToastState {
  open: boolean;
  message: string;
  severity: AlertColor;
  duration: number;
}
interface ToastContextValue {
  show: (message: string, opts?: { severity?: AlertColor; duration?: number }) => void;
  success: (message: string, duration?: number) => void;
  error:   (message: string, duration?: number) => void;
  warning: (message: string, duration?: number) => void;
  info:    (message: string, duration?: number) => void;
}

const Ctx = createContext<ToastContextValue | null>(null);

/**
 * Wrap the app in `<ToastProvider>` once, then call `useToast()` from any
 * component. Fires a single bottom-center Snackbar at a time (newer calls
 * replace older ones — for most CRUD apps this is the right default).
 */
export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<ToastState>({
    open: false, message: '', severity: 'info', duration: 4000,
  });

  const show = useCallback((message: string, opts?: { severity?: AlertColor; duration?: number }) => {
    setState({ open: true, message, severity: opts?.severity ?? 'info', duration: opts?.duration ?? 4000 });
  }, []);

  const value = useMemo<ToastContextValue>(() => ({
    show,
    success: (m, d) => show(m, { severity: 'success', duration: d }),
    error:   (m, d) => show(m, { severity: 'error',   duration: d }),
    warning: (m, d) => show(m, { severity: 'warning', duration: d }),
    info:    (m, d) => show(m, { severity: 'info',    duration: d }),
  }), [show]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <Snackbar
        open={state.open}
        autoHideDuration={state.duration}
        onClose={() => setState((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={state.severity}
          variant="filled"
          onClose={() => setState((s) => ({ ...s, open: false }))}
          sx={{ borderRadius: 2, boxShadow: '0 8px 24px rgba(15, 23, 42, 0.15)' }}
        >
          {state.message}
        </Alert>
      </Snackbar>
    </Ctx.Provider>
  );
};

/** Access the toast API from anywhere inside <ToastProvider>. */
export const useToast = (): ToastContextValue => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
};
