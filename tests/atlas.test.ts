import { describe, expect, it } from 'vitest';
import { createDemoDataset } from '../src/lib/demoData';
import { extractYear, formatDate, parseDate } from '../src/lib/dates';
import { applyPrivacyRedaction, isLivingOrUnknown } from '../src/lib/privacy';
import { parseGedcom, parseJsonBundle, exportPortableJson, getPrimaryPortraitUrl } from '../src/lib/loaders';
import { computeTreeLayout } from '../src/lib/treeLayout';
import { extractRecurringFanAssociates, findKinshipPath, getDirectLineage } from '../src/lib/kinship';
import { buildGeocodeCandidates, buildMigrationSegments, extractPlaces } from '../src/lib/places';

describe('dates', () => {
  it('parses exact, estimated, range, and julian DateObj', () => {
    const exact = parseDate({ raw: '12 March 1888', calendar: 'julian', kind: 'exact', value: '1888-03-12' });
    expect(exact.year).toBe(1888);
    expect(exact.calendar).toBe('julian');
    expect(formatDate(exact, 'ru')).toContain('ст. ст.');
    expect(formatDate(exact, 'en')).toContain('O.S.');

    const range = parseDate({ raw: 'ca. 1853', calendar: 'julian', kind: 'range', from: '1852-04-19', to: '1853-04-18' });
    expect(range.yearMin).toBe(1852);
    expect(range.yearMax).toBe(1853);
    expect(range.year).toBe(1852);
    expect(extractYear('1912-1914')).toBe(1912);
  });

  it('demo SVG media data URIs contain well-formed escaped XML', () => {
    const demo = createDemoDataset();
    for (const [path, uri] of Object.entries(demo.mediaUrls)) {
      const svg = decodeURIComponent(uri.replace(/^data:image\/svg\+xml;charset=utf-8,/, ''));
      // Any '&' must be part of a valid XML entity (&amp;, &lt;, &gt;, &quot;, &apos;)
      const badAmp = /&(?!amp;|lt;|gt;|quot;|apos;|#\d+;)/.test(svg);
      expect(badAmp, `Unescaped & in ${path}`).toBe(false);
    }
  });
});

describe('privacy redaction', () => {
  it('redacts living people, bio_notes, and living-touching entries while preserving tree topology', () => {
    const demo = createDemoDataset();
    expect(isLivingOrUnknown(demo.people.P0017)).toBe(true);
    expect(isLivingOrUnknown(demo.people.P0001)).toBe(false);

    const pub = applyPrivacyRedaction(demo, 'en');
    expect(pub.people.P0017.redacted).toBe(true);
    expect(pub.people.P0017.names?.given).toBeUndefined();
    expect(pub.people.P0017.families_as_child).toEqual(['F0008']);
    expect(pub.people.P0009.bio_notes).toEqual([]);
    // E-0010 mentions living P0017 and P0018 -> must be stripped
    expect(pub.entries['E-0010']).toBeUndefined();
    // E-0001 is 1858 historical -> stays
    expect(pub.entries['E-0001']).toBeDefined();
  });
});

describe('loaders & GEDCOM', () => {
  it('round-trips portable JSON bundle', () => {
    const demo = createDemoDataset();
    const json = exportPortableJson(demo);
    const reloaded = parseJsonBundle(JSON.parse(json), 'roundtrip.json');
    expect(Object.keys(reloaded.people).length).toBe(Object.keys(demo.people).length);
    expect(Object.keys(reloaded.families).length).toBe(Object.keys(demo.families).length);
    expect(Object.keys(reloaded.entries).length).toBe(Object.keys(demo.entries).length);
  });

  it('parses GEDCOM 5.5.1 individuals, families, events, and sources', () => {
    const ged = `
0 HEAD
1 SOUR TEST
2 NAME Synthetic Tree
0 @I1@ INDI
1 NAME Ivan /Petrov/
1 SEX M
1 BIRT
2 DATE 1853
2 PLAC Staroe Selo
1 OCCU Peasant farmer
1 FAMS @F1@
0 @I2@ INDI
1 NAME Anna /Semenova/
1 SEX F
1 FAMS @F1@
0 @I3@ INDI
1 NAME Alex /Petrov/
1 SEX M
1 FAMC @F1@
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
1 MARR
2 DATE 18 APR 1871
2 PLAC Nikolsky Parish
0 @S1@ SOUR
1 TITL Metric Book 1871
0 TRLR
`;
    const ds = parseGedcom(ged, 'test.ged');
    expect(ds.config.title).toBe('Synthetic Tree');
    expect(ds.people.I1.names?.given).toBe('Ivan');
    expect(ds.people.I1.names?.surname).toBe('Petrov');
    expect(ds.people.I1.events?.[0]?.category).toBe('occupation');
    expect(ds.families.F1.children).toEqual(['I3']);
    expect(ds.families.F1.marriage?.place).toBe('Nikolsky Parish');
    expect(ds.sources.S1.title).toBe('Metric Book 1871');
  });

  it('resolves human portraits from linked entry.files while ignoring document scans and graves', () => {
    const ds = parseJsonBundle(
      {
        config: { title: 'Portrait Test' },
        people: {
          P1: { id: 'P1', names: { given: 'Vasily' }, source_entries: ['E-1'], media: [] },
          P2: { id: 'P2', names: { given: 'Lazar' }, media: [{ path: 'sources/1808-metric_crop.jpg', title: 'Метрика 1808' }] },
        },
        families: {},
        entries: {
          'E-1': {
            id: 'E-1',
            mentions: [{ person_id: 'P1', name_as_written: 'Vasily' }],
            files: [
              { path: 'sources/1927-cert.jpg', kind: 'document', title: '1927: удостоверение' },
              { path: 'sources/1918-vasily-portrait.jpg', kind: 'portrait', title: '1918: портрет' },
            ],
          },
        },
        mediaUrls: {
          'sources/1927-cert.jpg': 'blob:cert',
          'sources/1918-vasily-portrait.jpg': 'blob:portrait',
          'sources/1808-metric_crop.jpg': 'blob:metric',
        },
      },
      'portrait.json',
    );
    expect(getPrimaryPortraitUrl(ds, ds.people.P1)).toBe('blob:portrait');
    expect(getPrimaryPortraitUrl(ds, ds.people.P2)).toBeNull();
  });
});

describe('tree layout engine', () => {
  it('lays out demo dataset cleanly without card overlaps in both orientations', () => {
    const demo = createDemoDataset();
    for (const orientation of ['top-down', 'left-right'] as const) {
      const layout = computeTreeLayout(demo, { orientation, density: 'detailed' });
      expect(layout.nodes.length).toBe(Object.keys(demo.people).length);
      expect(layout.edges.length).toBeGreaterThan(10);
      expect(layout.generationCount).toBeGreaterThanOrEqual(5);

      // Verify zero pairwise bounding-box overlap between person cards
      for (let i = 0; i < layout.nodes.length; i++) {
        for (let j = i + 1; j < layout.nodes.length; j++) {
          const a = layout.nodes[i];
          const b = layout.nodes[j];
          const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
          const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
          expect(overlapX && overlapY, `Overlap between ${a.id} and ${b.id} (${orientation})`).toBe(false);
        }
      }
    }
  });

  it('aligns asymmetric multi-generation pedigrees strictly by exact generation and separates paternal/maternal branches', () => {
    const ds = parseJsonBundle(
      {
        config: { title: 'Asymmetric Pedigree' },
        people: {
          ROOT: { id: 'ROOT', names: { given: 'Child' }, sex: 'M', families_as_child: ['F_PAR'] },
          DAD: { id: 'DAD', names: { given: 'Father' }, sex: 'M', families_as_child: ['F_DAD1'], families_as_spouse: ['F_PAR'] },
          MOM: { id: 'MOM', names: { given: 'Mother' }, sex: 'F', families_as_child: ['F_MOM1'], families_as_spouse: ['F_PAR'] },
          D_GP: { id: 'D_GP', names: { given: 'DadGP' }, sex: 'M', families_as_child: ['F_DAD2'], families_as_spouse: ['F_DAD1'] },
          D_GGP: { id: 'D_GGP', names: { given: 'DadGGP' }, sex: 'M', families_as_child: ['F_DAD3'], families_as_spouse: ['F_DAD2'] },
          D_GGGP: { id: 'D_GGGP', names: { given: 'DadGGGP' }, sex: 'M', families_as_spouse: ['F_DAD3'] },
          M_GP: { id: 'M_GP', names: { given: 'MomGP' }, sex: 'M', families_as_spouse: ['F_MOM1'] },
        },
        families: {
          F_PAR: { id: 'F_PAR', partner1: 'DAD', partner2: 'MOM', children: ['ROOT'] },
          F_DAD1: { id: 'F_DAD1', partner1: 'D_GP', partner2: null, children: ['DAD'] },
          F_DAD2: { id: 'F_DAD2', partner1: 'D_GGP', partner2: null, children: ['D_GP'] },
          F_DAD3: { id: 'F_DAD3', partner1: 'D_GGGP', partner2: null, children: ['D_GGP'] },
          F_MOM1: { id: 'F_MOM1', partner1: 'M_GP', partner2: null, children: ['MOM'] },
        },
      },
      'asymmetric.json',
    );
    const layout = computeTreeLayout(ds, { orientation: 'top-down' });
    // Mom's father (M_GP) MUST sit on the SAME generation as Dad's father (D_GP), NOT pushed up to Gen 0 with DadGGGP!
    expect(layout.nodesById.M_GP.generation).toBe(layout.nodesById.D_GP.generation);
    expect(layout.nodesById.D_GGGP.generation).toBe(0);
    expect(layout.nodesById.DAD.generation).toBe(layout.nodesById.MOM.generation);
    expect(layout.nodesById.ROOT.generation).toBe(layout.nodesById.DAD.generation + 1);
    // Paternal branch stays strictly to the left of maternal branch
    expect(layout.nodesById.D_GP.x).toBeLessThan(layout.nodesById.M_GP.x);
    expect(layout.nodesById.DAD.x).toBeLessThan(layout.nodesById.MOM.x);
  });

  it('prevents upper-generation overhang across paternal/maternal split and supports pedigreeOnly mode', () => {
    const ds = parseJsonBundle(
      {
        config: { title: 'Deep Maternal vs Shallow Paternal' },
        people: {
          ROOT: { id: 'ROOT', names: { given: 'Child', surname: 'Pat' }, sex: 'M', families_as_child: ['F_PAR'] },
          DAD: { id: 'DAD', names: { given: 'Father', surname: 'Pat' }, sex: 'M', families_as_child: ['F_DAD'], families_as_spouse: ['F_PAR'] },
          MOM: { id: 'MOM', names: { given: 'Mother', surname: 'Pat', maiden: 'Mat' }, sex: 'F', families_as_child: ['F_MOM'], families_as_spouse: ['F_PAR'] },
          DAD_F: { id: 'DAD_F', names: { given: 'PatGrandpa', surname: 'Pat' }, sex: 'M', families_as_spouse: ['F_DAD'] },
          DAD_SIB: { id: 'DAD_SIB', names: { given: 'PatUncle', surname: 'Pat' }, sex: 'M', families_as_child: ['F_DAD'] },
          MOM_F: { id: 'MOM_F', names: { given: 'MatGrandpa', surname: 'Mat' }, sex: 'M', families_as_child: ['F_MAT2'], families_as_spouse: ['F_MOM'] },
          MOM_M: { id: 'MOM_M', names: { given: 'MatGrandma', surname: 'Mat' }, sex: 'F', families_as_spouse: ['F_MOM'] },
          MOM_AUNT: { id: 'MOM_AUNT', names: { given: 'MatAunt', surname: 'Mat' }, sex: 'F', families_as_child: ['F_MOM'], families_as_spouse: ['F_AUNT'] },
          MOM_AUNT_H: { id: 'MOM_AUNT_H', names: { given: 'UncleInLaw', surname: 'Other' }, sex: 'M', families_as_spouse: ['F_AUNT'] },
          MAT_GGP: { id: 'MAT_GGP', names: { given: 'MatGGP', surname: 'Mat' }, sex: 'M', families_as_child: ['F_MAT3'], families_as_spouse: ['F_MAT2'] },
          MAT_GGGP: { id: 'MAT_GGGP', names: { given: 'MatGGGP', surname: 'Mat' }, sex: 'M', families_as_spouse: ['F_MAT3'] },
        },
        families: {
          F_PAR: { id: 'F_PAR', partner1: 'DAD', partner2: 'MOM', children: ['ROOT'] },
          F_DAD: { id: 'F_DAD', partner1: 'DAD_F', partner2: null, children: ['DAD', 'DAD_SIB'] },
          F_MOM: { id: 'F_MOM', partner1: 'MOM_F', partner2: 'MOM_M', children: ['MOM', 'MOM_AUNT'] },
          F_AUNT: { id: 'F_AUNT', partner1: 'MOM_AUNT_H', partner2: 'MOM_AUNT', children: [] },
          F_MAT2: { id: 'F_MAT2', partner1: 'MAT_GGP', partner2: null, children: ['MOM_F'] },
          F_MAT3: { id: 'F_MAT3', partner1: 'MAT_GGGP', partner2: null, children: ['MAT_GGP'] },
        },
      },
      'split-test.json',
    );

    const fullLayout = computeTreeLayout(ds, { orientation: 'top-down', density: 'detailed' });
    expect(fullLayout.rootSplits.length).toBe(1);
    const split = fullLayout.rootSplits[0];

    const paternalNodes = fullLayout.nodes.filter((n) => n.branchSide === 'paternal');
    const maternalNodes = fullLayout.nodes.filter((n) => n.branchSide === 'maternal');
    expect(paternalNodes.length).toBeGreaterThanOrEqual(2);
    expect(maternalNodes.length).toBeGreaterThanOrEqual(4);

    const maxPatX = Math.max(...paternalNodes.map((n) => n.x + n.width));
    const minMatX = Math.min(...maternalNodes.map((n) => n.x));
    expect(maxPatX + 40).toBeLessThanOrEqual(minMatX);
    expect(split.paternalMaxX).toBeLessThan(split.seamX);
    expect(split.seamX).toBeLessThan(split.maternalMinX);

    // Pairwise zero overlaps in full mode
    for (let i = 0; i < fullLayout.nodes.length; i++) {
      for (let j = i + 1; j < fullLayout.nodes.length; j++) {
        const a = fullLayout.nodes[i];
        const b = fullLayout.nodes[j];
        expect(a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y).toBe(false);
      }
    }

    // pedigreeOnly excludes collateral aunts/uncles and preserves strict branch separation
    const pedLayout = computeTreeLayout(ds, { orientation: 'top-down', density: 'detailed', pedigreeOnly: true });
    expect(pedLayout.nodesById.DAD_SIB).toBeUndefined();
    expect(pedLayout.nodesById.MOM_AUNT).toBeUndefined();
    expect(pedLayout.nodesById.MOM_AUNT_H).toBeUndefined();
    expect(pedLayout.nodesById.ROOT).toBeDefined();
    expect(pedLayout.nodesById.MAT_GGGP).toBeDefined();
    expect(pedLayout.rootSplits.length).toBe(1);
    expect(pedLayout.rootSplits[0].paternalMaxX).toBeLessThan(pedLayout.rootSplits[0].seamX);
    expect(pedLayout.rootSplits[0].seamX).toBeLessThan(pedLayout.rootSplits[0].maternalMinX);
  });
});

describe('kinship & FAN analysis', () => {
  it('traces lineage and computes accurate RU/EN kinship paths', () => {
    const demo = createDemoDataset();
    const lineage = getDirectLineage(demo, 'P0009');
    expect(lineage.ancestors.has('P0001')).toBe(true);
    expect(lineage.ancestors.has('P0005')).toBe(true);
    expect(lineage.descendants.has('P0013')).toBe(true);
    expect(lineage.descendants.has('P0017')).toBe(true);

    const pathToGrandpa = findKinshipPath(demo, 'P0009', 'P0001', 'ru');
    expect(pathToGrandpa.found).toBe(true);
    expect(pathToGrandpa.label).toBe('Дедушка');

    const pathToSib = findKinshipPath(demo, 'P0017', 'P0018', 'en');
    expect(pathToSib.found).toBe(true);
    expect(pathToSib.label).toBe('Sister');

    const fan = extractRecurringFanAssociates(demo);
    expect(fan.some((f) => f.name === 'Otto Nyman' && f.occurrences === 2)).toBe(true);
    expect(fan.some((f) => f.name === 'Maria Orlova' && f.occurrences === 2)).toBe(true);
  });
});

describe('places & migration', () => {
  it('extracts places, builds migration arcs, and simplifies historical place strings', () => {
    const demo = createDemoDataset();
    const places = extractPlaces(demo);
    expect(places.length).toBeGreaterThanOrEqual(8);
    expect(places.every((p) => p.coord !== null)).toBe(true);

    const migrations = buildMigrationSegments(demo, places);
    expect(migrations.length).toBeGreaterThan(4);

    const cands = buildGeocodeCandidates('д. Заянье, Гдовский уезд (бывш. СПб губ.)');
    expect(cands.length).toBeGreaterThanOrEqual(2);
    expect(cands[0].query).not.toContain('(');
  });

  it('resolves Cyrillic place names via built-in offline gazetteer', async () => {
    const { lookupOfflineCoord } = await import('../src/lib/places');
    expect(lookupOfflineCoord('Санкт-Петербург', undefined, {})?.lat).toBeCloseTo(59.93, 1);
    expect(lookupOfflineCoord('г. Нарва, Эстония', undefined, {})?.lat).toBeCloseTo(59.38, 1);
    expect(lookupOfflineCoord('Ленинград', undefined, {})?.lat).toBeCloseTo(59.93, 1);
  });
});
