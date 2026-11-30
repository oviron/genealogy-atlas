import type { AtlasDataset, Family, Person } from '../types/genealogy';
import { extractYear, getDisplayName } from './dates';

export type TreeOrientation = 'top-down' | 'left-right';
export type TreeDensity = 'detailed' | 'compact';

export interface LayoutPersonNode {
  id: string;
  person: Person;
  x: number;
  y: number;
  width: number;
  height: number;
  generation: number;
  componentId: number;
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

export interface TreeLayoutResult {
  nodes: LayoutPersonNode[];
  nodesById: Record<string, LayoutPersonNode>;
  marriages: LayoutMarriageNode[];
  edges: LayoutEdge[];
  branches: TreeBranchInfo[];
  bounds: { width: number; height: number };
  generationCount: number;
  unlinkedCount: number;
}

export interface TreeLayoutOptions {
  orientation?: TreeOrientation;
  density?: TreeDensity;
  showUnlinked?: boolean;
  branchFilter?: number | null;
}

/**
 * Deterministic multi-component, multi-spouse family tree layout engine.
 * Handles arbitrary DAG structures (remarriages, cousins marrying, multiple branches)
 * with generation relaxation, couple grouping, and barycenter crossing reduction.
 */
export function computeTreeLayout(dataset: AtlasDataset, options: TreeLayoutOptions = {}): TreeLayoutResult {
  const orientation: TreeOrientation = options.orientation || 'top-down';
  const density: TreeDensity = options.density || 'detailed';
  const showUnlinked = options.showUnlinked ?? true;

  const cardW = density === 'compact' ? 196 : 236;
  const cardH = density === 'compact' ? 68 : 92;
  const coupleGap = 44;
  const siblingGap = 36;
  const rankGap = orientation === 'top-down' ? (density === 'compact' ? 92 : 112) : 110;
  const componentGap = 110;

  const peopleList = Object.values(dataset.people);
  const familiesList = Object.values(dataset.families);

  // Build undirected adjacency for connected components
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

  // Find connected components
  const visited = new Set<string>();
  const rawComponents: string[][] = [];
  for (const p of peopleList) {
    if (visited.has(p.id)) continue;
    const comp: string[] = [];
    const q = [p.id];
    visited.add(p.id);
    while (q.length > 0) {
      const cur = q.shift()!;
      comp.push(cur);
      for (const nb of adj.get(cur) || []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          q.push(nb);
        }
      }
    }
    rawComponents.push(comp);
  }

  // Separate connected branches vs unlinked solo individuals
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

  // Pre-compute branch metadata for all components so branch filter tabs stay stable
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
  let maxGenCount = 0;

  let cursorPrimary = 60; // horizontal cursor for top-down, vertical for left-right

  for (const comp of activeComponents) {
    const compSet = new Set(comp.ids);
    const compFamilies = familiesList.filter((f) => {
      const members = [f.partner1, f.partner2, ...(f.children || [])].filter(Boolean) as string[];
      return members.some((m) => compSet.has(m));
    });

    if (comp.isSolo) {
      // Arrange unlinked solo individuals in a clean compact grid beside the tree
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
            : 60 + col * (cardW + siblingGap);
        const y =
          orientation === 'top-down'
            ? 60 + row * (cardH + 32)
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

    // 1. Assign generation levels using constraint relaxation (parent -> child = +1, spouses = same gen)
    const gen = new Map<string, number>();
    for (const id of comp.ids) gen.set(id, 0);

    const maxIter = Math.min(comp.ids.length * 3 + 10, 120);
    for (let iter = 0; iter < maxIter; iter++) {
      let changed = false;
      for (const f of compFamilies) {
        const p1 = f.partner1 && compSet.has(f.partner1) ? f.partner1 : null;
        const p2 = f.partner2 && compSet.has(f.partner2) ? f.partner2 : null;
        let parentGen = 0;
        if (p1 && p2) {
          parentGen = Math.max(gen.get(p1)!, gen.get(p2)!);
          if (gen.get(p1)! < parentGen) {
            gen.set(p1, parentGen);
            changed = true;
          }
          if (gen.get(p2)! < parentGen) {
            gen.set(p2, parentGen);
            changed = true;
          }
        } else if (p1) {
          parentGen = gen.get(p1)!;
        } else if (p2) {
          parentGen = gen.get(p2)!;
        }

        for (const cid of f.children || []) {
          if (!compSet.has(cid)) continue;
          const target = parentGen + 1;
          if (gen.get(cid)! < target && target <= comp.ids.length) {
            gen.set(cid, target);
            changed = true;
          }
        }
      }
      if (!changed) break;
    }

    // Pull rootless spouses/parents closer to their children so ancestors don't float too high above spouses
    for (let iter = 0; iter < 4; iter++) {
      for (const f of compFamilies) {
        const validChildren = (f.children || []).filter((c) => compSet.has(c));
        if (validChildren.length === 0) continue;
        const minChildGen = Math.min(...validChildren.map((c) => gen.get(c)!));
        for (const par of [f.partner1, f.partner2]) {
          if (!par || !compSet.has(par)) continue;
          const p = dataset.people[par];
          const hasParents = (p.families_as_child || []).some((fid) => {
            const pf = dataset.families[fid];
            return pf && ((pf.partner1 && compSet.has(pf.partner1)) || (pf.partner2 && compSet.has(pf.partner2)));
          });
          if (!hasParents && gen.get(par)! < minChildGen - 1) {
            gen.set(par, minChildGen - 1);
          }
        }
      }
    }

    // Normalize generation numbers to start at 0
    const minGen = Math.min(...comp.ids.map((id) => gen.get(id)!));
    let maxGen = 0;
    for (const id of comp.ids) {
      const g = gen.get(id)! - minGen;
      gen.set(id, g);
      if (g > maxGen) maxGen = g;
    }
    maxGenCount = Math.max(maxGenCount, maxGen + 1);

    // 2. Group people per generation into "units" (spouse chains stay together!)
    type Unit = { memberIds: string[]; orderKey: number; pos: number; size: number };
    const unitsByGen = new Map<number, Unit[]>();
    const unitOfPerson = new Map<string, Unit>();

    for (let g = 0; g <= maxGen; g++) {
      const genIds = comp.ids.filter((id) => gen.get(id) === g);
      // Build same-generation spouse graph
      const spAdj = new Map<string, string[]>();
      for (const id of genIds) spAdj.set(id, []);
      for (const f of compFamilies) {
        if (f.partner1 && f.partner2 && gen.get(f.partner1) === g && gen.get(f.partner2) === g) {
          spAdj.get(f.partner1)!.push(f.partner2);
          spAdj.get(f.partner2)!.push(f.partner1);
        }
      }

      const used = new Set<string>();
      const units: Unit[] = [];

      // Deterministic sort inside generation by birth year then ID
      const sortedGenIds = [...genIds].sort((a, b) => {
        const ya = extractYear(dataset.people[a]?.birth?.date) ?? 9999;
        const yb = extractYear(dataset.people[b]?.birth?.date) ?? 9999;
        if (ya !== yb) return ya - yb;
        return a.localeCompare(b);
      });

      for (const startId of sortedGenIds) {
        if (used.has(startId)) continue;
        // Collect spouse chain component (handles remarriages: partnerA - center - partnerB)
        const chain: string[] = [];
        const q = [startId];
        used.add(startId);
        while (q.length > 0) {
          const cur = q.shift()!;
          chain.push(cur);
          for (const nb of spAdj.get(cur) || []) {
            if (!used.has(nb)) {
              used.add(nb);
              q.push(nb);
            }
          }
        }
        // Order a 3+ spouse chain so the hub person (remarried) is in the center
        if (chain.length > 2) {
          chain.sort((a, b) => (spAdj.get(b)?.length || 0) - (spAdj.get(a)?.length || 0));
          const hub = chain[0];
          const others = chain.slice(1);
          const half = Math.floor(others.length / 2);
          const reordered = [...others.slice(0, half), hub, ...others.slice(half)];
          chain.splice(0, chain.length, ...reordered);
        } else if (chain.length === 2) {
          // Put bloodline member (with parents in tree) on left if only one has parents, else M then F
          const hasPar = (id: string) =>
            (dataset.people[id]?.families_as_child || []).some((fid) => compFamilies.some((f) => f.id === fid));
          const h0 = hasPar(chain[0]);
          const h1 = hasPar(chain[1]);
          if (!h0 && h1) chain.reverse();
        }

        const unitSize =
          orientation === 'top-down'
            ? chain.length * cardW + (chain.length - 1) * coupleGap
            : chain.length * cardH + (chain.length - 1) * coupleGap;

        const u: Unit = {
          memberIds: chain,
          orderKey: units.length,
          pos: 0,
          size: unitSize,
        };
        units.push(u);
        for (const m of chain) unitOfPerson.set(m, u);
      }

      unitsByGen.set(g, units);
    }

    // 3. Initial packing & 4-pass barycenter crossing reduction
    const packGen = (g: number) => {
      const units = unitsByGen.get(g) || [];
      let cur = 0;
      for (const u of units) {
        u.pos = cur;
        cur += u.size + siblingGap;
      }
    };
    for (let g = 0; g <= maxGen; g++) packGen(g);

    const getPersonCenter = (pid: string): number | null => {
      const u = unitOfPerson.get(pid);
      if (!u) return null;
      const idx = u.memberIds.indexOf(pid);
      const step = (orientation === 'top-down' ? cardW : cardH) + coupleGap;
      const itemSize = orientation === 'top-down' ? cardW : cardH;
      return u.pos + idx * step + itemSize / 2;
    };

    for (let pass = 0; pass < 4; pass++) {
      // Top-down sweep: sort each generation by average parent X
      for (let g = 1; g <= maxGen; g++) {
        const units = unitsByGen.get(g) || [];
        units.forEach((u, idx) => {
          const parentCoords: number[] = [];
          for (const pid of u.memberIds) {
            for (const fid of dataset.people[pid]?.families_as_child || []) {
              const fam = dataset.families[fid];
              if (!fam) continue;
              if (fam.partner1 && compSet.has(fam.partner1)) {
                const c = getPersonCenter(fam.partner1);
                if (c !== null) parentCoords.push(c);
              }
              if (fam.partner2 && compSet.has(fam.partner2)) {
                const c = getPersonCenter(fam.partner2);
                if (c !== null) parentCoords.push(c);
              }
            }
          }
          u.orderKey =
            parentCoords.length > 0
              ? parentCoords.reduce((a, b) => a + b, 0) / parentCoords.length
              : u.pos + u.size / 2 + idx * 0.001;
        });
        units.sort((a, b) => a.orderKey - b.orderKey);
        packGen(g);
      }

      // Bottom-up sweep: center parents above their children
      for (let g = maxGen - 1; g >= 0; g--) {
        const units = unitsByGen.get(g) || [];
        units.forEach((u, idx) => {
          const childCoords: number[] = [];
          for (const pid of u.memberIds) {
            for (const fid of dataset.people[pid]?.families_as_spouse || []) {
              const fam = dataset.families[fid];
              if (!fam) continue;
              for (const cid of fam.children || []) {
                if (!compSet.has(cid)) continue;
                const c = getPersonCenter(cid);
                if (c !== null) childCoords.push(c);
              }
            }
          }
          u.orderKey =
            childCoords.length > 0
              ? childCoords.reduce((a, b) => a + b, 0) / childCoords.length
              : u.pos + u.size / 2 + idx * 0.001;
        });
        units.sort((a, b) => a.orderKey - b.orderKey);
        packGen(g);
      }
    }

    // 4. Refine horizontal coordinates so parents gently align over children without overlapping
    for (let g = maxGen - 1; g >= 0; g--) {
      const units = unitsByGen.get(g) || [];
      let prevRight = -Infinity;
      for (const u of units) {
        const childCoords: number[] = [];
        for (const pid of u.memberIds) {
          for (const fid of dataset.people[pid]?.families_as_spouse || []) {
            const fam = dataset.families[fid];
            if (!fam) continue;
            for (const cid of fam.children || []) {
              if (!compSet.has(cid)) continue;
              const c = getPersonCenter(cid);
              if (c !== null) childCoords.push(c);
            }
          }
        }
        let desired = u.pos;
        if (childCoords.length > 0) {
          const avg = childCoords.reduce((a, b) => a + b, 0) / childCoords.length;
          desired = avg - u.size / 2;
        }
        const minAllowed = prevRight === -Infinity ? Math.max(0, desired) : prevRight + siblingGap;
        u.pos = Math.max(minAllowed, desired);
        prevRight = u.pos + u.size;
      }
    }

    // Center narrower rows relative to the component width
    let compMinPrimary = Infinity;
    let compMaxPrimary = -Infinity;
    for (let g = 0; g <= maxGen; g++) {
      for (const u of unitsByGen.get(g) || []) {
        compMinPrimary = Math.min(compMinPrimary, u.pos);
        compMaxPrimary = Math.max(compMaxPrimary, u.pos + u.size);
      }
    }
    if (!Number.isFinite(compMinPrimary)) {
      compMinPrimary = 0;
      compMaxPrimary = cardW;
    }

    // Materialize person nodes for this component
    let bMinX = Infinity;
    let bMinY = Infinity;
    let bMaxX = -Infinity;
    let bMaxY = -Infinity;

    for (let g = 0; g <= maxGen; g++) {
      for (const u of unitsByGen.get(g) || []) {
        const localPrimary = u.pos - compMinPrimary + cursorPrimary;
        u.memberIds.forEach((pid, idx) => {
          const offset = idx * ((orientation === 'top-down' ? cardW : cardH) + coupleGap);
          const x =
            orientation === 'top-down'
              ? localPrimary + offset
              : 60 + g * (cardW + rankGap);
          const y =
            orientation === 'top-down'
              ? 60 + g * (cardH + rankGap)
              : localPrimary + offset;

          const node: LayoutPersonNode = {
            id: pid,
            person: dataset.people[pid],
            x,
            y,
            width: cardW,
            height: cardH,
            generation: g,
            componentId: comp.componentId,
          };
          nodes.push(node);
          nodesById[pid] = node;
          bMinX = Math.min(bMinX, x);
          bMinY = Math.min(bMinY, y);
          bMaxX = Math.max(bMaxX, x + cardW);
          bMaxY = Math.max(bMaxY, y + cardH);
        });
      }
    }

    // 5. Build marriage anchors and crisp orthogonal-rounded edges
    for (const fam of compFamilies) {
      const n1 = fam.partner1 ? nodesById[fam.partner1] : undefined;
      const n2 = fam.partner2 ? nodesById[fam.partner2] : undefined;
      const childrenNodes = (fam.children || []).map((cid) => nodesById[cid]).filter((n): n is LayoutPersonNode => Boolean(n));
      const marrYear = extractYear(fam.marriage?.date);
      const yearLabel = marrYear ? String(marrYear) : '';

      let anchorX = 0;
      let anchorY = 0;

      if (n1 && n2) {
        if (orientation === 'top-down') {
          const left = n1.x <= n2.x ? n1 : n2;
          const right = n1.x <= n2.x ? n2 : n1;
          const x1 = left.x + left.width;
          const y1 = left.y + left.height / 2;
          const x2 = right.x;
          const y2 = right.y + right.height / 2;

          if (Math.abs(y1 - y2) < 4 && Math.abs(x2 - x1) < coupleGap + 80) {
            // Adjacent spouses: crisp horizontal marriage bar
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
            });
          } else {
            // Distant or cross-generation spouses: subtle upper arch connector
            const archY = Math.min(left.y, right.y) - 18;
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

      // Draw parent-child bus lines with smooth rounded corners
      if (childrenNodes.length > 0) {
        if (orientation === 'top-down') {
          const parentBottom = Math.max(n1 ? n1.y + n1.height : 0, n2 ? n2.y + n2.height : 0);
          const minChildTop = Math.min(...childrenNodes.map((c) => c.y));
          const busY = parentBottom + Math.max(24, (minChildTop - parentBottom) * 0.48);

          for (const ch of childrenNodes) {
            const cx = ch.x + ch.width / 2;
            const cy = ch.y;
            const dx = cx - anchorX;
            const r = Math.min(14, Math.abs(dx) / 2, Math.max(6, (busY - anchorY) / 2), Math.max(6, (cy - busY) / 2));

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
            });
          }
        } else {
          const parentRight = Math.max(n1 ? n1.x + n1.width : 0, n2 ? n2.x + n2.width : 0);
          const minChildLeft = Math.min(...childrenNodes.map((c) => c.x));
          const busX = parentRight + Math.max(24, (minChildLeft - parentRight) * 0.48);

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
            });
          }
        }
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

  const maxX = nodes.reduce((m, n) => Math.max(m, n.x + n.width), 800) + 120;
  const maxY = nodes.reduce((m, n) => Math.max(m, n.y + n.height), 520) + 120;

  return {
    nodes,
    nodesById,
    marriages,
    edges,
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
    bounds: { width: maxX, height: maxY },
    generationCount: maxGenCount,
    unlinkedCount: soloIds.length,
  };
}
