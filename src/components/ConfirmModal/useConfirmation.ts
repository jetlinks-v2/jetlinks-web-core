import { Modal } from 'ant-design-vue'

export interface ConfirmationProps {
  title?: string
  onConfirm?: (() => unknown) | Record<string, unknown>
  className?: string
  show?: boolean
  disabled?: boolean
  toolTip?: Record<string, unknown>
}

export function useConfirmation(props: ConfirmationProps) {
  return () => {
    if (props.disabled) return
    Modal.confirm({
      title: props.title,
      onOk: () => (typeof props.onConfirm === 'function' ? props.onConfirm() : undefined)
    })
  }
}
