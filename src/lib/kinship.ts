import type { AtlasDataset, Family, Locale, Person } from '../types/genealogy';
import { extractYear, getDisplayName } from './dates';

export interface SpouseLink {
  family: Family;
  spouse: Person | null;
}

export interface PersonRelations {
  parents: Person[];
  spouses: SpouseLink[];
  siblings: Person[];
  children: Person[];
}

export function getPersonRelations(dataset: AtlasDataset, personId: string): PersonRelations {
  const person = dataset.people[personId];
  if (!person) return { parents: [], spouses: [], siblings: [], children: [] };

  const parentSet = new Set<string>();
  const siblingSet = new Set<string>();

  for (const fid of person.families_as_child || []) {
    const fam = dataset.families[fid];
    if (!fam) continue;
    if (fam.partner1 && dataset.people[fam.partner1]) parentSet.add(fam.partner1);
    if (fam.partner2 && dataset.people[fam.partner2]) parentSet.add(fam.partner2);
    for (const cid of fam.children || []) {
      if (cid !== personId && dataset.people[cid]) siblingSet.add(cid);
    }
  }

  const spouses: SpouseLink[] = [];
  const childSet = new Set<string>();
  for (const fid of person.families_as_spouse || []) {
    const fam = dataset.families[fid];
    if (!fam) continue;
    const otherId = fam.partner1 === personId ? fam.partner2 : fam.partner1;
    spouses.push({
      family: fam,
      spouse: otherId && dataset.people[otherId] ? dataset.people[otherId] : null,
    });
    for (const cid of fam.children || []) {
      if (dataset.people[cid]) childSet.add(cid);
    }
  }

  const byBirth = (a: Person, b: Person) => {
    const ya = extractYear(a.birth?.date) ?? 9999;
    const yb = extractYear(b.birth?.date) ?? 9999;
    if (ya !== yb) return ya - yb;
    return getDisplayName(a).localeCompare(getDisplayName(b));
  };

  return {
    parents: [...parentSet].map((id) => dataset.people[id]).sort(byBirth),
    spouses,
    siblings: [...siblingSet].map((id) => dataset.people[id]).sort(byBirth),
    children: [...childSet].map((id) => dataset.people[id]).sort(byBirth),
  };
}

export interface LineageSet {
  ancestors: Set<string>;
  descendants: Set<string>;
  spouses: Set<string>;
  personIds: Set<string>;
  familyIds: Set<string>;
}

export function getDirectLineage(dataset: AtlasDataset, rootId: string): LineageSet {
  const ancestors = new Set<string>();
  const descendants = new Set<string>();
  const spouses = new Set<string>();
  const familyIds = new Set<string>();

  const upQueue = [rootId];
  const seenUp = new Set<string>([rootId]);
  while (upQueue.length > 0) {
    const cur = upQueue.shift()!;
    const p = dataset.people[cur];
    if (!p) continue;
    for (const fid of p.families_as_child || []) {
      const fam = dataset.families[fid];
      if (!fam) continue;
      familyIds.add(fid);
      for (const par of [fam.partner1, fam.partner2]) {
        if (par && dataset.people[par] && !seenUp.has(par)) {
          seenUp.add(par);
          ancestors.add(par);
          upQueue.push(par);
        }
      }
    }
  }

  const downQueue = [rootId];
  const seenDown = new Set<string>([rootId]);
  while (downQueue.length > 0) {
    const cur = downQueue.shift()!;
    const p = dataset.people[cur];
    if (!p) continue;
    for (const fid of p.families_as_spouse || []) {
      const fam = dataset.families[fid];
      if (!fam) continue;
      familyIds.add(fid);
      const other = fam.partner1 === cur ? fam.partner2 : fam.partner1;
      if (cur === rootId && other && dataset.people[other]) {
        spouses.add(other);
      }
      for (const cid of fam.children || []) {
        if (dataset.people[cid] && !seenDown.has(cid)) {
          seenDown.add(cid);
          descendants.add(cid);
          downQueue.push(cid);
        }
      }
    }
  }

  const personIds = new Set<string>([rootId, ...ancestors, ...descendants, ...spouses]);
  return { ancestors, descendants, spouses, personIds, familyIds };
}

export interface KinshipStep {
  fromId: string;
  toId: string;
  edge: 'up' | 'down' | 'spouse';
  familyId: string;
}

export interface KinshipPathResult {
  found: boolean;
  fromId: string;
  toId: string;
  steps: KinshipStep[];
  personIds: Set<string>;
  familyIds: Set<string>;
  label: string;
}

function describeKinshipSteps(steps: KinshipStep[], target: Person | undefined, locale: Locale): string {
  const isF = target?.sex === 'F';
  const isM = target?.sex === 'M';

  if (steps.length === 0) return locale === 'ru' ? 'Тот же человек' : 'Same person';

  // Pure spouse
  if (steps.length === 1 && steps[0].edge === 'spouse') {
    if (locale === 'ru') return isF ? 'Супруга' : isM ? 'Супруг' : 'Супруг(а)';
    return isF ? 'Wife' : isM ? 'Husband' : 'Spouse';
  }

  // Pure bloodline (only 'up' followed by 'down')
  const hasSpouse = steps.some((s) => s.edge === 'spouse');
  if (!hasSpouse) {
    let up = 0;
    let down = 0;
    let switched = false;
    let pure = true;
    for (const s of steps) {
      if (s.edge === 'up') {
        if (switched) pure = false;
        up++;
      } else if (s.edge === 'down') {
        switched = true;
        down++;
      }
    }

    if (pure) {
      if (up > 0 && down === 0) {
        if (up === 1) return locale === 'ru' ? (isF ? 'Мать' : isM ? 'Отец' : 'Родитель') : isF ? 'Mother' : isM ? 'Father' : 'Parent';
        if (up === 2) return locale === 'ru' ? (isF ? 'Бабушка' : isM ? 'Дедушка' : 'Прародитель') : isF ? 'Grandmother' : isM ? 'Grandfather' : 'Grandparent';
        if (up === 3) return locale === 'ru' ? (isF ? 'Прабабушка' : isM ? 'Прадедушка' : 'Прапрародитель') : isF ? 'Great-grandmother' : isM ? 'Great-grandfather' : 'Great-grandparent';
        const greats = up - 2;
        if (locale === 'ru') return `${'Пра'.repeat(greats).replace(/^./, (c) => c.toUpperCase())}${isF ? 'бабушка' : isM ? 'дедушка' : 'родитель'} (${up} кол.)`;
        return `${greats}× Great-${isF ? 'grandmother' : isM ? 'grandfather' : 'grandparent'}`;
      }
      if (down > 0 && up === 0) {
        if (down === 1) return locale === 'ru' ? (isF ? 'Дочь' : isM ? 'Сын' : 'Ребёнок') : isF ? 'Daughter' : isM ? 'Son' : 'Child';
        if (down === 2) return locale === 'ru' ? (isF ? 'Внучка' : isM ? 'Внук' : 'Внук/внучка') : isF ? 'Granddaughter' : isM ? 'Grandson' : 'Grandchild';
        if (down === 3) return locale === 'ru' ? (isF ? 'Правнучка' : isM ? 'Правнук' : 'Правнук(чка)') : isF ? 'Great-granddaughter' : isM ? 'Great-grandson' : 'Great-grandchild';
        const greats = down - 2;
        if (locale === 'ru') return `${'Пра'.repeat(greats).replace(/^./, (c) => c.toUpperCase())}${isF ? 'внучка' : isM ? 'внук' : 'потомок'} (${down} кол.)`;
        return `${greats}× Great-${isF ? 'granddaughter' : isM ? 'grandson' : 'grandchild'}`;
      }
      if (up === 1 && down === 1) {
        return locale === 'ru' ? (isF ? 'Сестра' : isM ? 'Брат' : 'Сиблинг') : isF ? 'Sister' : isM ? 'Brother' : 'Sibling';
      }
      if (up === 2 && down === 1) {
        return locale === 'ru' ? (isF ? 'Тётя' : isM ? 'Дядя' : 'Дядя / тётя') : isF ? 'Aunt' : isM ? 'Uncle' : 'Aunt / Uncle';
      }
      if (up === 1 && down === 2) {
        return locale === 'ru' ? (isF ? 'Племянница' : isM ? 'Племянник' : 'Племянник(ца)') : isF ? 'Niece' : isM ? 'Nephew' : 'Niece / Nephew';
      }
      if (up === 2 && down === 2) {
        return locale === 'ru'
          ? isF
            ? 'Двоюродная сестра'
            : isM
              ? 'Двоюродный брат'
              : 'Двоюродный брат/сестра'
          : 'First Cousin';
      }
      if (up === down) {
        const deg = up - 1;
        return locale === 'ru' ? `${deg}-юродное родство (${steps.length} шагов)` : `${deg}th Cousin`;
      }
      const minDeg = Math.min(up, down) - 1;
      const removed = Math.abs(up - down);
      if (minDeg >= 1) {
        return locale === 'ru'
          ? `Кровное родство (↑${up}, ↓${down})`
          : `${minDeg === 1 ? '1st' : minDeg === 2 ? '2nd' : `${minDeg}th`} Cousin ${removed}× removed`;
      }
    }
  }

  return locale === 'ru'
    ? `Родственная связь (${steps.length} ${steps.length === 1 ? 'шаг' : steps.length < 5 ? 'шага' : 'шагов'})`
    : `Connected by ${steps.length} kinship ${steps.length === 1 ? 'step' : 'steps'}`;
}

export function findKinshipPath(
  dataset: AtlasDataset,
  fromId: string,
  toId: string,
  locale: Locale,
): KinshipPathResult {
  if (fromId === toId) {
    return {
      found: true,
      fromId,
      toId,
      steps: [],
      personIds: new Set([fromId]),
      familyIds: new Set(),
      label: describeKinshipSteps([], dataset.people[toId], locale),
    };
  }

  // Build adjacency list
  const adj = new Map<string, KinshipStep[]>();
  const addEdge = (step: KinshipStep) => {
    const list = adj.get(step.fromId) || [];
    list.push(step);
    adj.set(step.fromId, list);
  };

  for (const fam of Object.values(dataset.families)) {
    const p1 = fam.partner1 && dataset.people[fam.partner1] ? fam.partner1 : null;
    const p2 = fam.partner2 && dataset.people[fam.partner2] ? fam.partner2 : null;
    if (p1 && p2) {
      addEdge({ fromId: p1, toId: p2, edge: 'spouse', familyId: fam.id });
      addEdge({ fromId: p2, toId: p1, edge: 'spouse', familyId: fam.id });
    }
    for (const cid of fam.children || []) {
      if (!dataset.people[cid]) continue;
      if (p1) {
        addEdge({ fromId: p1, toId: cid, edge: 'down', familyId: fam.id });
        addEdge({ fromId: cid, toId: p1, edge: 'up', familyId: fam.id });
      }
      if (p2) {
        addEdge({ fromId: p2, toId: cid, edge: 'down', familyId: fam.id });
        addEdge({ fromId: cid, toId: p2, edge: 'up', familyId: fam.id });
      }
    }
  }

  const visited = new Set<string>([fromId]);
  const prevStep = new Map<string, KinshipStep>();
  const queue: string[] = [fromId];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === toId) break;
    for (const step of adj.get(cur) || []) {
      if (!visited.has(step.toId)) {
        visited.add(step.toId);
        prevStep.set(step.toId, step);
        queue.push(step.toId);
      }
    }
  }

  if (!visited.has(toId)) {
    return {
      found: false,
      fromId,
      toId,
      steps: [],
      personIds: new Set(),
      familyIds: new Set(),
      label: '',
    };
  }

  const steps: KinshipStep[] = [];
  let cur = toId;
  while (cur !== fromId) {
    const s = prevStep.get(cur)!;
    steps.push(s);
    cur = s.fromId;
  }
  steps.reverse();

  const personIds = new Set<string>([fromId]);
  const familyIds = new Set<string>();
  for (const s of steps) {
    personIds.add(s.toId);
    familyIds.add(s.familyId);
  }

  return {
    found: true,
    fromId,
    toId,
    steps,
    personIds,
    familyIds,
    label: describeKinshipSteps(steps, dataset.people[toId], locale),
  };
}

export interface FanAssociate {
  name: string;
  occurrences: number;
  roles: string[];
  entryIds: string[];
  linkedPeopleIds: string[];
}

/**
 * Surfaces recurring non-family / unlinked associates mentioned across multiple archival entries
 * (FAN club: Friends, Associates, Neighbors — mirroring `genkit coverage --fan`).
 */
export function extractRecurringFanAssociates(dataset: AtlasDataset): FanAssociate[] {
  const map = new Map<string, FanAssociate>();
  for (const entry of Object.values(dataset.entries)) {
    const linkedInEntry = (entry.mentions || [])
      .map((m) => m.person_id)
      .filter((id): id is string => Boolean(id && dataset.people[id]));

    for (const m of entry.mentions || []) {
      if (m.person_id || !m.name_as_written?.trim()) continue;
      const key = m.name_as_written.trim().toLowerCase().replace(/\s+/g, ' ');
      let item = map.get(key);
      if (!item) {
        item = {
          name: m.name_as_written.trim(),
          occurrences: 0,
          roles: [],
          entryIds: [],
          linkedPeopleIds: [],
        };
        map.set(key, item);
      }
      if (!item.entryIds.includes(entry.id)) {
        item.entryIds.push(entry.id);
        item.occurrences++;
      }
      if (m.role && !item.roles.includes(m.role)) item.roles.push(m.role);
      for (const pid of linkedInEntry) {
        if (!item.linkedPeopleIds.includes(pid)) item.linkedPeopleIds.push(pid);
      }
    }
  }

  return [...map.values()]
    .filter((a) => a.occurrences >= 1)
    .sort((a, b) => b.occurrences - a.occurrences || a.name.localeCompare(b.name));
}

export const ALL_BIO_FACETS = [
  'residence',
  'occupation',
  'education',
  'service',
  'religion_community',
  'property_legal',
  'press',
  'honors',
  'migration',
  'burial',
  'media',
  'associates',
] as const;

export function getPersonFacets(person: Person): string[] {
  const facets = new Set<string>();
  for (const ev of person.events || []) {
    if (ev.category) facets.add(ev.category);
  }
  if (person.burial && (person.burial.date || person.burial.place)) facets.add('burial');
  if ((person.media || []).length > 0) facets.add('media');
  return [...facets];
}
