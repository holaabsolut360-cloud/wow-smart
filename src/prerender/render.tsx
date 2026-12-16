import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import Landing from '../pages/Landing';
import MarketingPage from '../pages/marketing/MarketingPage';
import NotFound from '../pages/NotFound';
import Terms from '../pages/Terms';
import PrivacyPolicy from '../pages/PrivacyPolicy';
import LegalNotice from '../pages/LegalNotice';
import CookiesPolicy from '../pages/CookiesPolicy';
import ComplaintsBook from '../pages/ComplaintsBook';

const LEGAL: Record<string, () => ReactNode> = {
  '/terminos': () => <Terms />,
  '/privacidad': () => <PrivacyPolicy />,
  '/legal': () => <LegalNotice />,
  '/cookies': () => <CookiesPolicy />,
  '/reclamaciones': () => <ComplaintsBook />,
};

export function renderPublic(urlPath: string): string {
  const path = urlPath.split('?')[0] || '/';
  let node: ReactNode;
  if (path === '/') node = <Landing />;
  else if (path === '/404') node = <NotFound />;
  else if (LEGAL[path]) node = LEGAL[path]();
  else node = <MarketingPage path={path} />;

  return renderToString(
    <MemoryRouter initialEntries={[path === '/404' ? '/pagina-que-no-existe' : path]}>
      {node}
    </MemoryRouter>,
  );
}
