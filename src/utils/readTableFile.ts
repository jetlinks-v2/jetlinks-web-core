const limit = 5000

// Excel 导出的 CSV 允许双引号转义、单元格内逗号和换行。
export function readCsv(text: string) {
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  const data = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < data.length; i++) {
    const char = data[i]
    if (char === '"') {
      if (quoted && data[i + 1] === '"') { cell += '"'; i++ }
      else quoted = !quoted
    } else if (!quoted && (char === ',' || char === '\n' || char === '\r')) {
      row.push(cell)
      cell = ''
      if (char !== ',') {
        if (char === '\r' && data[i + 1] === '\n') i++
        rows.push(row)
        if (rows.length > limit + 1) throw new Error('tooMany')
        row = []
      }
    } else cell += char
  }
  if (quoted) throw new Error('invalidFile')
  if (row.length || cell) rows.push([...row, cell])
  if (rows.length > limit + 1) throw new Error('tooMany')
  return rows
}

type Column = string | readonly string[]

function columnIndexes(cells: string[], columns: Column[]) {
  const header = cells.map(cell => cell.replace(/\*/g, '').trim())
  return columns.map((column, index) => {
    const labels = typeof column === 'string' ? [column] : column
    let position = -1
    header.forEach((label, i) => {
      if (!labels.includes(label)) return
      if (position !== -1) throw new Error('invalidFile')
      position = i
    })
    if (index < 2 && position === -1) throw new Error('invalidFile')
    return position
  })
}

export interface TableSource {
  header: string[]
  rows: string[][]
  sheetName: string
  sheetCount: number
}

/** Keep blank rows so a preview can always identify the original row by index + 2. */
export async function readTableSource(file: File): Promise<TableSource> {
  if (/\.csv$/i.test(file.name)) {
    const [header, ...rows] = readCsv(await file.text())
    if (!header?.some(cell => cell.trim())) throw new Error('invalidFile')
    return { header, rows, sheetName: '', sheetCount: 1 }
  }
  if (!/\.xlsx$/i.test(file.name)) throw new Error('invalidFile')
  const { default: Excel } = await import('exceljs')
  const book = new Excel.Workbook()
  await book.xlsx.load(await file.arrayBuffer())
  const sheet = book.worksheets[0]
  if (!sheet?.rowCount) throw new Error('invalidFile')
  if (sheet.rowCount > limit + 1) throw new Error('tooMany')
  const header: string[] = []
  sheet.getRow(1).eachCell((cell, col) => { header[col - 1] = cell.text })
  if (!header.some(cell => cell.trim())) throw new Error('invalidFile')
  const rows = Array.from({ length: sheet.rowCount - 1 }, () => [] as string[])
  sheet.eachRow((row, line) => {
    if (line === 1) return
    // Do not materialize missing cells up to the last formatted column.
    row.eachCell((cell, col) => {
      if (!header[col - 1]?.trim()) return
      // ExcelJS exposes a formatted numeric identifier as its underlying number.
      const mask = cell.numFmt
      rows[line - 2][col - 1] = typeof cell.value === 'number' && Number.isSafeInteger(cell.value)
        && cell.value >= 0 && mask && /^0{2,255}$/.test(mask)
        ? cell.text.padStart(mask.length, '0') : cell.text.trim()
    })
  })
  return { header, rows, sheetName: sheet.name, sheetCount: book.worksheets.length }
}

export async function readTableFile(file: File, columns: Column[]) {
  const { header, rows } = await readTableSource(file)
  if (!rows.length) throw new Error('invalidFile')
  const indexes = columnIndexes(header, columns)
  return rows.map(row => indexes.map(i => i < 0 ? undefined : row[i] ?? ''))
}

export async function downloadTableFile(rows: (string | undefined)[][], filename: string, title: string, wide: number) {
  const { default: Excel } = await import('exceljs')
  const book = new Excel.Workbook()
  const sheet = book.addWorksheet(title)
  sheet.addRows(rows)
  sheet.columns.forEach((column, index) => { column.width = index === wide ? 50 : 28 })
  sheet.getRow(1).font = { bold: true }
  const blob = new Blob([new Uint8Array(await book.xlsx.writeBuffer())], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename + '.xlsx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
