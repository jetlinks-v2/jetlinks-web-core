import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onClickOutside } from '@vueuse/core'
import type { MathfieldElement, Selection } from 'mathlive'
import type { ExpressionFunction } from './types'
import { expressionText } from './display'
import { expressionMath,createMathParser,mathEnumChoices,mathReferenceMacro } from './math'
import { editorMessages } from './editorMessages'
import { mathEditorMessages } from './mathEditorMessages'
import type { ExpressionEditorContext } from './editor'
import { expressionReferenceLabels } from './editor'
import type {StructuredExpression} from './types'
import semanticStyles from './math-semantic.css?inline'
import { useMathInsertion, type MathInsertion, type FunctionTarget } from './useMathInsertion'
import { useMathClipboard } from './useMathClipboard'
import { unsupportedMathKey } from './mathInput'
import { validateExpressionTypes,expressionValidationMessage } from './validation'
import type { CandidateGroup } from './useExpressionCandidateMenu'

/** 旧源码只由宿主适配；可视编辑仅提交结构树。 */
export interface ExpressionSourceAdapter { text:string; parse:(source:string)=>StructuredExpression|undefined; format:(tree:StructuredExpression)=>string }
export interface MathEditorProps { modelValue?:StructuredExpression; context:ExpressionEditorContext; disabled?:boolean; conditions?:boolean; functionsError?:boolean; source?:ExpressionSourceAdapter; forceSource?:boolean; hideMode?:boolean; empty?:boolean;autofocus?:boolean }
export type MathEditorChange={expression?:string;expressionTree?:StructuredExpression}
type MathEditorEmit={ (event:'change',value:MathEditorChange):void; (event:'update:modelValue',value:StructuredExpression):void; (event:'invalid',value:boolean):void; (event:'retryFunctions'):void; (event:'referenceHover',value:ExpressionEditorContext['references'][number]|undefined):void }
/** 统一 MathLive 会话、原生选区、空位选择与声明式反馈。 */
export function useMathEditor(props:MathEditorProps,emit:MathEditorEmit) {
const { t } = useI18n({ useScope: 'local', messages: {zh:{...editorMessages.zh,...mathEditorMessages.zh},en:{...editorMessages.en,...mathEditorMessages.en}} })
const context=computed(()=>props.context)
const references=computed(()=>props.context.references)
const functions=computed(()=>props.context.functions)
const format=(tree:StructuredExpression)=>props.source?.format(tree) ?? expressionText(tree)
const modelSource=computed(()=>props.source?.text ?? (props.modelValue ? format(props.modelValue) : ''))
const refreshFunctions=()=>emit('retryFunctions')
const availableFunctions=computed(()=>functions.value.map(item=>({...item,disabled:!insertion.applicable({kind:'value',latex:'',valueType:item.returnType}) || !!functionSelection.value && functionSelection.value.count>item.maximumArguments || !acceptsFunctionSelection(item)})))
const enumValues=computed(()=>mathEnumChoices(context.value))
const sourceTree=(source:string)=>source === modelSource.value && props.modelValue ? props.modelValue : props.source?.parse(source)
const projection=(source:string)=>{
  // 空白编辑器也要注册候选宏；此根仅生成排版声明，不写入宿主模型。
  const root=sourceTree(source)?.root ?? (props.empty && !source ? {type:'literal' as const,valueType:'null' as const,value:null} : undefined)
  try {return root ? expressionMath(root,context.value,t,undefined,false) : undefined}catch {return undefined}
}
const visualFormula=(source:string)=>props.empty ? '' : projection(source)?.latex
const initial = visualFormula(modelSource.value)
const mode = ref<'visual' | 'source'>(props.forceSource || initial === undefined ? 'source' : 'visual')
const host = ref<HTMLElement>()
const canvas = ref<HTMLElement>()
const popupContent = ref<HTMLElement>()
onClickOutside(canvas,()=>{if(referenceSelection.value || sourcePickerOpen.value || functionSelection.value || functionMenuOpen.value || insertionMenu.value || contextMenuOpen.value)closeReferences()},{ignore:[popupContent]})
const referenceSelection = ref<Selection>()
const functionSelection=shallowRef<FunctionTarget>()
const functionMenuOpen=ref(false)
const insertionMenu=ref<'literal'|'condition'>()
const contextMenuOpen=ref(false)
const contextCanUndo=ref(false),contextCanRedo=ref(false)
// Keep the user's range separate from the resolved replacement shown while a picker owns focus.
let pickerSelection: Selection | undefined
let contextSelection: Selection | undefined
const hoverFrame=ref<{left:string;top:string;width:string;height:string}>()
const hoverHint=shallowRef<{name:string;type?:string;description?:string;context?:string;style:ReturnType<typeof frameStyle>}>()
const sourcePickerOpen = ref(false)
const pickerStyle = ref({ left: '0px', top: '0px' })
const referenceOptions=computed(()=>{
  const names=expressionReferenceLabels(references.value)
  return references.value.flatMap((item,value)=>{
    if(mode.value !== 'source' && !insertion.applicable({kind:'value',latex:'',valueType:String(item.schema?.type || 'unknown')}))return []
    const name=names.get(JSON.stringify([item.id,...item.path])) || item.label
    return [{value,label:item.sourceLabel && (!item.group || item.group === item.sourceLabel) && item.displayLabel && name === `${item.sourceLabel} · ${item.displayLabel}` ? item.displayLabel : name,
      icon:item.icon || 'DatabaseOutlined',description:[item.description,item.unit].filter(Boolean).join(' · ')}]
  })
})
let replacingReference = false
const sourceText = ref(modelSource.value)
const invalid = ref(false)
const validationMessage=ref('')
const ready = ref(false)
const loadError = ref(false)
const inputNotice=ref('')
const canVisualize = computed(() => visualFormula(sourceText.value) !== undefined)
const feedback = computed(() => inputNotice.value || clipboard.feedback.value || (invalid.value ? validationMessage.value || t('incompleteFormula') : loadError.value ? t('formulaLoadFailed') : mode.value === 'source' && !canVisualize.value ? t('advancedFormulaHint') : mode.value === 'visual' && ready.value && !props.disabled ? canAddBranch.value ? t('formulaBranchesHint') : !canInsertValue.value ? t('chooseInsertionTarget') : props.conditions ? t('enterFormulaBranch') : '' : ''))
const operators = computed(() => [
  ...['+','-','\\times','\\dfrac{#@}{#?}'].map((latex,index)=>({label:['+','−','×','÷'][index],latex,kind:'arithmetic' as const})),
  {label:'( )',latex:'\\left(#0\\right)',kind:'group' as const},
  ...(props.conditions ? [{label:'>',latex:'>'},{label:'≥',latex:'\\ge'},{label:'<',latex:'<'},{label:'≤',latex:'\\le'},{label:'=',latex:'='},{label:'≠',latex:'\\ne'}].map(item=>({...item,kind:'comparison' as const})) : []),
  ...(props.conditions ? [{label:t('emptyValue'),latex:'\\JLemptyValue',kind:'value' as const,valueType:'null'},{label:t('conditionAnd'),latex:'\\JLand ',kind:'logical' as const},{label:t('conditionOr'),latex:'\\JLor ',kind:'logical' as const}] : []),
].map(item=>({...item,disabled:!insertion.applicable(item)})))
const conditionOperators = computed(() => [
  { label:t('conditionNot'), latex:'\\JLnot ', hint:'operatorHint_8' },
  { label:t('missing'), latex:'\\JLmissing', hint:'missingConditionHint' }, { label:t('present'), latex:'\\JLpresent', hint:'presentConditionHint' },
].map((item,index)=>({...item,kind:(index === 0 ? 'not' : 'predicate') as MathInsertion['kind']})).map(item=>({...item,disabled:!insertion.applicable(item)})))
const literalValues=computed(()=>[
  ...(insertion.valueChoices.value?.flatMap((item,index)=>{const choice=enumValues.value.find(candidate=>candidate.label === item.label && JSON.stringify(candidate.node) === JSON.stringify(item.node));return choice ? [{key:`enum:${index}`,icon:'TagOutlined',label:item.label,latex:`\\${choice.macro}`,valueType:item.node.valueType}] : []}) || []),
  ...(insertion.valueChoices.value ? [] : [
  {key:'number',icon:'NumberOutlined',label:t('number'),latex:'\\placeholder{}'},
  {key:'text',icon:'FontSizeOutlined',label:t('text'),latex:'\\class{expression-math-constant is-text}{\\text{"#?"}}'},
  {key:'true',icon:'CheckCircleOutlined',label:t('yes'),description:t('booleanValue'),latex:'\\JLtrue'},
  {key:'false',icon:'MinusCircleOutlined',label:t('no'),description:t('booleanValue'),latex:'\\JLfalse'},
  ]),
  {key:'null',icon:'StopOutlined',label:t('noValue'),description:t('noValueHint'),latex:'\\JLemptyResult'},
].map(item=>({...item,description:'description' in item ? item.description : undefined,kind:'value' as const,valueType:'valueType' in item ? String(item.valueType) : item.key === 'true' || item.key === 'false' ? 'boolean' : item.key === 'text' ? 'string' : item.key,disabled:!insertion.applicable({kind:'value',latex:item.latex,valueType:'valueType' in item ? String(item.valueType) : item.key === 'true' || item.key === 'false' ? 'boolean' : item.key === 'text' ? 'string' : item.key})})))
const candidateKind=computed(()=>referenceSelection.value || sourcePickerOpen.value ? 'variable' : functionSelection.value || functionMenuOpen.value ? 'function' : insertionMenu.value)
const candidatePlaceholder=computed(()=>t(candidateKind.value === 'variable' ? 'chooseVariable' : candidateKind.value === 'function' ? 'searchFunctions' : candidateKind.value === 'literal' ? 'searchValues' : 'searchConditions'))
const candidateEmpty=computed(()=>t(candidateKind.value === 'variable' ? 'noVariable' : candidateKind.value === 'function' ? 'noFunction' : 'noCandidate'))
const candidateGroups=computed<CandidateGroup[]>(()=>{
  if(candidateKind.value === 'variable')return [...new Set(references.value.map(item=>item.group || item.sourceLabel || ''))].map(group=>({id:group,label:group || undefined,items:referenceOptions.value.filter(item=>(references.value[item.value].group || references.value[item.value].sourceLabel || '') === group).map(item=>({...item,id:item.value,name:item.label}))}))
  if(candidateKind.value === 'function')return ['math','stats','data','other'].map(group=>({id:group,label:t('functionGroup_'+group),icon:group === 'stats' ? 'BarChartOutlined' : group === 'data' ? 'GroupOutlined' : 'FunctionOutlined',items:availableFunctions.value.filter(item=>group === 'other' ? !['math.','stats.','data.'].some(prefix=>item.id.startsWith(prefix)) : item.id.startsWith(group+'.'))}))
  if(candidateKind.value === 'literal')return [{id:'values',items:literalValues.value.map(item=>({...item,id:item.key,name:item.label}))}]
  return [{id:'branches',items:[{id:'branch',name:t(canAddBranch.value ? 'addFormulaBranch' : 'conditionalFunction'),description:t('enterFormulaBranch'),icon:'BranchesOutlined',disabled:!canAddBranch.value && !canInsertValue.value},...(canAddBranch.value ? [{id:'nested',name:t('nestFormulaBranch'),description:t('nestFormulaBranchHint'),icon:'BranchesOutlined',disabled:!canInsertValue.value}] : [])]},
    {id:'conditions',items:conditionOperators.value.map((item,index)=>({id:index,name:item.label,description:t(item.hint),icon:'BranchesOutlined',disabled:item.disabled}))}]
})
let field: MathfieldElement | undefined
let baseShortcuts: MathfieldElement['inlineShortcuts'] = {}
let sourceElement: HTMLTextAreaElement | undefined
let lastEmitted: string | undefined
const lastRoot=shallowRef<StructuredExpression['root']>()
let disposed = false
let loading = false
let selectionLayoutFrame: number | undefined
/** 原生插入先于宿主布局；用当前选区重绘背景，不回写文档或恢复旧光标。 */
function refreshSelectionLayout() {
  if (typeof requestAnimationFrame === 'undefined') return
  if (selectionLayoutFrame !== undefined) cancelAnimationFrame(selectionLayoutFrame)
  selectionLayoutFrame = requestAnimationFrame(() => {
    selectionLayoutFrame = undefined
    if (!disposed && field && document.activeElement === field) field.selection = field.selection
  })
}
const currentRoot=computed(()=>lastRoot.value || props.modelValue?.root || props.source?.parse(sourceText.value)?.root || {type:'literal' as const,valueType:'null' as const,value:null})
const parser=computed(()=>createMathParser(currentRoot.value,context.value,t))
const clipboard=useMathClipboard({field:()=>field,root:()=>currentRoot.value,context:()=>context.value,parser:()=>parser.value,disabled:()=>!!props.disabled,commit:onInput,t})
const insertion=useMathInsertion({field:()=>field,context:()=>context.value,root:()=>currentRoot.value,parser:()=>parser.value,commit:onInput,disabled:()=>!!props.disabled,conditions:()=>!!props.conditions})
const canInsertValue=insertion.canInsertValue
const canAddBranch=insertion.canAddBranch
const addBranch=insertion.addBranch
const refreshInsertion=()=>insertion.refresh(functionSelection.value ? {ranges:[functionSelection.value.range]} : referenceSelection.value || pickerSelection || contextSelection)

function setInvalid(value: boolean) { invalid.value = value; emit('invalid', value) }
// Resolve from the mounted canvas before the new popup anchor is connected.
const popupContainer=(trigger?:HTMLElement):HTMLElement=>{
  const anchor=canvas.value || trigger!
  return anchor.closest<HTMLElement>('dialog:modal, [role="dialog"], [role="alertdialog"]') || anchor.ownerDocument.body
}
function closeReferences(focus = false) {
  const selection=referenceSelection.value || pickerSelection || (functionSelection.value ? {ranges:[functionSelection.value.range]} : undefined)
  pickerSelection=undefined
  functionSelection.value=undefined
  functionMenuOpen.value=false
  insertionMenu.value=undefined
  contextMenuOpen.value=false
  contextSelection=undefined
  referenceSelection.value = undefined
  hoverFrame.value=undefined
  hoverHint.value=undefined
  sourcePickerOpen.value = false
  if(field) {field.setAttribute('data-insertion-target','false');if(selection)field.selection=selection}
  if (focus) { if (mode.value === 'source') sourceElement?.focus(); else if(field){field.focus();if(selection)field.selection=selection} }
}
function focusFormula() {
  field?.focus()
}
/** Keep MathLive's native range while the shared candidate panel owns keyboard focus. */
async function openReferences(bounds?: DOMRect, selection?: Selection, replace = false) {
  if (disposed || props.disabled || !references.value.length || mode.value === 'visual' && !field) return
  const current = selection || referenceSelection.value || pickerSelection || contextSelection || field?.selection
  closeReferences()
  if (mode.value === 'source') sourcePickerOpen.value = true
  else if (field) {
    const selected=current || field.selection
    referenceSelection.value = { ...selected, ranges: selected.ranges.map(([start, end]) => [start, end]) }
    pickerSelection=referenceSelection.value
    insertion.refresh(referenceSelection.value)
    replacingReference = replace
    showInsertionTarget()
    field.blur()
  }
  positionPicker(bounds)
}
function chooseAtPoint(event: MouseEvent) {
  if (!field || props.disabled || event.button !== 0 || event.shiftKey || !event.composedPath().includes(field)) return
  closeReferences()
  if(insertion.placeInBlank(event.clientX,event.clientY)) {event.preventDefault();event.stopPropagation();return}
  const fn=insertion.functionAtPoint(event.clientX,event.clientY)
  if(fn) {
    event.preventDefault();event.stopPropagation()
    functionSelection.value=fn
    pickerSelection={ranges:[fn.range]}
    insertion.refresh(pickerSelection);showInsertionTarget();positionPicker(fn.bounds);field.blur()
    return
  }
  // A variable click belongs to the picker. Do not start MathLive's deferred focus.
  const open = (bounds?: DOMRect, selection?: Selection, replace = false) => {
    event.preventDefault(); event.stopPropagation()
    openReferences(bounds, selection, replace)
  }
  if (!field.getValue('latex')) return
  // Bias selects the complete native atom, including macros inside fractions/functions.
  const start = field.getOffsetFromPoint(event.clientX, event.clientY, { bias: -1 })
  const end = field.getOffsetFromPoint(event.clientX, event.clientY, { bias: 1 })
  const info = field.getElementInfo(end)
  const referenceTarget=referenceAtPoint(event)
  const bounds = referenceTarget && info?.latex === `\\${mathReferenceMacro(referenceTarget.index)}` ? referenceTarget.bounds : info?.bounds
  if (!info || !bounds || event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) return
  const reference = !!referenceTarget || references.value.some((_item,index)=>info.latex === `\\${mathReferenceMacro(index)}`)
  if (reference) open(bounds, { ranges: [[start, end]] }, true)
  else if(info.latex?.startsWith('\\placeholder')) {
    // Empty operands belong to native typing; suggestions are explicitly opened from the toolbar/@.
    event.preventDefault();event.stopPropagation();field.focus();field.selection={ranges:[[start,end]]};insertion.refresh()
  }
  else if (['\\JLemptyValue','\\JLemptyResult','\\JLtrue','\\JLfalse'].includes(info.latex || '')) {
    // 常量标签是单个可替换值；阻止原生双击把分段容器当作一组扩选。
    event.preventDefault();event.stopPropagation();field.focus();field.selection={ranges:[[start,end]]}
  }
}
function clearPreview() {hoverFrame.value=undefined;hoverHint.value=undefined;emit('referenceHover',undefined)}
/** 视口边界转换为画布本地坐标，兼容祖先缩放；不缓存布局坐标。 */
function localBounds(bounds?: DOMRect) {
  const element=canvas.value
  if(!element || !bounds)return
  const area=element.getBoundingClientRect()
  const scaleX=element.offsetWidth ? area.width/element.offsetWidth : 1
  const scaleY=element.offsetHeight ? area.height/element.offsetHeight : 1
  return {left:(bounds.left-area.left)/scaleX,top:(bounds.top-area.top)/scaleY,right:(bounds.right-area.left)/scaleX,bottom:(bounds.bottom-area.top)/scaleY}
}
function frameStyle(bounds:DOMRect) {
  const local=localBounds(bounds)
  return local ? {left:`${local.left-1}px`,top:`${local.top}px`,width:`${local.right-local.left+2}px`,height:`${local.bottom-local.top}px`} : undefined
}
/** Toolbar and token clicks open candidate pickers beside the native caret. */
function positionPicker(bounds?:DOMRect,width?:number) {
  const anchor=localBounds(bounds || (mode.value === 'visual' ? field?.getElementInfo(field.position)?.bounds : undefined))
  const panelWidth=width ? width+'px' : 'var(--formula-candidate-width,296px)'
  pickerStyle.value={left:'clamp(0px, '+(anchor?.left ?? 0)+'px, max(0px, calc(100% - '+panelWidth+')))',top:Math.max(0,anchor?.bottom ?? canvas.value?.clientHeight ?? 0)+4+'px'}
}
/** Show MathLive's actual replacement range, or its native caret for an insertion, without changing undo history. */
function showInsertionTarget() {
  if(!field)return
  const range=functionSelection.value?.range || insertion.target.value?.range
  if(range)field.selection={ranges:[[...range]]}
  field.setAttribute('data-insertion-target','true')
}
function previewConditionTarget(key:string|number) {
  if(!field || insertionMenu.value !== 'condition')return
  insertion.refresh(pickerSelection)
  const target=insertion.target.value
  const item=conditionOperators.value[Number(key)]
  const range=key === 'branch' || key === 'nested' ? insertion.branchRange(key === 'nested',pickerSelection)
    : item?.kind === 'not' ? target?.segment?.range || target?.range : target?.range
  if(range)field.selection={ranges:[[...range]]}
}
function chooseCandidate(item:{key:string|number}) {
  if(candidateKind.value === 'variable')chooseReference(Number(item.key))
  else if(candidateKind.value === 'function')chooseFunction(item)
  else if(candidateKind.value === 'literal')chooseLiteral(item)
  else chooseConditionOperator(item)
}
/** 只识别投影自身声明的标记，不依赖 MathLive 的私有节点、层级或坐标缓存。 */
function referenceAtPoint(event:MouseEvent) {
  for(const target of event.composedPath()) {
    const element=target as HTMLElement
    const marker=element.dataset?.expressionReferenceIndex
    if(marker === undefined)continue
    const index=Number(marker)
    if(Number.isInteger(index) && index >= 0)return {index,bounds:element.getBoundingClientRect()}
  }
}
function previewAtPoint(event: PointerEvent) {
  if (!field || props.disabled || referenceSelection.value || functionSelection.value || event.buttons || !event.composedPath().includes(field)) {clearPreview();return}
  const reference=referenceAtPoint(event)
  // 说明附在实际命中的语义原子上，不使用可能漂移的透明浮层。
  for(const target of event.composedPath()) {
    const element=target as HTMLElement,index=element.dataset?.expressionInspect
    if(index !== undefined) {element.title=projection(sourceText.value)?.inspections[Number(index)]?.title || '';break}
  }
  const fn=reference ? undefined : insertion.functionAtPoint(event.clientX,event.clientY)
  const argument=fn ? undefined : insertion.parameterAtPoint(event.clientX,event.clientY)
  const target=event.composedPath().find(target=>target instanceof HTMLElement && target !== field) as HTMLElement|undefined
  hoverHint.value=undefined
  if(fn) {
    const descriptor=functions.value.find(item=>item.id === fn.id)
    if(descriptor)hoverHint.value={name:descriptor.name,description:descriptor.description,context:descriptor.parameters.map(item=>item.name).join(' · '),style:frameStyle(fn.bounds)}
  } else if(argument?.parameter) {
    const type=argument.parameter.valueType
    const label=['int','long','float','double','decimal','bigint','number'].includes(type) ? t('number') : type === 'string' ? t('text') : type === 'boolean' ? t('boolean') : type === 'date' ? t('date') : type === 'object' || type === 'array' ? t('dataGroup') : type
    hoverHint.value={name:argument.parameter.name,description:reference ? [references.value[reference.index].label,references.value[reference.index].description].filter(Boolean).join(' · ') : undefined,type:label === argument.parameter.name ? undefined : label,context:`${argument.descriptor.name} · ${t('parameter')} ${argument.index+1}`,style:frameStyle(argument.bounds)}
  }
  // 参数用受控气泡即时反馈，移除原生 title，避免两种提示叠加。
  if(target) {
    if(hoverHint.value)target.removeAttribute('title')
    else if(reference) {const item=references.value[reference.index];target.title=item ? [item.label,item.description,item.unit].filter(Boolean).join(' · ') : t('referenceUnavailableHint')}
  }
  if(field.selection.ranges.some(([start,end])=>start !== end)) {hoverFrame.value=undefined;emit('referenceHover',undefined);return}
  // 数字只描边实际命中的文字元素，避免把分式、分支容器当成单个值。
  const number=reference ? undefined : event.composedPath().find(target=>/^\d+(?:\.\d+)?$/.test((target as HTMLElement).textContent || '') && typeof (target as HTMLElement).getBoundingClientRect === 'function') as HTMLElement|undefined
  const bounds=reference?.bounds || number?.getBoundingClientRect()
  const inside=bounds && event.clientX >= bounds.left && event.clientX <= bounds.right && event.clientY >= bounds.top && event.clientY <= bounds.bottom
  hoverFrame.value=inside ? frameStyle(bounds) : undefined
  emit('referenceHover',inside && reference ? references.value[reference.index] : undefined)
}
function previewSelection() {
  clearPreview()
  if (!field) return
  const latex=field.getElementInfo(field.position)?.latex
  emit('referenceHover',references.value.find((_item,index) => latex === String.fromCharCode(92)+mathReferenceMacro(index)))
}
function chooseReference(index: number) {
  if (mode.value === 'source') { closeReferences(); insertReference(index); return }
  if (!field || !referenceSelection.value || props.disabled) return
  const selection = referenceSelection.value
  const macro = `\\${mathReferenceMacro(index)}`
  const latex = replacingReference ? macro : `\\mathord{${macro}}`
  closeReferences()
  field.focus(); field.selection = selection
  insert({latex,kind:'value',valueType:String(references.value[index]?.schema?.type || 'unknown')},selection)
}
function readField() {
  const node=parser.value(field!.getValue('latex'))
  const issue=validateExpressionTypes(node,context.value)
  if(issue)throw issue
  return node
}
// Revalidate initial/external trees without emitting changes or touching native undo history.
function checkField() {
  if(!field || mode.value !== 'visual')return
  try {readField();validationMessage.value='';if(invalid.value)setInvalid(false)}
  catch(cause) {validationMessage.value=expressionValidationMessage(cause as {key?:string;message?:string},t);setInvalid(true)}
}
function onInput() {
  if (!field || props.disabled) return
  inputNotice.value=''
  clipboard.clear()
  closeReferences()
  try {
    const next=readField(),tree={version:1 as const,root:next}
    const source=format(tree)
    sourceText.value=source;lastEmitted=source;lastRoot.value=next
    validationMessage.value='';setInvalid(false); emit('update:modelValue',tree); emit('change',{expression:source,expressionTree:tree})
  } catch(cause) {validationMessage.value=expressionValidationMessage(cause as {key?:string;message?:string},t);setInvalid(true)}
  insertion.refresh()
  refreshSelectionLayout()
}
function finish() {if(mode.value === 'visual')onInput();return mode.value === 'source' ? !invalid.value : ready.value && !invalid.value && !loadError.value}
function blurCommit() {
  // Menu focusout precedes its item click; committing here would dismiss the pending insertion.
  if(!referenceSelection.value && !functionSelection.value && !functionMenuOpen.value && !insertionMenu.value && !contextMenuOpen.value)finish()
}
function onBeforeInput(event:InputEvent) {
  if(!props.disabled && event.data && unsupportedMathKey(event.data,'',field?.mode === 'text')) {
    event.preventDefault();inputNotice.value=t('unsupportedOperator')
  }
}
function onEditorKeydown(event:KeyboardEvent) {
  if(field && !props.disabled && !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey
    && event.key === '%' && field.mode === 'math') {
    event.preventDefault();event.stopImmediatePropagation();field.insert('\\mod ',{selectionMode:'after'});return
  }
  if(!props.disabled && !event.isComposing && (event.key === '@' || event.key === ' ' && (event.ctrlKey || event.metaKey))) {
    event.preventDefault();event.stopImmediatePropagation();void openReferences();return
  }
  if(field && !props.disabled && !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey
    && unsupportedMathKey(event.key,field.getValue(Math.max(0,field.position-1),field.position,'latex'),field.mode === 'text')) {
    event.preventDefault();event.stopImmediatePropagation();inputNotice.value=t('unsupportedOperator');return
  }
  insertion.onKeydown(event)
}
/** 引用目录可随宿主和语言变化；重建映射时移除旧声明，避免继续指向旧序号。 */
function refreshShortcuts() {
  if(!field)return
  field.inlineShortcuts={...baseShortcuts,...Object.fromEntries(references.value.flatMap((item,index)=>
    !item.path.length && /^[A-Za-z][A-Za-z0-9_]{1,63}$/.test(item.id) ? [[item.id,'\\'+mathReferenceMacro(index)]] : []))}
}
async function mountField() {
  if (field || loading || disposed || mode.value !== 'visual' || typeof document === 'undefined' || !host.value) return
  loading = true
  try {
    const [{ MathfieldElement: Mathfield }] = await Promise.all([import('mathlive'), import('mathlive/fonts.css')])
    if (disposed) return
    // Fonts are bundled locally. Editing does not require a CDN or a second calculation engine.
    Mathfield.fontsDirectory = null; Mathfield.soundsDirectory = null; Mathfield.computeEngine = null
    field = new Mathfield()
    field.macros = projection(sourceText.value)?.macros || {}
    field.smartFence = true
    field.mathVirtualKeyboardPolicy = 'manual'
    field.setAttribute('aria-label', t(props.conditions ? 'conditionExpression' : 'formula'))
    field.readOnly = !!props.disabled
    field.value = visualFormula(sourceText.value) || ''
    clipboard.attach(field)
    field.addEventListener('input', onInput)
    field.addEventListener('beforeinput',onBeforeInput)
    field.addEventListener('selection-change',refreshInsertion)
    field.addEventListener('keydown',onEditorKeydown,true)
    host.value?.appendChild(field)
    if(field.shadowRoot) {const style=document.createElement('style');style.textContent=semanticStyles;field.shadowRoot.appendChild(style)}
    // MathLive's general math shortcuts include shifts, sets and calculus that this grammar cannot execute.
    baseShortcuts={'<=':'\\le','>=':'\\ge','!=':'\\ne','==':'=','&&':'\\JLand ','||':'\\JLor ',IF:'\\begin{cases}#?&#0\\\\#?&\\JLotherwise\\end{cases}',IFS:'\\begin{cases}#?&#0\\\\#?&#?\\\\#?&\\JLotherwise\\end{cases}'}
    // 稳定标识可直接键入；中文名仍可通过 @ / Ctrl+Space 的可搜索菜单选择。
    refreshShortcuts()
    // 分式/大括号可能首次触发新的本地数学字体，字体到齐后原生选区也需重绘。
    document.fonts?.addEventListener('loadingdone',refreshSelectionLayout)
    ready.value = true
    checkField()
    if(props.autofocus){field.focus();field.executeCommand('moveToMathfieldEnd')}
    insertion.refresh()
  } catch { loadError.value = true }
  finally { loading = false }
}
function insert(item:MathInsertion,selection?:Selection) {
  const original=selection || pickerSelection
  closeReferences()
  insertion.insert(item,original)
}
/** Switching toolbar menus dismisses the old picker without losing its native range. */
function prepareToolbarMenu(open: boolean) {
  if (!open || !field) return
  const current=referenceSelection.value || pickerSelection || (functionSelection.value ? {ranges:[functionSelection.value.range]} : contextSelection || field.selection)
  const selection:Selection={ranges:current.ranges.map(([start,end])=>[start,end])}
  closeReferences()
  field.selection=selection
  insertion.refresh(selection)
  return selection
}
function functionMenuVisibilityChanged(open: boolean) {
  if(open)openInsertionMenu('function')
  else closeReferences(true)
}
/** All content-producing menus share the same caret anchor, selection snapshot and dismissal. */
function openInsertionMenu(kind:'function'|'literal'|'condition') {
  if(props.disabled || !field)return
  if(kind === 'function' && functionMenuOpen.value || kind === insertionMenu.value) {closeReferences(true);return}
  pickerSelection=prepareToolbarMenu(true)
  functionMenuOpen.value=kind === 'function'
  insertionMenu.value=kind === 'function' ? undefined : kind
  showInsertionTarget()
  if(kind === 'condition')previewConditionTarget('branch')
  positionPicker()
  field.blur()
}
/** Only formula content owns this menu; search inputs retain normal text editing. */
function openContextMenu(event:MouseEvent) {
  if(!field || !event.composedPath().includes(field))return
  event.preventDefault();event.stopPropagation()
  contextSelection=prepareToolbarMenu(true)
  positionPicker(event.clientX || event.clientY ? new DOMRect(event.clientX,event.clientY,0,0) : undefined,220)
  contextCanUndo.value=field.canUndo();contextCanRedo.value=field.canRedo()
  contextMenuOpen.value=true
}
function contextAction({key}:{key:string|number}) {
  const selection=contextSelection
  closeReferences()
  if(!field)return
  field.focus();if(selection)field.selection=selection
  if(key === 'variable')void openReferences()
  else if(key === 'function' || key === 'literal' || key === 'condition')openInsertionMenu(key)
  else if(key === 'copy')void clipboard.copy()
  else if(key === 'paste' && !props.disabled)void clipboard.paste()
  else if(key === 'selectAll' || (key === 'undo' || key === 'redo') && !props.disabled)field.executeCommand(key)
}
/** 只包装显式选区；光标旁的隐式替换目标和函数名替换仍沿用原有语义。 */
function selectedFunctionArgument() {
  const node=insertion.target.value?.node
  const selection=pickerSelection || contextSelection || field?.selection
  return !functionSelection.value && selection?.ranges.length === 1 && selection.ranges[0][0] !== selection.ranges[0][1] ? node : undefined
}
function acceptsFunctionSelection(descriptor:ExpressionFunction) {
  const argument=selectedFunctionArgument()
  return !argument || descriptor.maximumArguments > 0 && !validateExpressionTypes({type:'call',function:descriptor.id,arguments:[argument]},context.value,false)
}
function insertFunction(name: string) {
  if(name === 'IF') {insert({kind:'value',latex:'\\begin{cases}#?&#?\\\\#?&\\JLotherwise\\end{cases}'});return}
  if(name === 'IFS') {insert({kind:'value',latex:'\\begin{cases}#?&#?\\\\#?&#?\\\\#?&\\JLotherwise\\end{cases}'});return}
  const descriptor=functions.value?.find(item=>item.id === name)
  if(!descriptor)return
  const alias=projection(sourceText.value)?.document.functions
  const label=alias ? Array.from(alias).find(([,id])=>id === name)?.[0] : undefined
  const selected=functionSelection.value
  if(selected?.id === name) {closeReferences(true);return}
  if(selected && descriptor && selected.count>descriptor.maximumArguments)return
  insertion.refresh(selected ? {ranges:[selected.range]} : pickerSelection)
  if(!acceptsFunctionSelection(descriptor))return
  const argument=selectedFunctionArgument()
  let argumentsLatex:string
  if(selected) {
    const missing=Array.from({length:Math.max(0,descriptor.minimumArguments-selected.count)},()=>'\\placeholder{}')
    argumentsLatex=selected.argumentsLatex.replace(/\\right\)$/,(missing.length ? ','+missing.join(',') : '')+'\\right)')
  } else {
    const args=Array.from({length:Math.max(descriptor.minimumArguments,argument ? 1 : 0)},(_item,index)=>index === 0 && argument ? '#0' : '#?')
    argumentsLatex=`\\left(${args.join(',')}\\right)`
  }
  const latex=name === 'math.sqrt' ? `\\sqrt{${argumentsLatex.slice(6,-7)}}` : '\\operatorname{'+label+'}'+argumentsLatex
  if(label)insert({kind:'value',valueType:descriptor.returnType,latex},selected ? {ranges:[selected.range]} : pickerSelection)
}
function chooseFunction({ key }: { key: string | number }) { if (key === 'retry') refreshFunctions(); else insertFunction(String(key)) }
function chooseConditionOperator({ key }: { key: string | number }) {
  const selection=pickerSelection
  closeReferences()
  if(field && selection)field.selection=selection
  insertion.refresh(selection)
  if(key === 'branch') {if(canAddBranch.value)addBranch();else insertion.startBranch();return}
  if(key === 'nested') {insertion.startBranch(true);return}
  const item=conditionOperators.value[Number(key)];if(item)insert(item)
}
function chooseLiteral({key}:{key:string|number}) {
  const item=literalValues.value.find(item=>item.key === key)
  if(item)insert(item)
}
function remember(event: Event) { sourceElement = event.target as HTMLTextAreaElement }
function insertReference(index: number) {
  if (props.disabled) return
  if (mode.value === 'visual') { insert({latex:`\\mathord{\\${mathReferenceMacro(index)}}`,kind:'value',valueType:String(references.value[index]?.schema?.type || 'unknown')}); return }
  const start = sourceElement?.selectionStart ?? sourceText.value.length
  const end = sourceElement?.selectionEnd ?? start
  const expression = format({version:1,root:{type:'reference',id:references.value[index].id,path:references.value[index].path}})
  updateSource(sourceText.value.slice(0, start) + expression + sourceText.value.slice(end))
  nextTick(() => { sourceElement?.focus(); sourceElement?.setSelectionRange(start + expression.length, start + expression.length) })
}
function updateSource(value: string) {
  if (props.disabled) return
  sourceText.value = value; lastEmitted = value; lastRoot.value=undefined
  setInvalid(false); emit('change', { expression: value })
}
async function changeMode(value: 'visual' | 'source') {
  if (props.disabled || invalid.value || value === mode.value || value === 'visual' && (!canVisualize.value || props.forceSource)) return
  closeReferences(); sourceElement = undefined
  mode.value = value
  await nextTick(); await mountField()
  if (value === 'visual' && field) { field.value = visualFormula(sourceText.value) || '';checkField();field.focus() }
}
// Parent echo after a valid keystroke must not reset the native cursor/undo history.
watch(modelSource, value => {
  if (value === lastEmitted || props.modelValue && toRaw(props.modelValue.root) === toRaw(lastRoot.value)) return
  closeReferences()
  lastRoot.value=undefined;lastEmitted=undefined
  sourceText.value = value; setInvalid(false)
  const latex = visualFormula(value)
  if (latex === undefined) mode.value = 'source'
  else if (field) {field.macros=projection(value)?.macros || {};field.value = latex;checkField()}
  insertion.refresh()
})
watch(()=>props.forceSource,async value=>{if (value) {mode.value='source';closeReferences()} else {mode.value=visualFormula(sourceText.value) === undefined ? 'source' : 'visual';await nextTick();await mountField()}})
watch(() => JSON.stringify(props.context), () => {
  closeReferences()
  if (!field) return
  refreshShortcuts()
  field.macros = projection(sourceText.value)?.macros || {}
  if (!invalid.value) {
    const latex = visualFormula(sourceText.value)
    if (latex === undefined) mode.value = 'source'
    else field.value = latex
  }
  checkField()
  insertion.refresh()
})
watch(() => props.disabled, value => { closeReferences(); if (field) field.readOnly = !!value;insertion.refresh() })
// 插槽或按需面板可能晚于组件mounted才提供宿主；同一字段由mountField的守卫保证只初始化一次。
watch(host,()=>mountField(),{flush:'post'})
onMounted(mountField)
onBeforeUnmount(() => { disposed = true; if(typeof document !== 'undefined')document.fonts?.removeEventListener('loadingdone',refreshSelectionLayout); if(selectionLayoutFrame !== undefined)cancelAnimationFrame(selectionLayoutFrame); clipboard.dispose(); emit('referenceHover',undefined); closeReferences(); field?.removeEventListener('input', onInput);field?.removeEventListener('beforeinput',onBeforeInput);field?.removeEventListener('selection-change',refreshInsertion);field?.removeEventListener('keydown',onEditorKeydown,true); field?.remove() })

return {blurCommit,finish,clipboard,inputNotice,t,host,canvas,popupContent,contextMenuOpen,contextCanUndo,contextCanRedo,openContextMenu,contextAction,mode,invalid,ready,canVisualize,sourceText,referenceSelection,functionSelection,functionMenuOpen,candidateKind,candidateGroups,candidatePlaceholder,candidateEmpty,chooseCandidate,functionMenuVisibilityChanged,insertionMenu,openInsertionMenu,previewConditionTarget,prepareToolbarMenu,hoverFrame,hoverHint,sourcePickerOpen,pickerStyle,referenceOptions,popupContainer,closeReferences,chooseReference,chooseAtPoint,previewAtPoint,previewSelection,clearPreview,availableFunctions,refreshFunctions,functionsError:computed(()=>props.functionsError),feedback,loadError,operators,conditionOperators,literalValues,chooseLiteral,changeMode,updateSource,remember,focusFormula,insert,openReferences,chooseFunction,chooseConditionOperator,canInsertValue,refreshInsertion,canAddBranch,addBranch}
}
