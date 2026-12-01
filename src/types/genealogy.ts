export type ConfidenceLevel = 'fact' | 'user_reported' | 'probable' | 'hypothesis' | 'lead';

export type Sex = 'M' | 'F' | 'X' | 'U' | '';

export type LivingStatus = true | false | 'unknown';

export type EventCategory =
  | 'residence'
  | 'occupation'
  | 'education'
  | 'service'
  | 'religion_community'
  | 'property_legal'
  | 'press'
  | 'honors'
  | 'migration'
  | 'burial'
  | 'media'
  | 'associates'
  | 'other';

export interface DateObj {
  raw?: string;
  calendar?: string;
  kind?: 'exact' | 'estimated' | 'range' | 'before' | 'after' | 'unknown' | string;
  value?: string;
  from?: string;
  to?: string;
}

export type DateInput = DateObj | string | null | undefined;

export interface PersonNames {
  given?: string;
  patronymic?: string;
  surname?: string;
  maiden?: string;
  variants?: string[];
}

export interface VitalEvent {
  date?: DateInput;
  place?: string;
  place_id?: string;
  confirmed?: boolean;
  note?: string;
  source_entries?: string[];
}

export interface PersonEvent {
  category?: EventCategory | string;
  type?: string;
  gedcom_tag?: string;
  value?: string;
  date?: DateInput;
  place?: string;
  place_id?: string;
  note?: string;
  confidence?: ConfidenceLevel | string;
  source_entries?: string[];
}

export interface MediaRef {
  path: string;
  title?: string;
  kind?: 'original' | 'crop' | 'portrait' | string;
}

export interface Person {
  id: string;
  names?: PersonNames;
  label?: string;
  sex?: Sex;
  living?: LivingStatus;
  confidence?: ConfidenceLevel | string;
  birth?: VitalEvent;
  death?: VitalEvent;
  burial?: VitalEvent;
  events?: PersonEvent[];
  bio_notes?: string[];
  source_entries?: string[];
  media?: MediaRef[];
  families_as_child?: string[];
  families_as_spouse?: string[];
  needs_source_citation?: boolean;
  redacted?: boolean;
}

export interface Family {
  id: string;
  partner1?: string | null;
  partner2?: string | null;
  children?: string[];
  marriage?: VitalEvent;
  divorce?: VitalEvent;
  confidence?: ConfidenceLevel | string;
  source_entries?: string[];
}

export interface PlaceAttestedName {
  text: string;
  attested_on?: string;
  entry_ref?: string;
}

export interface PlaceJurisdiction {
  kind?: string;
  name: string;
  attested_on?: string;
  entry_ref?: string;
}

export interface Place {
  id: string;
  names?: PlaceAttestedName[];
  jurisdictions?: PlaceJurisdiction[];
  lat?: number;
  lon?: number;
  coordinates?: [number, number];
  note?: string;
}

export interface SourceCoverage {
  place?: string;
  from?: string | number;
  to?: string | number;
}

export interface Source {
  id: string;
  title: string;
  repository?: string;
  call_number?: string;
  url?: string;
  access_mode?: string;
  notes?: string;
  status?: 'candidate' | 'in_use' | 'exhausted' | 'unavailable' | string;
  kind?: string;
  coverage?: SourceCoverage;
  text_layer?: string;
  discovered_via?: string;
  lines?: string[];
}

export interface EntryCitation {
  leaf?: string;
  image?: string | number;
  film_id?: string;
  item?: string | number;
  entry_no?: string | number;
  url?: string;
  note?: string;
}

export interface EntryMention {
  id?: string;
  role?: string;
  name_as_written?: string;
  age_reported?: string | number;
  place_as_written?: string;
  person_id?: string;
  link_basis?: string;
}

export interface Entry {
  id: string;
  source_id?: string;
  kind?: string;
  citation?: EntryCitation;
  date?: DateInput;
  transcript?: string;
  mentions?: EntryMention[];
  files?: MediaRef[];
  extracted_by?: string;
  verified_by?: string;
  created_at?: string;
}

export interface Hypothesis {
  id: string;
  line?: string;
  claim_kind?: string;
  status?: 'open' | 'accepted' | 'rejected' | 'superseded' | 'unresolved' | string;
  question?: string;
  statement?: string;
  competing_explanations?: string[];
  decisive_test?: string;
  evidence_for?: string[];
  evidence_against?: string[];
  search_refs?: string[];
  found_by?: string;
  verified_by?: string;
  verifier_notes?: string;
  decision_rationale?: string;
  superseded_by?: string;
  updated_at?: string;
}

export interface BoardLine {
  id: string;
  name: string;
  status?: string;
  priority?: string;
  owner?: string;
  current_question?: string;
  ready_queue?: string[];
  blocker?: string;
  return_trigger?: string;
  last_meaningful_at?: string;
  current_block_minutes?: number;
  total_minutes?: number;
}

export interface Board {
  schema_version?: number;
  timebox_minutes?: number;
  lines: BoardLine[];
}

export interface SearchRow {
  id?: string;
  timestamp?: string;
  actor?: string;
  line?: string;
  purpose?: string;
  person_id?: string;
  facet?: string;
  question?: string;
  source_id?: string;
  source_label?: string;
  target_url?: string;
  query_variants?: string[];
  intended_range?: string;
  covered_range?: string;
  gaps?: Array<{ range?: string; reason?: string }>;
  mode?: string;
  outcome?: string;
  matched_entries?: string[];
  found_source_ids?: string[];
  minutes?: number;
  next_step?: string;
}

export interface ProjectConfig {
  schema_version?: number;
  title: string;
  submitter?: string;
  language?: string;
  default_privacy?: string;
  regions?: string[];
  regional_packs?: string[];
}

export interface GeoCoord {
  lat: number;
  lon: number;
  accuracy?: 'exact' | 'approx' | 'manual';
  displayName?: string;
}

export interface AtlasDataset {
  config: ProjectConfig;
  people: Record<string, Person>;
  families: Record<string, Family>;
  places: Record<string, Place>;
  sources: Record<string, Source>;
  entries: Record<string, Entry>;
  hypotheses: Record<string, Hypothesis>;
  board: Board;
  searches: SearchRow[];
  /** Maps normalized relative paths (e.g. "sources/foo.jpg") to object URLs, remote URLs, or data URIs */
  mediaUrls: Record<string, string>;
  /** Optional pre-loaded geocache coordinates keyed by normalized place name */
  geoOverrides?: Record<string, GeoCoord>;
  originLabel: string;
  warnings: string[];
  /** ObjectURLs created by browser loaders that should be revoked on dataset unload */
  _blobUrls?: string[];
}

export interface TimelineItem {
  id: string;
  year: number | null;
  sortDate: string;
  dateLabel: string;
  calendar?: string;
  kind: 'birth' | 'death' | 'burial' | 'marriage' | EventCategory | 'other';
  title: string;
  subtitle?: string;
  place?: string;
  note?: string;
  personIds: string[];
  entryIds: string[];
  confidence?: string;
}

export interface ResolvedMediaItem {
  id: string;
  path: string;
  url: string | null;
  title: string;
  kind: 'portrait' | 'grave' | 'crop' | 'document' | 'original' | 'media';
  personIds: string[];
  entryId?: string;
  sourceId?: string;
  dateLabel?: string;
  year?: number | null;
  isPdf: boolean;
}

export type AtlasView = 'tree' | 'timeline' | 'map' | 'gallery' | 'archive';
export type Locale = 'ru' | 'en';
