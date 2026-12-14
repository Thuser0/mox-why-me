export const chrome = {
  toComplications: 'К усложнениям',
  nextTurn: 'Следующий ход',
  showBossAnswer: 'Показать ответ',
  toFinal: 'Собрать ТЗ',
  replay: 'Сыграть ещё раз',
  download: 'Скачать схему PNG',
  freeLabel: 'Своё усложнение',
  freeSubmit: 'Отправить усложнение',
  liveModel: 'Живая модель',
  scripted: 'Заготовка сценария',
  scriptedOffline: 'Заготовка сценария: нет сети',
  limited: 'Слишком много запросов, попробуйте через минуту',
  thinking: 'Думаю…',
  ndaTip: 'Расскажу при личной встрече. Но название всё равно не скажу',
  turn: (current: number, total: number) => `Ход ${current} из ${total}`,
} as const;

export function sourceMarker(source: 'llm' | 'fallback', model: string | null, offline: boolean): string {
  if (source === 'llm' && model && !offline) return `${chrome.liveModel}: ${model}`;
  if (offline) return chrome.scriptedOffline;
  return chrome.scripted;
}
