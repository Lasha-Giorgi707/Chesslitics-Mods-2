// Privacy / Terms / Refunds, rendered from content/legal/*.md (first-party files, bundled at build time).
// Lazy-loaded, so `marked` and the texts stay out of the home page bundle.
import { marked } from 'marked';
import { useMemo } from 'react';
import privacy from '../../../content/legal/privacy.md?raw';
import refunds from '../../../content/legal/refunds.md?raw';
import terms from '../../../content/legal/terms.md?raw';
import { useTitle } from '../ui';

const DOCS = {
  privacy: { title: 'Privacy Policy', md: privacy },
  terms: { title: 'Terms of Service', md: terms },
  refunds: { title: 'Refund Policy', md: refunds },
} as const;

export default function LegalPage({ doc }: { doc: keyof typeof DOCS }) {
  const { title, md } = DOCS[doc];
  useTitle(title);
  const html = useMemo(() => marked.parse(md, { async: false }), [md]);
  return (
    <div className="page">
      <article className="prose" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
