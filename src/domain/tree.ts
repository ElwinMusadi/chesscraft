import type { MoveNode, MoveTree } from './pgn';

/** Alamat simpul: daftar SAN dari posisi awal. */
export type Path = readonly string[];

export function nodeAt(tree: MoveTree, path: Path): MoveNode | null {
  let level: MoveTree = tree;
  let found: MoveNode | null = null;
  for (const san of path) {
    found = level.children.find((child) => child.san === san) ?? null;
    if (!found) return null;
    level = found;
  }
  return found;
}

function update(children: MoveNode[], path: Path, change: (node: MoveNode) => MoveNode | null): MoveNode[] {
  const [head, ...rest] = path;
  return children.flatMap((child) => {
    if (child.san !== head) return [child];
    if (rest.length) return [{ ...child, children: update(child.children, rest, change) }];
    const next = change(child);
    return next ? [next] : [];
  });
}

export function addMove(tree: MoveTree, path: Path, san: string): MoveTree {
  const add = (children: MoveNode[]) =>
    children.some((child) => child.san === san) ? children : [...children, { san, children: [] }];
  if (!path.length) return { children: add(tree.children) };
  return { children: update(tree.children, path, (node) => ({ ...node, children: add(node.children) })) };
}

export function removeMove(tree: MoveTree, path: Path): MoveTree {
  return path.length ? { children: update(tree.children, path, () => null) } : { children: [] };
}

export function setComment(tree: MoveTree, path: Path, comment: string): MoveTree {
  return {
    children: update(tree.children, path, ({ comment: _old, ...node }) =>
      comment.trim() ? { ...node, comment } : node,
    ),
  };
}

export function mergeTrees(a: MoveTree, b: MoveTree): MoveTree {
  const merge = (left: MoveNode[], right: MoveNode[]): MoveNode[] => {
    const result = left.map((node) => ({ ...node }));
    for (const node of right) {
      const twin = result.find((item) => item.san === node.san);
      if (!twin) result.push(node);
      else {
        twin.comment ??= node.comment;
        twin.children = merge(twin.children, node.children);
      }
    }
    return result;
  };
  return { children: merge(a.children, b.children) };
}
