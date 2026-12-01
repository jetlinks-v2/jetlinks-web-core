export interface InlineEditSurfaceOptions {
  /** Cover edits the whole source card; expand keeps following content in the document flow. */
  placement?: 'inline' | 'adjacent' | 'expand' | 'cover'
  autofocus?: boolean
}
