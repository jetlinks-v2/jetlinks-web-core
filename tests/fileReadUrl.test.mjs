import assert from 'node:assert/strict'
import test from 'node:test'
import { createModuleLoader } from './helpers/moduleRuntime.mjs'

function addresses(token = 'current') {
  const load = createModuleLoader({
    '@jetlinks-web-core/utils/request-context': {
      getApplicationAccessContext: () => ({ apiUrl: '/tenant/gateway/', token }),
      getBaseApi: () => '/api',
    },
    '@jetlinks-web/constants': { TOKEN_KEY_URL: ':token' },
    '@jetlinks-web/utils': { getToken: () => token },
  })
  return { ...load('services/file-address.ts'), ...load('utils/file-url.ts') }
}

const parse = value => new URL(value, 'https://current.example')
const old = 'http://192.0.2.1:9100/iot/api/file/id_1-A.jpg?accessKey=a%2Bb%2Fc%3D&thumb=50'

test('explicit external images retain their original address and never receive project credentials', () => {
  const { getFileReadUrl } = addresses()
  for (const value of [old, 'https://catalog.example/api/file/x.jpg', '//cdn.example/api/file/y.png']) {
    assert.equal(getFileReadUrl(value, 'external'), value)
    assert.equal(parse(getFileReadUrl(value)).pathname, '/tenant/gateway/file/_read')
  }
  const relative = '/api/file/x.png'
  assert.equal(getFileReadUrl(relative, 'external'), getFileReadUrl(relative))
  assert.equal(getFileReadUrl(null, 'external'), '')
})

test('preview routes a platform URL through the current API, encoding the original once', () => {
  const { getFileReadUrl, isPlatformFileUrl } = addresses()
  assert.ok(isPlatformFileUrl(old))
  const preview = parse(getFileReadUrl(old))
  assert.equal(preview.pathname, '/tenant/gateway/file/_read')
  assert.equal(preview.searchParams.get('url'), old)
  assert.equal(preview.searchParams.has('accessKey'), false)
  assert.equal(preview.searchParams.has(':token'), false)
  assert.equal(getFileReadUrl(preview.href), preview.href)
})

test('a file without a key uses only the current project login, and supports anonymous public reads', () => {
  const value = '/proxy/v2/file/abc.png?thumb=60&:token=expired'
  const url = parse(addresses().getFileReadUrl(value))
  assert.equal(url.searchParams.get(':token'), 'current')
  assert.equal(url.searchParams.get('url'), '/proxy/v2/file/abc.png?thumb=60')
  assert.equal(parse(addresses('').getFileReadUrl('/file/public')).searchParams.has(':token'), false)
})

test('download overrides the nested attachment option and never nests an existing read URL', () => {
  const { getFileReadUrl, getFileDownloadUrl } = addresses()
  const value = old + '&attachment=false'
  const direct = getFileDownloadUrl(value)
  assert.equal(parse(direct).searchParams.get('attachment'), 'true')
  assert.equal(parse(direct).searchParams.get('url'), value)
  assert.equal(getFileDownloadUrl(getFileReadUrl(value)), direct)
  assert.equal(getFileDownloadUrl(direct), direct)
})

test('non-platform values, reserved routes and static images are unchanged', () => {
  const { getFileReadUrl, getFileDownloadUrl, isPlatformFileUrl } = addresses()
  for (const value of ['', 'id-only', '/assets/product.jpg', 'https://cdn.example/img/cat.jpg',
    'data:image/png;base64,abc', 'blob:https://host/file/abc', '/api/file/upload.jpg',
    '/api/file/abc/more', '/api/file/_read?fileId=abc', '/file/../file/abc', 'font:PlusOutlined',
    '/file/system/config', '/media/record/file/agg', '/device/dev/function/file/list',
    'https://oss.example/file/cat.jpg?X-Amz-Signature=external', '/file/a.png?sig=external']) {
    assert.equal(isPlatformFileUrl(value), false, value)
    assert.equal(getFileReadUrl(value), value)
    if (!value.includes('/_read')) assert.equal(getFileDownloadUrl(value), value)
  }
})

test('explicit IDs, filename references and offline resources use the correct source', () => {
  const { getFileUrlById, getFileReadUrl, installFileUrlResolver } = addresses()
  const preview = parse(getFileUrlById('id_A-1', '64_64'))
  assert.equal(preview.pathname, '/tenant/gateway/file/_read')
  assert.equal(preview.searchParams.get('fileId'), 'id_A-1')
  assert.equal(preview.searchParams.has('url'), false)
  assert.equal(preview.searchParams.get('thumb'), '64_64')
  assert.equal(preview.searchParams.get(':token'), 'current')
  const filename = parse(getFileUrlById('id_A-1.png'))
  assert.equal(filename.searchParams.get('url'), '/file/id_A-1.png')
  assert.equal(filename.searchParams.has('fileId'), false)
  const release = installFileUrlResolver(value => value === 'id_A-1' || value === old ? 'blob:offline' : undefined)
  assert.equal(getFileUrlById('id_A-1'), 'blob:offline')
  assert.equal(getFileReadUrl(old), 'blob:offline')
  release()
  assert.equal(parse(getFileUrlById('id_A-1')).searchParams.get('fileId'), 'id_A-1')
})

test('a cloud page keeps the original edge routing prefix on file reads', () => {
  const url = parse(addresses().getFileReadUrl('http://old.example/api/edge/device/gw-1/_/file/img.jpg'))
  assert.equal(url.pathname, '/tenant/gateway/edge/device/gw-1/_/file/_read')
  assert.equal(url.searchParams.get('url'), 'http://old.example/api/edge/device/gw-1/_/file/img.jpg')
})

test('fallback returns only safe original platform web addresses after a rewritten read URL', () => {
  const { getFileReadFallbackUrl } = addresses()
  const cases = [
    [old, 'platform', old],
    ['https://cloud-uat.jetlinks.cn/api/file/x.jpg?accessKey=secret', 'platform', 'https://cloud-uat.jetlinks.cn/api/file/x.jpg?accessKey=secret'],
    ['/api/file/x.jpg', 'platform', ''],
    [old, 'external', ''],
    ['https://cdn.example/image.png', 'platform', ''],
    ['', 'platform', ''],
  ]
  for (const [value, source, expected] of cases) assert.equal(getFileReadFallbackUrl(value, source), expected)
  assert.equal(getFileReadFallbackUrl(old), old)
  assert.equal(getFileReadFallbackUrl(old).includes(':token'), false)
})

test('fallback blocks same-origin and HTTPS-to-HTTP downgrade targets', () => {
  const previous = globalThis.window
  try {
    globalThis.window = { location: { href: 'https://current.example/page', origin: 'https://current.example', protocol: 'https:' } }
    const { getFileReadFallbackUrl } = addresses()
    assert.equal(getFileReadFallbackUrl('https://current.example/api/file/x.jpg'), '')
    assert.equal(getFileReadFallbackUrl('http://old.example/api/file/x.jpg'), '')
    assert.equal(getFileReadFallbackUrl('https://old.example/api/file/x.jpg'), 'https://old.example/api/file/x.jpg')
  } finally {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  }
})
