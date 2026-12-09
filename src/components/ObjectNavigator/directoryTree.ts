import type { ObjectDirectoryNode } from '../../types/object-presentation'
import type { RelationObjectData } from '../../types/relation'

export interface DirectoryTreeNode {
  key: string
  title: string
  object: RelationObjectData
  children: DirectoryTreeNode[]
}
export interface DirectoryTree {
  roots: DirectoryTreeNode[]
  objects: RelationObjectData[]
  index: Map<string, { node: DirectoryTreeNode; parent?: string }>
}

/** Iterative conversion preserves authorized objects without inventing hidden ancestors. */
export function directoryTree(rows: ObjectDirectoryNode[], parentProperty?: string): DirectoryTree {
  if (parentProperty) {
    const nodes = new Map<string, ObjectDirectoryNode>()
    for (const row of rows) if (row && typeof row.id === 'string' && row.id && !nodes.has(row.id))
      nodes.set(row.id, { ...row, children: [] })
    const roots: ObjectDirectoryNode[] = []
    for (const node of nodes.values()) {
      const parentId = node[parentProperty]
      const parent = typeof parentId === 'string' ? nodes.get(parentId) : undefined
      if (parent && parent !== node) parent.children!.push(node)
      else roots.push(node)
    }
    rows = [...roots, ...nodes.values()]
  }
  const result: DirectoryTree = { roots: [], objects: [], index: new Map() }
  const stack = rows.map(row => ({ row, parent: undefined as string | undefined })).reverse()
  while (stack.length) {
    const { row, parent } = stack.pop()!
    if (!row || typeof row.id !== 'string' || !row.id || result.index.has(row.id)) continue
    const { children, ...object } = row
    const node: DirectoryTreeNode = { key: row.id, title: row.name || row.id, object, children: [] }
    result.index.set(row.id, { node, parent })
    result.objects.push(object)
    if (parent) result.index.get(parent)!.node.children.push(node)
    else result.roots.push(node)
    if (Array.isArray(children))
      for (let i = children.length - 1; i >= 0; i--) stack.push({ row: children[i], parent: row.id })
  }
  return result
}

export function directoryAncestors(tree: DirectoryTree, id: string): string[] {
  const ancestors: string[] = []
  for (let parent = tree.index.get(id)?.parent; parent; parent = tree.index.get(parent)?.parent) ancestors.push(parent)
  return ancestors.reverse()
}

export function filterDirectoryTree(tree: DirectoryTree, keyword: string, field: 'name' | 'id') {
  const text = keyword.trim().toLocaleLowerCase()
  if (!text) return { roots: tree.roots, expanded: [] as string[] }
  const visible = new Set<string>(), entries = [...tree.index]
  for (const [id, { node }] of entries)
    if (field === 'id' ? id === keyword.trim() : node.title.toLocaleLowerCase().includes(text)) visible.add(id)
  for (let i = entries.length - 1; i >= 0; i--) {
    const [id, { parent }] = entries[i]
    if (parent && visible.has(id)) visible.add(parent)
  }
  const nodes = new Map<string, DirectoryTreeNode>(), roots: DirectoryTreeNode[] = []
  for (const [id, { node, parent }] of entries) {
    if (!visible.has(id)) continue
    const copy = { ...node, children: [] as DirectoryTreeNode[] }
    nodes.set(id, copy)
    if (parent) nodes.get(parent)!.children.push(copy)
    else roots.push(copy)
  }
  return { roots, expanded: [...nodes.values()].filter(node => node.children.length).map(node => node.key) }
}
