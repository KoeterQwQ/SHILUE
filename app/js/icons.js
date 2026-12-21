export function icon(name, className = '') {
  const cls = className ? `icon ${className}` : 'icon';
  return `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
}
