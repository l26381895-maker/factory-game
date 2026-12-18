// Статические игровые данные MOTIVA FACTORY: ресурсы, станки, рецепты, исследования, зоны, достижения.

export type ItemId =
  | 'iron' | 'copper' | 'aluminum' | 'plastic' | 'chips'
  | 'steel' | 'bolt' | 'gear' | 'plate' | 'part'
  | 'tool' | 'casing' | 'motor' | 'electronics' | 'appliance' | 'device' | 'kit';

export type MachineType =
  | 'furnace' | 'press' | 'lathe' | 'mill' | 'drill'
  | 'robot' | 'packer' | 'sorter' | 'cutter' | 'printer';
export type LogisticType = 'belt' | 'splitter' | 'merger' | 'sortbelt' | 'loader' | 'unloader' | 'container' | 'manipulator';
export type BuildType = MachineType | LogisticType;
export type MState = 'off' | 'idle' | 'working' | 'producing' | 'overload' | 'fault';
export type WorkerRole = 'operator' | 'mechanic' | 'loader' | 'engineer' | 'manager';
export type ZoneId = 'A' | 'B' | 'C' | 'D';

export const TIME_SCALE = 4; // игровых минут в реальную секунду
export const KWH_PRICE = 0.15;
export const START_MONEY = 6000;
export const HALL = { x0: -36, x1: 36, z0: -22, z1: 22, h: 11 };

export interface ItemDef {
  id: ItemId; name: string; icon: string; color: string; price: number; buy: number | null; kind: 'raw' | 'inter' | 'product';
}
export const ITEMS: Record<ItemId, ItemDef> = {
  iron: { id: 'iron', name: 'Железо', icon: '🧲', color: '#9fb0c3', price: 6, buy: 8, kind: 'raw' },
  copper: { id: 'copper', name: 'Медь', icon: '🔶', color: '#e58a50', price: 9, buy: 12, kind: 'raw' },
  aluminum: { id: 'aluminum', name: 'Алюминий', icon: '🥫', color: '#c9dbe6', price: 10, buy: 14, kind: 'raw' },
  plastic: { id: 'plastic', name: 'Пластик', icon: '🧴', color: '#4fd1c5', price: 5, buy: 7, kind: 'raw' },
  chips: { id: 'chips', name: 'Эл. компоненты', icon: '💾', color: '#6fcf97', price: 13, buy: 18, kind: 'raw' },
  steel: { id: 'steel', name: 'Сталь', icon: '⛓️', color: '#6f7f90', price: 24, buy: null, kind: 'inter' },
  bolt: { id: 'bolt', name: 'Болты', icon: '🔩', color: '#f0b429', price: 4, buy: null, kind: 'inter' },
  gear: { id: 'gear', name: 'Шестерёнки', icon: '⚙️', color: '#f59e5b', price: 14, buy: null, kind: 'inter' },
  plate: { id: 'plate', name: 'Металл. пластины', icon: '🟦', color: '#cfd8e0', price: 11, buy: null, kind: 'inter' },
  part: { id: 'part', name: 'Детали механизмов', icon: '🔧', color: '#8f9fb3', price: 28, buy: null, kind: 'inter' },
  tool: { id: 'tool', name: 'Инструменты', icon: '🛠️', color: '#ff7a59', price: 40, buy: null, kind: 'product' },
  casing: { id: 'casing', name: 'Металл. корпуса', icon: '📦', color: '#ff9a4d', price: 55, buy: null, kind: 'product' },
  motor: { id: 'motor', name: 'Электродвигатели', icon: '🌀', color: '#4cb4d9', price: 150, buy: null, kind: 'product' },
  electronics: { id: 'electronics', name: 'Электроника', icon: '📟', color: '#3ec1d3', price: 105, buy: null, kind: 'product' },
  appliance: { id: 'appliance', name: 'Бытовая техника', icon: '🧺', color: '#e9eef3', price: 420, buy: null, kind: 'product' },
  device: { id: 'device', name: 'Пром. устройства', icon: '🖥️', color: '#ffd25e', price: 700, buy: null, kind: 'product' },
  kit: { id: 'kit', name: 'Наборы инструментов', icon: '🧰', color: '#d9a066', price: 190, buy: null, kind: 'product' },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
export const RAW_IDS = ITEM_IDS.filter((i) => ITEMS[i].kind === 'raw');

export type ItemBag = Partial<Record<ItemId, number>>;

export interface Recipe { id: string; name: string; inputs: ItemBag; outputs: ItemBag; time: number }
export interface MachineDef {
  id: MachineType; name: string; desc: string; w: number; d: number; cost: number; power: number; h: number;
  color: number; unlock?: string; recipes: Recipe[]; sorter?: boolean; icon: string;
}

export const MACHINES: Record<MachineType, MachineDef> = {
  furnace: {
    id: 'furnace', name: 'Плавильная печь', icon: '🔥', desc: 'Выплавляет сталь из железа.', w: 3, d: 3, cost: 1800, power: 45, h: 3, color: 0xf2a65a,
    recipes: [{ id: 'steel', name: 'Сталь', inputs: { iron: 2 }, outputs: { steel: 1 }, time: 4 }],
  },
  press: {
    id: 'press', name: 'Пресс', icon: '🗜️', desc: 'Штампует пластины и корпуса.', w: 3, d: 3, cost: 1600, power: 30, h: 3.6, color: 0x6cc9e8,
    recipes: [
      { id: 'plate', name: 'Пластины', inputs: { steel: 1 }, outputs: { plate: 2 }, time: 3 },
      { id: 'casing', name: 'Корпус', inputs: { plate: 2 }, outputs: { casing: 1 }, time: 5 },
    ],
  },
  lathe: {
    id: 'lathe', name: 'Токарный станок', icon: '🌀', desc: 'Точит болты из железа.', w: 3, d: 2, cost: 1200, power: 18, h: 2, color: 0x8fd9a8,
    recipes: [{ id: 'bolt', name: 'Болты', inputs: { iron: 1 }, outputs: { bolt: 3 }, time: 2 }],
  },
  mill: {
    id: 'mill', name: 'Фрезерный станок', icon: '⚙️', desc: 'Вырезает шестерёнки из стали.', w: 3, d: 2, cost: 1500, power: 22, h: 3, color: 0xffd25e,
    recipes: [{ id: 'gear', name: 'Шестерёнки', inputs: { steel: 1 }, outputs: { gear: 2 }, time: 3 }],
  },
  drill: {
    id: 'drill', name: 'Сверлильный станок', icon: '🔩', desc: 'Собирает детали механизмов.', w: 2, d: 2, cost: 1100, power: 12, h: 3, color: 0xff9a4d,
    recipes: [{ id: 'part', name: 'Деталь механизма', inputs: { plate: 1, bolt: 1 }, outputs: { part: 1 }, time: 3 }],
  },
  robot: {
    id: 'robot', name: 'Сборочный робот', icon: '🤖', desc: 'Собирает сложную продукцию.', w: 3, d: 3, cost: 6000, power: 35, h: 3.4, color: 0xf4f6f8, unlock: 'r_robotics',
    recipes: [
      { id: 'tool', name: 'Инструмент', inputs: { plate: 1, bolt: 2 }, outputs: { tool: 1 }, time: 4 },
      { id: 'motor', name: 'Электродвигатель', inputs: { copper: 2, gear: 1, part: 1 }, outputs: { motor: 1 }, time: 6 },
      { id: 'appliance', name: 'Бытовая техника', inputs: { motor: 1, casing: 1, plastic: 1 }, outputs: { appliance: 1 }, time: 8 },
      { id: 'device', name: 'Пром. устройство', inputs: { motor: 1, electronics: 1, casing: 1 }, outputs: { device: 1 }, time: 10 },
    ],
  },
  packer: {
    id: 'packer', name: 'Упаковочная машина', icon: '📦', desc: 'Упаковывает инструменты в наборы.', w: 3, d: 2, cost: 3500, power: 14, h: 2.2, color: 0xffd25e, unlock: 'r_packing',
    recipes: [{ id: 'kit', name: 'Набор инструментов', inputs: { tool: 3 }, outputs: { kit: 1 }, time: 5 }],
  },
  sorter: {
    id: 'sorter', name: 'Сортировочная машина', icon: '🔀', desc: 'Пропускает выбранный товар вперёд, остальное — вбок.', w: 2, d: 2, cost: 2500, power: 8, h: 2.6, color: 0xff9a4d, unlock: 'r_sorting', sorter: true,
    recipes: [],
  },
  cutter: {
    id: 'cutter', name: 'Лазерный резак', icon: '✨', desc: 'Режет алюминий на пластины и корпуса.', w: 3, d: 2, cost: 3000, power: 25, h: 2.8, color: 0xf4f6f8, unlock: 'r_cutting',
    recipes: [
      { id: 'plate_al', name: 'Пластины (Al)', inputs: { aluminum: 1 }, outputs: { plate: 2 }, time: 2.5 },
      { id: 'casing_al', name: 'Корпус (Al)', inputs: { aluminum: 2 }, outputs: { casing: 1 }, time: 4 },
    ],
  },
  printer: {
    id: 'printer', name: 'Промышленный принтер', icon: '🖨️', desc: 'Печатает электронику и пластиковые корпуса.', w: 3, d: 3, cost: 4500, power: 20, h: 3.4, color: 0x4fd1c5, unlock: 'r_printing',
    recipes: [
      { id: 'electronics', name: 'Электроника', inputs: { chips: 2, plastic: 1 }, outputs: { electronics: 1 }, time: 5 },
      { id: 'casing_p', name: 'Корпус (пластик)', inputs: { plastic: 3 }, outputs: { casing: 1 }, time: 4 },
    ],
  },
};
export const MACHINE_IDS = Object.keys(MACHINES) as MachineType[];

export interface LogisticDef { id: LogisticType; name: string; desc: string; w: number; d: number; cost: number; unlock?: string; icon: string }
export const LOGISTICS: Record<LogisticType, LogisticDef> = {
  belt: { id: 'belt', name: 'Конвейер', icon: '➡️', desc: 'Перемещает предметы. Поворот определяется автоматически.', w: 1, d: 1, cost: 10 },
  splitter: { id: 'splitter', name: 'Разветвитель', icon: '🔱', desc: 'Делит поток на три направления.', w: 1, d: 1, cost: 60 },
  merger: { id: 'merger', name: 'Объединитель', icon: '🔗', desc: 'Сводит потоки в один.', w: 1, d: 1, cost: 60 },
  sortbelt: { id: 'sortbelt', name: 'Сортировщик', icon: '🎯', desc: 'Выбранный предмет — вперёд, остальные — вбок.', w: 1, d: 1, cost: 120, unlock: 'r_sorting' },
  loader: { id: 'loader', name: 'Загрузочная станция', icon: '📥', desc: 'Подаёт сырьё со склада на конвейеры.', w: 2, d: 2, cost: 400 },
  unloader: { id: 'unloader', name: 'Выгрузочная станция', icon: '📤', desc: 'Принимает предметы: продаёт или кладёт на склад.', w: 2, d: 2, cost: 400 },
  container: { id: 'container', name: 'Контейнер', icon: '🧱', desc: 'Буфер на 80 предметов.', w: 2, d: 2, cost: 300 },
  manipulator: { id: 'manipulator', name: 'Манипулятор', icon: '🦾', desc: 'Переносит предмет из клетки позади в клетку впереди.', w: 1, d: 1, cost: 350, unlock: 'r_manip' },
};
export const BUILD_ORDER: BuildType[] = [
  'belt', 'splitter', 'merger', 'sortbelt', 'loader', 'unloader', 'container', 'manipulator',
  'furnace', 'press', 'lathe', 'mill', 'drill', 'robot', 'packer', 'sorter', 'cutter', 'printer',
];
export function buildDef(t: BuildType): { name: string; w: number; d: number; cost: number; unlock?: string; icon: string; desc: string } {
  return (MACHINES as Record<string, MachineDef>)[t] ?? (LOGISTICS as Record<string, LogisticDef>)[t];
}
export const isMachineType = (t: string): t is MachineType => t in MACHINES;

export interface ZoneDef { id: ZoneId; name: string; x0: number; x1: number; z0: number; z1: number; cost: number }
export const ZONES: ZoneDef[] = [
  { id: 'A', name: 'Цех А · Основной', x0: -30, x1: 0, z0: -12, z1: 12, cost: 0 },
  { id: 'B', name: 'Цех Б · Сборочный', x0: 0, x1: 30, z0: -12, z1: 12, cost: 8000 },
  { id: 'C', name: 'Цех В · Северный пролёт', x0: -30, x1: 30, z0: -20, z1: -12, cost: 12000 },
  { id: 'D', name: 'Цех Г · Южный пролёт', x0: -30, x1: 30, z0: 12, z1: 20, cost: 16000 },
];

export interface ResearchDef {
  id: string; name: string; desc: string; cost: number; time: number; deps: string[]; tier: number;
  fx?: { speed?: number; energy?: number; belt?: number; quality?: number; maint?: number; workers?: number; cap?: number };
}
export const RESEARCH: ResearchDef[] = [
  { id: 'r_speed1', name: 'Приводы I', desc: '+10% к скорости всех станков.', cost: 1200, time: 40, deps: [], tier: 0, fx: { speed: 0.1 } },
  { id: 'r_energy1', name: 'Энергоэффективность I', desc: '−10% потребления электричества.', cost: 1000, time: 40, deps: [], tier: 0, fx: { energy: 0.1 } },
  { id: 'r_belt1', name: 'Быстрые ленты', desc: '+35% к скорости конвейеров.', cost: 1400, time: 45, deps: [], tier: 0, fx: { belt: 0.35 } },
  { id: 'r_robotics', name: 'Робототехника', desc: 'Открывает Сборочного робота.', cost: 2500, time: 60, deps: ['r_speed1'], tier: 1 },
  { id: 'r_cutting', name: 'Лазерная резка', desc: 'Открывает Лазерный резак.', cost: 1500, time: 50, deps: ['r_energy1'], tier: 1 },
  { id: 'r_sorting', name: 'Сортировка', desc: 'Открывает сортировщик и сортировочную машину.', cost: 1800, time: 50, deps: ['r_belt1'], tier: 1 },
  { id: 'r_manip', name: 'Манипуляторы', desc: 'Открывает автоматические манипуляторы.', cost: 1600, time: 50, deps: ['r_belt1'], tier: 1 },
  { id: 'r_quality1', name: 'Контроль качества I', desc: '+8% к цене продукции.', cost: 2000, time: 55, deps: ['r_speed1'], tier: 1, fx: { quality: 0.08 } },
  { id: 'r_packing', name: 'Упаковка', desc: 'Открывает Упаковочную машину.', cost: 2200, time: 55, deps: ['r_robotics'], tier: 2 },
  { id: 'r_printing', name: '3D-печать', desc: 'Открывает Промышленный принтер.', cost: 2800, time: 60, deps: ['r_cutting'], tier: 2 },
  { id: 'r_speed2', name: 'Приводы II', desc: '+15% к скорости станков.', cost: 3500, time: 70, deps: ['r_speed1', 'r_robotics'], tier: 2, fx: { speed: 0.15 } },
  { id: 'r_energy2', name: 'Энергоэффективность II', desc: '−15% электричества.', cost: 3200, time: 70, deps: ['r_energy1', 'r_cutting'], tier: 2, fx: { energy: 0.15 } },
  { id: 'r_belt2', name: 'Магнитные ленты', desc: '+40% к скорости конвейеров.', cost: 3500, time: 70, deps: ['r_belt1', 'r_manip'], tier: 2, fx: { belt: 0.4 } },
  { id: 'r_contracts', name: 'Контракты', desc: 'Открывает крупные контракты с дедлайном.', cost: 2500, time: 60, deps: ['r_quality1'], tier: 2 },
  { id: 'r_quality2', name: 'Контроль качества II', desc: '+12% к цене продукции.', cost: 5000, time: 80, deps: ['r_quality1', 'r_contracts'], tier: 3, fx: { quality: 0.12 } },
  { id: 'r_auto', name: 'Полная автоматизация', desc: '+15% к эффективности работников.', cost: 6000, time: 90, deps: ['r_robotics', 'r_manip'], tier: 3, fx: { workers: 0.15 } },
  { id: 'r_ai', name: 'ИИ-менеджмент', desc: '−25% расходов на обслуживание.', cost: 7000, time: 90, deps: ['r_energy2', 'r_auto'], tier: 4, fx: { maint: 0.25 } },
];

export interface RoleDef { id: WorkerRole; name: string; base: number; color: number; desc: string; icon: string }
export const ROLES: Record<WorkerRole, RoleDef> = {
  operator: { id: 'operator', name: 'Оператор', base: 90, color: 0xff9a4d, icon: '👷', desc: 'Закрепляется за станком: +скорость, реже поломки.' },
  mechanic: { id: 'mechanic', name: 'Механик', base: 110, color: 0x4fd1c5, icon: '🔧', desc: 'Сам чинит неисправные станки.' },
  loader: { id: 'loader', name: 'Грузчик', base: 75, color: 0xffd25e, icon: '📦', desc: 'Переносит сырьё со склада к станкам и забирает продукцию.' },
  engineer: { id: 'engineer', name: 'Инженер', base: 160, color: 0x6cc9e8, icon: '🧪', desc: 'Ускоряет исследования, снижает расход энергии.' },
  manager: { id: 'manager', name: 'Менеджер', base: 220, color: 0x8fd9a8, icon: '💼', desc: 'Повышает цены продаж и награды заказов.' },
};
export const WORKER_NAMES = ['Алексей', 'Мария', 'Игорь', 'Ольга', 'Дмитрий', 'Анна', 'Сергей', 'Елена', 'Павел', 'Наталья', 'Роман', 'Ксения', 'Артём', 'Вера', 'Тимур', 'Лиза'];

export interface Achievement { id: string; name: string; desc: string; reward: number; icon: string }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'a_first', name: 'Первая деталь', desc: 'Произведите первую единицу продукции.', reward: 100, icon: '🥇' },
  { id: 'a_100', name: 'Сотня', desc: 'Произведите 100 предметов.', reward: 400, icon: '💯' },
  { id: 'a_500', name: 'Конвейер в деле', desc: 'Произведите 500 предметов.', reward: 1500, icon: '🏭' },
  { id: 'a_sell', name: 'Торговец', desc: 'Продайте 100 предметов.', reward: 500, icon: '💰' },
  { id: 'a_belts', name: 'Инженер логистики', desc: 'Постройте 30 конвейеров.', reward: 600, icon: '🛤️' },
  { id: 'a_m5', name: 'Целый цех', desc: 'Имейте 5 станков одновременно.', reward: 1000, icon: '⚙️' },
  { id: 'a_hire', name: 'Командная работа', desc: 'Наймите 3 работников.', reward: 600, icon: '👥' },
  { id: 'a_res', name: 'Учёный', desc: 'Изучите 5 технологий.', reward: 1500, icon: '🔬' },
  { id: 'a_motor', name: 'Электрификация', desc: 'Произведите 10 электродвигателей.', reward: 2000, icon: '🌀' },
  { id: 'a_20k', name: 'Состояние', desc: 'Накопите $20 000.', reward: 2000, icon: '💎' },
  { id: 'a_100k', name: 'Промышленный магнат', desc: 'Накопите $100 000.', reward: 10000, icon: '👑' },
  { id: 'a_zone', name: 'Расширение', desc: 'Откройте новую зону.', reward: 1000, icon: '🗝️' },
  { id: 'a_orders', name: 'Надёжный поставщик', desc: 'Выполните 3 заказа.', reward: 1200, icon: '📜' },
  { id: 'a_device', name: 'Высокие технологии', desc: 'Произведите промышленное устройство.', reward: 3000, icon: '🚀' },
];

export const MAX_UPGRADE = 5;
export const BELT_UPGRADES = [0, 900, 2200, 4800];
export const WAREHOUSE_UPGRADES = [0, 700, 1800, 4000];
export const BASE_WAREHOUSE_CAP = 300;
