import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import PricingTable from '../../components/PricingTable';
import { SiteFooter, SiteHeader, TrialCta } from '../../components/SiteChrome';
import { BLOG_POSTS, getDoc, type Doc } from '../../content/docs';
import { findSeoPage } from '../../seo/pages';
import { useDocumentMeta } from '../../seo/useDocumentMeta';
import NotFound from '../NotFound';

function FaqList({ faqs }: { faqs: Doc['faqs'] }) {
  return (
    <section className="mt-12">
      <h2 className="text-2xl font-extrabold text-slate-900 mb-4">Preguntas frecuentes</h2>
      <div className="space-y-3">
        {faqs.map(faq => (
          <details key={faq.q} className="group bg-white rounded-2xl border border-slate-200 p-5 shadow-sm open:border-indigo-300">
            <summary className="font-bold text-slate-800 cursor-pointer list-none flex justify-between gap-4">
              {faq.q}
              <span className="text-indigo-600 group-open:rotate-180 transition-transform" aria-hidden="true">⌄</span>
            </summary>
            <p className="text-slate-600 mt-3 leading-relaxed">{faq.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Article({ doc }: { doc: Doc }) {
  return (
    <article className={`${doc.path === '/precios' ? 'max-w-6xl' : 'max-w-3xl'} mx-auto px-4 py-10 md:py-14`}>
      <div className={doc.path === '/precios' ? 'max-w-3xl' : undefined}>
      <p className="text-xs font-bold uppercase tracking-widest text-indigo-600 mb-3">{doc.kicker}</p>
      <h1 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 leading-tight">{doc.h1}</h1>
      <p className="mt-5 text-lg text-slate-600 leading-relaxed">{doc.lede}</p>
      <div className="mt-8"><TrialCta /></div>
      {doc.sections.map(section => (
        <section key={section.h2} className="mt-10">
          <h2 className="text-2xl font-extrabold text-slate-900 mb-3">{section.h2}</h2>
          {section.paragraphs.map(paragraph => (
            <p key={paragraph.slice(0, 48)} className="text-slate-600 leading-relaxed mb-4">{paragraph}</p>
          ))}
          {section.bullets && (
            <ul className="list-disc pl-5 space-y-2 text-slate-700">
              {section.bullets.map(item => <li key={item}>{item}</li>)}
            </ul>
          )}
        </section>
      ))}
      </div>
      {doc.path === '/precios' && (
        <div className="mt-12 -mx-4">
          <PricingTable />
        </div>
      )}
      <FaqList faqs={doc.faqs} />
      <nav className="mt-12" aria-label="Páginas relacionadas">
        <h2 className="text-lg font-extrabold text-slate-900 mb-3">Sigue con</h2>
        <ul className="flex flex-wrap gap-2">
          {doc.related.map(link => (
            <li key={link.href}>
              <Link to={link.href} className="inline-block px-4 py-2 rounded-full bg-white border border-slate-200 text-sm font-semibold text-indigo-700 hover:border-indigo-300">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-10"><TrialCta /></div>
    </article>
  );
}

function BlogIndex() {
  return (
    <article className="max-w-3xl mx-auto px-4 py-10 md:py-14">
      <p className="text-xs font-bold uppercase tracking-widest text-indigo-600 mb-3">Blog</p>
      <h1 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900">Guías para vender y ordenar tu negocio</h1>
      <p className="mt-5 text-lg text-slate-600 leading-relaxed">
        Textos prácticos para bodegas, tiendas y restaurantes en Perú. Explican cómo llevar las ventas, cómo publicar un catálogo y cómo cobrar con Yape o Plin. No inventan funciones: si WowSmart no emite boleta electrónica de SUNAT, la guía lo dice.
      </p>
      <div className="mt-8 space-y-4">
        {BLOG_POSTS.map(post => (
          <Link key={post.path} to={post.path} className="block bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:border-indigo-300">
            <h2 className="text-xl font-extrabold text-slate-900">{post.h1}</h2>
            <p className="text-slate-600 mt-2 leading-relaxed">{post.lede}</p>
            <span className="inline-block mt-3 text-sm font-bold text-indigo-700">Leer la guía</span>
          </Link>
        ))}
      </div>
      <div className="mt-10"><TrialCta /></div>
    </article>
  );
}

export default function MarketingPage({ path }: { path: string }) {
  const seo = findSeoPage(path);
  const doc = path === '/blog' ? undefined : getDoc(path);
  const missing = path !== '/blog' && !doc;
  useDocumentMeta({
    title: seo?.title || 'Página no encontrada | WowSmart',
    description: seo?.description,
    canonicalPath: path,
    robots: missing ? 'noindex,nofollow' : 'index,follow',
  });
  if (missing) return <NotFound />;

  let body: ReactNode;
  if (path === '/blog') body = <BlogIndex />;
  else body = <Article doc={doc!} />;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col">
      <SiteHeader />
      <main className="flex-1">{body}</main>
      <SiteFooter />
    </div>
  );
}
