import NextLink from 'next/link';
import { AppRenderer } from '@/components/app-renderer/AppRenderer';
import type { CountsByCollection, RecordsByNode } from '@/components/app-renderer/AppRenderer';
import { Link } from '@/components/ui/Link';
import { copy } from '@/lib/copy';
import type { AppDocumentV2, PageV2 } from '@/modules/apps/document';
import type { CanvasNode } from '@/modules/apps/node-schema';
import type { PublicFormState } from '@/modules/records/fields';
import { themeOverridesToCss } from '@/modules/canvas/style';
import { cx } from '@/components/ui/cx';
import styles from './PublicAppView.module.css';

export interface PublicAppViewProps {
  slug: string;
  document: AppDocumentV2;
  page: PageV2;
  recordsByNode?: RecordsByNode;
  countsByCollection?: CountsByCollection;
  submitAction: (state: PublicFormState, formData: FormData) => Promise<PublicFormState>;
}

function hasVisibleNavMenu(nodes: readonly CanvasNode[]): boolean {
  for (const node of nodes) {
    if (node.hidden) continue;
    if (node.type === 'navMenu') return true;
    if (hasVisibleNavMenu(node.children)) return true;
  }
  return false;
}

export function PublicAppView({
  slug,
  document,
  page,
  recordsByNode,
  countsByCollection,
  submitAction,
}: PublicAppViewProps) {
  const basePath = `/a/${slug}`;
  const showTopNav = document.pages.length > 1 && !hasVisibleNavMenu(page.nodes);

  return (
    <div
      className={styles.shell}
      data-theme={document.theme}
      style={themeOverridesToCss(document.themeOverrides, document.theme)}
    >
      {showTopNav ? (
        <header className={styles.topBar}>
          <nav className={styles.topNav} aria-label={copy.render.navLabel}>
            {document.pages.map((docPage) => {
              const href = docPage.path === '' ? basePath : `${basePath}/${docPage.path}`;
              const active = docPage.id === page.id;
              return (
                <NextLink
                  key={docPage.id}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cx(styles.topNavLink, active && styles.topNavLinkActive)}
                >
                  {docPage.title || copy.render.untitledPage}
                </NextLink>
              );
            })}
          </nav>
        </header>
      ) : null}
      <main id="main-content" className={styles.main}>
        <AppRenderer
          document={document}
          pageId={page.id}
          mode="public"
          embedded={false}
          recordsByNode={recordsByNode}
          countsByCollection={countsByCollection}
          navigation={{ mode: 'public', basePath }}
          form={{ mode: 'public', slug, action: submitAction }}
        />
      </main>
      <footer className={styles.footer}>
        <Link href="/" variant="subtle" className={styles.attribution}>
          {copy.publicApp.attribution}
        </Link>
      </footer>
    </div>
  );
}
