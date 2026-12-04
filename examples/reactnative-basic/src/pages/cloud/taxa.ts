import { GBIF_ICONS } from './gbifIcons';

/**
 * Plain names and pictures for scientific names, so a bubble says
 * "ハシブトガラス" with a crow beside it instead of "Corvus macrorhynchos".
 * Port of examples/basic/src/pages/cloud/taxa.ts; the pictures are the same
 * PNGs, bundled under assets/gbif-icons.
 */

export type TaxaLanguage = 'en' | 'ja';

export interface TaxonInfo {
  scientificName: string;
  /** In the page's language when GBIF has one, else English, else undefined. */
  commonName?: string;
  icon: number;
}

/** GBIF stores vernacular names under ISO 639-2 codes. */
const GBIF_LANGUAGE: Record<TaxaLanguage, string> = { en: 'eng', ja: 'jpn' };

/** Families with their own picture, checked before the order. */
const FAMILY_ICONS: Record<string, string> = {
  Corvidae: 'crow', Passeridae: 'sparrow', Pycnonotidae: 'bulbul', Zosteropidae: 'white-eye',
  Hirundinidae: 'swallow', Paridae: 'tit', Motacillidae: 'wagtail', Sturnidae: 'starling',
  Fringillidae: 'finch', Emberizidae: 'bunting', Turdidae: 'thrush', Muscicapidae: 'flycatcher',
  Laridae: 'gull', Scolopacidae: 'sandpiper', Ardeidae: 'heron', Falconidae: 'falcon',
  Coccinellidae: 'ladybird', Lucanidae: 'stag-beetle', Formicidae: 'ant', Cicadidae: 'cicada',
  Cervidae: 'deer', Suidae: 'boar', Canidae: 'fox',
};

const ORDER_ICONS: Record<string, string> = {
  Passeriformes: 'songbird', Anseriformes: 'duck', Charadriiformes: 'plover', Pelecaniformes: 'heron',
  Columbiformes: 'pigeon', Accipitriformes: 'hawk', Falconiformes: 'falcon', Suliformes: 'cormorant',
  Piciformes: 'woodpecker', Gruiformes: 'coot', Podicipediformes: 'grebe', Coraciiformes: 'kingfisher',
  Galliformes: 'pheasant', Cuculiformes: 'cuckoo', Procellariiformes: 'shearwater', Strigiformes: 'owl',
  Apodiformes: 'swift', Psittaciformes: 'parakeet', Gaviiformes: 'loon',
  Coleoptera: 'beetle', Hymenoptera: 'bee', Hemiptera: 'bug', Diptera: 'fly', Odonata: 'dragonfly',
  Orthoptera: 'grasshopper', Mantodea: 'mantis', Neuroptera: 'lacewing', Ephemeroptera: 'mayfly',
  Trichoptera: 'caddisfly', Blattodea: 'cockroach',
  Carnivora: 'carnivore', Artiodactyla: 'deer', Rodentia: 'squirrel', Lagomorpha: 'hare',
  Cetacea: 'dolphin', Primates: 'monkey', Chiroptera: 'bat', Eulipotyphla: 'shrew',
};

const CLASS_ICONS: Record<string, string> = { Aves: 'bird', Insecta: 'insect', Mammalia: 'mammal' };

/** Butterflies and moths look nothing alike; GBIF has no rank between them, so go by family. */
const BUTTERFLY_FAMILIES = new Set(['Papilionidae', 'Pieridae', 'Lycaenidae', 'Nymphalidae', 'Hesperiidae', 'Riodinidae']);

function iconKey(cls?: string, order?: string, family?: string): string {
  if (order === 'Lepidoptera') return family && BUTTERFLY_FAMILIES.has(family) ? 'butterfly' : 'moth';
  return (family && FAMILY_ICONS[family]) ?? (order && ORDER_ICONS[order]) ?? (cls && CLASS_ICONS[cls]) ?? 'bird';
}

function iconFor(key: string): number {
  return GBIF_ICONS[key] ?? GBIF_ICONS.bird;
}

/**
 * GBIF merges names from many checklists: "スズメ", "スズメ（雀）", "雀".
 * Drop the bracketed glosses, then take the name most checklists agree on,
 * the shorter one on a tie.
 */
function pickName(names: string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const name of names) {
    const plain = name.replace(/[（(].*?[)）]/g, '').trim();
    if (plain) counts.set(plain, (counts.get(plain) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]?.[0];
}

interface Backbone {
  cls?: string;
  order?: string;
  family?: string;
  names: { language: string; name: string }[];
}

const backbone = new Map<string, Promise<Backbone>>();

/** fetch with a timeout; Hermes has no `AbortSignal.timeout`. */
async function getJson(url: string, timeoutMs = 10_000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`GBIF ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function lookup(scientificName: string): Promise<Backbone> {
  const match = await getJson(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(scientificName)}`);
  if (!match.usageKey) return { names: [] };
  const vernacular = await getJson(
    `https://api.gbif.org/v1/species/${match.usageKey}/vernacularNames?limit=300`,
  ).catch(() => ({ results: [] }));
  return {
    cls: match.class,
    order: match.order,
    family: match.family,
    names: (vernacular.results ?? []).map((v: { language?: string; vernacularName: string }) => ({
      language: v.language ?? '',
      name: v.vernacularName,
    })),
  };
}

/** Name and picture for a species; never rejects, falling back to the class's picture. */
export async function describeTaxon(
  scientificName: string,
  cls: string,
  language: TaxaLanguage,
): Promise<TaxonInfo> {
  let entry = backbone.get(scientificName);
  if (!entry) {
    entry = lookup(scientificName).catch((): Backbone => ({ names: [] }));
    backbone.set(scientificName, entry);
  }
  const info = await entry;
  const named = (code: string) =>
    pickName(info.names.filter((n) => n.language === code).map((n) => n.name));
  return {
    scientificName,
    commonName: named(GBIF_LANGUAGE[language]) ?? named('eng'),
    icon: iconFor(iconKey(info.cls ?? cls, info.order, info.family)),
  };
}
