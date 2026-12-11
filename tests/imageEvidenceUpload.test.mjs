import assert from 'node:assert/strict'
import test from 'node:test'
import { createRenderer, defineComponent, nextTick, ref } from 'vue'
import { createModuleLoader } from './helpers/moduleRuntime.mjs'

function mountUpload(t) {
  const requests = []
  const load = createModuleLoader({
    'ant-design-vue': { Upload: { LIST_IGNORE: Symbol() }, message: { error() {} } },
    './utils': {
      uploadByRequest(options) {
        const request = { options, aborted: false }
        requests.push(request)
        return { abort() { request.aborted = true } }
      },
    },
  })
  const { useImageEvidenceUpload } = load('components/Upload/useImageEvidenceUpload.ts')
  const urls = ref(['/file/saved.png'])
  let busy = 0
  let upload
  const renderer = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
  })
  const app = renderer.createApp(defineComponent({
    setup() {
      upload = useImageEvidenceUpload(() => urls.value, value => { urls.value = value }, delta => { busy += delta }, key => key)
      return () => null
    },
  }))
  app.mount({})
  t.after(() => app.unmount())
  return { upload, urls, requests, busy: () => busy }
}

test('removing an active upload releases only its own pending count', t => {
  const { upload, requests, busy } = mountUpload(t)
  const first = upload.customRequest({ file: { uid: 'first' } })
  upload.customRequest({ file: { uid: 'second' } })
  assert.equal(busy(), 2)

  first.abort()
  first.abort()
  assert.equal(requests[0].aborted, true)
  assert.equal(busy(), 1)

  requests[1].options.onSuccess({ result: { accessUrl: '/file/second.png' } })
  assert.equal(busy(), 0)
})

test('a failed upload stays visible after the form echoes the saved URLs', async t => {
  const { upload, urls, requests, busy } = mountUpload(t)
  const saved = upload.files.value[0]
  const picked = { uid: 'broken', name: 'broken.png' }
  upload.customRequest({
    file: picked,
    onError() {
      const failed = { ...picked, status: 'error' }
      upload.update({ file: failed, fileList: [saved, failed] })
    },
  })
  requests[0].options.onSuccess({ success: false })
  await nextTick()

  assert.equal(busy(), 1)
  assert.equal(upload.files.value.find(file => file.uid === picked.uid)?.status, 'error')
  assert.deepEqual(urls.value, ['/file/saved.png'])

  upload.update({ file: { ...picked, status: 'removed' }, fileList: [saved] })
  await nextTick()
  assert.equal(busy(), 0)
  assert.equal(upload.files.value.length, 1)
})
