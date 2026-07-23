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

// Pre-index dataset for O(1) lookups and fast search ranking
allTechniques.forEach(tech => {
  const normId = tech.id.toUpperCase();
  techniqueMap.set(normId, tech);
  techniqueMap.set(tech.id, tech);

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
  let pool = allTechniques;

  if (tactic) {
    pool = tacticTechniquesMap.get(tactic) || [];
  }

  if (!query || !query.trim()) {
    return pool.slice(0, limit);
  }

  const q = query.trim().toLowerCase();

  // Scoring arrays for deterministic result ranking
  const exactIdMatches: MitreTechnique[] = [];
  const prefixIdMatches: MitreTechnique[] = [];
  const exactNameMatches: MitreTechnique[] = [];
  const prefixNameMatches: MitreTechnique[] = [];
  const substringMatches: MitreTechnique[] = [];

  for (let i = 0; i < pool.length; i++) {
    const tech = pool[i];
    const techIdLower = tech.id.toLowerCase();
    const techNameLower = tech.name.toLowerCase();
    const fullNameLower = tech.fullName.toLowerCase();

    // 1. Exact ID Match (e.g. "T1204" or "T1204.002")
    if (techIdLower === q) {
      exactIdMatches.push(tech);
      continue;
    }

    // 2. Prefix ID Match (e.g. "T120" matching T1204)
    if (techIdLower.startsWith(q)) {
      prefixIdMatches.push(tech);
      continue;
    }

    // 3. Exact Name Match
    if (techNameLower === q || fullNameLower === q) {
      exactNameMatches.push(tech);
      continue;
    }

    // 4. Prefix Name Match
    if (techNameLower.startsWith(q) || fullNameLower.startsWith(q)) {
      prefixNameMatches.push(tech);
      continue;
    }

    // 5. General Substring Match (in ID, Name, Tactics, Platforms, or Description)
    const matchesDescription = tech.description.toLowerCase().includes(q);
    const matchesTactic = tech.tacticNames.some(t => t.toLowerCase().includes(q));
    const matchesPlatform = tech.platforms.some(p => p.toLowerCase().includes(q));

    if (
      techIdLower.includes(q) ||
      techNameLower.includes(q) ||
      fullNameLower.includes(q) ||
      matchesTactic ||
      matchesPlatform ||
      matchesDescription
    ) {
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

  return sortedResults.slice(0, limit);
}
