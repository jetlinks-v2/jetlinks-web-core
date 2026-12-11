import { defineAsyncComponent } from 'vue'
import type { ModuleResource } from '../../src/types/module-resource'

export const maintenanceModule = {
  moduleId: 'verification-maintenance',
  entityFormExtensions: { organization: { point: 'entity:org:information', contractVersion: 1,
    source: { extensionKey: 'maintenance' }, label: () => '维护信息', order: 10,
    fieldUI: { report: { renderer: 'verification-maintenance/report' } },
  } },
  fieldRenderers: { report: { label: () => '维护说明', valueTypes: ['string'],
    editor: defineAsyncComponent(() => import('./VerificationReportEditor.vue')),
  } },
} satisfies ModuleResource

export const billingModule = {
  moduleId: 'verification-billing',
  entityFormExtensions: { organization: { point: 'entity:org:information', contractVersion: 1,
    source: { extensionKey: 'billing' }, label: () => '结算信息', order: 20,
  } },
} satisfies ModuleResource
