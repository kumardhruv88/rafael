import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Step 1 placeholder: the UI shell arrives in step 2.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <p style={{ fontFamily: 'monospace', padding: 24 }}>VAYU: simulation core ready. UI coming in step 2.</p>
  </StrictMode>,
);
