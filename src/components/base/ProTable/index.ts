import ProTable from './ProTable.vue'
import { withInstall } from '../../../utils/shared/type'

export default withInstall(ProTable, 'JProTable')
export type { ProTableQueryParams, ProTableRequest, ProTableRequestContext } from './hooks/useProTableRequest'
