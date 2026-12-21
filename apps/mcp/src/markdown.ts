/**
 * Markdown per gli assistenti dall'AST di una pagina pubblicata (todo.md, 7.4:
 * "il testo restituito è Markdown ricavato dall'AST, non HTML").
 *
 * Il serializzatore MyST riscrive i blocchi come nel sorgente; qui prima si
 * rendono assoluti i collegamenti: link interni e rimandi puntano alla pagina
 * sul sito, immagini e allegati al file pubblicato. Un link relativo al
 * sorgente ("introduzione.md#…") a un assistente non servirebbe.
 */
import { serializeBlocks } from '@docs-italia/myst';
import type { GenericNode } from '@docs-italia/schema';

export interface LinkContext {
  /** URL assoluto di una pagina del documento, con l'ancora */
  hrefFor(page: string, anchor?: string): string;
  /** URL assoluto di un file del pacchetto (assets/…) */
  assetHref(path: string): string;
}

/** Blocchi di una sezione e il suo titolo. */
export interface SectionSlice {
  title: string;
  anchor: string;
  blocks: GenericNode[];
}

const text = (n: GenericNode): string => (n.value ?? '') + (n.children ?? []).map(text).join('');

/** Il nodo, o un suo discendente, ha questa ancora o etichetta. */
function holds(n: GenericNode, anchor: string): boolean {
  if (n.anchor === anchor || n.label === anchor || n.identifier === anchor) return true;
  return (n.children ?? []).some((c) => holds(c, anchor));
}

/**
 * Sezione di una pagina a partire dall'ancora: il titolo che la porta (o il
 * titolo che precede il blocco con quell'etichetta) e i blocchi fino al
 * titolo successivo dello stesso livello o superiore. Senza sottosezioni si
 * ferma al titolo successivo di qualsiasi livello. Ancora vuota: tutta la
 * pagina. null se l'ancora non c'è.
 */
export function sliceSection(tree: GenericNode, anchor: string | undefined, opts: { subsections?: boolean; pageTitle: string }): SectionSlice | null {
  const nodes = tree.children ?? [];
  if (!anchor) return { title: opts.pageTitle, anchor: '', blocks: nodes };
  let at = nodes.findIndex((n) => n.type === 'heading' && n.anchor === anchor);
  if (at < 0) {
    const inside = nodes.findIndex((n) => holds(n, anchor));
    if (inside < 0) return null;
    // un'etichetta "(nome)=" prima di un titolo indica quel titolo
    const next = nodes.slice(inside).findIndex((n) => n.type !== 'mystTarget');
    if (nodes[inside]!.type === 'mystTarget' && next >= 0 && nodes[inside + next]!.type === 'heading') at = inside + next;
    else {
      for (at = inside; at >= 0 && nodes[at]!.type !== 'heading'; at--);
      if (at < 0) return { title: opts.pageTitle, anchor: '', blocks: nodes };
    }
  }
  const head = nodes[at]!;
  let end = at + 1;
  while (end < nodes.length) {
    const n = nodes[end]!;
    if (n.type === 'heading' && (!opts.subsections || n.depth <= head.depth)) break;
    end++;
  }
  // le etichette in fondo appartengono al titolo successivo
  while (end > at + 1 && nodes[end - 1]!.type === 'mystTarget') end--;
  return { title: text(head).trim(), anchor: head.anchor ?? anchor, blocks: nodes.slice(at, end) };
}

/** Copia dei nodi con i collegamenti assoluti e senza le etichette "(nome)=". */
function absolutize(nodes: GenericNode[], ctx: LinkContext): GenericNode[] {
  const out: GenericNode[] = [];
  for (const n of nodes) {
    if (n.type === 'mystTarget') continue;
    const c: GenericNode = { ...n };
    if (n.children) c.children = absolutize(n.children, ctx);
    if (n.type === 'link') {
      if (n.internal) c.url = ctx.hrefFor(n.internal.page, n.internal.anchor);
      else if (n.asset) c.url = ctx.assetHref(n.asset);
    } else if (n.type === 'image' && n.asset) {
      c.url = ctx.assetHref(n.asset);
    } else if (n.type === 'crossReference' && n.resolved) {
      // rimando risolto ({ref}, {numref}, {term}…): un link con il testo che vede chi legge
      out.push({ type: 'link', url: ctx.hrefFor(n.resolved.page, n.resolved.anchor), children: c.children?.length ? c.children : [{ type: 'text', value: n.resolved.text ?? n.label ?? '' }] });
      continue;
    }
    out.push(c);
  }
  return out;
}

function referenced(nodes: GenericNode[], into = new Set<string>()): Set<string> {
  for (const n of nodes) {
    if (n.type === 'footnoteReference') into.add(n.identifier ?? n.label);
    if (n.children) referenced(n.children, into);
  }
  return into;
}

/** Markdown dei blocchi, con in fondo le note che citano. */
export function toMarkdown(blocks: GenericNode[], footnotes: GenericNode[], ctx: LinkContext): string {
  const used = referenced(blocks);
  const notes = footnotes.filter((f) => used.has(f.identifier ?? f.label));
  return serializeBlocks(absolutize([...blocks, ...notes], ctx)).trim();
}
