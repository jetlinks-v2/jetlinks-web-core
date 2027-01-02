import { createApp, h, reactive, ref } from 'vue'
import Ant from 'ant-design-vue'
import { of, throwError } from 'rxjs'
import BatchImport from '../../src/components/BatchImport/index.vue'
import { FormItemOrg, FormItemRole, FormItemPosition } from '../../src/components/FormItem'
import Editable from '../../src/components/Editable/index.vue'

import i18n from './locale'
import shared, { CardSelect, CheckButton } from '../../src/components/base'
import IconCardSelect from '../../src/components/CardSelect'
import GuardedCheckButton from '../../src/components/CheckButton'
import ConditionFilter from '../../src/components/ConditionFilter/ConditionFilter.vue'
import { querySpecFields } from '../../src/components/ConditionFilter/querySpec'
import FullCalendar from '../../src/components/FullCalendar/index.vue'
import { registerComponents } from '../../src/components/register'
import type { ConditionFilterChangePayload, ConditionFilterTerm } from '../../src/components/ConditionFilter/types'

const options = Object.freeze([
  { value: 0, label: '零' },
  { value: 1, label: '一' },
  { value: 2, label: '二', disabled: true }
])
const state = reactive({
  disabled: true,
  allow: false,
  guarded: 0,
  changes: [] as string[],
  grid: 0 as number | undefined,
  query: '',
  calendar: false,
  directories: false,
  selected: [] as string[],
  text: '可编辑',
  batch: false,
  success: false,
  attempts: 0,
  noColumn: false,
  range: ''
})
const terms = ref<ConditionFilterTerm[]>([{ column: 'name', termType: 'eq', value: '原值' }])
const fields = [
  { dataIndex: 'name', title: '名称', search: { type: 'string' as const } },
  ...querySpecFields({
    properties: [{
      id: 'owner', name: '归属', operators: ['eq', 'isnull'],
      valueType: { type: 'object', properties: [{ id: 'id', name: '标识', valueType: { type: 'string' } }] },
    }],
    operands: { eq: 'single', isnull: 'none' },
  }),
]
options.forEach(Object.freeze)
const choices = options.map((item) => ({ ...item, subLabel: '选项 ' + item.value }))
const app = createApp({
  render: () =>
    h('main', [
      h('h3', '选择与校验'),
      h(
        'button',
        {
          id: 'enable',
          onClick: () => {
            state.disabled = !state.disabled
          }
        },
        '切换禁用'
      ),
      h(
        'button',
        {
          id: 'allow',
          onClick: () => {
            state.allow = true
          }
        },
        '允许切换'
      ),
      h(
        'section',
        { id: 'guarded' },
        h(GuardedCheckButton, {
          value: state.guarded,
          options: [...options],
          disabled: state.disabled,
          beforeChange: async () => state.allow,
          'onUpdate:value': (key: number) => {
            state.guarded = key
            state.changes.push('update')
          },
          onChange: () => state.changes.push('change'),
          onSelect: () => state.changes.push('select')
        })
      ),
      h('section', { id: 'clear' }, h(CheckButton, { options: [...options], value: 0 })),
      h('section', { id: 'basic' }, h(CardSelect, { options: choices, value: 0 })),
      h(
        'button',
        {
          id: 'grid-mode',
          onClick: () => {
            state.noColumn = !state.noColumn
          }
        },
        '切换栅格'
      ),
      h(
        'section',
        { id: 'grid' },
        h(IconCardSelect, {
          value: state.grid,
          options: choices,
          allowClear: true,
          showImage: false,
          noColumn: state.noColumn,
          'onUpdate:value': (key?: number) => {
            state.grid = key
          },
          onSelect: (_value: number | undefined, key: number, active: boolean) => state.changes.push(key + '-' + active)
        })
      ),
      h('h3', '条件编辑'),
      h(ConditionFilter, {
        fields,
        modelValue: terms.value,
        'onUpdate:modelValue': (value: ConditionFilterTerm[]) => {
          terms.value = value
        },
        onChange: (value: ConditionFilterChangePayload) => {
          state.query = JSON.stringify(value.filter.terms)
        }
      }),
      h('output', { id: 'query' }, state.query),
      h('button', { id: 'restore-object', onClick: () => {
        terms.value = [{ column: 'owner', termType: 'eq', value: { id: 'original' } }]
      } }, '回显对象条件'),
      h(
        'button',
        {
          id: 'show-calendar',
          onClick: () => {
            state.calendar = !state.calendar
          }
        },
        '切换日历'
      ),
      h('output', { id: 'range' }, state.range),
      h('section', { id: 'editable' }, [
        h(Editable, {
          value: state.text,
          'onUpdate:value': (value: unknown) => {
            state.text = String(value)
          }
        })
      ]),
      h(
        'button',
        {
          id: 'open-directory',
          onClick: () => {
            state.directories = !state.directories
          }
        },
        '选择组织'
      ),
      state.directories
        ? h('div', { id: 'directory' }, [
            h(FormItemOrg, {
              value: state.selected,
              showAdd: false,
              extraData: [{ name: '仅回显', id: 'old' }],
              'onUpdate:value': (keys: string[]) => {
                state.selected = keys
              }
            }),
            h(FormItemRole, { value: ['viewer'], showAdd: false }),
            h(FormItemPosition, { value: ['post'], showAdd: false })
          ])
        : null,
      h(
        'button',
        {
          id: 'open-import',
          onClick: () => {
            state.batch = true
          }
        },
        '导入'
      ),
      state.batch
        ? h(BatchImport, {
            request: (url: string) => {
              if (url !== '/demo.csv') throw Error('unexpected URL')
              state.attempts++
              return state.attempts === 1
                ? throwError(() => Error('retry'))
                : of({ success: true, result: { total: 3 } })
            },
            onSave: () => {
              state.success = true
            },
            onClose: () => {
              state.batch = false
            }
          })
        : null,
      state.calendar
        ? h(FullCalendar, {
            selectable: true,
            onSelectDate: (range: { days: number }) => {
              state.range = String(range.days)
            }
          })
        : null
    ])
})
app.use(Ant).use(i18n).use(shared)
registerComponents(app, { CheckButton: GuardedCheckButton })
registerComponents(app, { CheckButton: GuardedCheckButton })
app.use(IconCardSelect)
Object.assign(window, {
  state,
  choices,
  options,
  stable:
    app.component('JCardSelect') === CardSelect &&
    app.component('CheckButton') === GuardedCheckButton &&
    app.component('JCheckButton') === CheckButton &&
    app.component('IconCardSelect') === IconCardSelect
})
app.mount('#app')
