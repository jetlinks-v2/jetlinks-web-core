import assert from 'node:assert/strict'
import test from 'node:test'
import { h } from 'vue'
import { createComponentLoader, createComponentRenderer, flush } from './helpers/componentRuntime.mjs'

test('preview and download use current API while upload events retain the original business URL', async t => {
  const previous = globalThis.window
  globalThis.window = { location: new URL('https://current.example/') }
  t.after(() => { globalThis.window = previous })
  const downloads = []
  const load = createComponentLoader({
    '@jetlinks-web-core/utils/request-context': {
      getApplicationAccessContext: () => ({ apiUrl: '/new-api', token: 'current' }),
      getBaseApi: () => '/new-api',
    },
    '@jetlinks-web/constants': { TOKEN_KEY_URL: ':token' },
    '@jetlinks-web/utils': { downloadFileByUrl: (...args) => downloads.push(args), getToken: () => 'current' },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '../utils': { createFileUploadCustomRequest: () => () => {} },
  })
  const FileUpload = load('components/Upload/File/index.vue').default
  const source = 'http://old.example/proxy/file/old.jpg?accessKey=test'
  const item = { uid: '123', name: 'item.jpg', url: source, thumbUrl: source + '&thumb=50', status: 'done' }
  let upload, preview, changed, removed, savedId
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp(FileUpload, {
    value: [item], listType: 'picture-card', maxCount: 3,
    onChange: info => { changed = info },
    'onUpdate:value': id => { savedId = id },
    onRemove: file => { removed = file },
  })
  app.config.globalProperties.$t = key => key
  app.component('AUpload', { inheritAttrs: false, setup(_, { attrs }) {
    upload = attrs
    return () => h('div')
  } })
  app.component('AImagePreviewGroup', { props: ['preview'], render() {
    preview = this.preview
    return this.$slots.default?.()
  } })
  app.component('AImage', { render() { return h('img') } })
  app.component('AIcon', { render() { return null } })
  app.component('AButton', { render() { return null } })
  app.mount(root)
  t.after(() => app.unmount())
  const [shown] = upload['file-list']
  const parse = url => new URL(url, window.location.href)
  assert.equal(parse(shown.url).pathname, '/new-api/file/_read')
  assert.equal(parse(shown.thumbUrl).searchParams.get('url'), item.thumbUrl)
  await upload.onPreview(shown)
  await flush()
  assert.equal(preview.visible, true)
  await upload.onDownload(shown)
  assert.equal(downloads[0][1], 'item.jpg')
  assert.equal(parse(downloads[0][0]).searchParams.get('url'), source)
  assert.equal(parse(downloads[0][0]).searchParams.get('attachment'), 'true')
  const fresh = { uid: '456', name: 'second.jpg', status: 'done', response: { result: { id: '456', accessUrl: '/file/new.jpg' } } }
  upload.onChange({ file: fresh, fileList: [shown, fresh] })
  await flush()
  assert.equal(savedId, '456')
  assert.equal(item.url, source)
  assert.equal(changed.fileList[0].url, source)
  assert.equal(changed.fileList[0].thumbUrl, item.thumbUrl)
  assert.equal(parse(upload['file-list'][1].url).searchParams.get('url'), '/file/new.jpg')
  upload.onRemove(shown)
  assert.equal(removed.url, source)
})
