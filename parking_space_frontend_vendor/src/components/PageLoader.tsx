import { useEffect, useState } from 'react';
import { Box, CircularProgress } from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';

/**
 * Shown while a page's code downloads. Stays invisible for the first 200 ms so
 * fast loads don't flash a spinner.
 */
export const PageLoader = () => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 200);
    return () => clearTimeout(t);
  }, []);
  return (
    <DesignSystemProvider mode="light">
      <Box
        role="status"
        aria-live="polite"
        sx={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          minHeight: '50vh',
        }}
      >
        {show && <CircularProgress size={32} thickness={4} />}
        <Box component="span" sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
          Loading
        </Box>
      </Box>
    </DesignSystemProvider>
  );
};
