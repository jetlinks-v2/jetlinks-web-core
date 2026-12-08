import assert from 'node:assert/strict'
import test from 'node:test'
import { getApplicationSsoLoginUrl } from '../src/utils/application-sso.ts'

test('application SSO selects the handoff at the configured API origin', () => {
  const url = new URL(getApplicationSsoLoginUrl('https://auth.example/gateway/', 'app/a'))
  assert.equal(url.origin, 'https://auth.example')
  assert.equal(url.pathname, '/gateway/application/sso/app%2Fa/login')
  assert.equal(url.searchParams.get('browserHandoff'), 'true')
})

test('binding and embedded application parameters survive URL encoding', () => {
  const redirect = '/#/app/settings?tab=users&layout=false'
  const url = new URL(getApplicationSsoLoginUrl('/api', 'app-a', { autoCreateUser: 'false', redirect }), 'https://console.example')
  assert.equal(url.searchParams.get('autoCreateUser'), 'false')
  assert.equal(url.searchParams.get('redirect'), redirect)
  assert.equal(url.searchParams.get('browserHandoff'), 'true')
  assert.equal(url.hash, '')
})
