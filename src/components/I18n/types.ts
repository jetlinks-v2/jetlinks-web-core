/** 单个字段按语言保存的文本，以及按字段组织的多语言表单值。 */
export type I18nTextMessages = Record<string, string>
export type I18nMessages = Record<string, I18nTextMessages>

export interface I18nTextFieldProps {
  value?: string
  i18nMessages?: I18nMessages
  field: string
  label: string
  i18nMaxLength?: number
  textarea?: boolean
  disabled?: boolean
  readonly?: boolean
}

export interface I18nTextFieldEmits {
  (event: 'update:value', value: string): void
  (event: 'update:i18nMessages', value: I18nMessages): void
}

export interface I18nTextDialogProps {
  visible: boolean
  title: string
  data?: I18nTextMessages
  displayValue?: string
  /** 有继承来源时只编辑覆盖值，默认翻译用于占位和预览，不复制到草稿。 */
  fallbackMessages?: I18nTextMessages
  maxLength?: number
  textarea?: boolean
  /** 返回false或抛错时保留整组翻译草稿，不关闭编辑器。 */
  save?: (messages: I18nTextMessages) => boolean | Promise<boolean>
}

export interface I18nTextDialogEmits {
  (event: 'update:visible', value: boolean): void
  (event: 'confirm', value: I18nTextMessages): void
}
