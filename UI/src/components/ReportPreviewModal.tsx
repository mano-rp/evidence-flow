import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Printer,
  Settings,
  Layers,
  Sparkles,
  Link2,
  ExternalLink,
  Info,
  AlertTriangle,
  CheckCircle2,
  Download,
  ChevronDown,
  FileCode,
  FileText,
} from 'lucide-react';
import type { Finding } from '../services/mitreRecommendationEngine';
import type { ReportDocument, ReportBlock, ReportSectionDocument } from '../services/reportGenerator';
import {
  exportReportToMarkdown,
  exportReportToHtml,
  exportReportToJson,
  downloadReportFile,
} from '../services/reportExporter';
import { TechniqueBadge } from './TechniqueBadge';

export interface ReportPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  document: ReportDocument | null;
  onEditConfig?: () => void;
  onSelectFinding?: (id: string, finding?: Finding) => void;
  onFocusInspector?: (id: string, finding?: Finding) => void;
}

export const ReportPreviewModal: React.FC<ReportPreviewModalProps> = ({
  isOpen,
  onClose,
  document,
  onEditConfig,
  onSelectFinding,
  onFocusInspector,
}) => {
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const [showExportDropdown, setShowExportDropdown] = useState(false);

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

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowExportDropdown(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!isOpen || !document) return null;

  const scrollToSection = (secId: string) => {
    const el = sectionRefs.current[secId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const getExportFilename = (ext: string) => {
    const titleSlug = (document.title || 'report').toLowerCase().replace(/[^a-z0-9]/g, '_');
    return `${titleSlug}_${document.reportType.toLowerCase()}.${ext}`;
  };

  const handleExportMarkdown = () => {
    const content = exportReportToMarkdown(document);
    downloadReportFile(content, getExportFilename('md'), 'text/markdown');
    setShowExportDropdown(false);
  };

  const handleExportHtml = () => {
    const content = exportReportToHtml(document);
    downloadReportFile(content, getExportFilename('html'), 'text/html');
    setShowExportDropdown(false);
  };

  const handleExportJson = () => {
    const content = exportReportToJson(document);
    downloadReportFile(content, getExportFilename('json'), 'application/json');
    setShowExportDropdown(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 font-sans select-none print:p-0 print:bg-white"
      onClick={onClose}
    >
      {/* Report Previewer Modal Container */}
      <div
        className="w-full max-w-5xl h-[88vh] bg-bg-surface border border-border-subtle rounded-xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 print:h-auto print:max-w-none print:shadow-none print:border-none print:rounded-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Previewer Toolbar — Emerald DFIR theme */}
        <div className="px-5 py-3 border-b border-border-subtle bg-bg-panel flex items-center justify-between shrink-0 print:hidden font-mono text-xs">
          <div className="flex items-center space-x-3 truncate">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="truncate">
              <div className="flex items-center space-x-2">
                <span className="font-bold text-text-primary text-xs uppercase tracking-wider truncate">
                  {document.title}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 shrink-0">
                  {document.reportType}
                </span>
              </div>
              <p className="text-[11px] text-text-muted truncate">
                Case: {document.caseMetadata.caseTitle} ({document.caseMetadata.caseNumber}) | Lead: {document.caseMetadata.investigatorName}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {onEditConfig && (
              <button
                type="button"
                onClick={onEditConfig}
                className="px-3 py-1.5 rounded-lg bg-bg-surface hover:bg-bg-panel border border-border-subtle text-text-primary hover:border-emerald-500/50 flex items-center space-x-1.5 transition-colors cursor-pointer"
                title="Edit Report Configuration"
              >
                <Settings className="w-3.5 h-3.5 text-emerald-400" />
                <span>Edit Config</span>
              </button>
            )}

            {/* Export Multi-Format Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setShowExportDropdown((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg bg-bg-surface hover:bg-bg-panel border border-border-subtle text-text-primary hover:border-emerald-500/50 flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Export Report</span>
                <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
              </button>

              {showExportDropdown && (
                <div className="absolute right-0 mt-1.5 w-48 bg-bg-panel border border-border-subtle rounded-xl shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100 font-mono text-xs">
                  <button
                    type="button"
                    onClick={handleExportMarkdown}
                    className="w-full text-left px-3 py-2 hover:bg-bg-surface text-text-primary hover:text-emerald-400 flex items-center space-x-2 transition-colors cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Export Markdown (.md)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportHtml}
                    className="w-full text-left px-3 py-2 hover:bg-bg-surface text-text-primary hover:text-emerald-400 flex items-center space-x-2 transition-colors cursor-pointer"
                  >
                    <FileCode className="w-3.5 h-3.5 text-blue-400" />
                    <span>Export HTML (.html)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="w-full text-left px-3 py-2 hover:bg-bg-surface text-text-primary hover:text-emerald-400 flex items-center space-x-2 transition-colors cursor-pointer"
                  >
                    <FileCode className="w-3.5 h-3.5 text-purple-400" />
                    <span>Export JSON (.json)</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center space-x-1.5 transition-colors cursor-pointer shadow-xs"
              title="Print / Save PDF Report"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-text-muted hover:text-text-primary rounded-lg transition-colors cursor-pointer"
              title="Close Preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Main Body Layout (Sidebar Nav + Scrollable Canvas) */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Navigation Index Sidebar */}
          <div className="w-56 border-r border-border-subtle bg-bg-panel/40 p-3 overflow-y-auto shrink-0 hidden md:block print:hidden font-mono text-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 px-2">
              Report Sections ({document.sections.length})
            </div>
            <div className="space-y-1">
              {document.sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-bg-surface text-text-muted hover:text-emerald-400 truncate transition-colors cursor-pointer block"
                >
                  {sec.title}
                </button>
              ))}
            </div>
          </div>

          {/* Main Report Document Canvas */}
          <div className="flex-1 min-h-0 overflow-y-auto p-6 md:p-8 space-y-8 bg-bg-surface text-text-primary print:p-0 print:overflow-visible font-sans">
            {/* Header Document Cover Info */}
            <div className="border-b border-border-subtle pb-6 space-y-3 font-mono">
              <div className="flex justify-between items-start">
                <div>
                  <h1 className="text-xl font-bold text-emerald-400 uppercase tracking-wider">
                    {document.title}
                  </h1>
                  <p className="text-xs text-text-muted mt-1">
                    {document.caseMetadata.organizationName} — Digital Forensics & Incident Response Report
                  </p>
                </div>
                <div className="text-right text-xs text-text-muted">
                  <div>Date: {new Date(document.generatedAtIso).toLocaleDateString()}</div>
                  <div>Case ID: {document.caseMetadata.caseNumber}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 text-xs bg-bg-panel p-3 rounded-lg border border-border-subtle">
                <div>
                  <span className="text-text-muted block text-[10px] uppercase">Case Title</span>
                  <span className="font-semibold text-text-primary truncate block">{document.caseMetadata.caseTitle}</span>
                </div>
                <div>
                  <span className="text-text-muted block text-[10px] uppercase">Lead Investigator</span>
                  <span className="font-semibold text-text-primary truncate block">{document.caseMetadata.investigatorName}</span>
                </div>
                <div>
                  <span className="text-text-muted block text-[10px] uppercase">Files Analyzed</span>
                  <span className="font-semibold text-text-primary block">{document.summary.totalFilesReferenced} Files</span>
                </div>
                <div>
                  <span className="text-text-muted block text-[10px] uppercase">Findings Mapped</span>
                  <span className="font-semibold text-emerald-400 block">{document.summary.totalFindingsReferenced} Items</span>
                </div>
              </div>
            </div>

            {/* Document Sections Render Loop */}
            {document.sections.map((sec: ReportSectionDocument) => (
              <div
                key={sec.id}
                ref={(el) => {
                  sectionRefs.current[sec.id] = el;
                }}
                className="space-y-4 pt-2 border-b border-border-subtle/40 pb-6 last:border-b-0"
              >
                <div className="flex items-center justify-between border-b border-border-subtle pb-2">
                  <h2 className="text-sm font-bold font-mono text-emerald-400 uppercase tracking-wider flex items-center space-x-2">
                    <Layers className="w-4 h-4" />
                    <span>{sec.title}</span>
                  </h2>
                  <span className="text-[10px] font-mono text-text-muted">{sec.blocks.length} Blocks</span>
                </div>

                {sec.summaryText && (
                  <p className="text-xs text-text-muted font-sans leading-relaxed italic">
                    {sec.summaryText}
                  </p>
                )}

                {/* Render Section Blocks */}
                <div className="space-y-4">
                  {sec.blocks.map((block: ReportBlock, idx: number) => (
                    <RenderBlock
                      key={idx}
                      block={block}
                      onSelectFinding={onSelectFinding}
                      onFocusInspector={onFocusInspector}
                      onCloseModal={onClose}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// ── BLOCK RENDERER COMPONENT ──────────────────────────────────────────────────
interface RenderBlockProps {
  block: ReportBlock;
  onSelectFinding?: (id: string, finding?: Finding) => void;
  onFocusInspector?: (id: string, finding?: Finding) => void;
  onCloseModal: () => void;
}

const RenderBlock: React.FC<RenderBlockProps> = ({
  block,
  onSelectFinding,
  onFocusInspector,
  onCloseModal,
}) => {
  switch (block.type) {
    case 'HEADING': {
      if (block.level === 1) {
        return <h1 className="text-base font-bold font-mono text-emerald-400 uppercase tracking-wider">{block.text}</h1>;
      }
      if (block.level === 2) {
        return <h2 className="text-sm font-bold font-mono text-text-primary uppercase tracking-wide">{block.text}</h2>;
      }
      return <h3 className="text-xs font-bold font-mono text-text-primary">{block.text}</h3>;
    }

    case 'PARAGRAPH': {
      let badgeStyle = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
      let badgeText = 'SUMMARY';
      if (block.attribution === 'PARSER_FACT') {
        badgeStyle = 'bg-blue-500/10 text-blue-400 border-blue-500/30';
        badgeText = 'PARSER FACT';
      } else if (block.attribution === 'ANALYST_INTERPRETATION') {
        badgeStyle = 'bg-amber-500/10 text-amber-400 border-amber-500/30';
        badgeText = 'ANALYST NOTE';
      } else if (block.attribution === 'ATTACK_REFERENCE') {
        badgeStyle = 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30';
        badgeText = 'ATT&CK REF';
      } else if (block.attribution === 'RECOMMENDATION') {
        badgeStyle = 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30';
        badgeText = 'RECOMMENDATION';
      }

      return (
        <div className="p-3.5 rounded-lg bg-bg-panel/60 border border-border-subtle/80 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold border ${badgeStyle}`}>
              {badgeText}
            </span>
          </div>
          <p className="text-xs text-text-primary leading-relaxed font-sans">{block.text}</p>
        </div>
      );
    }

    case 'CALLOUT': {
      let variantStyle = 'bg-blue-500/10 border-blue-500/30 text-blue-400';
      let IconComp = Info;
      if (block.variant === 'warning') {
        variantStyle = 'bg-amber-500/10 border-amber-500/30 text-amber-400';
        IconComp = AlertTriangle;
      } else if (block.variant === 'success') {
        variantStyle = 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400';
        IconComp = CheckCircle2;
      }

      return (
        <div className={`p-4 rounded-xl border flex items-start space-x-3 ${variantStyle}`}>
          <IconComp className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-xs font-bold font-mono uppercase tracking-wider">{block.title}</h4>
            <p className="text-xs text-text-primary font-sans leading-relaxed">{block.text}</p>
          </div>
        </div>
      );
    }

    case 'METRICS_GRID': {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 font-mono text-xs">
          {block.metrics.map((m, i) => (
            <div key={i} className="bg-bg-panel p-3 rounded-lg border border-border-subtle space-y-1">
              <span className="text-[10px] uppercase text-text-muted block truncate">{m.label}</span>
              <span className="text-base font-bold text-emerald-400 block">{m.value}</span>
              {m.note && <span className="text-[10px] text-text-muted block truncate">{m.note}</span>}
            </div>
          ))}
        </div>
      );
    }

    case 'EVIDENCE_TABLE': {
      return (
        <div className="bg-bg-panel border border-border-subtle rounded-xl overflow-hidden font-mono text-xs">
          {block.caption && (
            <div className="px-4 py-2 border-b border-border-subtle bg-bg-panel/80 text-[10px] uppercase font-bold text-text-muted">
              {block.caption}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-border-subtle bg-bg-surface/80 text-text-muted">
                  {block.headers.map((h, i) => (
                    <th key={i} className="px-3.5 py-2 font-bold uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/50 text-text-primary">
                {block.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-bg-surface/50 transition-colors">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3.5 py-2 truncate max-w-xs">{String(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    case 'FINDING_RECORD': {
      let badgeColor = 'bg-blue-500/10 text-blue-400 border-blue-500/30';
      if (block.confidence === 'HIGH') badgeColor = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';

      return (
        <div
          onClick={() => {
            if (block.findingId) {
              onSelectFinding?.(block.findingId);
              onFocusInspector?.(block.findingId);
              onCloseModal();
            }
          }}
          className="p-3.5 rounded-xl bg-bg-panel hover:bg-bg-surface border border-border-subtle hover:border-emerald-500/50 transition-all cursor-pointer space-y-2 group"
          title="Click to inspect this finding in the Analyst Inspector"
        >
          <div className="flex items-start justify-between gap-3 font-mono text-xs">
            <div className="flex items-center space-x-2">
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${badgeColor}`}>
                {block.confidence}
              </span>
              <span className="text-text-muted">{block.artifactType}</span>
              <span className="font-bold text-text-primary group-hover:text-emerald-400 transition-colors">
                {block.field}
              </span>
            </div>
            <div className="flex items-center space-x-1.5 text-text-muted text-[11px]">
              <span>{block.fileName}</span>
              <ExternalLink className="w-3 h-3 text-text-muted group-hover:text-emerald-400 transition-colors" />
            </div>
          </div>

          <div className="text-xs font-mono text-text-primary bg-bg-base/70 p-2.5 rounded-lg border border-border-subtle/60 truncate">
            {String(block.value)}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-text-muted">
            <div className="flex items-center space-x-3">
              {block.offset !== undefined && <span>Offset: +{block.offset} bytes</span>}
              {block.timestamp && <span>Timestamp: {block.timestamp}</span>}
              {block.significance && <span className="text-text-primary">{block.significance}</span>}
            </div>

            {block.mitreTechniques && block.mitreTechniques.length > 0 && (
              <div className="flex items-center space-x-1">
                {block.mitreTechniques.map((tId) => (
                  <TechniqueBadge key={tId} techniqueId={tId} />
                ))}
              </div>
            )}
          </div>

          {block.analystNote && (
            <div className="text-xs font-sans text-amber-300 bg-amber-500/10 p-2 rounded border border-amber-500/30">
              Note: {block.analystNote}
            </div>
          )}
        </div>
      );
    }

    case 'TECHNIQUE_RECORD': {
      let assocBadge = 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30';
      let assocText = 'MANUAL ASSOCIATION';
      if (block.associationType === 'ACCEPTED_RECOMMENDATION') {
        assocBadge = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
        assocText = 'ACCEPTED RECOMMENDATION';
      } else if (block.associationType === 'PENDING_RECOMMENDATION') {
        assocBadge = 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30';
        assocText = 'PENDING CANDIDATE RECOMMENDATION';
      }

      return (
        <div className="p-3.5 rounded-xl bg-bg-panel border border-border-subtle space-y-2 font-mono text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <TechniqueBadge techniqueId={block.techniqueId} />
              <span className="font-bold text-text-primary">{block.name}</span>
            </div>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${assocBadge}`}>
              {assocText}
            </span>
          </div>

          {block.tactics && block.tactics.length > 0 && (
            <div className="text-[11px] text-text-muted flex items-center space-x-2">
              <span>Tactics: {block.tactics.join(', ')}</span>
            </div>
          )}

          {block.supportingFindings && block.supportingFindings.length > 0 && (
            <div className="pt-1 flex flex-wrap gap-1.5 text-[11px]">
              {block.supportingFindings.map((f, i) => (
                <span key={i} className="bg-bg-surface px-2 py-0.5 rounded border border-border-subtle text-text-muted">
                  {f.fileName}: <strong className="text-text-primary">{f.field}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      );
    }

    case 'CORRELATION_RECORD': {
      return (
        <div className="p-4 rounded-xl bg-bg-panel border border-border-subtle space-y-2 font-mono text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Link2 className="w-4 h-4 text-emerald-400" />
              <span className="font-bold text-text-primary">{block.title}</span>
            </div>
            <span className="text-[10px] text-emerald-400 font-bold">Confidence: {block.confidence}</span>
          </div>

          <p className="text-xs font-sans text-text-muted leading-relaxed">{block.description}</p>

          <div className="pt-1 flex flex-wrap gap-2">
            {block.evidenceDetails.map((ev, i) => (
              <div
                key={i}
                onClick={() => {
                  if ((ev as any).findingId) {
                    onSelectFinding?.((ev as any).findingId);
                    onFocusInspector?.((ev as any).findingId);
                    onCloseModal();
                  }
                }}
                className="bg-bg-surface hover:bg-bg-panel px-2.5 py-1 rounded border border-border-subtle hover:border-emerald-500/50 text-[11px] flex items-center space-x-1.5 cursor-pointer transition-colors"
                title="Click to inspect this evidence item"
              >
                <span className="text-text-muted">{ev.fileName}:</span>
                <span className="text-text-primary font-bold">{ev.field}</span>
                <span className="text-emerald-400">"{String(ev.value)}"</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'DIVIDER':
      return <hr className="border-border-subtle/60 my-4" />;

    default:
      return null;
  }
};
