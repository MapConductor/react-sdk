import type { SupportedLanguage } from '../../samples/language';

/**
 * Plain names and pictures for scientific names, so a popup says "ハシブトガラス"
 * with a crow beside it instead of "Corvus macrorhynchos".
 *
 * Names come from GBIF's public species API (the same backbone the occurrence
 * records use). Pictures are 128 px PNGs under public/gbif-icons, one per
 * family or order that is common in Japan in the GBIF data, falling back to
 * one per class. They were painted for this sample with an image model
 * (through Codex) from a written description of each animal's field marks.
 */

export interface Taxon {
    scientificName: string;
    /** In the page's language when GBIF has one, else English, else undefined. */
    commonName?: string;
    iconUrl: string;
}

/** GBIF stores vernacular names under ISO 639-2 codes. */
const GBIF_LANGUAGE: Record<SupportedLanguage, string> = {
    en: 'eng', ja: 'jpn', 'es-419': 'spa', de: 'deu', th: 'tha', hi: 'hin',
};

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

const iconUrl = (key: string) => `${import.meta.env.BASE_URL}gbif-icons/${key}.png`;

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

interface Backbone { cls?: string; order?: string; family?: string; names: { language: string; name: string }[] }

const backbone = new Map<string, Promise<Backbone>>();

async function lookup(scientificName: string): Promise<Backbone> {
    const get = async (url: string) => {
        const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error(`GBIF ${response.status}`);
        return response.json();
    };
    const match = await get(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(scientificName)}`);
    if (!match.usageKey) return { names: [] };
    const vernacular = await get(`https://api.gbif.org/v1/species/${match.usageKey}/vernacularNames?limit=300`)
        .catch(() => ({ results: [] }));
    return {
        cls: match.class,
        order: match.order,
        family: match.family,
        names: (vernacular.results ?? []).map((v: { language?: string; vernacularName: string }) => ({
            language: v.language ?? '', name: v.vernacularName,
        })),
    };
}

/** Name and picture for a species; never rejects, falling back to the class's picture. */
export async function describeTaxon(scientificName: string, cls: string, language: SupportedLanguage): Promise<Taxon> {
    let entry = backbone.get(scientificName);
    if (!entry) {
        entry = lookup(scientificName).catch(() => ({ names: [] }));
        backbone.set(scientificName, entry);
    }
    const info = await entry;
    const named = (code: string) => pickName(info.names.filter(n => n.language === code).map(n => n.name));
    return {
        scientificName,
        commonName: named(GBIF_LANGUAGE[language]) ?? named('eng'),
        iconUrl: iconUrl(iconKey(info.cls ?? cls, info.order, info.family)),
    };
}
