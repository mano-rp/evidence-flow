import { getTechniqueById } from './mitreService';

export interface Finding {
  timestamp: number | string | null;
  artifactType: string;
  field: string;
  value: any;
  offset: number;
  length: number;
  significance: string;
  confidence: string;
  fileHash?: string;
  fileName?: string;
}

export interface RecommendationMatch {
  techniqueId: string;                   // e.g. "T1059.001"
  reason: string;                        // Human-explainable recommendation reason
  evidenceBasis: string;                 // Text summarizing matching evidence
  confidence: 'HIGH' | 'MEDIUM' | 'LOW'; // Recommendation strength
}

export interface ActiveRecommendation extends RecommendationMatch {
  ruleId: string;
  findingId: string;
  techniqueName: string;                 // Display name from mitreService
  fullName: string;                      // Full technique name from mitreService
  tacticNames: string[];                 // Tactics list from mitreService
}

export interface RecommendationRule {
  id: string;
  name: string;
  description: string;
  targetArtifactTypes?: Array<'LNK' | 'PREFETCH' | 'EVTX' | 'REGISTRY'>;
  evaluate: (finding: Finding) => RecommendationMatch | null;
}

/**
 * Deterministic Initial Rule Definitions based on active DFIR parser evidence contracts.
 */
const RECOMMENDATION_RULES: RecommendationRule[] = [
  // 1. LNK: PowerShell Command Execution
  {
    id: 'RULE_LNK_POWERSHELL',
    name: 'LNK PowerShell Execution',
    description: 'Detects LNK shortcuts triggering PowerShell commands or script execution',
    targetArtifactTypes: ['LNK'],
    evaluate: (finding) => {
      if (finding.artifactType?.toUpperCase() !== 'LNK') return null;
      const targetFields = ['CommandLineArguments', 'LocalBasePath', 'RelativePath', 'WorkingDirectory', 'NameString'];
      if (!targetFields.includes(finding.field)) return null;
      const val = String(finding.value || '').toLowerCase();
      if (val.includes('powershell') || val.includes('pwsh') || val.includes('-enc') || val.includes('downloadstring')) {
        return {
          techniqueId: 'T1059.001',
          reason: 'LNK file launches PowerShell or passes script execution flags',
          evidenceBasis: `${finding.field}: "${finding.value}"`,
          confidence: 'HIGH'
        };
      }
      return null;
    }
  },

  // 2. LNK: System Binary Proxy Execution (LOLBINs)
  {
    id: 'RULE_LNK_PROXY_EXEC',
    name: 'LNK Proxy Binary Execution',
    description: 'Detects LNK shortcuts launching system binaries used for proxy execution',
    targetArtifactTypes: ['LNK'],
    evaluate: (finding) => {
      if (finding.artifactType?.toUpperCase() !== 'LNK') return null;
      const targetFields = ['CommandLineArguments', 'LocalBasePath', 'RelativePath', 'WorkingDirectory', 'NameString'];
      if (!targetFields.includes(finding.field)) return null;
      const val = String(finding.value || '').toLowerCase();
      const lolbins = ['rundll32', 'mshta', 'regsvr32', 'cscript', 'wscript', 'certutil', 'wmic', 'bitsadmin'];
      const matched = lolbins.find(bin => val.includes(bin));
      if (matched) {
        return {
          techniqueId: 'T1218',
          reason: `LNK file executes proxy binary "${matched}"`,
          evidenceBasis: `${finding.field}: "${finding.value}"`,
          confidence: 'HIGH'
        };
      }
      return null;
    }
  },

  // 3. LNK: Concealed / Minimized Execution Launch
  {
    id: 'RULE_LNK_CONCEALED_LAUNCH',
    name: 'LNK Minimized Window Concealment',
    description: 'Detects LNK shortcuts configured to launch in a hidden/minimized window state',
    targetArtifactTypes: ['LNK'],
    evaluate: (finding) => {
      if (finding.artifactType?.toUpperCase() !== 'LNK') return null;
      if (finding.field === 'ShowCommand' && String(finding.value).toUpperCase() === 'SW_SHOWMINNOACTIVE') {
        return {
          techniqueId: 'T1564',
          reason: 'Shortcut window state set to SW_SHOWMINNOACTIVE to conceal window launch',
          evidenceBasis: `ShowCommand: "${finding.value}"`,
          confidence: 'HIGH'
        };
      }
      return null;
    }
  },

  // 4. LNK: Removable Drive Target
  {
    id: 'RULE_LNK_REMOVABLE_MEDIA',
    name: 'LNK Removable Media Target',
    description: 'Detects shortcut targets located on removable storage devices',
    targetArtifactTypes: ['LNK'],
    evaluate: (finding) => {
      if (finding.artifactType?.toUpperCase() !== 'LNK') return null;
      if (finding.field === 'DriveType' && String(finding.value) === 'DRIVE_REMOVABLE') {
        return {
          techniqueId: 'T1091',
          reason: 'Target volume is a removable drive (potential data movement indicator)',
          evidenceBasis: `DriveType: "${finding.value}"`,
          confidence: 'MEDIUM'
        };
      }
      return null;
    }
  },

  // 5. Prefetch: First-Run Single Execution Anomaly
  {
    id: 'RULE_PREFETCH_SINGLE_RUN',
    name: 'Prefetch First-Run Execution Anomaly',
    description: 'Detects executable prefetch artifacts with a single execution run count',
    targetArtifactTypes: ['PREFETCH'],
    evaluate: (finding) => {
      if (finding.artifactType?.toUpperCase() !== 'PREFETCH') return null;
      if (finding.field === 'RunCount' && String(finding.value) === '1') {
        return {
          techniqueId: 'T1204',
          reason: 'Executable has run exactly once (first-run execution anomaly)',
          evidenceBasis: `RunCount: 1`,
          confidence: 'MEDIUM'
        };
      }
      return null;
    }
  },

  // 6. Prefetch: Script Interpreter Execution
  {
    id: 'RULE_PREFETCH_SCRIPT_EXEC',
    name: 'Prefetch PowerShell / Script Execution',
    description: 'Detects prefetch execution evidence for script interpreters',
    targetArtifactTypes: ['PREFETCH'],
    evaluate: (finding) => {
      if (finding.artifactType?.toUpperCase() !== 'PREFETCH') return null;
      if (finding.field === 'ExecutableName' || finding.field === 'ReferencedFiles') {
        const name = String(finding.value || '').toUpperCase();
        if (name.includes('POWERSHELL') || name.includes('PWSH') || name.endsWith('.PS1')) {
          return {
            techniqueId: 'T1059.001',
            reason: `Prefetch confirms execution or loading of PowerShell (${finding.value})`,
            evidenceBasis: `${finding.field}: "${finding.value}"`,
            confidence: 'HIGH'
          };
        }
      }
      return null;
    }
  },

  // 7. Prefetch: System Binary Proxy Execution
  {
    id: 'RULE_PREFETCH_PROXY_EXEC',
    name: 'Prefetch System Proxy Binary Execution',
    description: 'Detects prefetch execution evidence for system proxy execution binaries',
    targetArtifactTypes: ['PREFETCH'],
    evaluate: (finding) => {
      if (finding.artifactType?.toUpperCase() !== 'PREFETCH') return null;
      if (finding.field === 'ExecutableName') {
        const name = String(finding.value || '').toUpperCase();
        const lolbins = ['MSHTA.EXE', 'RUNDLL32.EXE', 'REGSVR32.EXE', 'WMIC.EXE', 'CERTUTIL.EXE'];
        if (lolbins.includes(name)) {
          return {
            techniqueId: 'T1218',
            reason: `Prefetch confirms execution of system proxy binary (${finding.value})`,
            evidenceBasis: `ExecutableName: "${finding.value}"`,
            confidence: 'HIGH'
          };
        }
      }
      return null;
    }
  },

  // 8. EVTX: Scheduled Task Created (Event ID 4698)
  {
    id: 'RULE_EVTX_SCHEDULED_TASK',
    name: 'EVTX Scheduled Task Creation',
    description: 'Detects Windows Event 4698 (Scheduled task created)',
    targetArtifactTypes: ['EVTX'],
    evaluate: (finding) => {
      if (finding.artifactType !== 'EVTX') return null;
      if (finding.field === '4698') {
        return {
          techniqueId: 'T1053.005',
          reason: 'Event ID 4698 logged: A new scheduled task was created',
          evidenceBasis: `EventID: 4698`,
          confidence: 'HIGH'
        };
      }
      return null;
    }
  },

  // 9. EVTX: Windows Service Installed (Event ID 7045)
  {
    id: 'RULE_EVTX_SERVICE_INSTALL',
    name: 'EVTX Service Installation',
    description: 'Detects Windows Event 7045 (System service installed)',
    targetArtifactTypes: ['EVTX'],
    evaluate: (finding) => {
      if (finding.artifactType !== 'EVTX') return null;
      if (finding.field === '7045') {
        return {
          techniqueId: 'T1543.003',
          reason: 'Event ID 7045 logged: A new system service was installed',
          evidenceBasis: `EventID: 7045`,
          confidence: 'HIGH'
        };
      }
      return null;
    }
  },

  // 10. EVTX: Local Account Created (Event ID 4720)
  {
    id: 'RULE_EVTX_ACCOUNT_CREATED',
    name: 'EVTX User Account Creation',
    description: 'Detects Windows Event 4720 (User account created)',
    targetArtifactTypes: ['EVTX'],
    evaluate: (finding) => {
      if (finding.artifactType !== 'EVTX') return null;
      if (finding.field === '4720') {
        return {
          techniqueId: 'T1136.001',
          reason: 'Event ID 4720 logged: A local user account was created',
          evidenceBasis: `EventID: 4720`,
          confidence: 'HIGH'
        };
      }
      return null;
    }
  },

  // 11. EVTX: Failed Account Logon (Event ID 4625)
  {
    id: 'RULE_EVTX_FAILED_LOGON',
    name: 'EVTX Failed Account Logon',
    description: 'Detects Windows Event 4625 (Failed logon attempt)',
    targetArtifactTypes: ['EVTX'],
    evaluate: (finding) => {
      if (finding.artifactType !== 'EVTX') return null;
      if (finding.field === '4625') {
        return {
          techniqueId: 'T1110',
          reason: 'Event ID 4625 logged: Account failed to authenticate',
          evidenceBasis: `EventID: 4625`,
          confidence: 'MEDIUM'
        };
      }
      return null;
    }
  }
];

/**
 * Get all registered recommendation rules.
 */
export function getRegisteredRules(): RecommendationRule[] {
  return RECOMMENDATION_RULES;
}

// Rule lookup map by artifact type for O(1) rule dispatch
const RULES_BY_ARTIFACT_TYPE = new Map<string, RecommendationRule[]>();
RECOMMENDATION_RULES.forEach(rule => {
  if (rule.targetArtifactTypes) {
    rule.targetArtifactTypes.forEach(art => {
      const typeKey = art.toUpperCase();
      const existing = RULES_BY_ARTIFACT_TYPE.get(typeKey) || [];
      existing.push(rule);
      RULES_BY_ARTIFACT_TYPE.set(typeKey, existing);
    });
  }
});

// LRU Memoization Cache for recommendations
const recommendationCache = new Map<string, ActiveRecommendation[]>();
const MAX_CACHE_SIZE = 10000;

export function clearRecommendationCache(): void {
  recommendationCache.clear();
}

/**
 * Evaluates a single forensic finding against registered rules and returns
 * deduplicated, ATT&CK-validated technique recommendations excluding already-attached techniques.
 */
export function getRecommendationsForFinding(
  finding: Finding,
  findingId: string,
  attachedTechniqueIds: string[] = []
): ActiveRecommendation[] {
  if (!finding) return [];

  const attachedKey = attachedTechniqueIds.length > 0 ? attachedTechniqueIds.slice().sort().join(',') : 'none';
  const cacheKey = `${findingId}:${finding.value}:${attachedKey}`;

  if (recommendationCache.has(cacheKey)) {
    return recommendationCache.get(cacheKey)!;
  }

  const attachedSet = new Set(attachedTechniqueIds);
  const matchesMap = new Map<string, ActiveRecommendation>();
  const artType = (finding.artifactType || '').toUpperCase();
  const rulesToEvaluate = RULES_BY_ARTIFACT_TYPE.get(artType) || RECOMMENDATION_RULES;

  for (let i = 0; i < rulesToEvaluate.length; i++) {
    const rule = rulesToEvaluate[i];
    if (rule.targetArtifactTypes && !rule.targetArtifactTypes.includes(artType as any)) {
      continue;
    }

    let match: RecommendationMatch | null = null;
    try {
      match = rule.evaluate(finding);
    } catch {
      match = null;
    }

    if (!match || !match.techniqueId) continue;

    // 1. Exclude if technique is already manually attached to this finding
    if (attachedSet.has(match.techniqueId)) continue;

    // 2. Validate technique ID against local ATT&CK database
    const tech = getTechniqueById(match.techniqueId);
    if (!tech) continue; // Skip invalid or deprecated technique IDs

    // 3. Deduplicate multiple rule matches for the same technique ID
    const existing = matchesMap.get(match.techniqueId);
    if (existing) {
      existing.reason += ` | ${match.reason}`;
      if (match.confidence === 'HIGH' && existing.confidence !== 'HIGH') {
        existing.confidence = 'HIGH';
      }
    } else {
      matchesMap.set(match.techniqueId, {
        ...match,
        ruleId: rule.id,
        findingId,
        techniqueName: tech.name,
        fullName: tech.fullName,
        tacticNames: tech.tacticNames,
      });
    }
  }

  const result = Array.from(matchesMap.values());

  if (recommendationCache.size >= MAX_CACHE_SIZE) {
    recommendationCache.clear();
  }
  recommendationCache.set(cacheKey, result);

  return result;
}
