'use client';

import { TemplateDemo } from '@/components/templates/TemplateDemo.client';
import { Tabs } from '@/components/ui/Tabs.client';
import { copy } from '@/lib/copy';
import type { TemplateDefinition } from '@/modules/templates/catalog';

export interface LandingPlateProps {
  templates: readonly TemplateDefinition[];
}

export function LandingPlate({ templates }: LandingPlateProps) {
  const tabs = templates.map((template) => ({
    id: template.slug,
    label: template.name,
    content: <TemplateDemo template={template} />,
  }));

  return <Tabs label={copy.landing.plateTabsLabel} tabs={tabs} />;
}
