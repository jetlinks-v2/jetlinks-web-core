import { computed, type PropType, type ExtractPropTypes } from 'vue'
import MarkdownIt, { type PluginWithOptions } from 'markdown-it'
import MarkdownItAbbr from 'markdown-it-abbr'
import MarkdownItAnchor from 'markdown-it-anchor'
import MarkdownItDeflist from 'markdown-it-deflist'
import MarkdownItFootnote from 'markdown-it-footnote'
import MarkdownItHighlightjs from 'markdown-it-highlightjs'
import MarkdownItIns from 'markdown-it-ins'
import MarkdownItMark from 'markdown-it-mark'
import MarkdownItSub from 'markdown-it-sub'
import MarkdownItSup from 'markdown-it-sup'
import MarkdownItTaskLists from 'markdown-it-task-lists'
import MarkdownItTOC from 'markdown-it-toc-done-right'

export const markdownProps = {
  anchor: {
    type: Object,
    default: () => ({})
  },
  breaks: {
    type: Boolean,
    default: false
  },
  emoji: {
    type: Object,
    default: () => ({})
  },
  highlight: {
    type: Object,
    default: () => ({})
  },
  html: {
    type: Boolean,
    default: false
  },
  langPrefix: {
    type: String,
    default: 'language-'
  },
  linkify: {
    type: Boolean,
    default: false
  },
  plugins: {
    type: Array as PropType<
      Array<{ plugin: PluginWithOptions<Record<string, unknown>>; options?: Record<string, unknown> }>
    >,
    default: () => []
  },
  quotes: {
    type: String,
    default: '“”‘’'
  },
  source: {
    type: String,
    default: ''
  },
  tasklists: {
    type: Object,
    default: () => ({})
  },
  toc: {
    type: Object,
    default: () => ({})
  },
  typographer: {
    type: Boolean,
    default: false
  },
  xhtmlOut: {
    type: Boolean,
    default: false
  }
}

export function useMarkdown(props: Readonly<ExtractPropTypes<typeof markdownProps>>) {
  return computed(() => {
    const markdown = new MarkdownIt()
      .use(MarkdownItAbbr)
      .use(MarkdownItAnchor, props.anchor)
      .use(MarkdownItDeflist)
      .use(MarkdownItFootnote)
      .use(MarkdownItHighlightjs, props.highlight)
      .use(MarkdownItIns)
      .use(MarkdownItMark)
      .use(MarkdownItSub)
      .use(MarkdownItSup)
      .use(MarkdownItTaskLists, props.tasklists)
      .use(MarkdownItTOC, props.toc)
      .set({
        breaks: props.breaks,
        html: props.html,
        langPrefix: props.langPrefix,
        linkify: props.linkify,
        quotes: props.quotes,
        typographer: props.typographer,
        xhtmlOut: props.xhtmlOut
      })

    props.plugins.forEach(({ plugin, options = {} }) => {
      markdown.use(plugin, options)
    })

    return markdown.render(props.source)
  })
}
