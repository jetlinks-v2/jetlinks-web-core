import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'

const bundle = await build({
  stdin: { resolveDir: resolve(import.meta.dirname, '../src'), contents:
    "export * from './components/TablePreviewMapping/mapping'; export * from './utils/readTableFile'" },
  bundle: true, write: false, platform: 'node', format: 'cjs', external: ['exceljs'],
})
const execute = { exports: {} }
new Function('require', 'module', bundle.outputFiles[0].text)(createRequire(import.meta.url), execute)
const { matchTableColumns, validTableColumns, readTableSource, readTableFile } = execute.exports
const keys = [{ key: 'id', label: 'ID', aliases: ['Number'], required: true },
  { key: 'name', label: 'Name', required: true }, { key: 'path', label: 'Path', multiple: true }]

test('duplicate headers and competing targets need selection, ordered paths retain user order', () => {
  const header = ['Name', 'Name', '*ID', 'Floor', 'Block']
  const mapped = matchTableColumns(header, keys)
  assert.deepEqual(mapped, { name: [], id: [2], path: [] })
  assert.equal(validTableColumns(header, keys, mapped), false)
  const selected = { ...mapped, name: [0], path: [4, 3] }
  assert.ok(validTableColumns(header, keys, selected))
  for (const path of [[4, 0], [5], [3, 3], [-1]]) {
    assert.equal(validTableColumns(header, keys, { ...selected, path }), false)
  }
  const competing = keys.map(column => ({ ...column, aliases: ['Code'] }))
  assert.deepEqual(matchTableColumns(['Code'], competing), { id: [], name: [], path: [] })
})

test('template headers are readable without rows, legacy imports still require data, CSV keeps blank lines and zeros', async () => {
  const file = text => new File([text], 'sample.csv')
  const columns = ['Name', 'ID']
  assert.deepEqual((await readTableSource(file('Name,ID'))).header, columns)
  await assert.rejects(readTableFile(file('Name,ID'), columns), /invalidFile/)
  const input = file('Name,ID\n\n"Sensor, A",0003')
  assert.deepEqual(await readTableFile(input, columns), [['', ''], ['Sensor, A', '0003']])
  await assert.rejects(readTableSource(file('Name,ID\n' + 'x,1\n'.repeat(5000) + 'y,2')), /tooMany/)
})

test('only the first sheet is checked, with original row positions and explicit numeric zero masks', async () => {
  const Excel = createRequire(import.meta.url)('exceljs')
  const book = new Excel.Workbook()
  const sheet = book.addWorksheet('Original')
  sheet.addRow(['ID', 'Name'])
  sheet.getCell('A3').value = 7
  sheet.getCell('A3').numFmt = '00000'
  sheet.getCell('B3').value = 'Valve'
  book.addWorksheet('Other').addRow(['X'])
  const file = new File([await book.xlsx.writeBuffer()], 'example.xlsx')
  const source = await readTableSource(file)
  assert.equal(source.sheetCount, 2)
  assert.equal(source.sheetName, 'Original')
  assert.deepEqual(source.rows, [[], ['00007', 'Valve']])
})
