import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { transformSync } from 'esbuild'

const coreRoot = resolve(import.meta.dirname, '..')
const workspaceRoot = resolve(coreRoot, '..')

function loadUserAvatarUtil() {
  const source = readFileSync(resolve(coreRoot, 'src/utils/user-avatar.ts'), 'utf8')
  const { code } = transformSync(source, { loader: 'ts', format: 'cjs' })
  const mod = { exports: {} }
  new Function('exports', 'module', code)(mod.exports, mod)
  return mod.exports
}

function relativeLuminance(hex) {
  const [r, g, b] = hex.replace('#', '').match(/.{2}/g).map(pair => {
    const channel = parseInt(pair, 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(bg, fg) {
  const l1 = relativeLuminance(bg)
  const l2 = relativeLuminance(fg)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

test('路线 C 头像工具确定性映射到冷调 4 色克制深底并正确提取首字', () => {
  const { USER_AVATAR_TONES, resolveUserAvatarTone, getUserAvatarToneClass, resolveUserAvatarInitial } = loadUserAvatarUtil()

  assert.deepEqual(USER_AVATAR_TONES, ['ink', 'steel', 'indigo', 'teal'])
  assert.equal(resolveUserAvatarTone(''), 'ink')
  assert.equal(resolveUserAvatarTone(null), 'ink')
  assert.equal(resolveUserAvatarTone(undefined), 'ink')

  const seen = new Set()
  for (const seed of ['u_Nd60nIkoCN', 'user-1', 'user-2', 'user-3', 'user-4', 'user-5', 'user-6', 'alice', 'bob', 'carol']) {
    const tone = resolveUserAvatarTone(seed)
    assert.ok(USER_AVATAR_TONES.includes(tone))
    assert.equal(resolveUserAvatarTone(seed), tone)
    assert.equal(getUserAvatarToneClass(seed), `jl-user-avatar--${tone}`)
    seen.add(tone)
  }
  assert.equal(seen.size, 4)

  assert.equal(resolveUserAvatarInitial('谢永红'), '谢')
  assert.equal(resolveUserAvatarInitial('  alice  '), 'A')
  assert.equal(resolveUserAvatarInitial('🚀JetLinks'), '🚀')
  assert.equal(resolveUserAvatarInitial('   '), '用')
  assert.equal(resolveUserAvatarInitial('', 'U'), 'U')
})

test('路线 C 浅色与暗色头像 token 完备且白字对比度全部达到 WCAG AA+', () => {
  const tokensCss = readFileSync(resolve(coreRoot, 'src/styles/tokens-layout.css'), 'utf8')
  const [lightBlock, darkBlock] = tokensCss.split(':root[data-theme-style="dark"]')
  assert.ok(lightBlock && darkBlock)

  for (const [mode, block] of [['light', lightBlock], ['dark', darkBlock]]) {
    for (const tone of ['ink', 'steel', 'indigo', 'teal']) {
      const bgMatch = block.match(new RegExp(`--avatar-tone-${tone}-bg:\\s*(#[0-9a-fA-F]{6})`))
      const inkMatch = block.match(new RegExp(`--avatar-tone-${tone}-ink:\\s*(#[0-9a-fA-F]{6})`))
      const ringMatch = block.match(new RegExp(`--avatar-tone-${tone}-ring:\\s*inset 0 0 0 1px`))
      assert.ok(bgMatch, `${mode} missing --avatar-tone-${tone}-bg`)
      assert.ok(inkMatch, `${mode} missing --avatar-tone-${tone}-ink`)
      assert.ok(ringMatch, `${mode} missing --avatar-tone-${tone}-ring`)
      assert.equal(inkMatch[1].toLowerCase(), '#ffffff', `${mode} ${tone} ink should be white`)
      assert.ok(contrastRatio(bgMatch[1], inkMatch[1]) >= 5.5, `${mode} ${tone} contrast < 5.5`)
    }
    assert.match(block, /--avatar-image-bg:/)
    assert.match(block, /--avatar-image-ring:/)
  }
})

test('核心壳层、个人中心与 SaaS 控制台不再残留旧亮蓝或深墨蓝渐变头像样式', () => {
  const layoutLess = readFileSync(resolve(coreRoot, 'src/style/layout.less'), 'utf8')
  assert.doesNotMatch(layoutLess, /linear-gradient\(135deg,\s*#4096ff,\s*#1677ff\)/)
  assert.doesNotMatch(layoutLess, /&__avatar\.ant-avatar-image[\s\S]*?object-fit:\s*contain/)

  const floatingLess = readFileSync(resolve(coreRoot, 'src/style/layout-floating-shell.less'), 'utf8')
  assert.doesNotMatch(floatingLess, /\.layout-sidebar-user__avatar:not\(\.ant-avatar-image\)/)

  const basicInfo = readFileSync(resolve(coreRoot, 'src/views/account/center/components/BasicInfo.vue'), 'utf8')
  assert.doesNotMatch(basicInfo, /linear-gradient\(140deg,\s*#282342/)
  assert.match(basicInfo, /jl-user-avatar/)

  const saasLayout = readFileSync(resolve(workspaceRoot, 'modules/saas-manager-ui/views/workspace/SaasWorkspaceLayout.less'), 'utf8')
  assert.doesNotMatch(saasLayout, /\.layout-sidebar-user__avatar/)

  const teamCardCss = readFileSync(resolve(workspaceRoot, 'modules/saas-manager-ui/views/workspace/console-home/console-team-card.css'), 'utf8')
  assert.doesNotMatch(teamCardCss, /linear-gradient\(135deg,\s*#4096ff,\s*#1677ff\)/)

  const overviewCss = readFileSync(resolve(workspaceRoot, 'modules/saas-manager-ui/views/workspace/workspace-overview.css'), 'utf8')
  assert.doesNotMatch(overviewCss, /linear-gradient\(135deg,#0a7af5,#90baff\)/)
})
