export interface InlineEditSurfaceOptions {
  /** Cover edits the whole source card; expand keeps following content in the document flow. */
  placement?: 'inline' | 'adjacent' | 'expand' | 'cover' | 'popover'
  /** A fragment inside the display can anchor the same editor without duplicating it. */
  anchor?: () => HTMLElement | undefined
  autofocus?: boolean
}
