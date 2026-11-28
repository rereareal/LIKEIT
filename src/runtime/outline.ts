export interface PageEntry {
  title: string;
  index: number;
}

export interface ChapterEntry {
  title: string;
  index: number;
  num: string;
  pages: PageEntry[];
}

export interface Outline {
  chapters: ChapterEntry[];
  loose: PageEntry[];
}

function pageTitle(section: HTMLElement): string {
  const h = section.querySelector('.slide-body h1, .slide-body h2, .slide-body h3');
  return h?.textContent?.trim() ?? '';
}

/** 去掉章节标题里与自动编号 01/02 重复的前缀（如「一、」「第一章 」「02. 」） */
function stripChapterPrefix(raw: string): string {
  const cleaned = raw
    .replace(/^第\s*[一二三四五六七八九十百零\d]+\s*[章节部分回讲]\s*[：:、.\s-]*/, '')
    .replace(/^[一二三四五六七八九十]+\s*[、.．:：]\s*/, '')
    .replace(/^\d{1,2}\s*[、.．:：-]\s*/, '')
    .trim();
  return cleaned || raw.trim();
}

export function collectOutline(slides: HTMLElement[]): Outline {
  const chapters: ChapterEntry[] = [];
  const loose: PageEntry[] = [];
  let current: ChapterEntry | null = null;

  slides.forEach((section, i) => {
    const body = section.querySelector<HTMLElement>('.slide-body');
    if (!body) return;
    const divider = body.querySelector<HTMLElement>('.chapter-divider');
    const standalone = Boolean(divider && body.children.length === 1);

    if (standalone && divider) {
      const heading = divider.querySelector('h2');
      const rawTitle = heading?.textContent?.trim() || `第 ${chapters.length + 1} 章`;
      const title = stripChapterPrefix(rawTitle);
      if (heading) heading.textContent = title;

      current = {
        title,
        index: i,
        num: String(chapters.length + 1).padStart(2, '0'),
        pages: [],
      };
      chapters.push(current);

      const numEl = divider.querySelector('.chapter-num');
      if (numEl) numEl.textContent = current.num;
      section.classList.add('chapter');
      section.dataset.chapterTitle = title;
      section.dataset.chapterNum = current.num;
      return;
    }

    if (section.classList.contains('cover') || body.querySelector('[data-toc]')) return;

    const entry: PageEntry = { title: pageTitle(section), index: i };
    if (current) {
      current.pages.push(entry);
      section.dataset.chapterTitle = current.title;
      section.dataset.chapterNum = current.num;
    } else {
      loose.push(entry);
    }
  });

  return { chapters, loose };
}

function tocAnchor(page: number): HTMLAnchorElement {
  const a = document.createElement('a');
  a.className = 'toc-row';
  a.href = '#' + page;
  a.dataset.goto = String(page);
  return a;
}

const pageLabel = (i: number) => String(i + 1).padStart(2, '0');

function tocText(className: string, text = ''): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = text;
  return el;
}

function tocEmpty(): HTMLParagraphElement {
  const empty = document.createElement('p');
  empty.className = 'muted';
  empty.textContent = '这份幻灯片还没有内容。';
  return empty;
}

export function fillOutline(
  container: HTMLElement,
  outline: Outline,
  { pages = false }: { pages?: boolean } = {},
): void {
  container.innerHTML = '';

  const list = document.createElement('div');
  list.className = 'toc-list';

  if (!outline.chapters.length) {
    if (!outline.loose.length) {
      container.appendChild(tocEmpty());
      return;
    }
    outline.loose.forEach(entry => {
      const row = tocAnchor(entry.index + 1);
      row.classList.add('flat');
      row.append(
        tocText('toc-title', entry.title || '（未命名）'),
        tocText('toc-dots'),
        tocText('toc-page', pageLabel(entry.index)),
      );
      list.appendChild(row);
    });
    container.appendChild(list);
    return;
  }

  outline.chapters.forEach(chapter => {
    const group = document.createElement('div');
    group.className = 'toc-group';

    const row = tocAnchor(chapter.index + 1);
    row.append(
      tocText('toc-num', chapter.num),
      tocText('toc-title', chapter.title || '（未命名）'),
      tocText('toc-dots'),
      tocText('toc-page', pageLabel(chapter.index)),
    );
    group.appendChild(row);

    if (pages && chapter.pages.length) {
      const sub = document.createElement('div');
      sub.className = 'toc-sub-list';
      for (const p of chapter.pages) {
        const a = document.createElement('a');
        a.className = 'toc-sub';
        a.href = '#' + (p.index + 1);
        a.dataset.goto = String(p.index + 1);
        a.append(
          tocText('toc-sub-title', p.title || '（未命名）'),
          tocText('toc-sub-page', pageLabel(p.index)),
        );
        sub.appendChild(a);
      }
      group.appendChild(sub);
    }

    list.appendChild(group);
  });

  const entryCount = outline.chapters.reduce(
    (n, c) => n + 1 + (pages ? c.pages.length : 0),
    0,
  );
  if (pages && entryCount > 12 && container.classList.contains('toc')) {
    list.classList.add('two-col');
  }

  container.appendChild(list);
}
