import dayjs from 'dayjs'

export const buildScriptTag = (src: string): HTMLScriptElement => {
  const script = document.createElement('script')
  script.type = 'text/javascript'
  script.async = true
  script.defer = true
  script.src = src
  return script
}

export const downloadFileByUrl = (url: string, name: string, type?: string) => {
  const downNode = document.createElement('a')
  downNode.style.display = 'none'
  downNode.download = type ? `${name}.${type}` : name
  downNode.href = url
  document.body.appendChild(downNode)
  downNode.click()
  document.body.removeChild(downNode)
}

export const downloadBlob = (record: any, name: string, type?: string) => {
  const blob = new Blob([record])
  const url = URL.createObjectURL(blob)
  try {
    downloadFileByUrl(url, name, type)
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

export const downloadJson = (record: Record<string, any>, fileName: string, format?: string) => {
  const _time = dayjs(new Date()).format(format || 'YYYY_MM_DD')
  const _download = `${fileName || record?.name}-${_time}`
  downloadBlob(JSON.stringify(record), _download, 'json')
}

export const updateStyle = (dom: HTMLElement, style: Partial<CSSStyleDeclaration>) => {
  if (dom) Object.assign(dom.style, style)
}
