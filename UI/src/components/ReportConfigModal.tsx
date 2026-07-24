import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  FileText,
  ShieldAlert,
  Clock,
  Tag,
  Layers,
  Check,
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
  const [activeTab, setActiveTab] = useState<'type' | 'metadata' | 'sections'>('type');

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

  const activeSectionCount = Object.values(config.sections).filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 font-sans select-none"
      onClick={onClose}
    >
      {/* Stable fixed height modal shell */}
      <div
        className="w-full max-w-2xl h-[580px] bg-bg-surface border border-border-subtle rounded-xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-3 border-b border-border-subtle bg-bg-panel flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <h2 className="text-xs font-bold font-mono text-text-primary uppercase tracking-wider">
              Generate Forensic Report
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Step Navigation */}
        <div className="flex border-b border-border-subtle bg-bg-panel/40 px-5 pt-2 gap-4 text-xs font-mono shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('type')}
            className={`pb-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'type'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>1. Report Purpose</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('metadata')}
            className={`pb-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'metadata'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>2. Case Context</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sections')}
            className={`pb-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'sections'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>3. Sections & Filtering ({activeSectionCount}/11)</span>
          </button>
        </div>

        {/* Modal Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-text-primary">
          {/* STEP 1: REPORT PURPOSE */}
          {activeTab === 'type' && (
            <div className="space-y-3 font-mono text-xs">
              <div className="text-[11px] text-text-muted">Select the primary purpose for this report:</div>

              <div className="space-y-2">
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
                      className={`p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between ${
                        isSelected
                          ? 'bg-bg-panel border-emerald-400 text-text-primary shadow-xs'
                          : 'bg-bg-panel/40 hover:bg-bg-panel border-border-subtle/80 text-text-muted'
                      }`}
                    >
                      <div className="flex items-center space-x-3 truncate">
                        {icon}
                        <div className="truncate">
                          <div className="font-bold text-text-primary">{def.name}</div>
                          <div className="text-[11px] text-text-muted font-sans truncate">{def.shortDescription}</div>
                        </div>
                      </div>

                      {isSelected && (
                        <span className="w-5 h-5 rounded-full bg-emerald-400 text-bg-base flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Title input */}
              <div className="pt-2 space-y-1">
                <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block">
                  Report Document Title
                </label>
                <input
                  type="text"
                  value={config.title}
                  onChange={(e) => setConfig((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono text-text-primary focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>
          )}

          {/* STEP 2: CASE CONTEXT */}
          {activeTab === 'metadata' && (
            <div className="space-y-3 font-mono text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-text-muted uppercase">Case Title</label>
                  <input
                    type="text"
                    value={config.caseMetadata.caseTitle}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        caseMetadata: { ...prev.caseMetadata, caseTitle: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-bg-panel border border-border-subtle text-xs text-text-primary focus:outline-none focus:border-emerald-400"
                    placeholder="Incident IR-2026-881"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-text-muted uppercase">Case / Ticket ID</label>
                  <input
                    type="text"
                    value={config.caseMetadata.caseNumber}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        caseMetadata: { ...prev.caseMetadata, caseNumber: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-bg-panel border border-border-subtle text-xs text-text-primary focus:outline-none focus:border-emerald-400"
                    placeholder="CASE-2026-0042"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-text-muted uppercase">Lead Investigator</label>
                  <input
                    type="text"
                    value={config.caseMetadata.investigatorName}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        caseMetadata: { ...prev.caseMetadata, investigatorName: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-bg-panel border border-border-subtle text-xs text-text-primary focus:outline-none focus:border-emerald-400"
                    placeholder="Analyst Name"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-text-muted uppercase">Organization / Team</label>
                  <input
                    type="text"
                    value={config.caseMetadata.organizationName}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        caseMetadata: { ...prev.caseMetadata, organizationName: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-bg-panel border border-border-subtle text-xs text-text-primary focus:outline-none focus:border-emerald-400"
                    placeholder="DFIR Incident Response Team"
                  />
                </div>
              </div>

              <div className="space-y-1 pt-1">
                <label className="text-[10px] font-bold text-text-muted uppercase block">
                  Investigation Notes / Scope Parameters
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
                  className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-border-subtle text-xs text-text-primary focus:outline-none focus:border-emerald-400 resize-none font-sans"
                  placeholder="Optional investigation caveats, chain of custody notes, or parameters..."
                />
              </div>
            </div>
          )}

          {/* STEP 3: SECTIONS & FILTERING OPTIONS */}
          {activeTab === 'sections' && (
            <div className="space-y-4 font-mono text-xs">
              <div className="space-y-2">
                <div className="text-[11px] font-bold text-text-muted uppercase">Active Report Sections</div>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_REPORT_SECTIONS.map((sec) => {
                    const isChecked = Boolean(config.sections[sec.id]);

                    return (
                      <div
                        key={sec.id}
                        onClick={() => handleSectionToggle(sec.id)}
                        className={`px-3 py-2 rounded-lg border flex items-center space-x-2 transition-colors cursor-pointer ${
                          isChecked
                            ? 'bg-bg-panel border-emerald-500/40 text-text-primary'
                            : 'bg-bg-panel/30 border-border-subtle/40 text-text-muted opacity-60'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-text-muted shrink-0" />
                        )}
                        <span className="font-bold text-xs truncate">{sec.name}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Data Filtering Options (Progressive Disclosure) */}
              <div className="pt-2 space-y-2 border-t border-border-subtle/50">
                <div className="text-[11px] font-bold text-text-muted uppercase">Data Inclusion Options</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center space-x-2 p-2 rounded bg-bg-panel/40 border border-border-subtle/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.options.includeAnalystNotes}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          options: { ...prev.options, includeAnalystNotes: e.target.checked },
                        }))
                      }
                      className="accent-emerald-400 rounded"
                    />
                    <span className="text-[11px]">Analyst Notes & Starred</span>
                  </label>

                  <label className="flex items-center space-x-2 p-2 rounded bg-bg-panel/40 border border-border-subtle/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.options.includeMitreTechniques}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          options: { ...prev.options, includeMitreTechniques: e.target.checked },
                        }))
                      }
                      className="accent-emerald-400 rounded"
                    />
                    <span className="text-[11px]">ATT&CK Technique Tags</span>
                  </label>

                  <label className="flex items-center space-x-2 p-2 rounded bg-bg-panel/40 border border-border-subtle/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.options.includeRecommendations}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          options: { ...prev.options, includeRecommendations: e.target.checked },
                        }))
                      }
                      className="accent-emerald-400 rounded"
                    />
                    <span className="text-[11px]">Pending Recommendations</span>
                  </label>

                  <label className="flex items-center space-x-2 p-2 rounded bg-bg-panel/40 border border-border-subtle/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.options.includeCorrelations}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          options: { ...prev.options, includeCorrelations: e.target.checked },
                        }))
                      }
                      className="accent-emerald-400 rounded"
                    />
                    <span className="text-[11px]">Cross-Artifact Context</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-border-subtle bg-bg-panel flex items-center justify-between text-xs font-mono shrink-0">
          <span className="text-text-muted">
            Profile: <strong className="text-text-primary">{config.reportType}</strong>
          </span>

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
              <span>Generate Preview</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
