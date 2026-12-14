import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/saira-condensed/600.css';
import '@fontsource/saira-condensed/800.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/600.css';
import './styles/index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { ComingSoon } from './pages/ComingSoon';
import { Hangar } from './pages/Hangar';
import { MainMenu } from './pages/MainMenu';
import { Layout } from './ui/Layout';

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <MainMenu /> },
      { path: '/hangar', element: <Hangar /> },
      {
        path: '/missions',
        element: <ComingSoon title="Time Trials" step={4} description="Gate courses through the valleys, with a finish line, par times and medals." />,
      },
      {
        path: '/encyclopedia',
        element: <ComingSoon title="Encyclopedia" step={5} description="A full page for every aircraft: history, variants, specifications and cited sources." />,
      },
      {
        path: '/play',
        element: <ComingSoon title="Flight" step={3} description="Fly your selected aircraft over procedural mountains and valleys." />,
      },
      { path: '*', element: <ComingSoon title="Not found" step={0} description="This page does not exist." /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
