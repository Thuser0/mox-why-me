export function el<T extends keyof HTMLElementTagNameMap>(
  tag: T,
  options?: {
    className?: string;
    text?: string;
    attrs?: Record<string, string>;
  },
): HTMLElementTagNameMap[T] {
  const node = document.createElement(tag);
  if (options?.className) node.className = options.className;
  if (options?.text !== undefined) node.textContent = options.text;
  if (options?.attrs) {
    for (const [key, value] of Object.entries(options.attrs)) node.setAttribute(key, value);
  }
  return node;
}

export function button(
  text: string,
  options?: { className?: string; attrs?: Record<string, string> },
): HTMLButtonElement {
  return el('button', {
    className: options?.className,
    text,
    attrs: { type: 'button', ...options?.attrs },
  });
}

export function focusHeading(scope: ParentNode): void {
  const heading = scope.querySelector('h1');
  if (heading instanceof HTMLElement) {
    heading.tabIndex = -1;
    heading.focus();
  }
}
