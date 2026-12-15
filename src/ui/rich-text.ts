import { chrome } from '../game/chrome';

const NDA = /клиент\p{L}* под NDA|NDA/giu;

export function appendRichText(parent: HTMLElement, text: string): void {
  const pattern = new RegExp(NDA.source, NDA.flags);
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const found = match[0];
    let index = match.index ?? 0;
    if (index < cursor) continue;
    let end = index + found.length;
    let label = found;
    const open = /\(\s*$/.exec(text.slice(cursor, index));
    const close = /^\s*\)/.exec(text.slice(end));
    if (open && close) {
      index -= open[0].length;
      end += close[0].length;
      label = `(${found})`;
    }
    if (index > cursor) parent.append(document.createTextNode(text.slice(cursor, index)));
    parent.append(ndaButton(label));
    cursor = end;
  }
  if (cursor < text.length) parent.append(document.createTextNode(text.slice(cursor)));
}

function ndaButton(label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'nda';
  button.setAttribute('aria-label', label);
  const mark = /NDA/i.exec(label);
  if (mark?.index !== undefined) {
    button.append(document.createTextNode(label.slice(0, mark.index)));
    const word = document.createElement('span');
    word.className = 'nda-word';
    word.textContent = label.slice(mark.index, mark.index + mark[0].length);
    button.append(word);
    button.append(document.createTextNode(label.slice(mark.index + mark[0].length)));
  } else {
    button.textContent = label;
  }
  button.addEventListener('click', () => {
    button.classList.add('is-redacted');
    button.title = chrome.ndaTip;
    button.setAttribute('aria-label', chrome.ndaTip);
  });
  return button;
}
