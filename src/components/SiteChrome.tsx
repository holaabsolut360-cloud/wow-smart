import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import Logo from './Logo';
import { PRODUCT_LINKS, RUBRO_LINKS, TRIAL_HREF } from '../content/links';

export function SiteHeader() {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div className="h-16 md:h-20 max-w-6xl mx-auto px-4 md:px-6 flex items-center justify-between gap-3">
        <Link to="/" className="shrink-0" aria-label="WowSmart, inicio"><Logo size="sm" /></Link>
        <nav className="flex items-center gap-2 sm:gap-4 text-sm font-semibold">
          <Link to="/precios" className="text-slate-700 hover:text-indigo-600">Precios</Link>
          <Link to="/blog" className="hidden sm:inline text-slate-700 hover:text-indigo-600">Guías</Link>
          <Link to="/auth" data-ws-auth="label" className="text-slate-700 hover:text-indigo-600">Ingresar</Link>
          <Link to={TRIAL_HREF} className="bg-indigo-600 text-white px-3 sm:px-4 py-2 rounded-full hover:bg-indigo-700 shadow-sm">
            Prueba gratis
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function TrialBanner({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      to={TRIAL_HREF}
      className={`inline-flex items-center justify-center rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold hover:bg-emerald-100 ${compact ? 'text-xs px-3 py-1.5' : 'text-sm px-4 py-2'}`}
    >
      15 días gratis, sin tarjeta
    </Link>
  );
}

export function TrialCta({ title = 'Prueba 15 días gratis, sin tarjeta' }: { title?: string }) {
  return (
    <aside className="rounded-2xl bg-indigo-600 text-white p-6 md:p-8 flex flex-col md:flex-row md:items-center gap-4 justify-between">
      <div>
        <p className="text-xl font-extrabold tracking-tight">{title}</p>
        <p className="text-indigo-100 text-sm mt-1">Sin comisión por venta. La prueba empieza cuando creas tu negocio. No es un plan gratis para siempre.</p>
      </div>
      <Link to={TRIAL_HREF} className="shrink-0 text-center px-5 py-3 rounded-xl bg-white text-indigo-700 font-bold hover:bg-indigo-50">
        Crear mi prueba
      </Link>
    </aside>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-[#0b0014] text-slate-300 py-12 px-6 md:px-10">
      <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
        <div>
          <h2 className="text-fuchsia-500 font-bold text-lg mb-4">Producto</h2>
          <ul className="space-y-2 text-sm">
            {PRODUCT_LINKS.map(link => (
              <li key={link.href}><Link to={link.href} className="hover:text-fuchsia-400">{link.label}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-fuchsia-500 font-bold text-lg mb-4">Para tu negocio</h2>
          <ul className="space-y-2 text-sm">
            {RUBRO_LINKS.map(link => (
              <li key={link.href}><Link to={link.href} className="hover:text-fuchsia-400">{link.label}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-fuchsia-500 font-bold text-lg mb-4">Enlaces legales</h2>
          <ul className="space-y-2 text-sm">
            <li><Link to="/terminos" className="hover:text-fuchsia-400">Términos y Condiciones</Link></li>
            <li><Link to="/privacidad" className="hover:text-fuchsia-400">Política de Privacidad</Link></li>
            <li><Link to="/legal" className="hover:text-fuchsia-400">Aviso Legal</Link></li>
            <li><Link to="/cookies" className="hover:text-fuchsia-400">Política de Cookies</Link></li>
            <li><Link to="/reclamaciones" className="hover:text-fuchsia-400">Libro de Reclamaciones</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="text-fuchsia-500 font-bold text-lg mb-4">Contacto</h2>
          <ul className="space-y-3 text-sm">
            <li className="flex items-center gap-2"><Phone className="w-4 h-4 text-slate-400" /> 901 345 791</li>
            <li className="flex items-center gap-2"><Mail className="w-4 h-4 text-slate-400" /> ventas@wow-smart.com</li>
            <li className="flex items-center gap-2"><MapPin className="w-4 h-4 text-slate-400" /> Perú, Lima</li>
          </ul>
        </div>
      </div>
      <div className="max-w-6xl mx-auto mt-12 pt-8 border-t border-white/10 text-center text-xs text-slate-400">
        Copyright © 2026 ABSOLUT360 WOW SACS | RUC: 20613616978
      </div>
    </footer>
  );
}
