import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  FileText,
  ShieldAlert,
  Clock,
  Tag,
  Layers,
  Check,
  Settings,
  User,
  CheckSquare,
  Square,
  FileSpreadsheet,
} from 'lucide-react';
import {
  type ReportConfig,
  type ReportType,
  type ReportSectionId,
  getReportTypeDefinitions,
  ALL_REPORT_SECTIONS,
  createDefaultReportConfig,
  validateReportConfig,
} from '../services/reportService';
import type { WorkspaceAnalysisResult } from '../services/analysisService';

export interface ReportConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerateReport: (config: ReportConfig) => void;
  analysis?: WorkspaceAnalysisResult | null;
  initialType?: ReportType;
  initialConfig?: ReportConfig | null;
}

export const ReportConfigModal: React.FC<ReportConfigModalProps> = ({
  isOpen,
  onClose,
  onGenerateReport,
  analysis: _analysis,
  initialType = 'OVERALL_INVESTIGATION',
  initialConfig = null,
}) => {
  const [config, setConfig] = useState<ReportConfig>(() => initialConfig || createDefaultReportConfig(initialType));
  const [activeTab, setActiveTab] = useState<'type' | 'metadata' | 'sections' | 'options'>('type');

  useEffect(() => {
    if (isOpen) {
      if (initialConfig) {
        setConfig(initialConfig);
      } else {
        setConfig((prev) => {
          const defaultCfg = createDefaultReportConfig(initialType);
          return {
            ...defaultCfg,
            caseMetadata: {
              ...defaultCfg.caseMetadata,
              ...prev.caseMetadata,
            },
          };
        });
      }
      setActiveTab('type');
    }
  }, [isOpen, initialType, initialConfig]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  const reportTypes = useMemo(() => getReportTypeDefinitions(), []);
  const validation = useMemo(() => validateReportConfig(config), [config]);

  if (!isOpen) return null;

  const handleTypeSelect = (type: ReportType) => {
    const newDefault = createDefaultReportConfig(type, {
      caseMetadata: config.caseMetadata,
    });
    setConfig(newDefault);
  };

  const handleSectionToggle = (secId: ReportSectionId) => {
    setConfig((prev) => ({
      ...prev,
      sections: {
        ...prev.sections,
        [secId]: !prev.sections[secId],
      },
    }));
  };

  const handleSelectAllSections = () => {
    const allOn: Record<ReportSectionId, boolean> = {
      EXECUTIVE_SUMMARY: true,
      EVIDENCE_INVENTORY: true,
      KEY_STATISTICS: true,
      TEMPORAL_COVERAGE: true,
      ACTIVITY_CONCENTRATION: true,
      ATTACK_OVERVIEW: true,
      DETAILED_FINDINGS: true,
      CROSS_ARTIFACT_CORRELATIONS: true,
      ANALYST_NOTES_SUMMARY: true,
      UNRESOLVED_RECOMMENDATIONS: true,
      WORKFLOW_COMPLETENESS: true,
    };
    setConfig((prev) => ({ ...prev, sections: allOn }));
  };

  const handleDeselectAllSections = () => {
    const allOff: Record<ReportSectionId, boolean> = {
      EXECUTIVE_SUMMARY: false,
      EVIDENCE_INVENTORY: false,
      KEY_STATISTICS: false,
      TEMPORAL_COVERAGE: false,
      ACTIVITY_CONCENTRATION: false,
      ATTACK_OVERVIEW: false,
      DETAILED_FINDINGS: false,
      CROSS_ARTIFACT_CORRELATIONS: false,
      ANALYST_NOTES_SUMMARY: false,
      UNRESOLVED_RECOMMENDATIONS: false,
      WORKFLOW_COMPLETENESS: false,
    };
    setConfig((prev) => ({ ...prev, sections: allOff }));
  };

  const activeSectionCount = Object.values(config.sections).filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 font-sans select-none"
      onClick={onClose}
    >
      {/* Stable fixed height modal shell to prevent tab resizing */}
      <div
        className="w-full max-w-3xl h-[640px] max-h-[85vh] bg-bg-surface border border-border-subtle rounded-xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header — Emerald DFIR theme */}
        <div className="px-5 py-3.5 border-b border-border-subtle bg-bg-panel flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-xs font-bold font-mono text-text-primary uppercase tracking-wider">
                Forensic Report Configuration
              </h2>
              <p className="text-[11px] text-text-muted">
                Configure report structure, case metadata, and inclusion parameters
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Nav Tabs — Emerald active indicator */}
        <div className="flex border-b border-border-subtle bg-bg-panel/50 px-5 pt-2 gap-2 text-xs font-mono shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('type')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'type'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>1. Report Type</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('metadata')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'metadata'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>2. Case Metadata</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sections')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'sections'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>3. Sections ({activeSectionCount}/11)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('options')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'options'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>4. Data Options</span>
          </button>
        </div>

        {/* Modal Content Body — Scrollable within fixed container */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-text-primary">
          {/* TAB 1: REPORT TYPE SELECTION */}
          {activeTab === 'type' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {reportTypes.map((def) => {
                  const isSelected = config.reportType === def.type;
                  let icon = <FileText className="w-4 h-4 text-emerald-400" />;
                  if (def.type === 'ATTACK_ANALYSIS') icon = <Tag className="w-4 h-4 text-indigo-400" />;
                  else if (def.type === 'TIMELINE_ACTIVITY') icon = <Clock className="w-4 h-4 text-purple-400" />;
                  else if (def.type === 'FORENSIC_FINDINGS') icon = <ShieldAlert className="w-4 h-4 text-amber-400" />;

                  return (
                    <div
                      key={def.type}
                      onClick={() => handleTypeSelect(def.type)}
                      className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'bg-bg-selected border-emerald-400 shadow-xs ring-1 ring-emerald-400/30'
                          : 'bg-bg-panel hover:bg-bg-surface border-border-subtle'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center space-x-2">
                            {icon}
                            <h3 className="text-xs font-bold font-mono text-text-primary">{def.name}</h3>
                          </div>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-emerald-400 text-bg-base flex items-center justify-center">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-text-muted leading-relaxed font-sans">{def.shortDescription}</p>
                      </div>

                      <div className="mt-2 pt-2 border-t border-border-subtle/50 text-[10px] font-mono text-text-muted flex justify-between">
                        <span>Sections: {def.defaultSections.length}</span>
                        <span>Format: {def.recommendedFormat}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Title input */}
              <div className="pt-1 space-y-1.5">
                <label className="text-xs font-mono font-bold text-text-primary uppercase tracking-wider block">
                  Report Document Title
                </label>
                <input
                  type="text"
                  value={config.title}
                  onChange={(e) => setConfig((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-emerald-400"
                  placeholder="Report Title"
                />
              </div>
            </div>
          )}

          {/* TAB 2: CASE METADATA */}
          {activeTab === 'metadata' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-bold text-text-muted uppercase tracking-wider block">
                    Case / Matter Title
                  </label>
                  <input
                    type="text"
                    value={config.caseMetadata.caseTitle}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        caseMetadata: { ...prev.caseMetadata, caseTitle: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-emerald-400"
                    placeholder="e.g. Incident IR-2026-881"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-bold text-text-muted uppercase tracking-wider block">
                    Case / Ticket Identifier
                  </label>
                  <input
                    type="text"
                    value={config.caseMetadata.caseNumber}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        caseMetadata: { ...prev.caseMetadata, caseNumber: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-emerald-400"
                    placeholder="e.g. CASE-2026-0042"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-bold text-text-muted uppercase tracking-wider block">
                    Lead Investigator Name
                  </label>
                  <input
                    type="text"
                    value={config.caseMetadata.investigatorName}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        caseMetadata: { ...prev.caseMetadata, investigatorName: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-emerald-400"
                    placeholder="Analyst Name"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-bold text-text-muted uppercase tracking-wider block">
                    Organization / DFIR Team
                  </label>
                  <input
                    type="text"
                    value={config.caseMetadata.organizationName}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        caseMetadata: { ...prev.caseMetadata, organizationName: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-emerald-400"
                    placeholder="DFIR Incident Response Team"
                  />
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-mono font-bold text-text-muted uppercase tracking-wider block">
                  Investigation Caveats / Scope Restrictions
                </label>
                <textarea
                  rows={3}
                  value={config.caseMetadata.investigationNotes}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      caseMetadata: { ...prev.caseMetadata, investigationNotes: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-emerald-400 resize-none"
                  placeholder="Enter investigation caveats, chain of custody notes, or scope parameters..."
                />
              </div>
            </div>
          )}

          {/* TAB 3: SECTION SELECTION */}
          {activeTab === 'sections' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-text-muted font-bold uppercase tracking-wider">Report Section Selection</span>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={handleSelectAllSections}
                    className="text-emerald-400 hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <span className="text-text-muted">|</span>
                  <button
                    type="button"
                    onClick={handleDeselectAllSections}
                    className="text-text-muted hover:text-text-primary cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {ALL_REPORT_SECTIONS.map((sec) => {
                  const isChecked = Boolean(config.sections[sec.id]);

                  return (
                    <div
                      key={sec.id}
                      onClick={() => handleSectionToggle(sec.id)}
                      className={`p-2.5 rounded-lg border flex items-start space-x-2.5 transition-colors cursor-pointer ${
                        isChecked
                          ? 'bg-bg-panel border-emerald-500/40 text-text-primary'
                          : 'bg-bg-panel/40 border-border-subtle/50 text-text-muted opacity-75'
                      }`}
                    >
                      <div className="pt-0.5 shrink-0">
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Square className="w-4 h-4 text-text-muted" />
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-bold font-mono text-text-primary">{sec.name}</div>
                        <div className="text-[11px] text-text-muted font-sans leading-tight mt-0.5">
                          {sec.description}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: OPTIONS & FILTERING */}
          {activeTab === 'options' && (
            <div className="space-y-2.5 font-mono text-xs">
              <label className="flex items-center justify-between p-3 rounded-lg bg-bg-panel border border-border-subtle cursor-pointer hover:border-border-selected transition-colors">
                <div>
                  <div className="font-bold text-text-primary">Include Analyst Notes & Annotations</div>
                  <div className="text-[11px] text-text-muted font-sans">
                    Embed analyst observations, notes, and starred finding markers
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.options.includeAnalystNotes}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      options: { ...prev.options, includeAnalystNotes: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-emerald-400 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-lg bg-bg-panel border border-border-subtle cursor-pointer hover:border-border-selected transition-colors">
                <div>
                  <div className="font-bold text-text-primary">Include MITRE ATT&CK Technique Tags</div>
                  <div className="text-[11px] text-text-muted font-sans">
                    Include attached technique IDs, tactics, and manual vs accepted badges
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.options.includeMitreTechniques}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      options: { ...prev.options, includeMitreTechniques: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-emerald-400 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-lg bg-bg-panel border border-border-subtle cursor-pointer hover:border-border-selected transition-colors">
                <div>
                  <div className="font-bold text-text-primary">Include Pending ATT&CK Recommendations</div>
                  <div className="text-[11px] text-text-muted font-sans">
                    Explicitly list unresolved candidate technique recommendations
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.options.includeRecommendations}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      options: { ...prev.options, includeRecommendations: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-emerald-400 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-lg bg-bg-panel border border-border-subtle cursor-pointer hover:border-border-selected transition-colors">
                <div>
                  <div className="font-bold text-text-primary">Include Cross-Artifact Correlations</div>
                  <div className="text-[11px] text-text-muted font-sans">
                    Include deterministic correlations (LNK targets matching Prefetch execs, Machine IDs, Volume Serials)
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.options.includeCorrelations}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      options: { ...prev.options, includeCorrelations: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-emerald-400 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-lg bg-bg-panel border border-border-subtle cursor-pointer hover:border-border-selected transition-colors">
                <div>
                  <div className="font-bold text-text-primary">Include Undated Evidence Summary</div>
                  <div className="text-[11px] text-text-muted font-sans">
                    Explicitly summarize findings lacking timestamp context
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.options.includeUndatedEvidence}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      options: { ...prev.options, includeUndatedEvidence: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-emerald-400 rounded cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>

        {/* Validation Error Notice if any */}
        {validation.errors.length > 0 && (
          <div className="px-5 py-1.5 bg-rose-500/10 border-t border-rose-500/30 text-rose-400 font-mono text-xs shrink-0">
            ⚠️ {validation.errors.join(' | ')}
          </div>
        )}

        {/* Modal Footer — Emerald primary action button */}
        <div className="px-5 py-3 border-t border-border-subtle bg-bg-panel flex items-center justify-between text-xs font-mono shrink-0">
          <div className="text-text-muted flex items-center space-x-2">
            <span className="px-2 py-0.5 rounded bg-bg-base border border-border-subtle text-text-primary">
              {config.reportType}
            </span>
            <span>Active Sections: {activeSectionCount}/11</span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-bg-surface hover:bg-bg-panel border border-border-subtle text-text-primary transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!validation.isValid}
              onClick={() => {
                if (validation.isValid) {
                  onGenerateReport(validation.sanitized);
                }
              }}
              className={`px-4 py-1.5 rounded-lg font-bold flex items-center space-x-1.5 transition-colors cursor-pointer ${
                validation.isValid
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                  : 'bg-bg-panel text-text-muted cursor-not-allowed border border-border-subtle'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Generate Report Preview</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
