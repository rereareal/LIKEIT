import { escapeHtml, expandBlocks, type MarkdownEngine } from '../parser/blocks.ts';

export interface BlockContext {
  renderMarkdown(md: string): string;
  renderInline(md: string): string;
}

export type BlockRenderer = (arg: string, body: string, ctx: BlockContext) => string;

export interface BlockDefinition {
  name: string;
  aliases?: string[];
  render: BlockRenderer;
}

export class BlockRegistry {
  private readonly handlers = new Map<string, BlockRenderer>();

  register(def: BlockDefinition): void {
    this.handlers.set(def.name.toLowerCase(), def.render);
    for (const alias of def.aliases ?? []) {
      this.handlers.set(alias.toLowerCase(), def.render);
    }
  }

  has(kind: string): boolean {
    return this.handlers.has(kind.toLowerCase());
  }

  names(): string[] {
    return [...this.handlers.keys()].sort();
  }

  renderMarkdown(md: string, engine: MarkdownEngine): string {
    const placeholders: string[] = [];
    const ctx: BlockContext = {
      renderMarkdown: inner => this.renderMarkdown(inner, engine),
      renderInline: inner => engine.parseInline(inner),
    };

    const expanded = expandBlocks(
      md,
      (kind, arg, body) => {
        const handler = this.handlers.get(kind);
        if (!handler) {
          return (
            `<div class="callout warn">` +
              `<p><strong>未知语法块：</strong><code>::: ${escapeHtml(kind)}</code></p>` +
              (body.trim() ? ctx.renderMarkdown(body.trim()) : '') +
            `</div>`
          );
        }
        return handler(arg, body, ctx);
      },
      html => {
        const id = placeholders.length;
        placeholders.push(html);
        return `\n\n<div data-block-ph="${id}"></div>\n\n`;
      },
    );

    let out = engine.parse(expanded);
    for (let i = 0; i < placeholders.length; i++) {
      out = out.replace(`<div data-block-ph="${i}"></div>`, () => placeholders[i]);
    }
    return out;
  }
}
