import { el, focusHeading } from './dom';

export function renderIntro(
  root: HTMLElement,
  actions: {
    start: () => void;
    decompose: () => void;
    continueGame?: () => void;
    seeEnding?: () => void;
  },
): void {
  root.replaceChildren();
  const panel = el('section', { className: 'panel' });
  const dots = el('div', { className: 'dots', attrs: { 'aria-hidden': 'true' } });
  dots.append(el('span'), el('span'), el('span'));
  const kicker = el('p', { className: 'kicker', text: 'Михаил Маляренко' });
  const title = el('h1', { text: 'Почему со мной стоит работать' });
  const prompt = el('p', { className: 'prompt' });
  prompt.append(el('span', { attrs: { 'aria-hidden': 'true' }, text: '> ' }), document.createTextNode('симулятор техлида'));
  const lead = el('p', {
    className: 'lead',
    text: 'Вам приносят запрос, в котором всё горит и «должно само». Вы играете клиента: на каждом шаге три решения. Одно — как проект ведёт Михаил. Второе — срез, который выглядит быстрее. Третье — идея, после которой пригодится откат.',
  });
  const more = el('p', {
    text: 'Четыре шкалы едут с вами: бюджет, срок, риск, качество. Финал — не мораль, а сдача. И то, что в этом прогоне с ней стало.',
  });
  const actionsRow = el('div', { className: 'actions' });
  const start = el('button', { className: 'btn', text: 'Выбрать запрос', attrs: { type: 'button' } });
  start.addEventListener('click', actions.start);
  actionsRow.append(start);
  if (actions.continueGame) {
    const resume = el('button', {
      className: 'btn secondary',
      text: 'Продолжить прогон',
      attrs: { type: 'button' },
    });
    resume.addEventListener('click', actions.continueGame);
    actionsRow.append(resume);
  }
  if (actions.seeEnding) {
    const ending = el('button', {
      className: 'btn secondary',
      text: 'К итогам прогона',
      attrs: { type: 'button' },
    });
    ending.addEventListener('click', actions.seeEnding);
    actionsRow.append(ending);
  }
  const decompose = el('button', {
    className: 'btn secondary',
    text: 'Разложить свою задачу',
    attrs: { type: 'button' },
  });
  decompose.classList.add('wide');
  decompose.addEventListener('click', actions.decompose);
  actionsRow.append(decompose);
  panel.append(dots, kicker, title, prompt, lead, more, actionsRow);
  root.append(panel);
  focusHeading(root);
}
