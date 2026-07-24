import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Sparkles,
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
}

export const ReportConfigModal: React.FC<ReportConfigModalProps> = ({
  isOpen,
  onClose,
  onGenerateReport,
  analysis: _analysis,
  initialType = 'OVERALL_INVESTIGATION',
}) => {
  const [config, setConfig] = useState<ReportConfig>(() => createDefaultReportConfig(initialType));
  const [activeTab, setActiveTab] = useState<'type' | 'metadata' | 'sections' | 'options'>('type');

  // Reset or update default config when modal opens or initialType changes
  useEffect(() => {
    if (isOpen) {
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
      setActiveTab('type');
    }
  }, [isOpen, initialType]);

  // Handle ESC key to close modal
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
      <div
        className="w-full max-w-3xl bg-bg-surface border border-border-subtle rounded-xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-border-subtle bg-bg-panel flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold font-mono text-text-primary uppercase tracking-wider">
                Configure Forensic Report
              </h2>
              <p className="text-xs text-text-muted">
                Customize report type, case metadata, sections, and options
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-text-muted hover:text-text-primary rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Nav Tabs */}
        <div className="flex border-b border-border-subtle bg-bg-panel/50 px-5 pt-2 gap-2 text-xs font-mono">
          <button
            type="button"
            onClick={() => setActiveTab('type')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'type'
                ? 'border-cyan-400 text-cyan-400'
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
                ? 'border-cyan-400 text-cyan-400'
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
                ? 'border-cyan-400 text-cyan-400'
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
                ? 'border-cyan-400 text-cyan-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>4. Options & Filtering</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5 text-text-primary">
          {/* TAB 1: REPORT TYPE SELECTION */}
          {activeTab === 'type' && (
            <div className="space-y-4">
              <div className="text-xs text-text-muted font-mono">
                Select an analytical report type. Each type provides pre-configured default sections tailored for specific forensic goals:
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {reportTypes.map((def) => {
                  const isSelected = config.reportType === def.type;
                  let icon = <FileText className="w-4 h-4 text-cyan-400" />;
                  if (def.type === 'ATTACK_ANALYSIS') icon = <Tag className="w-4 h-4 text-indigo-400" />;
                  else if (def.type === 'TIMELINE_ACTIVITY') icon = <Clock className="w-4 h-4 text-purple-400" />;
                  else if (def.type === 'FORENSIC_FINDINGS') icon = <ShieldAlert className="w-4 h-4 text-amber-400" />;
                  else if (def.type === 'OVERALL_INVESTIGATION') icon = <Sparkles className="w-4 h-4 text-emerald-400" />;

                  return (
                    <div
                      key={def.type}
                      onClick={() => handleTypeSelect(def.type)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'bg-bg-selected border-cyan-400 shadow-md ring-1 ring-cyan-400/30'
                          : 'bg-bg-panel hover:bg-bg-surface border-border-subtle'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center space-x-2">
                            {icon}
                            <h3 className="text-xs font-bold font-mono text-text-primary">{def.name}</h3>
                          </div>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-cyan-400 text-bg-base flex items-center justify-center">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-text-muted leading-relaxed font-sans">{def.description}</p>
                      </div>

                      <div className="mt-3 pt-2 border-t border-border-subtle/50 text-[10px] font-mono text-text-muted flex justify-between">
                        <span>Default Sections: {def.defaultSections.length}</span>
                        <span>Format: {def.recommendedFormat}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Title input */}
              <div className="pt-2 space-y-1.5">
                <label className="text-xs font-mono font-bold text-text-primary uppercase tracking-wider block">
                  Report Document Title
                </label>
                <input
                  type="text"
                  value={config.title}
                  onChange={(e) => setConfig((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-cyan-400"
                  placeholder="Report Title"
                />
              </div>
            </div>
          )}

          {/* TAB 2: CASE METADATA */}
          {activeTab === 'metadata' && (
            <div className="space-y-4">
              <div className="text-xs text-text-muted font-mono">
                Enter case metadata and investigator details to include in the generated report header:
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-bold text-text-muted uppercase tracking-wider block">
                    Case / Matter Title
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={config.caseMetadata.caseTitle}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          caseMetadata: { ...prev.caseMetadata, caseTitle: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-cyan-400"
                      placeholder="e.g. Incident IR-2026-881"
                    />
                  </div>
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
                    className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-cyan-400"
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
                    className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-cyan-400"
                    placeholder="Analyst Name"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-bold text-text-muted uppercase tracking-wider block">
                    Organization / DFIR Team Name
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
                    className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-cyan-400"
                    placeholder="DFIR Incident Response Team"
                  />
                </div>
              </div>

              <div className="space-y-1.5 pt-2">
                <label className="text-xs font-mono font-bold text-text-muted uppercase tracking-wider block">
                  Additional Case Notes / Caveats (Optional)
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
                  className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-cyan-400 resize-none"
                  placeholder="Enter high-level investigation caveats, evidence chain of custody notes, or scope restrictions..."
                />
              </div>
            </div>
          )}

          {/* TAB 3: SECTION SELECTION */}
          {activeTab === 'sections' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs text-text-muted font-mono">
                  Toggle individual report sections to include or exclude:
                </div>
                <div className="flex items-center space-x-2 text-xs font-mono">
                  <button
                    type="button"
                    onClick={handleSelectAllSections}
                    className="text-cyan-400 hover:underline cursor-pointer"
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {ALL_REPORT_SECTIONS.map((sec) => {
                  const isChecked = Boolean(config.sections[sec.id]);

                  return (
                    <div
                      key={sec.id}
                      onClick={() => handleSectionToggle(sec.id)}
                      className={`p-3 rounded-lg border flex items-start space-x-3 transition-colors cursor-pointer ${
                        isChecked
                          ? 'bg-bg-panel border-cyan-500/40 text-text-primary'
                          : 'bg-bg-panel/40 border-border-subtle/50 text-text-muted opacity-75'
                      }`}
                    >
                      <div className="pt-0.5 shrink-0">
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-cyan-400" />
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
            <div className="space-y-4">
              <div className="text-xs text-text-muted font-mono">
                Fine-tune data inclusion parameters for the generated report:
              </div>

              <div className="space-y-3 font-mono text-xs">
                {/* Option 1: Analyst Notes */}
                <label className="flex items-center justify-between p-3 rounded-lg bg-bg-panel border border-border-subtle cursor-pointer hover:border-border-selected transition-colors">
                  <div>
                    <div className="font-bold text-text-primary">Include Analyst Notes & Annotations</div>
                    <div className="text-[11px] text-text-muted font-sans">
                      Embed analyst notes, observations, and starred finding tags in the report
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
                    className="w-4 h-4 accent-cyan-400 rounded cursor-pointer"
                  />
                </label>

                {/* Option 2: MITRE ATT&CK */}
                <label className="flex items-center justify-between p-3 rounded-lg bg-bg-panel border border-border-subtle cursor-pointer hover:border-border-selected transition-colors">
                  <div>
                    <div className="font-bold text-text-primary">Include MITRE ATT&CK Technique Tags</div>
                    <div className="text-[11px] text-text-muted font-sans">
                      Include attached technique IDs, tactics, and manual vs accepted indicators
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
                    className="w-4 h-4 accent-cyan-400 rounded cursor-pointer"
                  />
                </label>

                {/* Option 3: Recommendations */}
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
                    className="w-4 h-4 accent-cyan-400 rounded cursor-pointer"
                  />
                </label>

                {/* Option 4: Cross-Artifact Correlations */}
                <label className="flex items-center justify-between p-3 rounded-lg bg-bg-panel border border-border-subtle cursor-pointer hover:border-border-selected transition-colors">
                  <div>
                    <div className="font-bold text-text-primary">Include Cross-Artifact Correlations</div>
                    <div className="text-[11px] text-text-muted font-sans">
                      Include deterministic correlations (LNK target matches Prefetch execs, Machine IDs, Volume Serials)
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
                    className="w-4 h-4 accent-cyan-400 rounded cursor-pointer"
                  />
                </label>

                {/* Option 5: Undated Evidence */}
                <label className="flex items-center justify-between p-3 rounded-lg bg-bg-panel border border-border-subtle cursor-pointer hover:border-border-selected transition-colors">
                  <div>
                    <div className="font-bold text-text-primary">Include Undated Evidence Summary</div>
                    <div className="text-[11px] text-text-muted font-sans">
                      Explicitly list findings without timestamp context in a dedicated undated section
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
                    className="w-4 h-4 accent-cyan-400 rounded cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Validation Errors Notice if any */}
        {validation.errors.length > 0 && (
          <div className="px-5 py-2 bg-rose-500/10 border-t border-rose-500/30 text-rose-400 font-mono text-xs">
            ⚠️ {validation.errors.join(' | ')}
          </div>
        )}

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-border-subtle bg-bg-panel flex items-center justify-between text-xs font-mono">
          <div className="text-text-muted flex items-center space-x-2">
            <span className="px-2 py-0.5 rounded bg-bg-base border border-border-subtle text-text-primary">
              Type: {config.reportType}
            </span>
            <span>Sections: {activeSectionCount}/11</span>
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
                  ? 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-xs'
                  : 'bg-bg-panel text-text-muted cursor-not-allowed border border-border-subtle'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Configure & Generate Report</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
