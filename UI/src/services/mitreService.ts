import attackData from '../data/mitre/attack-data.json';

export interface MitreTechnique {
  id: string;             // e.g. "T1204.002"
  name: string;           // e.g. "Malicious File"
  fullName: string;       // e.g. "User Execution: Malicious File"
  isSubtechnique: boolean;
  parentId?: string;      // e.g. "T1204"
  parentName?: string;    // e.g. "User Execution"
  subtechniqueIds?: string[];
  tactics: string[];      // e.g. ["execution"]
  tacticNames: string[];  // e.g. ["Execution"]
  platforms: string[];
  description: string;
  url: string;
}

export interface MitreTactic {
  shortName: string;
  name: string;
}

export interface SearchOptions {
  limit?: number;
  tactic?: string;
}

// In-memory indexing structures
const techniqueMap = new Map<string, MitreTechnique>();
const parentSubMap = new Map<string, MitreTechnique[]>();
const tacticTechniquesMap = new Map<string, MitreTechnique[]>();
const allTechniques: MitreTechnique[] = (attackData.techniques as MitreTechnique[]) || [];
const allTactics: MitreTactic[] = (attackData.tactics as MitreTactic[]) || [];

// Pre-indexed search data for 0-allocation high-speed search
interface IndexedTechnique {
  tech: MitreTechnique;
  idLower: string;
  nameLower: string;
  fullNameLower: string;
  searchKey: string;
}

const indexedTechniques: IndexedTechnique[] = [];
const searchCache = new Map<string, MitreTechnique[]>();

// Pre-index dataset for O(1) lookups and fast search ranking
allTechniques.forEach(tech => {
  const normId = tech.id.toUpperCase();
  techniqueMap.set(normId, tech);
  techniqueMap.set(tech.id, tech);

  const idLower = tech.id.toLowerCase();
  const nameLower = tech.name.toLowerCase();
  const fullNameLower = tech.fullName.toLowerCase();
  const tacticsLower = tech.tacticNames.map(t => t.toLowerCase()).join(' ');
  const platformsLower = tech.platforms.map(p => p.toLowerCase()).join(' ');
  const descLower = (tech.description || '').toLowerCase();

  indexedTechniques.push({
    tech,
    idLower,
    nameLower,
    fullNameLower,
    searchKey: `${idLower} ${nameLower} ${fullNameLower} ${tacticsLower} ${platformsLower} ${descLower}`
  });

  // Group sub-techniques by parent
  if (tech.parentId) {
    const existing = parentSubMap.get(tech.parentId) || [];
    existing.push(tech);
    parentSubMap.set(tech.parentId, existing);
  }

  // Index by tactic
  tech.tactics.forEach(tac => {
    const existing = tacticTechniquesMap.get(tac) || [];
    existing.push(tech);
    tacticTechniquesMap.set(tac, existing);
  });
});

/**
 * Fast local lookup by technique ID (e.g. "T1204" or "T1204.002")
 */
export function getTechniqueById(id: string): MitreTechnique | undefined {
  if (!id) return undefined;
  return techniqueMap.get(id.trim().toUpperCase()) || techniqueMap.get(id.trim());
}

/**
 * Get all sub-techniques for a given parent technique ID
 */
export function getSubtechniques(parentId: string): MitreTechnique[] {
  if (!parentId) return [];
  return parentSubMap.get(parentId.trim()) || parentSubMap.get(parentId.trim().toUpperCase()) || [];
}

/**
 * Get parent technique for a sub-technique
 */
export function getParentTechnique(subtechniqueId: string): MitreTechnique | undefined {
  const tech = getTechniqueById(subtechniqueId);
  if (!tech || !tech.parentId) return undefined;
  return getTechniqueById(tech.parentId);
}

/**
 * Get all available MITRE ATT&CK tactics
 */
export function getAllTactics(): MitreTactic[] {
  return allTactics;
}

/**
 * Get all techniques
 */
export function getAllTechniques(): MitreTechnique[] {
  return allTechniques;
}

/**
 * High-performance, local-only ATT&CK technique search engine.
 * Ranks exact ID matches -> ID prefix matches -> Name matches -> Keyword/Tactic/Description matches.
 */
export function searchTechniques(query: string, options: SearchOptions = {}): MitreTechnique[] {
  const { limit = 50, tactic } = options;
  const q = (query || '').trim().toLowerCase();
  const cacheKey = `${q}:${tactic || 'all'}:${limit}`;

  if (searchCache.has(cacheKey)) {
    return searchCache.get(cacheKey)!;
  }

  let pool = indexedTechniques;
  if (tactic) {
    const tacticTechs = new Set(tacticTechniquesMap.get(tactic) || []);
    pool = indexedTechniques.filter(item => tacticTechs.has(item.tech));
  }

  if (!q) {
    const res = pool.slice(0, limit).map(item => item.tech);
    searchCache.set(cacheKey, res);
    return res;
  }

  // Scoring arrays for deterministic result ranking
  const exactIdMatches: MitreTechnique[] = [];
  const prefixIdMatches: MitreTechnique[] = [];
  const exactNameMatches: MitreTechnique[] = [];
  const prefixNameMatches: MitreTechnique[] = [];
  const substringMatches: MitreTechnique[] = [];

  for (let i = 0; i < pool.length; i++) {
    const item = pool[i];
    const { tech, idLower, nameLower, fullNameLower, searchKey } = item;

    // 1. Exact ID Match (e.g. "T1204" or "T1204.002")
    if (idLower === q) {
      exactIdMatches.push(tech);
      continue;
    }

    // 2. Prefix ID Match (e.g. "T120" matching T1204)
    if (idLower.startsWith(q)) {
      prefixIdMatches.push(tech);
      continue;
    }

    // 3. Exact Name Match
    if (nameLower === q || fullNameLower === q) {
      exactNameMatches.push(tech);
      continue;
    }

    // 4. Prefix Name Match
    if (nameLower.startsWith(q) || fullNameLower.startsWith(q)) {
      prefixNameMatches.push(tech);
      continue;
    }

    // 5. General Substring Match (in ID, Name, Tactics, Platforms, or Description)
    if (searchKey.includes(q)) {
      substringMatches.push(tech);
    }
  }

  const sortedResults = [
    ...exactIdMatches,
    ...prefixIdMatches,
    ...exactNameMatches,
    ...prefixNameMatches,
    ...substringMatches,
  ];

  const finalRes = sortedResults.slice(0, limit);
  if (searchCache.size > 100) {
    searchCache.clear();
  }
  searchCache.set(cacheKey, finalRes);
  return finalRes;
}
