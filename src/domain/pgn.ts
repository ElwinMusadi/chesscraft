import { Chess } from 'chess.js';
import type { Ply } from './types';

export interface MoveNode {
  san: string;
  comment?: string;
  children: MoveNode[];
}

export interface MoveTree {
  children: MoveNode[];
}

export class PgnError extends Error {}

export const START_FEN = new Chess().fen();

const TOKEN = /\{([^}]*)\}|;[^\n]*|\(|\)|\$\d+|(?:1-0|0-1|1\/2-1\/2|\*)|\d+\.(?:\.\.)?|\.{2,3}|[^\s(){};]+/g;
const RESULT = /^(1-0|0-1|1\/2-1\/2|\*)$/;

function stripHeaders(text: string): string {
  return text.replace(/^\s*\[[^\]]*\]\s*$/gm, '');
}

/**
 * Baca PGN menjadi pohon langkah. Legalitas belum diperiksa di sini;
 * itu tugas `normalizeTree`.
 */
export function parsePgn(text: string): MoveTree {
  const root: MoveTree = { children: [] };
  // `current` = simpul terakhir, `parent` = induknya (titik cabang untuk variasi).
  let current: MoveNode | MoveTree = root;
  let parent: MoveNode | MoveTree = root;
  const stack: Array<{ current: MoveNode | MoveTree; parent: MoveNode | MoveTree }> = [];

  for (const match of stripHeaders(text).matchAll(TOKEN)) {
    const token = match[0];
    if (match[1] !== undefined) {
      const comment = match[1].replace(/\s+/g, ' ').trim();
      if (comment && 'san' in current) {
        current.comment = current.comment ? `${current.comment} ${comment}` : comment;
      }
    } else if (token === '(') {
      stack.push({ current, parent });
      current = parent;
    } else if (token === ')') {
      const saved = stack.pop();
      if (!saved) throw new PgnError('Ada kurung tutup tanpa pasangan di PGN.');
      ({ current, parent } = saved);
    } else if (token.startsWith(';') || token.startsWith('$') || RESULT.test(token) || /^(\d+\.|\.\.)/.test(token)) {
      continue;
    } else {
      const san = token.replace(/[!?]+$/, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
      if (!san) continue;
      let node: MoveNode | undefined = current.children.find((child: MoveNode) => child.san === san);
      if (!node) {
        node = { san, children: [] };
        current.children.push(node);
      }
      parent = current;
      current = node;
    }
  }
  if (stack.length) throw new PgnError('Ada variasi di PGN yang tidak ditutup.');
  return root;
}

/** Mainkan seluruh pohon, tolak langkah tak sah, dan seragamkan penulisan SAN. */
export function normalizeTree(tree: MoveTree): MoveTree {
  const chess = new Chess();
  const visit = (nodes: MoveNode[]): MoveNode[] => {
    const result: MoveNode[] = [];
    for (const node of nodes) {
      const at = `${chess.moveNumber()}.${chess.turn() === 'b' ? '..' : ''}`;
      let san: string;
      try {
        san = chess.move(node.san).san;
      } catch {
        throw new PgnError(`Langkah ${at} ${node.san} tidak sah di posisi itu.`);
      }
      const children = visit(node.children);
      chess.undo();
      const twin = result.find((item) => item.san === san);
      if (twin) twin.children.push(...children);
      else result.push({ san, ...(node.comment ? { comment: node.comment } : {}), children });
    }
    return result;
  };
  return { children: visit(tree.children) };
}

/** Semua jalur dari posisi awal sampai ujung cabang. */
export function treeToPaths(tree: MoveTree): MoveNode[][] {
  const paths: MoveNode[][] = [];
  const visit = (node: MoveNode, trail: MoveNode[]) => {
    const next = [...trail, node];
    if (!node.children.length) paths.push(next);
    for (const child of node.children) visit(child, next);
  };
  for (const child of tree.children) visit(child, []);
  return paths;
}

export function buildPlies(moves: ReadonlyArray<{ san: string; comment?: string }>): Ply[] {
  const chess = new Chess();
  return moves.map(({ san, comment }) => {
    const number = chess.moveNumber();
    const move = chess.move(san);
    return {
      san: move.san,
      from: move.from,
      to: move.to,
      ...(move.promotion ? { promotion: move.promotion } : {}),
      color: move.color,
      number,
      fenBefore: move.before,
      fenAfter: move.after,
      ...(comment ? { comment } : {}),
    };
  });
}

/** Tulis pohon kembali menjadi PGN, termasuk variasi dan komentar. */
export function treeToPgn(tree: MoveTree, headers: Record<string, string> = {}): string {
  const write = (nodes: MoveNode[], ply: number, forceNumber: boolean): string[] => {
    if (!nodes.length) return [];
    const [main, ...others] = nodes;
    const label = (node: MoveNode, force: boolean) => {
      const number = Math.floor(ply / 2) + 1;
      const prefix = ply % 2 === 0 ? `${number}. ` : force ? `${number}... ` : '';
      return `${prefix}${node.san}${node.comment ? ` {${node.comment.replace(/[{}]/g, '')}}` : ''}`;
    };
    const out = [label(main, forceNumber)];
    for (const other of others) {
      out.push(`(${[label(other, true), ...write(other.children, ply + 1, Boolean(other.comment))].join(' ')})`);
    }
    out.push(...write(main.children, ply + 1, Boolean(main.comment) || others.length > 0));
    return out;
  };
  const head = Object.entries(headers).map(([key, value]) => `[${key} "${value.replace(/"/g, "'")}"]`);
  const body = [...write(tree.children, 0, false), '*'].join(' ');
  return head.length ? `${head.join('\n')}\n\n${body}\n` : `${body}\n`;
}

/** Posisi tanpa penghitung langkah, supaya transposisi dianggap sama. */
export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}
