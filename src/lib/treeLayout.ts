import type { AtlasDataset, Family, Person } from '../types/genealogy';
import { extractYear, getDisplayName } from './dates';

export type TreeOrientation = 'top-down' | 'left-right';
export type TreeDensity = 'detailed' | 'compact';
export type BranchSide = 'paternal' | 'maternal' | 'root';

export interface LayoutPersonNode {
  id: string;
  person: Person;
  x: number;
  y: number;
  width: number;
  height: number;
  generation: number;
  componentId: number;
  branchSide?: BranchSide;
}

export interface LayoutMarriageNode {
  familyId: string;
  family: Family;
  x: number;
  y: number;
  p1Id: string | null;
  p2Id: string | null;
  yearLabel: string;
  componentId: number;
}

export interface LayoutEdge {
  id: string;
  kind: 'spouse' | 'parent-child';
  familyId: string;
  fromPersonId?: string;
  toPersonId?: string;
  d: string;
  componentId: number;
  branchSide?: BranchSide;
}

export interface GenerationBand {
  generation: number;
  y: number;
  height: number;
  yearLabel: string;
  count: number;
}

export interface TreeBranchInfo {
  componentId: number;
  label: string;
  personCount: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  isSolo: boolean;
}

export interface RootBranchSplit {
  componentId: number;
  anchorId: string;
  seamX: number;
  minY: number;
  maxY: number;
  paternalLabel: string;
  maternalLabel: string;
  paternalMinX: number;
  paternalMaxX: number;
  maternalMinX: number;
  maternalMaxX: number;
}

export interface TreeLayoutResult {
  nodes: LayoutPersonNode[];
  nodesById: Record<string, LayoutPersonNode>;
  marriages: LayoutMarriageNode[];
  edges: LayoutEdge[];
  generations: GenerationBand[];
  branches: TreeBranchInfo[];
  rootSplits: RootBranchSplit[];
  bounds: { width: number; height: number };
  generationCount: number;
  unlinkedCount: number;
}

export interface TreeLayoutOptions {
  orientation?: TreeOrientation;
  density?: TreeDensity;
  showUnlinked?: boolean;
  branchFilter?: number | null;
  focusRootId?: string | null;
  pedigreeOnly?: boolean;
}

interface ContourBlock {
  /** Relative primary-axis center coordinate for each person in this block */
  centers: Map<string, number>;
  /** Minimum primary-axis edge per generation */
  minEdge: Map<number, number>;
  /** Maximum primary-axis edge per generation */
  maxEdge: Map<number, number>;
}

function createSingleBlock(pid: string, g: number, itemSize: number): ContourBlock {
  const half = itemSize / 2;
  return {
    centers: new Map([[pid, 0]]),
    minEdge: new Map([[g, -half]]),
    maxEdge: new Map([[g, half]]),
  };
}

function shiftBlock(block: ContourBlock, delta: number): void {
  if (Math.abs(delta) < 1e-6) return;
  for (const [id, c] of block.centers) block.centers.set(id, c + delta);
  for (const [g, v] of block.minEdge) block.minEdge.set(g, v + delta);
  for (const [g, v] of block.maxEdge) block.maxEdge.set(g, v + delta);
}

function absorbBlock(target: ContourBlock, source: ContourBlock): void {
  for (const [id, c] of source.centers) target.centers.set(id, c);
  for (const [g, v] of source.minEdge) {
    const cur = target.minEdge.get(g);
    target.minEdge.set(g, cur === undefined ? v : Math.min(cur, v));
  }
  for (const [g, v] of source.maxEdge) {
    const cur = target.maxEdge.get(g);
    target.maxEdge.set(g, cur === undefined ? v : Math.max(cur, v));
  }
}

/**
 * Computes the minimal rightward shift for `right` so it never overlaps `left`
 * at any shared generation (or globally across all generations when `strictColumns` is set).
 */
function computeSideBySideShift(
  left: ContourBlock,
  right: ContourBlock,
  gap: number,
  strictColumns = false,
): number {
  if (strictColumns) {
    const overallLeftMax = Math.max(...left.maxEdge.values());
    const overallRightMin = Math.min(...right.minEdge.values());
    return overallLeftMax + gap - overallRightMin;
  }
  let maxRequired = -Infinity;
  for (const [g, lMax] of left.maxEdge) {
    const rMin = right.minEdge.get(g);
    if (rMin !== undefined) {
      maxRequired = Math.max(maxRequired, lMax + gap - rMin);
    }
  }
  // If blocks share no generation directly, keep right block cleanly past left block's nearest gen
  if (!Number.isFinite(maxRequired)) {
    const overallLeftMax = Math.max(...left.maxEdge.values());
    const overallRightMin = Math.min(...right.minEdge.values());
    maxRequired = overallLeftMax + gap - overallRightMin;
  }
  return maxRequired;
}

function mergeSideBySide(
  left: ContourBlock,
  right: ContourBlock,
  gap: number,
  strictColumns = false,
): ContourBlock {
  const shift = computeSideBySideShift(left, right, gap, strictColumns);
  shiftBlock(right, shift);
  const merged: ContourBlock = {
    centers: new Map(left.centers),
    minEdge: new Map(left.minEdge),
    maxEdge: new Map(left.maxEdge),
  };
  absorbBlock(merged, right);
  return merged;
}

function assignExactGenerations(
  compIds: string[],
  compFamilies: Family[],
  dataset: AtlasDataset,
  seedId: string,
): Map<string, number> {
  const compSet = new Set(compIds);
  const adj = new Map<string, Array<{ to: string; delta: number }>>();
  for (const id of compIds) adj.set(id, []);

  for (const f of compFamilies) {
    const p1 = f.partner1 && compSet.has(f.partner1) ? f.partner1 : null;
    const p2 = f.partner2 && compSet.has(f.partner2) ? f.partner2 : null;
    if (p1 && p2) {
      adj.get(p1)!.push({ to: p2, delta: 0 });
      adj.get(p2)!.push({ to: p1, delta: 0 });
    }
    for (const cid of f.children || []) {
      if (!compSet.has(cid)) continue;
      if (p1) {
        adj.get(p1)!.push({ to: cid, delta: 1 });
        adj.get(cid)!.push({ to: p1, delta: -1 });
      }
      if (p2) {
        adj.get(p2)!.push({ to: cid, delta: 1 });
        adj.get(cid)!.push({ to: p2, delta: -1 });
      }
    }
  }

  const gen = new Map<string, number>();
  const bfsFrom = (start: string) => {
    gen.set(start, 0);
    const q = [start];
    while (q.length > 0) {
      const cur = q.shift()!;
      const curG = gen.get(cur)!;
      for (const edge of adj.get(cur) || []) {
        if (!gen.has(edge.to)) {
          gen.set(edge.to, curG + edge.delta);
          q.push(edge.to);
        }
      }
    }
  };

  bfsFrom(seedId);
  for (const id of compIds) {
    if (!gen.has(id)) bfsFrom(id);
  }

  // Ensure parent < child holds even if a cross-generation marriage existed in DAG
  for (let pass = 0; pass < compIds.length; pass++) {
    let changed = false;
    for (const f of compFamilies) {
      const p1 = f.partner1 && compSet.has(f.partner1) ? f.partner1 : null;
      const p2 = f.partner2 && compSet.has(f.partner2) ? f.partner2 : null;
      const pGen = Math.max(p1 ? gen.get(p1)! : -Infinity, p2 ? gen.get(p2)! : -Infinity);
      if (!Number.isFinite(pGen)) continue;
      for (const cid of f.children || []) {
        if (!compSet.has(cid)) continue;
        if (gen.get(cid)! <= pGen) {
          gen.set(cid, pGen + 1);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  // Normalize min generation to 0
  const minG = Math.min(...gen.values());
  for (const [id, g] of gen) gen.set(id, g - minG);

  // Silence unused dataset lint if needed
  void dataset;
  return gen;
}

function countPersonAncestors(dataset: AtlasDataset, startId: string): number {
  const seen = new Set<string>([startId]);
  const q = [startId];
  while (q.length > 0) {
    const cur = q.shift()!;
    for (const fid of dataset.people[cur]?.families_as_child || []) {
      const fam = dataset.families[fid];
      if (!fam) continue;
      for (const par of [fam.partner1, fam.partner2]) {
        if (par && dataset.people[par] && !seen.has(par)) {
          seen.add(par);
          q.push(par);
        }
      }
    }
  }
  return seen.size - 1;
}

function pickPedigreeFocalId(dataset: AtlasDataset, focusRootId?: string | null): string | null {
  if (focusRootId && dataset.people[focusRootId]) {
    const hasParents = (dataset.people[focusRootId].families_as_child || []).some((fid) => {
      const fam = dataset.families[fid];
      return Boolean(fam && ((fam.partner1 && dataset.people[fam.partner1]) || (fam.partner2 && dataset.people[fam.partner2])));
    });
    if (hasParents) return focusRootId;
  }

  let bestId: string | null = null;
  let bestScore = -1;
  for (const p of Object.values(dataset.people)) {
    const anc = countPersonAncestors(dataset, p.id);
    const by = extractYear(p.birth?.date) ?? 0;
    const score = anc * 10000 + by;
    if (score > bestScore) {
      bestScore = score;
      bestId = p.id;
    }
  }
  return bestId;
}

function filterDirectPedigreeDataset(dataset: AtlasDataset, focusRootId?: string | null): AtlasDataset {
  const focalId = pickPedigreeFocalId(dataset, focusRootId);
  if (!focalId) return dataset;

  const directSet = new Set<string>([focalId]);
  const q = [focalId];
  while (q.length > 0) {
    const cur = q.shift()!;
    for (const fid of dataset.people[cur]?.families_as_child || []) {
      const fam = dataset.families[fid];
      if (!fam) continue;
      for (const par of [fam.partner1, fam.partner2]) {
        if (par && dataset.people[par] && !directSet.has(par)) {
          directSet.add(par);
          q.push(par);
        }
      }
    }
  }

  const keptFamilies: Record<string, Family> = {};
  for (const fam of Object.values(dataset.families)) {
    const children = (fam.children || []).filter((cid) => directSet.has(cid));
    if (children.length === 0) continue;
    const partner1 = fam.partner1 && directSet.has(fam.partner1) ? fam.partner1 : null;
    const partner2 = fam.partner2 && directSet.has(fam.partner2) ? fam.partner2 : null;
    if (!partner1 && !partner2) continue;
    keptFamilies[fam.id] = {
      ...fam,
      partner1,
      partner2,
      children,
    };
  }

  const keptPeople: Record<string, Person> = {};
  for (const id of directSet) {
    const p = dataset.people[id];
    if (!p) continue;
    keptPeople[id] = {
      ...p,
      families_as_child: (p.families_as_child || []).filter((fid) => Boolean(keptFamilies[fid])),
      families_as_spouse: (p.families_as_spouse || []).filter((fid) => Boolean(keptFamilies[fid])),
    };
  }

  return {
    ...dataset,
    people: keptPeople,
    families: keptFamilies,
  };
}

/**
 * Deterministic pedigree-aware, contour-packed family tree layout engine.
 * - Uses exact BFS generation alignment (so different centuries never mix on the same row)
 * - Uses recursive ancestor/descendant contour packing (so paternal and maternal branches stay cleanly separated)
 * - Pulls spouses cleanly together with marriage pills and centers parents over children
 * - Staggers parent-child bus lanes per generation so different families' edges never fuse visually
 */
export function computeTreeLayout(rawDataset: AtlasDataset, options: TreeLayoutOptions = {}): TreeLayoutResult {
  const dataset = options.pedigreeOnly
    ? filterDirectPedigreeDataset(rawDataset, options.focusRootId)
    : rawDataset;
  const orientation: TreeOrientation = options.orientation || 'top-down';
  const density: TreeDensity = options.density || 'detailed';
  const showUnlinked = options.pedigreeOnly ? false : (options.showUnlinked ?? true);

  const cardW = density === 'compact' ? 204 : 256;
  const cardH = density === 'compact' ? 70 : 104;
  const itemSize = orientation === 'top-down' ? cardW : cardH;
  const coupleGap = 44;
  const siblingGap = 32;
  const branchGap = 76;
  const baseRankGap = orientation === 'top-down' ? (density === 'compact' ? 92 : 112) : 114;
  const componentGap = 128;

  const peopleList = Object.values(dataset.people);
  const familiesList = Object.values(dataset.families);

  // 1. Connected components
  const adj = new Map<string, Set<string>>();
  for (const p of peopleList) adj.set(p.id, new Set());
  for (const f of familiesList) {
    const members = [f.partner1, f.partner2, ...(f.children || [])].filter(
      (id): id is string => Boolean(id && dataset.people[id]),
    );
    for (const a of members) {
      for (const b of members) {
        if (a !== b) adj.get(a)!.add(b);
      }
    }
  }

  const visitedComp = new Set<string>();
  const rawComponents: string[][] = [];
  for (const p of peopleList) {
    if (visitedComp.has(p.id)) continue;
    const comp: string[] = [];
    const q = [p.id];
    visitedComp.add(p.id);
    while (q.length > 0) {
      const cur = q.shift()!;
      comp.push(cur);
      for (const nb of adj.get(cur) || []) {
        if (!visitedComp.has(nb)) {
          visitedComp.add(nb);
          q.push(nb);
        }
      }
    }
    rawComponents.push(comp);
  }

  const connectedComps = rawComponents
    .filter((c) => c.length > 1)
    .sort((a, b) => b.length - a.length);
  const soloIds = rawComponents
    .filter((c) => c.length === 1)
    .map((c) => c[0])
    .sort((a, b) => {
      const ya = extractYear(dataset.people[a]?.birth?.date) ?? 9999;
      const yb = extractYear(dataset.people[b]?.birth?.date) ?? 9999;
      if (ya !== yb) return ya - yb;
      return getDisplayName(dataset.people[a]).localeCompare(getDisplayName(dataset.people[b]));
    });

  const allComponents: Array<{ ids: string[]; isSolo: boolean }> = connectedComps.map((ids) => ({
    ids,
    isSolo: false,
  }));
  if (showUnlinked && soloIds.length > 0) {
    allComponents.push({ ids: soloIds, isSolo: true });
  }

  const pickBranchLabel = (ids: string[], isSolo: boolean): string => {
    if (isSolo) return 'Unlinked';
    const counts = new Map<string, number>();
    for (const id of ids) {
      const s = dataset.people[id]?.names?.surname?.trim();
      if (s) counts.set(s, (counts.get(s) || 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    if (top.length > 0) return top[0][0];
    return getDisplayName(dataset.people[ids[0]]).split(' ')[0] || 'Branch';
  };

  const allBranchesMeta = allComponents.map((c, idx) => ({
    componentId: idx,
    label: pickBranchLabel(c.ids, c.isSolo),
    ids: c.ids,
    isSolo: c.isSolo,
  }));

  const activeComponents =
    options.branchFilter !== undefined && options.branchFilter !== null
      ? allBranchesMeta.filter((b) => b.componentId === options.branchFilter)
      : allBranchesMeta;

  const nodes: LayoutPersonNode[] = [];
  const nodesById: Record<string, LayoutPersonNode> = {};
  const marriages: LayoutMarriageNode[] = [];
  const edges: LayoutEdge[] = [];
  const branches: TreeBranchInfo[] = [];
  const rootSplits: RootBranchSplit[] = [];
  let maxGenCount = 0;

  // Leave subtle left gutter for generation row labels and top space for branch header pills in top-down mode
  const startMarginX = orientation === 'top-down' ? 112 : 64;
  const startMarginY = 92;
  let cursorPrimary = orientation === 'top-down' ? startMarginX : startMarginY;

  for (const comp of activeComponents) {
    const compSet = new Set(comp.ids);
    const compFamilies = familiesList.filter((f) => {
      const members = [f.partner1, f.partner2, ...(f.children || [])].filter(Boolean) as string[];
      return members.some((m) => compSet.has(m));
    });

    if (comp.isSolo) {
      const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(comp.ids.length))));
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      comp.ids.forEach((pid, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x =
          orientation === 'top-down'
            ? cursorPrimary + col * (cardW + siblingGap)
            : startMarginX + col * (cardW + siblingGap);
        const y =
          orientation === 'top-down'
            ? startMarginY + row * (cardH + 32)
            : cursorPrimary + row * (cardH + 32);

        const node: LayoutPersonNode = {
          id: pid,
          person: dataset.people[pid],
          x,
          y,
          width: cardW,
          height: cardH,
          generation: 0,
          componentId: comp.componentId,
        };
        nodes.push(node);
        nodesById[pid] = node;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x + cardW);
        maxY = Math.max(maxY, y + cardH);
      });

      branches.push({
        componentId: comp.componentId,
        label: comp.label,
        personCount: comp.ids.length,
        minX,
        minY,
        maxX,
        maxY,
        isSolo: true,
      });

      cursorPrimary = (orientation === 'top-down' ? maxX : maxY) + componentGap;
      continue;
    }

    // Helper: count ancestors reachable from a person
    const countAncestors = (pid: string): number => {
      const seen = new Set<string>([pid]);
      const q = [pid];
      while (q.length > 0) {
        const cur = q.shift()!;
        for (const fid of dataset.people[cur]?.families_as_child || []) {
          const fam = dataset.families[fid];
          if (!fam) continue;
          for (const par of [fam.partner1, fam.partner2]) {
            if (par && compSet.has(par) && !seen.has(par)) {
              seen.add(par);
              q.push(par);
            }
          }
        }
      }
      return seen.size - 1;
    };

    // Pick focal anchor: explicit focusRootId if inside component, else person with maximum ancestors
    let anchorId = comp.ids[0];
    if (options.focusRootId && compSet.has(options.focusRootId)) {
      anchorId = options.focusRootId;
    } else {
      let bestScore = -1;
      for (const id of comp.ids) {
        const anc = countAncestors(id);
        const by = extractYear(dataset.people[id]?.birth?.date) ?? 0;
        const score = anc * 10000 + by;
        if (score > bestScore) {
          bestScore = score;
          anchorId = id;
        }
      }
    }

    // 2. Exact BFS generation assignment
    const gen = assignExactGenerations(comp.ids, compFamilies, dataset, anchorId);
    const maxGen = Math.max(...gen.values());
    maxGenCount = Math.max(maxGenCount, maxGen + 1);

    // 3. Recursive Pedigree-Aware Contour Packing
    const placed = new Set<string>();

    const sortByBirth = (ids: string[]) =>
      [...ids].sort((a, b) => {
        const ya = extractYear(dataset.people[a]?.birth?.date) ?? 9999;
        const yb = extractYear(dataset.people[b]?.birth?.date) ?? 9999;
        if (ya !== yb) return ya - yb;
        return a.localeCompare(b);
      });

    // Layout a person + their spouses + descendants going DOWNWARD
    const layoutDown = (pid: string): ContourBlock => {
      placed.add(pid);
      const g = gen.get(pid)!;
      const myBlock = createSingleBlock(pid, g, itemSize);

      // Find unplaced spouses of pid on the same generation
      const spouseFams = (dataset.people[pid]?.families_as_spouse || [])
        .map((fid) => dataset.families[fid])
        .filter((f): f is Family => Boolean(f && compFamilies.includes(f)));

      const mySpouses: Array<{ fam: Family; spId: string | null }> = [];
      for (const fam of spouseFams) {
        const other = fam.partner1 === pid ? fam.partner2 : fam.partner1;
        if (other && compSet.has(other) && !placed.has(other) && gen.get(other) === g) {
          placed.add(other);
          mySpouses.push({ fam, spId: other });
        } else {
          mySpouses.push({ fam, spId: null });
        }
      }

      // Position spouse(s) directly beside pid (if 2 spouses, put 1 left and 1 right of hub pid!)
      const spEntries = mySpouses.filter((s) => s.spId !== null);
      if (spEntries.length === 1) {
        const spId = spEntries[0].spId!;
        const spX = itemSize + coupleGap;
        myBlock.centers.set(spId, spX);
        myBlock.maxEdge.set(g, spX + itemSize / 2);
      } else if (spEntries.length > 1) {
        const half = Math.floor(spEntries.length / 2);
        const leftSps = spEntries.slice(0, half);
        const rightSps = spEntries.slice(half);
        leftSps.forEach((s, idx) => {
          const sx = -(idx + 1) * (itemSize + coupleGap);
          myBlock.centers.set(s.spId!, sx);
          myBlock.minEdge.set(g, Math.min(myBlock.minEdge.get(g)!, sx - itemSize / 2));
        });
        rightSps.forEach((s, idx) => {
          const sx = (idx + 1) * (itemSize + coupleGap);
          myBlock.centers.set(s.spId!, sx);
          myBlock.maxEdge.set(g, Math.max(myBlock.maxEdge.get(g)!, sx + itemSize / 2));
        });
      }

      // Layout unplaced children of these families below
      let childrenMerged: ContourBlock | null = null;
      const childIdsInOrder: string[] = [];
      for (const { fam } of mySpouses) {
        const unplacedKids = sortByBirth(
          (fam.children || []).filter((cid) => compSet.has(cid) && !placed.has(cid)),
        );
        for (const cid of unplacedKids) {
          if (placed.has(cid)) continue;
          const cb = layoutDown(cid);
          childIdsInOrder.push(cid);
          childrenMerged = childrenMerged ? mergeSideBySide(childrenMerged, cb, siblingGap) : cb;
        }
      }

      if (childrenMerged && childIdsInOrder.length > 0) {
        // Center children block under the couple's midpoint
        const parentCenters = [pid, ...spEntries.map((s) => s.spId!)].map((id) => myBlock.centers.get(id)!);
        const parentMid = (Math.min(...parentCenters) + Math.max(...parentCenters)) / 2;
        const firstChildX = childrenMerged.centers.get(childIdsInOrder[0])!;
        const lastChildX = childrenMerged.centers.get(childIdsInOrder[childIdsInOrder.length - 1])!;
        const childMid = (firstChildX + lastChildX) / 2;
        shiftBlock(childrenMerged, parentMid - childMid);
        absorbBlock(myBlock, childrenMerged);
      }

      return myBlock;
    };

    // Layout a person + their spouses/descendants + their entire ANCESTOR pedigree going UPWARD.
    // `outerSide` keeps siblings & secondary spouses on the OUTER side of the couple so nothing
    // ever sits between husband and wife!
    const layoutUp = (
      pid: string,
      includeSpousesAndDesc: boolean,
      outerSide: 'left' | 'right' | 'center' = 'center',
      excludePartnerId?: string | null,
      excludeFamilyId?: string | null,
    ): ContourBlock => {
      let selfBlock: ContourBlock;
      if (includeSpousesAndDesc) {
        selfBlock = layoutDown(pid);
      } else {
        placed.add(pid);
        selfBlock = createSingleBlock(pid, gen.get(pid)!, itemSize);
      }

      // Attach any OTHER unplaced spouses (remarriages) & their children on `outerSide`,
      // never stealing the co-parent from `excludeFamilyId` (who gets their own branch block).
      if (!includeSpousesAndDesc) {
        const g = gen.get(pid)!;
        const extraFams = (dataset.people[pid]?.families_as_spouse || [])
          .filter((fid) => fid !== excludeFamilyId)
          .map((fid) => dataset.families[fid])
          .filter((f): f is Family => Boolean(f && compFamilies.includes(f)));
        for (const ef of extraFams) {
          const other = ef.partner1 === pid ? ef.partner2 : ef.partner1;
          if (other && other !== excludePartnerId && compSet.has(other) && !placed.has(other) && gen.get(other) === g) {
            const spBlock = layoutDown(other);
            // Also lay out unplaced children of this remarriage below spBlock
            const remKids = sortByBirth(
              (ef.children || []).filter((cid) => compSet.has(cid) && !placed.has(cid)),
            );
            let remKidsBlock: ContourBlock | null = null;
            for (const cid of remKids) {
              if (placed.has(cid)) continue;
              const kb = layoutDown(cid);
              remKidsBlock = remKidsBlock ? mergeSideBySide(remKidsBlock, kb, siblingGap) : kb;
            }
            if (remKidsBlock) {
              const spX = spBlock.centers.get(other)!;
              const kXs = remKids.map((c) => remKidsBlock!.centers.get(c)!).filter((x) => x !== undefined);
              if (kXs.length > 0) {
                shiftBlock(remKidsBlock, spX - (Math.min(...kXs) + Math.max(...kXs)) / 2);
                absorbBlock(spBlock, remKidsBlock);
              }
            }
            selfBlock =
              outerSide === 'left'
                ? mergeSideBySide(spBlock, selfBlock, coupleGap)
                : mergeSideBySide(selfBlock, spBlock, coupleGap);
          }
        }
      }

      // Find parent family of pid
      const parentFam = (dataset.people[pid]?.families_as_child || [])
        .map((fid) => dataset.families[fid])
        .find((f): f is Family => Boolean(f && compFamilies.includes(f)));

      if (!parentFam) return selfBlock;

      // Attach any unplaced siblings of pid (and their own descendants) on the outer side of pid
      // so husband & wife remain directly adjacent with zero siblings wedged between them!
      const siblings = sortByBirth(
        (parentFam.children || []).filter((cid) => cid !== pid && compSet.has(cid) && !placed.has(cid)),
      );
      let childrenRowBlock = selfBlock;
      const pidBirth = extractYear(dataset.people[pid]?.birth?.date) ?? 9999;

      for (const sib of siblings) {
        if (placed.has(sib)) continue;
        const sibBlock = layoutDown(sib);
        if (outerSide === 'left') {
          childrenRowBlock = mergeSideBySide(sibBlock, childrenRowBlock, siblingGap);
        } else if (outerSide === 'right') {
          childrenRowBlock = mergeSideBySide(childrenRowBlock, sibBlock, siblingGap);
        } else {
          const sibBirth = extractYear(dataset.people[sib]?.birth?.date) ?? 9999;
          if (sibBirth < pidBirth) {
            childrenRowBlock = mergeSideBySide(sibBlock, childrenRowBlock, siblingGap);
          } else {
            childrenRowBlock = mergeSideBySide(childrenRowBlock, sibBlock, siblingGap);
          }
        }
      }

      // Now recursively build father's (leftPar) and mother's (rightPar) ancestor blocks!
      const p1 = parentFam.partner1 && compSet.has(parentFam.partner1) && !placed.has(parentFam.partner1) ? parentFam.partner1 : null;
      const p2 = parentFam.partner2 && compSet.has(parentFam.partner2) && !placed.has(parentFam.partner2) ? parentFam.partner2 : null;

      // Keep father/male partner on left, mother/female partner on right for consistent pedigree reading
      let leftPar = p1;
      let rightPar = p2;
      if (leftPar && rightPar && dataset.people[leftPar]?.sex === 'F' && dataset.people[rightPar]?.sex === 'M') {
        [leftPar, rightPar] = [rightPar, leftPar];
      }

      let parentsBlock: ContourBlock | null = null;
      let coupleAnchorX = childrenRowBlock.centers.get(pid)!;

      if (leftPar && rightPar) {
        const bLeft = layoutUp(leftPar, false, 'left', rightPar, parentFam.id);
        const bRight = layoutUp(rightPar, false, 'right', leftPar, parentFam.id);
        // Enforce strict non-overhanging columns: father's entire pyramid stays left, mother's stays right
        const leftMaxBeforeMerge = Math.max(...bLeft.maxEdge.values());
        parentsBlock = mergeSideBySide(bLeft, bRight, branchGap, true);
        const seamX = leftMaxBeforeMerge + branchGap / 2;

        if (pid === anchorId) {
          rootSplitHolder.current = {
            anchorId,
            leftPar,
            rightPar,
            seamX,
            paternalIds: new Set(bLeft.centers.keys()),
            maternalIds: new Set(bRight.centers.keys()),
          };
        }

        // Pull leftPar & rightPar cleanly together around seamX so every couple sits paired without dragging one branch into the other!
        const parGen = gen.get(leftPar)!;
        const x1 = parentsBlock.centers.get(leftPar)!;
        const x2 = parentsBlock.centers.get(rightPar)!;
        const desiredDist = itemSize + coupleGap;
        if (x2 - x1 > desiredDist) {
          const targetX1 = seamX - desiredDist / 2;
          const targetX2 = seamX + desiredDist / 2;
          let blocked = false;
          for (const [otherId, ox] of parentsBlock.centers) {
            if (otherId === leftPar || otherId === rightPar) continue;
            if (gen.get(otherId) === parGen && ox > x1 && ox < x2) {
              blocked = true;
              break;
            }
          }
          if (!blocked) {
            const dx1 = targetX1 - x1;
            const dx2 = targetX2 - x2;
            parentsBlock.centers.set(leftPar, targetX1);
            parentsBlock.centers.set(rightPar, targetX2);
            // If leftPar had an adjacent remarriage spouse immediately to its left on parGen, pull that spouse along too
            for (const efId of dataset.people[leftPar]?.families_as_spouse || []) {
              const ef = dataset.families[efId];
              const other = ef?.partner1 === leftPar ? ef.partner2 : ef?.partner1;
              if (other && other !== rightPar && gen.get(other) === parGen && parentsBlock.centers.has(other)) {
                const ox = parentsBlock.centers.get(other)!;
                if (ox < x1 && Math.abs(x1 - ox) <= itemSize + coupleGap + 4) {
                  parentsBlock.centers.set(other, ox + dx1);
                }
              }
            }
            for (const efId of dataset.people[rightPar]?.families_as_spouse || []) {
              const ef = dataset.families[efId];
              const other = ef?.partner1 === rightPar ? ef.partner2 : ef?.partner1;
              if (other && other !== leftPar && gen.get(other) === parGen && parentsBlock.centers.has(other)) {
                const ox = parentsBlock.centers.get(other)!;
                if (ox > x2 && Math.abs(ox - x2) <= itemSize + coupleGap + 4) {
                  parentsBlock.centers.set(other, ox + dx2);
                }
              }
            }
            let rowMin = Infinity;
            let rowMax = -Infinity;
            for (const [otherId, ox] of parentsBlock.centers) {
              if (gen.get(otherId) === parGen) {
                rowMin = Math.min(rowMin, ox - itemSize / 2);
                rowMax = Math.max(rowMax, ox + itemSize / 2);
              }
            }
            parentsBlock.minEdge.set(parGen, rowMin);
            parentsBlock.maxEdge.set(parGen, rowMax);
          }
        }
        coupleAnchorX = (parentsBlock.centers.get(leftPar)! + parentsBlock.centers.get(rightPar)!) / 2;
      } else if (leftPar || rightPar) {
        const single = (leftPar || rightPar)!;
        parentsBlock = layoutUp(single, false, outerSide, null, parentFam.id);
        coupleAnchorX = parentsBlock.centers.get(single)!;
      }

      if (parentsBlock) {
        // Center children row directly beneath coupleAnchorX
        const placedChildren = (parentFam.children || []).filter((cid) => childrenRowBlock.centers.has(cid));
        const cXs = placedChildren.map((cid) => childrenRowBlock.centers.get(cid)!);
        const childrenMid = cXs.length > 0 ? (Math.min(...cXs) + Math.max(...cXs)) / 2 : childrenRowBlock.centers.get(pid)!;
        shiftBlock(childrenRowBlock, coupleAnchorX - childrenMid);

        // If any upper-level relative (like a grandparent's sibling's child) collides with childrenRowBlock, shift cleanly
        let collisionShift = 0;
        for (const [g, cMin] of childrenRowBlock.minEdge) {
          const pMax = parentsBlock.maxEdge.get(g);
          const pMin = parentsBlock.minEdge.get(g);
          const cMax = childrenRowBlock.maxEdge.get(g)!;
          if (pMax !== undefined && pMin !== undefined && cMin < pMax + siblingGap && cMax > pMin - siblingGap) {
            collisionShift = Math.max(collisionShift, pMax + siblingGap - cMin);
          }
        }
        if (collisionShift > 0) shiftBlock(childrenRowBlock, collisionShift);

        absorbBlock(parentsBlock, childrenRowBlock);
        return parentsBlock;
      }

      return childrenRowBlock;
    };

    const rootSplitHolder: {
      current: {
        anchorId: string;
        leftPar: string;
        rightPar: string;
        seamX: number;
        paternalIds: Set<string>;
        maternalIds: Set<string>;
      } | null;
    } = { current: null };

    let compBlock = layoutUp(anchorId, true);
    const rootSplitRaw = rootSplitHolder.current;

    // 4. Attach any remaining unplaced relatives in this component (e.g. spouses' parents on collateral branches)
    let safety = comp.ids.length + 2;
    while (placed.size < comp.ids.length && safety-- > 0) {
      const remaining = comp.ids.filter((id) => !placed.has(id));
      // Prefer someone directly linked to an already-placed person
      let nextId = remaining.find((id) => {
        for (const nb of adj.get(id) || []) {
          if (placed.has(nb)) return true;
        }
        return false;
      });
      if (!nextId) nextId = remaining[0];
      const extraBlock = layoutUp(nextId, true);

      // Determine which placed neighbor connects nextId so side separation is respected
      let neighborId: string | null = null;
      let neighborX: number | null = null;
      for (const nb of adj.get(nextId) || []) {
        if (compBlock.centers.has(nb)) {
          neighborId = nb;
          neighborX = compBlock.centers.get(nb)!;
          break;
        }
      }
      const neighborSide: BranchSide =
        neighborId && rootSplitRaw?.paternalIds.has(neighborId)
          ? 'paternal'
          : neighborId && rootSplitRaw?.maternalIds.has(neighborId)
            ? 'maternal'
            : 'root';

      if (neighborX !== null) {
        const curX = extraBlock.centers.get(nextId)!;
        shiftBlock(extraBlock, neighborX - curX);
        // Check if it overlaps compBlock at any gen OR crosses rootSplitRaw.seamX from the wrong side
        let overlaps = false;
        for (const [g, eMin] of extraBlock.minEdge) {
          const eMax = extraBlock.maxEdge.get(g)!;
          const cMin = compBlock.minEdge.get(g);
          const cMax = compBlock.maxEdge.get(g);
          if (cMin !== undefined && cMax !== undefined && eMin < cMax + siblingGap && eMax > cMin - siblingGap) {
            overlaps = true;
            break;
          }
        }
        if (rootSplitRaw) {
          const eMinAll = Math.min(...extraBlock.minEdge.values());
          const eMaxAll = Math.max(...extraBlock.maxEdge.values());
          if (neighborSide === 'paternal' && eMaxAll > rootSplitRaw.seamX - coupleGap / 2) {
            overlaps = true;
          } else if (neighborSide === 'maternal' && eMinAll < rootSplitRaw.seamX + coupleGap / 2) {
            overlaps = true;
          }
        }
        if (!overlaps) {
          absorbBlock(compBlock, extraBlock);
          if (neighborSide === 'paternal') {
            for (const eid of extraBlock.centers.keys()) rootSplitRaw?.paternalIds.add(eid);
          } else if (neighborSide === 'maternal') {
            for (const eid of extraBlock.centers.keys()) rootSplitRaw?.maternalIds.add(eid);
          }
          continue;
        }
      }

      if (neighborSide === 'paternal' && rootSplitRaw) {
        const compMinAll = Math.min(...compBlock.minEdge.values());
        const extraMaxAll = Math.max(...extraBlock.maxEdge.values());
        shiftBlock(extraBlock, compMinAll - branchGap - extraMaxAll);
        absorbBlock(compBlock, extraBlock);
        for (const eid of extraBlock.centers.keys()) rootSplitRaw.paternalIds.add(eid);
      } else {
        compBlock = mergeSideBySide(compBlock, extraBlock, branchGap, true);
        if (neighborSide === 'maternal' && rootSplitRaw) {
          for (const eid of extraBlock.centers.keys()) rootSplitRaw.maternalIds.add(eid);
        }
      }
    }

    // 5. Final per-generation collision guarantee (strictly preserves left-to-right branch order)
    for (let g = 0; g <= maxGen; g++) {
      const rowIds = comp.ids
        .filter((id) => gen.get(id) === g && compBlock.centers.has(id))
        .sort((a, b) => compBlock.centers.get(a)! - compBlock.centers.get(b)!);
      for (let i = 1; i < rowIds.length; i++) {
        const prev = compBlock.centers.get(rowIds[i - 1])!;
        const cur = compBlock.centers.get(rowIds[i])!;
        const minAllowed = prev + itemSize + siblingGap;
        if (cur < minAllowed) {
          compBlock.centers.set(rowIds[i], minAllowed);
        }
      }
    }

    // Normalize primary coordinates so component starts at cursorPrimary
    let compMinPrimary = Infinity;
    for (const c of compBlock.centers.values()) {
      compMinPrimary = Math.min(compMinPrimary, c - itemSize / 2);
    }
    if (!Number.isFinite(compMinPrimary)) compMinPrimary = 0;

    // 6. Pre-compute per-generation bus lane counts so tall multi-family gaps get breathing room
    const familyBusInfo = new Map<string, { lane: number; totalLanes: number; spanMin: number; spanMax: number }>();
    const extraRankSpace = new Map<number, number>();

    for (let g = 0; g <= maxGen; g++) {
      const genFams: Array<{ fid: string; spanMin: number; spanMax: number }> = [];
      for (const fam of compFamilies) {
        const p1 = fam.partner1 && compBlock.centers.has(fam.partner1) ? fam.partner1 : null;
        const p2 = fam.partner2 && compBlock.centers.has(fam.partner2) ? fam.partner2 : null;
        const pGen = p1 ? gen.get(p1) : p2 ? gen.get(p2) : null;
        if (pGen !== g) continue;
        const kids = (fam.children || []).filter((cid) => compBlock.centers.has(cid));
        if (kids.length === 0) continue;
        const xs = [
          ...(p1 ? [compBlock.centers.get(p1)!] : []),
          ...(p2 ? [compBlock.centers.get(p2)!] : []),
          ...kids.map((cid) => compBlock.centers.get(cid)!),
        ];
        genFams.push({ fid: fam.id, spanMin: Math.min(...xs), spanMax: Math.max(...xs) });
      }
      genFams.sort((a, b) => a.spanMin - b.spanMin);

      // Greedy interval coloring for non-overlapping bus lanes
      const laneEnds: number[] = [];
      const assigned: Array<{ fid: string; lane: number; spanMin: number; spanMax: number }> = [];
      for (const gf of genFams) {
        let lane = laneEnds.findIndex((end) => end + 16 < gf.spanMin);
        if (lane === -1) {
          lane = laneEnds.length;
          laneEnds.push(gf.spanMax);
        } else {
          laneEnds[lane] = gf.spanMax;
        }
        assigned.push({ ...gf, lane });
      }
      const totalLanes = Math.max(1, laneEnds.length);
      for (const a of assigned) {
        familyBusInfo.set(a.fid, { lane: a.lane, totalLanes, spanMin: a.spanMin, spanMax: a.spanMax });
      }
      if (totalLanes > 2) {
        extraRankSpace.set(g, (totalLanes - 2) * 14);
      }
    }

    // Compute cumulative secondary coordinate (y for top-down, x for left-right) per generation
    const genSecondaryPos = new Map<number, number>();
    let accSecondary = orientation === 'top-down' ? startMarginY : startMarginX;
    for (let g = 0; g <= maxGen; g++) {
      genSecondaryPos.set(g, accSecondary);
      accSecondary += (orientation === 'top-down' ? cardH : cardW) + baseRankGap + (extraRankSpace.get(g) || 0);
    }

    // Materialize person nodes
    let bMinX = Infinity;
    let bMinY = Infinity;
    let bMaxX = -Infinity;
    let bMaxY = -Infinity;

    for (const pid of comp.ids) {
      const center = compBlock.centers.get(pid);
      const g = gen.get(pid);
      if (center === undefined || g === undefined) continue;
      const primaryPos = center - itemSize / 2 - compMinPrimary + cursorPrimary;
      const secondaryPos = genSecondaryPos.get(g)!;

      const x = orientation === 'top-down' ? primaryPos : secondaryPos;
      const y = orientation === 'top-down' ? secondaryPos : primaryPos;

      const branchSide: BranchSide = rootSplitRaw?.paternalIds.has(pid)
        ? 'paternal'
        : rootSplitRaw?.maternalIds.has(pid)
          ? 'maternal'
          : 'root';

      const node: LayoutPersonNode = {
        id: pid,
        person: dataset.people[pid],
        x,
        y,
        width: cardW,
        height: cardH,
        generation: g,
        componentId: comp.componentId,
        branchSide,
      };
      nodes.push(node);
      nodesById[pid] = node;
      bMinX = Math.min(bMinX, x);
      bMinY = Math.min(bMinY, y);
      bMaxX = Math.max(bMaxX, x + cardW);
      bMaxY = Math.max(bMaxY, y + cardH);
    }

    // 7. Build marriage nodes & staggered orthogonal-rounded edges
    for (const fam of compFamilies) {
      const n1 = fam.partner1 ? nodesById[fam.partner1] : undefined;
      const n2 = fam.partner2 ? nodesById[fam.partner2] : undefined;
      const childrenNodes = (fam.children || [])
        .map((cid) => nodesById[cid])
        .filter((n): n is LayoutPersonNode => Boolean(n));
      const marrYear = extractYear(fam.marriage?.date);
      const yearLabel = marrYear ? String(marrYear) : '';

      let anchorX = 0;
      let anchorY = 0;

      if (n1 && n2) {
        const spouseBranchSide: BranchSide =
          n1.branchSide && n1.branchSide !== 'root' && n1.branchSide === n2.branchSide
            ? n1.branchSide
            : 'root';
        if (orientation === 'top-down') {
          const left = n1.x <= n2.x ? n1 : n2;
          const right = n1.x <= n2.x ? n2 : n1;
          const x1 = left.x + left.width;
          const y1 = left.y + left.height / 2;
          const x2 = right.x;
          const y2 = right.y + right.height / 2;

          // Check if any third card sits horizontally between left & right on same row
          const hasBetween = nodes.some(
            (o) =>
              o.id !== left.id &&
              o.id !== right.id &&
              Math.abs(o.y - left.y) < 8 &&
              o.x + o.width > x1 + 2 &&
              o.x < x2 - 2,
          );

          if (Math.abs(y1 - y2) < 4 && !hasBetween) {
            anchorX = (x1 + x2) / 2;
            anchorY = y1;
            edges.push({
              id: `sp-${fam.id}`,
              kind: 'spouse',
              familyId: fam.id,
              fromPersonId: n1.id,
              toPersonId: n2.id,
              d: `M ${x1} ${y1} L ${x2} ${y2}`,
              componentId: comp.componentId,
              branchSide: spouseBranchSide,
            });
          } else {
            const archY = Math.min(left.y, right.y) - 20;
            const c1x = left.x + left.width / 2;
            const c2x = right.x + right.width / 2;
            anchorX = (c1x + c2x) / 2;
            anchorY = archY;
            edges.push({
              id: `sp-${fam.id}`,
              kind: 'spouse',
              familyId: fam.id,
              fromPersonId: n1.id,
              toPersonId: n2.id,
              d: `M ${c1x} ${left.y} C ${c1x} ${archY}, ${c2x} ${archY}, ${c2x} ${right.y}`,
              componentId: comp.componentId,
              branchSide: spouseBranchSide,
            });
          }
        } else {
          const top = n1.y <= n2.y ? n1 : n2;
          const bot = n1.y <= n2.y ? n2 : n1;
          const x1 = top.x + top.width / 2;
          const y1 = top.y + top.height;
          const x2 = bot.x + bot.width / 2;
          const y2 = bot.y;
          anchorX = (x1 + x2) / 2;
          anchorY = (y1 + y2) / 2;
          edges.push({
            id: `sp-${fam.id}`,
            kind: 'spouse',
            familyId: fam.id,
            fromPersonId: n1.id,
            toPersonId: n2.id,
            d: `M ${x1} ${y1} C ${x1} ${anchorY}, ${x2} ${anchorY}, ${x2} ${y2}`,
            componentId: comp.componentId,
            branchSide: spouseBranchSide,
          });
        }

        marriages.push({
          familyId: fam.id,
          family: fam,
          x: anchorX,
          y: anchorY,
          p1Id: n1.id,
          p2Id: n2.id,
          yearLabel,
          componentId: comp.componentId,
        });
      } else if (n1 || n2) {
        const single = (n1 || n2)!;
        anchorX = orientation === 'top-down' ? single.x + single.width / 2 : single.x + single.width;
        anchorY = orientation === 'top-down' ? single.y + single.height : single.y + single.height / 2;
      } else {
        continue;
      }

      if (childrenNodes.length > 0) {
        const busMeta = familyBusInfo.get(fam.id) || { lane: 0, totalLanes: 1 };

        if (orientation === 'top-down') {
          const parentBottom = Math.max(n1 ? n1.y + n1.height : 0, n2 ? n2.y + n2.height : 0);
          const minChildTop = Math.min(...childrenNodes.map((c) => c.y));
          const gapSpan = Math.max(36, minChildTop - parentBottom);
          const step = Math.min(16, (gapSpan - 32) / Math.max(1, busMeta.totalLanes));
          const busY = parentBottom + 20 + busMeta.lane * Math.max(10, step);

          for (const ch of childrenNodes) {
            const cx = ch.x + ch.width / 2;
            const cy = ch.y;
            const dx = cx - anchorX;
            const r = Math.min(
              14,
              Math.abs(dx) / 2,
              Math.max(4, (busY - anchorY) / 2),
              Math.max(4, (cy - busY) / 2),
            );

            let d: string;
            if (Math.abs(dx) < 2) {
              d = `M ${anchorX} ${anchorY} L ${cx} ${cy}`;
            } else {
              const dir = dx > 0 ? 1 : -1;
              d = [
                `M ${anchorX} ${anchorY}`,
                `L ${anchorX} ${busY - r}`,
                `Q ${anchorX} ${busY}, ${anchorX + dir * r} ${busY}`,
                `L ${cx - dir * r} ${busY}`,
                `Q ${cx} ${busY}, ${cx} ${busY + r}`,
                `L ${cx} ${cy}`,
              ].join(' ');
            }
            edges.push({
              id: `pc-${fam.id}-${ch.id}`,
              kind: 'parent-child',
              familyId: fam.id,
              fromPersonId: n1?.id || n2?.id,
              toPersonId: ch.id,
              d,
              componentId: comp.componentId,
              branchSide: ch.branchSide,
            });
          }
        } else {
          const parentRight = Math.max(n1 ? n1.x + n1.width : 0, n2 ? n2.x + n2.width : 0);
          const minChildLeft = Math.min(...childrenNodes.map((c) => c.x));
          const gapSpan = Math.max(36, minChildLeft - parentRight);
          const step = Math.min(16, (gapSpan - 32) / Math.max(1, busMeta.totalLanes));
          const busX = parentRight + 20 + busMeta.lane * Math.max(10, step);

          for (const ch of childrenNodes) {
            const cx = ch.x;
            const cy = ch.y + ch.height / 2;
            const dy = cy - anchorY;
            const r = Math.min(14, Math.abs(dy) / 2, 14);
            let d: string;
            if (Math.abs(dy) < 2) {
              d = `M ${anchorX} ${anchorY} L ${cx} ${cy}`;
            } else {
              const dir = dy > 0 ? 1 : -1;
              d = [
                `M ${anchorX} ${anchorY}`,
                `L ${busX - r} ${anchorY}`,
                `Q ${busX} ${anchorY}, ${busX} ${anchorY + dir * r}`,
                `L ${busX} ${cy - dir * r}`,
                `Q ${busX} ${cy}, ${busX + r} ${cy}`,
                `L ${cx} ${cy}`,
              ].join(' ');
            }
            edges.push({
              id: `pc-${fam.id}-${ch.id}`,
              kind: 'parent-child',
              familyId: fam.id,
              fromPersonId: n1?.id || n2?.id,
              toPersonId: ch.id,
              d,
              componentId: comp.componentId,
              branchSide: ch.branchSide,
            });
          }
        }
      }
    }

    if (orientation === 'top-down' && rootSplitRaw) {
      const seamX = rootSplitRaw.seamX - compMinPrimary + cursorPrimary;
      let patMin = Infinity;
      let patMax = -Infinity;
      let matMin = Infinity;
      let matMax = -Infinity;
      for (const pid of rootSplitRaw.paternalIds) {
        const n = nodesById[pid];
        if (!n) continue;
        patMin = Math.min(patMin, n.x);
        patMax = Math.max(patMax, n.x + n.width);
      }
      for (const mid of rootSplitRaw.maternalIds) {
        const n = nodesById[mid];
        if (!n) continue;
        matMin = Math.min(matMin, n.x);
        matMax = Math.max(matMax, n.x + n.width);
      }
      const pickTopSurname = (ids: Set<string>): string => {
        const counts = new Map<string, number>();
        for (const id of ids) {
          const s = dataset.people[id]?.names?.surname?.trim();
          if (s) counts.set(s, (counts.get(s) || 0) + 1);
        }
        return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
      };
      const patPerson = dataset.people[rootSplitRaw.leftPar];
      const matPerson = dataset.people[rootSplitRaw.rightPar];
      const paternalLabel = patPerson?.names?.surname?.trim() || pickTopSurname(rootSplitRaw.paternalIds);
      const maternalLabel =
        matPerson?.names?.maiden?.trim() ||
        matPerson?.names?.surname?.trim() ||
        pickTopSurname(rootSplitRaw.maternalIds);
      if (Number.isFinite(patMax) && Number.isFinite(matMin)) {
        rootSplits.push({
          componentId: comp.componentId,
          anchorId: rootSplitRaw.anchorId,
          seamX,
          minY: bMinY,
          maxY: bMaxY,
          paternalLabel,
          maternalLabel,
          paternalMinX: patMin,
          paternalMaxX: patMax,
          maternalMinX: matMin,
          maternalMaxX: matMax,
        });
      }
    }

    branches.push({
      componentId: comp.componentId,
      label: comp.label,
      personCount: comp.ids.length,
      minX: bMinX,
      minY: bMinY,
      maxX: bMaxX,
      maxY: bMaxY,
      isSolo: false,
    });

    cursorPrimary = (orientation === 'top-down' ? bMaxX : bMaxY) + componentGap;
  }

  // Build generation row metadata bands (for subtle guide lines & century markers in top-down view)
  const genBandsMap = new Map<number, { y: number; height: number; years: number[]; count: number }>();
  if (orientation === 'top-down') {
    for (const n of nodes) {
      if (branches.find((b) => b.componentId === n.componentId)?.isSolo) continue;
      let b = genBandsMap.get(n.generation);
      if (!b) {
        b = { y: n.y, height: n.height, years: [], count: 0 };
        genBandsMap.set(n.generation, b);
      }
      b.count++;
      const by = extractYear(n.person.birth?.date);
      if (by !== null) b.years.push(by);
    }
  }
  const generations: GenerationBand[] = [...genBandsMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([g, info]) => {
      let yearLabel = '';
      if (info.years.length > 0) {
        info.years.sort((a, b) => a - b);
        const minY = info.years[0];
        const maxY = info.years[info.years.length - 1];
        yearLabel = minY === maxY ? `~${minY}` : `${minY}–${maxY}`;
      }
      return {
        generation: g,
        y: info.y,
        height: info.height,
        yearLabel,
        count: info.count,
      };
    });

  const maxX = nodes.reduce((m, n) => Math.max(m, n.x + n.width), 800) + 120;
  const maxY = nodes.reduce((m, n) => Math.max(m, n.y + n.height), 520) + 120;

  return {
    nodes,
    nodesById,
    marriages,
    edges,
    generations,
    branches: allBranchesMeta.map((meta) => {
      const rendered = branches.find((b) => b.componentId === meta.componentId);
      return (
        rendered || {
          componentId: meta.componentId,
          label: meta.label,
          personCount: meta.ids.length,
          minX: 0,
          minY: 0,
          maxX: 0,
          maxY: 0,
          isSolo: meta.isSolo,
        }
      );
    }),
    rootSplits,
    bounds: { width: maxX, height: maxY },
    generationCount: maxGenCount,
    unlinkedCount: soloIds.length,
  };
}
