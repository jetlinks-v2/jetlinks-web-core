import { createApp } from 'vue'
import Antd from 'ant-design-vue'
import AIcon from '@jetlinks-web/components/es/Icon/index.js'
import { moduleRegistry } from '../src/utils/module-registry-state'
import { dataCapabilityRequestKey } from '../src/data-capability/request'
import { fixtureI18n, fixtureCapabilityRequest, fireFixturePages, propertyFixturePages, facilityFixturePages } from './spaceProfileFixtures'
import Preview from './SpaceProfilesPreview.vue'
import 'ant-design-vue/dist/reset.css'
import '../src/style.css'

moduleRegistry.register('fire-archive-fixture', { objectPages: fireFixturePages })
moduleRegistry.register('facility-overview-fixture', { objectPages: facilityFixturePages })
if (new URLSearchParams(location.search).get('page') === 'module') {
  moduleRegistry.register('space-profile-fixture', { objectPages: propertyFixturePages })
}
createApp(Preview).provide(dataCapabilityRequestKey, fixtureCapabilityRequest).use(Antd).use(fixtureI18n).component('AIcon', AIcon).mount('#app')
