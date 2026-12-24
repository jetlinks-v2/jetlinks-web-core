import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import DOMPurify from 'dompurify'

/** 管理员配置的 Markdown 也按不可信 HTML 清洗，链接使用独立且隔离的窗口。 */
export function sanitizeHelpMarkdown(html: string): string {
  const fragment = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true }, RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'], FORBID_ATTR: ['style'],
  })
  fragment.querySelectorAll('a').forEach(link => {
    const href = link.getAttribute('href')
    try {
      if (href && !['http:', 'https:'].includes(new URL(href, window.location.href).protocol)) link.removeAttribute('href')
    } catch {
      link.removeAttribute('href')
    }
    link.setAttribute('target', '_blank')
    link.setAttribute('rel', 'noopener noreferrer')
  })
  resolveMarkdownFiles(fragment)
  const container = document.createElement('div')
  container.append(fragment)
  return container.innerHTML
}

/** 只修改预览 DOM，编辑器和帮助文档的原文仍保存上传结果。 */
function resolveMarkdownFiles(fragment: DocumentFragment) {
  fragment.querySelectorAll('img[src], video[src], audio[src], source[src], video[poster], a[href]').forEach(element => {
    for (const name of ['src', 'poster', 'href']) {
      const value = element.getAttribute(name)
      if (!value) continue
      const url = getFileReadUrl(value)
      if (url !== value) element.setAttribute(name, url)
    }
  })
}

export function previewMarkdownFiles(html: string): string {
  if (!html.includes('/file/')) return html
  const template = document.createElement('template')
  template.innerHTML = html
  resolveMarkdownFiles(template.content)
  return template.innerHTML
}
