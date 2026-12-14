import { endings, getScenario } from './data';
import type { Ending, EndingCondition, GameState, Meters, Reason } from './types';

export type { GameState, Reason, Ending };

const INITIAL_METERS: Meters = { budget: 80, time: 80, risk: 35, quality: 45 };

const CRITICAL_FLAGS = [
  'hardcoded_secret',
  'pii_leak',
  'no_rollback',
  'no_review',
  'no_tz',
  'overengineered',
];

function clamp(value: number): number {
  return Math.min(100, Math.max(0, value));
}

function applyEffects(current: Meters, effects: Partial<Meters>): Meters {
  return {
    budget: clamp(current.budget + (effects.budget ?? 0)),
    time: clamp(current.time + (effects.time ?? 0)),
    risk: clamp(current.risk + (effects.risk ?? 0)),
    quality: clamp(current.quality + (effects.quality ?? 0)),
  };
}

function withFlags(current: string[], extra: string[] | undefined): string[] {
  const next = [...current];
  for (const flag of extra ?? []) {
    if (!next.includes(flag)) next.push(flag);
  }
  return next;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleIds(ids: string[], random: () => number): string[] {
  const result = [...ids];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = result[i]!;
    result[i] = result[j]!;
    result[j] = tmp;
  }
  return result;
}

function buildChoiceOrder(scenarioId: string, seed: number): string[][] {
  const scenario = getScenario(scenarioId);
  return scenario.stages.map((stage, stageIndex) => {
    const rng = mulberry32((seed + stageIndex * 2654435761) >>> 0);
    return shuffleIds(
      stage.choices.map((choice) => choice.id),
      rng,
    );
  });
}

export function createGame(scenarioId: string, seed?: number): GameState {
  getScenario(scenarioId);
  const gameSeed = seed ?? ((Math.random() * 0x1_0000_0000) >>> 0);
  return {
    scenarioId,
    stageIndex: 0,
    meters: { ...INITIAL_METERS },
    flags: [],
    history: [],
    lastReply: null,
    seed: gameSeed,
    choiceOrder: buildChoiceOrder(scenarioId, gameSeed),
  };
}

export function isFinished(state: GameState): boolean {
  return state.stageIndex >= getScenario(state.scenarioId).stages.length;
}

export function choose(state: GameState, choiceId: string): GameState {
  if (isFinished(state)) return state;
  const scenario = getScenario(state.scenarioId);
  const stage = scenario.stages[state.stageIndex];
  if (!stage) return state;
  const choice = stage.choices.find((item) => item.id === choiceId);
  if (!choice) throw new Error(`Unknown choice: ${choiceId}`);
  return {
    scenarioId: state.scenarioId,
    stageIndex: state.stageIndex + 1,
    meters: applyEffects(state.meters, choice.effects),
    flags: withFlags(state.flags, choice.flags),
    history: [
      ...state.history,
      { stageId: stage.id, choiceId: choice.id, reply: choice.reply },
    ],
    lastReply: choice.reply,
    seed: state.seed,
    choiceOrder: state.choiceOrder,
  };
}

function isGoodPath(state: GameState): boolean {
  if (state.flags.some((flag) => CRITICAL_FLAGS.includes(flag))) return false;
  const { budget, time, risk, quality } = state.meters;
  return quality >= 70 && risk <= 50 && time >= 16 && budget >= 16;
}

function matches(state: GameState, condition: EndingCondition): boolean {
  switch (condition.kind) {
    case 'flag':
      return state.flags.includes(condition.flag);
    case 'meterAtMost':
      return state.meters[condition.meter] <= condition.value;
    case 'any':
      return condition.checks.some((check) => matches(state, check));
    case 'good':
      return isGoodPath(state);
    case 'mixed':
      return true;
    default: {
      const unreachable: never = condition;
      return unreachable;
    }
  }
}

export function getEnding(state: GameState): Ending | null {
  if (!isFinished(state)) return null;
  return endings.find((ending) => matches(state, ending.condition)) ?? null;
}

function run(text: string): string {
  return `В вашем прогоне: ${text}`;
}

export function getReasons(state: GameState): Reason[] {
  const has = (flag: string) => state.flags.includes(flag);

  let architecture = run(
    'самое простое решение не выбрали. Михаил начинает с декомпозиции и оставляет один сервис, скрипт или n8n.',
  );
  if (has('overengineered')) {
    architecture = run(
      'вы ушли в микросервисы на Kubernetes, и бюджет сгорел. Михаил выбрал бы один сервис, скрипт или n8n.',
    );
  } else if (has('no_tz')) {
    architecture = run(
      'задачу не разложили вопросами — архитектуру пришлось угадывать. Михаил раскладывает задачу до кода.',
    );
  } else if (has('simple_arch') && has('asked_tz')) {
    architecture = run(
      'вы сначала задали вопросы, потом оставили простую схему. Михаил работает в этом порядке: сначала задача, потом код.',
    );
  } else if (has('simple_arch')) {
    architecture = run(
      'вы оставили самое простое работающее решение. Михаил на этом месте делает то же самое.',
    );
  }

  let delivery = run(
    'оценка была на глаз. Михаил называет четыре времени вслух: агент, своё, ожидание клиента и реальный срок.',
  );
  if (has('week_estimate')) {
    delivery = run(
      'оценка «недельку» разъехалась с календарём. Михаил делит срок на время агента, своё время, ожидание ответов клиента и реальный срок.',
    );
  } else if (has('no_tz')) {
    delivery = run(
      'с заказчиком не поговорили до старта. Михаил ведёт проект сам и уточняет задачу напрямую.',
    );
  } else if (has('honest_estimate') && has('asked_tz')) {
    delivery = run(
      'вы говорили с заказчиком и назвали срок из четырёх частей. Михаил так и ведёт проект: сам, без прослойки.',
    );
  } else if (has('honest_estimate')) {
    delivery = run(
      'срок назван по частям — агент, человек, ожидание, календарь. Так Михаил говорит с клиентом.',
    );
  }

  let reliability = run(
    'до спокойного релиза не дошли. Михаил сдаёт иначе: тесты, секреты только в окружении, бэкап и откат симлинком, ПДн маскируются.',
  );
  if (has('hardcoded_secret')) {
    reliability = run('вы захардкодили ключ — у Михаила ключи живут только в env на сервере.');
  } else if (has('pii_leak')) {
    reliability = run(
      'сырые персональные данные ушли во внешнюю LLM. Михаил маскирует ПДн перед отправкой и хранит данные в контуре РФ.',
    );
  } else if (has('no_rollback')) {
    reliability = run(
      'выкатили без бэкапа. Михаил перед каждым релизом сохраняет копию и откатывается переключением симлинка на прошлую папку.',
    );
  } else if (has('no_review')) {
    reliability = run(
      'код ушёл в прод без ревью. Михаил читает дифф агента и опирается на тесты — в одном проекте их больше 1800.',
    );
  } else if (has('reviewed') || has('secrets_env') || has('pii_safe') || has('backup_ready')) {
    reliability = run(
      'ревью, секреты или откат вы удержали. У Михаила это обычный релиз: тесты, ключи в env, бэкап, маскирование ПДн.',
    );
  }

  let ai = run(
    'AI либо не написал код, либо его не с чем было сравнить. Михаил делегирует набор кода и знает, где модель промахивается.',
  );
  if (has('no_review')) {
    ai = run(
      'агенту отдали прод без проверки — и он ошибся. Михаил как раз проектирует и ревьюит, а код пишет AI.',
    );
  } else if (has('reviewed')) {
    ai = run(
      'код писал агент, ревью осталось за человеком. Поэтому у Михаила получается быстро и без слепой веры в модель.',
    );
  }

  return [
    {
      id: 'architecture',
      title: 'Архитектурное мышление',
      text: 'Раскладывает задачу до кода и выбирает самое простое работающее решение.',
      runLine: architecture,
    },
    {
      id: 'delivery',
      title: 'Ведёт проект от клиента до сдачи',
      text: 'Сам общается с заказчиком и доводит проект до сдачи. Оценки честные: время агента, своё время, ожидание ответов клиента, реальный срок.',
      runLine: delivery,
    },
    {
      id: 'reliability',
      title: 'Надёжность в проде',
      text: 'Тесты (в одном проекте 1800+: pytest, hypothesis). Секреты только в окружении сервера. Бэкап перед каждым релизом и откат переключением симлинка на предыдущую папку. Маскирование ПДн перед внешними LLM, данные остаются в контуре РФ.',
      runLine: reliability,
    },
    {
      id: 'ai',
      title: 'AI-first',
      text: 'Проектирует и ревьюит, код пишут AI-агенты — поэтому быстро. И он понимает, где AI ошибается.',
      runLine: ai,
    },
  ];
}
