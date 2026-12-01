import type { Locale } from '../types/genealogy';

export interface Translations {
  appName: string;
  tagline: string;
  views: {
    tree: string;
    timeline: string;
    map: string;
    gallery: string;
    archive: string;
  };
  actions: {
    openData: string;
    loadFolder: string;
    loadFile: string;
    loadDemo: string;
    exportJson: string;
    privacyOn: string;
    privacyOff: string;
    searchShort: string;
    searchPlaceholder: string;
    lightTheme: string;
    darkTheme: string;
    allPlaces: string;
    close: string;
    back: string;
    reset: string;
    fitView: string;
    centerFocus: string;
    traceLineage: string;
    stopTrace: string;
    kinshipPath: string;
    clearPath: string;
    showInTree: string;
    showOnMap: string;
    geocodeAll: string;
    stopGeocode: string;
    exportCoords: string;
    download: string;
    rotate: string;
    zoomIn: string;
    zoomOut: string;
    loadingWorkspace: string;
  };
  stats: {
    people: string;
    families: string;
    places: string;
    sources: string;
    entries: string;
    hypotheses: string;
    media: string;
    generations: string;
  };
  confidence: Record<string, string>;
  categories: Record<string, string>;
  inspector: {
    selectPrompt: string;
    vitals: string;
    birth: string;
    death: string;
    burial: string;
    maidenName: string;
    variants: string;
    relations: string;
    parents: string;
    spouses: string;
    siblings: string;
    children: string;
    biography: string;
    notes: string;
    privateNotesHint: string;
    media: string;
    citations: string;
    hypotheses: string;
    noCitations: string;
    noEvents: string;
    needsCitation: string;
    livingBadge: string;
    deceasedBadge: string;
    unknownStatus: string;
    married: string;
    transcript: string;
    mentions: string;
    verifiedBy: string;
    extractedBy: string;
  };
  tree: {
    topDown: string;
    leftRight: string;
    compact: string;
    detailed: string;
    allBranches: string;
    branch: string;
    selectSecondPerson: string;
    noPathFound: string;
    lineageActive: string;
    unlinked: string;
    showUnlinked: string;
    fullTree: string;
    directAncestors: string;
    paternalLine: string;
    maternalLine: string;
  };
  timeline: {
    lifespansMode: string;
    chronicleMode: string;
    allCategories: string;
    sortByBirth: string;
    sortBySurname: string;
    eventsCount: string;
    undatedEvents: string;
  };
  map: {
    mappedPlaces: string;
    unmappedPlaces: string;
    migrationPaths: string;
    allFamily: string;
    selectedOnly: string;
    yearFilter: string;
    attestedNames: string;
    jurisdictions: string;
    eventsHere: string;
    approximatePin: string;
    setManualCoords: string;
    geocodingProgress: string;
    noMappedYet: string;
    noMappedHint: string;
  };
  gallery: {
    all: string;
    portraits: string;
    crops: string;
    originals: string;
    emptyTitle: string;
    emptyHint: string;
    missingFile: string;
    peopleTagged: string;
    linkedEntry: string;
    citation: string;
  };
  archive: {
    peopleTab: string;
    sourcesTab: string;
    entriesTab: string;
    hypothesesTab: string;
    boardTab: string;
    facetCoverage: string;
    fanAssociates: string;
    competingExplanations: string;
    decisiveTest: string;
    evidenceFor: string;
    evidenceAgainst: string;
    rationale: string;
    independentVerified: string;
    unverified: string;
    readyQueue: string;
    blocker: string;
    currentQuestion: string;
  };
  importModal: {
    title: string;
    subtitle: string;
    dropHint: string;
    privacyGuarantee: string;
    pickFolder: string;
    pickFiles: string;
    supportedFormats: string;
    tryDemo: string;
    localWorkspaceHint: string;
    loading: string;
  };
}

const RU: Translations = {
  appName: 'Genealogy Atlas',
  tagline: 'Интерактивный атлас родословной',
  views: {
    tree: 'Дерево',
    timeline: 'Таймлайн',
    map: 'Карта',
    gallery: 'Фото и сканы',
    archive: 'Архив и факты',
  },
  actions: {
    openData: 'Загрузить данные',
    loadFolder: 'Выбрать папку проекта',
    loadFile: 'Файл (.zip / .json / .ged / .html)',
    loadDemo: 'Открыть демо-семью',
    exportJson: 'Экспорт JSON',
    privacyOn: 'Публичный режим',
    privacyOff: 'Полный режим',
    searchShort: 'Поиск…',
    searchPlaceholder: 'Поиск по людям, местам, записям, гипотезам…',
    lightTheme: 'Светлая тема',
    darkTheme: 'Тёмная тема',
    allPlaces: 'Все места',
    close: 'Закрыть',
    back: 'Назад',
    reset: 'Сбросить',
    fitView: 'Вместить всё',
    centerFocus: 'К выбранному',
    traceLineage: 'Линия родства',
    stopTrace: 'Снять выделение',
    kinshipPath: 'Связь с другим…',
    clearPath: 'Убрать путь',
    showInTree: 'На дереве',
    showOnMap: 'На карте',
    geocodeAll: 'Определить координаты (OSM)',
    stopGeocode: 'Остановить',
    exportCoords: 'Сохранить geocache.json',
    download: 'Скачать',
    rotate: 'Повернуть',
    zoomIn: 'Приблизить',
    zoomOut: 'Отдалить',
    loadingWorkspace: 'Загрузка архива…',
  },
  stats: {
    people: 'Персон',
    families: 'Семей',
    places: 'Мест',
    sources: 'Источников',
    entries: 'Записей',
    hypotheses: 'Гипотез',
    media: 'Медиа',
    generations: 'Поколений',
  },
  confidence: {
    fact: 'Подтверждённый факт',
    user_reported: 'Семейное предание',
    probable: 'Вероятно',
    hypothesis: 'Гипотеза',
    lead: 'Наводка',
  },
  categories: {
    birth: 'Рождение',
    death: 'Смерть',
    burial: 'Погребение',
    marriage: 'Брак',
    residence: 'Проживание',
    occupation: 'Занятие / служба',
    education: 'Образование',
    service: 'Военная служба',
    religion_community: 'Приход / община',
    property_legal: 'Имущество / право',
    press: 'Пресса',
    honors: 'Награды',
    migration: 'Переезд / миграция',
    media: 'Фото / документ',
    associates: 'Окружение (FAN)',
    other: 'Событие',
  },
  inspector: {
    selectPrompt: 'Выберите персону на дереве, таймлайне или карте, чтобы открыть карточку.',
    vitals: 'Основные вехи',
    birth: 'Рождение',
    death: 'Смерть',
    burial: 'Погребение',
    maidenName: 'Девичья фамилия',
    variants: 'Варианты написания',
    relations: 'Родственные связи',
    parents: 'Родители',
    spouses: 'Супруги',
    siblings: 'Братья и сёстры',
    children: 'Дети',
    biography: 'Биография и события',
    notes: 'Заметки исследователя',
    privateNotesHint: 'Скрыты в публичном режиме',
    media: 'Фотографии и сканы',
    citations: 'Архивные записи и источники',
    hypotheses: 'Связанные гипотезы',
    noCitations: 'Структурированных записей пока нет.',
    noEvents: 'События биографии пока не добавлены.',
    needsCitation: 'Требует архивного подтверждения',
    livingBadge: 'Жив(а)',
    deceasedBadge: 'Умер(ла)',
    unknownStatus: 'Статус не уточнён',
    married: 'Брак',
    transcript: 'Расшифровка текста',
    mentions: 'Упоминания в документе',
    verifiedBy: 'Проверено',
    extractedBy: 'Извлечено',
  },
  tree: {
    topDown: 'Сверху вниз',
    leftRight: 'Слева направо',
    compact: 'Компактно',
    detailed: 'Подробно',
    allBranches: 'Все ветви',
    branch: 'Ветвь',
    selectSecondPerson: 'Кликните на второго человека на дереве, чтобы построить цепочку родства',
    noPathFound: 'Прямая родственная связь между выбранными людьми не найдена',
    lineageActive: 'Подсвечены предки и потомки',
    unlinked: 'Вне связей',
    showUnlinked: 'Показать без связей',
    fullTree: 'Всё дерево',
    directAncestors: 'Прямые предки',
    paternalLine: 'Отцовская ветвь',
    maternalLine: 'Материнская ветвь',
  },
  timeline: {
    lifespansMode: 'Линии жизни',
    chronicleMode: 'Хроника событий',
    allCategories: 'Все категории',
    sortByBirth: 'По году рождения',
    sortBySurname: 'По фамилии',
    eventsCount: 'событий',
    undatedEvents: 'Без точной даты',
  },
  map: {
    mappedPlaces: 'На карте',
    unmappedPlaces: 'Без координат',
    migrationPaths: 'Маршруты переездов',
    allFamily: 'Вся семья',
    selectedOnly: 'Только выбранный',
    yearFilter: 'Период на карте',
    attestedNames: 'Исторические названия',
    jurisdictions: 'Административная принадлежность',
    eventsHere: 'Связанные события',
    approximatePin: 'приблизительно (район / город)',
    setManualCoords: 'Указать координаты вручную',
    geocodingProgress: 'Определение координат через OpenStreetMap…',
    noMappedYet: 'Пока нет точек с координатами',
    noMappedHint: 'Нажмите «Определить координаты (OSM)», чтобы нанести места из записей на карту — результат сохранится локально в браузере.',
  },
  gallery: {
    all: 'Все',
    portraits: 'Портреты и фото',
    crops: 'Фрагменты (кропы)',
    originals: 'Полные сканы',
    emptyTitle: 'Изображений пока нет',
    emptyHint: 'Загрузите папку проекта целиком (включая sources/), чтобы увидеть все портреты и архивные сканы.',
    missingFile: 'Файл не прикреплён в браузере',
    peopleTagged: 'Упомянутые люди',
    linkedEntry: 'Связанная запись',
    citation: 'Шифр и локатор',
  },
  archive: {
    peopleTab: 'Люди',
    sourcesTab: 'Источники',
    entriesTab: 'Записи',
    hypothesesTab: 'Гипотезы',
    boardTab: 'Линии поиска',
    facetCoverage: 'Полнота биографии',
    fanAssociates: 'Повторяющееся окружение (FAN)',
    competingExplanations: 'Альтернативные объяснения',
    decisiveTest: 'Решающая проверка',
    evidenceFor: 'Доводы «за»',
    evidenceAgainst: 'Доводы «против»',
    rationale: 'Обоснование вывода',
    independentVerified: 'Независимая проверка',
    unverified: 'Ждёт проверки',
    readyQueue: 'Следующие шаги',
    blocker: 'Блокер',
    currentQuestion: 'Текущий вопрос',
  },
  importModal: {
    title: 'Открыть генеалогические данные',
    subtitle: 'Всё работает локально в браузере — ваши семейные данные и сканы никуда не загружаются.',
    dropHint: 'Перетащите сюда папку проекта genkit, архив .zip, файл tree.ged, tree.html или JSON-бандл',
    privacyGuarantee: '100% офлайн-обработка в браузере. Никакого сервера и отправки персональных данных.',
    pickFolder: 'Открыть папку проекта genkit',
    pickFiles: 'Выбрать файл (.zip / .ged / .json / .html)',
    supportedFormats: 'Поддерживается: канонический формат genealogy-agent-kit (data/ + sources/), ZIP-архивы, GEDCOM 5.5.1 (.ged), tree.html и JSON.',
    tryDemo: 'Загрузить синтетическое демо (Линдхольм–Волковы)',
    localWorkspaceHint: 'Совет для разработчиков: можно запустить локально с GENKIT_WORKSPACE=/путь/к/проекту npm run dev',
    loading: 'Читаем файлы и строим атлас…',
  },
};

const EN: Translations = {
  appName: 'Genealogy Atlas',
  tagline: 'Evidence-First Interactive Family Atlas',
  views: {
    tree: 'Tree',
    timeline: 'Timeline',
    map: 'Map',
    gallery: 'Photos & Scans',
    archive: 'Archive & Proof',
  },
  actions: {
    openData: 'Load Data',
    loadFolder: 'Open Workspace Folder',
    loadFile: 'Open File (.zip / .json / .ged / .html)',
    loadDemo: 'Load Demo Family',
    exportJson: 'Export JSON',
    privacyOn: 'Public Mode',
    privacyOff: 'Full Mode',
    searchShort: 'Search…',
    searchPlaceholder: 'Search people, places, entries, hypotheses…',
    lightTheme: 'Light theme',
    darkTheme: 'Dark theme',
    allPlaces: 'All places',
    close: 'Close',
    back: 'Back',
    reset: 'Reset',
    fitView: 'Fit All',
    centerFocus: 'Center Selected',
    traceLineage: 'Trace Lineage',
    stopTrace: 'Clear Highlight',
    kinshipPath: 'Find Relation…',
    clearPath: 'Clear Path',
    showInTree: 'View in Tree',
    showOnMap: 'View on Map',
    geocodeAll: 'Geocode Places (OSM)',
    stopGeocode: 'Stop',
    exportCoords: 'Save geocache.json',
    download: 'Download',
    rotate: 'Rotate',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    loadingWorkspace: 'Loading archive…',
  },
  stats: {
    people: 'People',
    families: 'Families',
    places: 'Places',
    sources: 'Sources',
    entries: 'Entries',
    hypotheses: 'Hypotheses',
    media: 'Media',
    generations: 'Generations',
  },
  confidence: {
    fact: 'Verified Fact',
    user_reported: 'Family Oral Report',
    probable: 'Probable',
    hypothesis: 'Hypothesis',
    lead: 'Lead',
  },
  categories: {
    birth: 'Birth',
    death: 'Death',
    burial: 'Burial',
    marriage: 'Marriage',
    residence: 'Residence',
    occupation: 'Occupation',
    education: 'Education',
    service: 'Military Service',
    religion_community: 'Parish / Community',
    property_legal: 'Property / Legal',
    press: 'Press Mention',
    honors: 'Honors & Awards',
    migration: 'Migration',
    media: 'Photo / Document',
    associates: 'Associates (FAN)',
    other: 'Event',
  },
  inspector: {
    selectPrompt: 'Select any person from the tree, timeline, or map to inspect their dossier.',
    vitals: 'Vital Milestones',
    birth: 'Birth',
    death: 'Death',
    burial: 'Burial',
    maidenName: 'Maiden name',
    variants: 'Name variants',
    relations: 'Family Connections',
    parents: 'Parents',
    spouses: 'Spouses',
    siblings: 'Siblings',
    children: 'Children',
    biography: 'Biography & Life Events',
    notes: 'Researcher Notes',
    privateNotesHint: 'Hidden in public mode',
    media: 'Photos & Archival Scans',
    citations: 'Archival Entries & Citations',
    hypotheses: 'Linked Hypotheses',
    noCitations: 'No structured citations linked yet.',
    noEvents: 'No biographical events recorded yet.',
    needsCitation: 'Needs archival citation',
    livingBadge: 'Living',
    deceasedBadge: 'Deceased',
    unknownStatus: 'Status unknown',
    married: 'Married',
    transcript: 'Verbatim Transcript',
    mentions: 'Mentions in Record',
    verifiedBy: 'Verified by',
    extractedBy: 'Extracted by',
  },
  tree: {
    topDown: 'Top–Down',
    leftRight: 'Left–Right',
    compact: 'Compact',
    detailed: 'Detailed',
    allBranches: 'All Branches',
    branch: 'Branch',
    selectSecondPerson: 'Click a second person on the tree to calculate the kinship path',
    noPathFound: 'No connecting kinship path found between these two individuals',
    lineageActive: 'Highlighting direct ancestors & descendants',
    unlinked: 'Unlinked',
    showUnlinked: 'Show unlinked',
    fullTree: 'Full tree',
    directAncestors: 'Direct ancestors',
    paternalLine: 'Paternal branch',
    maternalLine: 'Maternal branch',
  },
  timeline: {
    lifespansMode: 'Lifespan Ribbons',
    chronicleMode: 'Event Chronicle',
    allCategories: 'All Categories',
    sortByBirth: 'Sort by Birth Year',
    sortBySurname: 'Sort by Surname',
    eventsCount: 'events',
    undatedEvents: 'Without Exact Date',
  },
  map: {
    mappedPlaces: 'Mapped',
    unmappedPlaces: 'Unmapped',
    migrationPaths: 'Migration Arcs',
    allFamily: 'Entire Family',
    selectedOnly: 'Selected Person',
    yearFilter: 'Time Window',
    attestedNames: 'Historical Attested Names',
    jurisdictions: 'Jurisdictions',
    eventsHere: 'Events at This Place',
    approximatePin: 'approximate (district / city)',
    setManualCoords: 'Set coordinates manually',
    geocodingProgress: 'Geocoding places via OpenStreetMap…',
    noMappedYet: 'No mapped places yet',
    noMappedHint: 'Click "Geocode Places (OSM)" to resolve place names onto the map — results are cached locally in your browser.',
  },
  gallery: {
    all: 'All',
    portraits: 'Portraits & Photos',
    crops: 'Record Crops',
    originals: 'Full Scans',
    emptyTitle: 'No media items yet',
    emptyHint: 'Open your full workspace folder (including sources/) to browse portraits and archival scans locally.',
    missingFile: 'Image file not loaded in browser',
    peopleTagged: 'People Mentioned',
    linkedEntry: 'Linked Entry',
    citation: 'Archival Citation',
  },
  archive: {
    peopleTab: 'People',
    sourcesTab: 'Sources',
    entriesTab: 'Entries',
    hypothesesTab: 'Hypotheses',
    boardTab: 'Research Lines',
    facetCoverage: 'Biographical Coverage',
    fanAssociates: 'Recurring Associates (FAN)',
    competingExplanations: 'Competing Explanations',
    decisiveTest: 'Decisive Test',
    evidenceFor: 'Supporting Evidence',
    evidenceAgainst: 'Counter-Evidence',
    rationale: 'Decision Rationale',
    independentVerified: 'Independently Verified',
    unverified: 'Awaiting Verification',
    readyQueue: 'Ready Queue',
    blocker: 'Blocker',
    currentQuestion: 'Current Question',
  },
  importModal: {
    title: 'Open Genealogy Data',
    subtitle: '100% client-side in your browser — your family records and scans never leave your device.',
    dropHint: 'Drop a genkit workspace folder, .zip archive, tree.ged, tree.html, or JSON bundle here',
    privacyGuarantee: 'Zero backend, zero upload. All parsing and image rendering happen locally.',
    pickFolder: 'Open genkit Workspace Folder',
    pickFiles: 'Choose File (.zip / .ged / .json / .html)',
    supportedFormats: 'Supports: genealogy-agent-kit canonical folders (data/ + sources/), ZIP archives, GEDCOM 5.5.1 (.ged), tree.html, and JSON.',
    tryDemo: 'Load Synthetic Demo (Lindholm–Volkov Archive)',
    localWorkspaceHint: 'Local dev tip: run GENKIT_WORKSPACE=/path/to/project npm run dev to mount a folder directly',
    loading: 'Reading workspace files and building atlas…',
  },
};

export function getTranslations(locale: Locale): Translations {
  return locale === 'ru' ? RU : EN;
}

export function pluralize(
  n: number,
  locale: Locale,
  ru: [one: string, few: string, many: string],
  en: [one: string, many: string],
): string {
  if (locale === 'en') {
    return `${n} ${n === 1 ? en[0] : en[1]}`;
  }
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} ${ru[0]}`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} ${ru[1]}`;
  return `${n} ${ru[2]}`;
}

export function formatMediaKind(kind: string, locale: Locale): string {
  if (locale === 'ru') {
    switch (kind) {
      case 'portrait':
        return 'портрет';
      case 'grave':
        return 'памятник';
      case 'crop':
        return 'кроп';
      case 'document':
        return 'документ';
      case 'original':
        return 'скан';
      default:
        return 'медиа';
    }
  }
  return kind;
}

export function detectLocaleFromConfig(language?: string): Locale {
  if (language) {
    const l = language.toLowerCase();
    if (l.includes('ru') || l.includes('рус')) return 'ru';
    if (l.includes('en') || l.includes('англ')) return 'en';
  }
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ru')) {
    return 'ru';
  }
  return 'en';
}
