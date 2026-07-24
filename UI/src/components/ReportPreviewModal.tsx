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
  ChevronRight,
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
        {/* Top Previewer Toolbar */}
        <div className="px-5 py-3 border-b border-border-subtle bg-bg-panel flex items-center justify-between shrink-0 print:hidden font-mono text-xs">
          <div className="flex items-center space-x-3 truncate">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="flex items-center space-x-2 truncate">
              <span className="font-bold text-text-primary text-xs tracking-wider truncate">
                {document.title}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 shrink-0">
                {document.reportType}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {onEditConfig && (
              <button
                type="button"
                onClick={onEditConfig}
                className="px-3 py-1.5 rounded-lg bg-bg-surface hover:bg-bg-panel border border-border-subtle text-text-primary hover:border-emerald-500/50 flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-emerald-400" />
                <span>Config</span>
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
                <span>Export</span>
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
                    <span>Markdown (.md)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportHtml}
                    className="w-full text-left px-3 py-2 hover:bg-bg-surface text-text-primary hover:text-emerald-400 flex items-center space-x-2 transition-colors cursor-pointer"
                  >
                    <FileCode className="w-3.5 h-3.5 text-blue-400" />
                    <span>HTML (.html)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="w-full text-left px-3 py-2 hover:bg-bg-surface text-text-primary hover:text-emerald-400 flex items-center space-x-2 transition-colors cursor-pointer"
                  >
                    <FileCode className="w-3.5 h-3.5 text-purple-400" />
                    <span>JSON (.json)</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center space-x-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-text-muted hover:text-text-primary rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Main Body Layout */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Navigation Index Sidebar */}
          <div className="w-52 border-r border-border-subtle bg-bg-panel/30 p-3 overflow-y-auto shrink-0 hidden md:block print:hidden font-mono text-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 px-2">
              Sections ({document.sections.length})
            </div>
            <div className="space-y-0.5">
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

          {/* Main Report Canvas */}
          <div className="flex-1 min-h-0 overflow-y-auto p-6 md:p-8 space-y-6 bg-bg-surface text-text-primary print:p-0 print:overflow-visible font-sans">
            {/* Header Document Cover Info */}
            <div className="border-b border-border-subtle pb-4 space-y-2 font-mono">
              <div className="flex justify-between items-start">
                <div>
                  <h1 className="text-lg font-bold text-emerald-400 uppercase tracking-wider">
                    {document.title}
                  </h1>
                  <p className="text-xs text-text-muted mt-0.5">
                    {document.caseMetadata.organizationName} — DFIR Forensic Briefing
                  </p>
                </div>
                <div className="text-right text-xs text-text-muted">
                  <div>Date: {new Date(document.generatedAtIso).toLocaleDateString()}</div>
                  <div>Case ID: {document.caseMetadata.caseNumber}</div>
                </div>
              </div>

              {/* Quiet Summary Line */}
              <div className="flex flex-wrap gap-4 text-xs font-mono text-text-muted pt-2 border-t border-border-subtle/40">
                <span>Case: <strong className="text-text-primary">{document.caseMetadata.caseTitle}</strong></span>
                <span>Lead: <strong className="text-text-primary">{document.caseMetadata.investigatorName}</strong></span>
                <span>Files Analyzed: <strong className="text-text-primary">{document.summary.totalFilesReferenced}</strong></span>
                <span>Findings Mapped: <strong className="text-emerald-400">{document.summary.totalFindingsReferenced}</strong></span>
              </div>
            </div>

            {/* Document Sections Render Loop */}
            {document.sections.map((sec: ReportSectionDocument) => (
              <div
                key={sec.id}
                ref={(el) => {
                  sectionRefs.current[sec.id] = el;
                }}
                className="space-y-3 pt-2 border-b border-border-subtle/30 pb-5 last:border-b-0"
              >
                <div className="border-b border-border-subtle/60 pb-1.5">
                  <h2 className="text-xs font-bold font-mono text-emerald-400 uppercase tracking-wider flex items-center space-x-2">
                    <Layers className="w-3.5 h-3.5" />
                    <span>{sec.title}</span>
                  </h2>
                </div>

                {/* Render Section Blocks */}
                <div className="space-y-3">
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
  const [isExpanded, setIsExpanded] = useState(false);

  switch (block.type) {
    case 'HEADING': {
      if (block.level === 1) {
        return <h1 className="text-sm font-bold font-mono text-emerald-400 uppercase tracking-wider">{block.text}</h1>;
      }
      return <h2 className="text-xs font-bold font-mono text-text-primary uppercase tracking-wide">{block.text}</h2>;
    }

    case 'PARAGRAPH': {
      let badgeLabel = '[SUMMARY]';
      if (block.attribution === 'PARSER_FACT') badgeLabel = '[FACT]';
      else if (block.attribution === 'ANALYST_INTERPRETATION') badgeLabel = '[NOTE]';
      else if (block.attribution === 'ATTACK_REFERENCE') badgeLabel = '[ATT&CK]';
      else if (block.attribution === 'RECOMMENDATION') badgeLabel = '[REC]';

      return (
        <p className="text-xs text-text-primary font-sans leading-relaxed">
          <span className="font-mono text-[10px] font-bold text-emerald-400 mr-1.5">{badgeLabel}</span>
          {block.text}
        </p>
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
        <div className={`p-3 rounded-lg border flex items-start space-x-2.5 ${variantStyle}`}>
          <IconComp className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-xs">
            <h4 className="font-bold font-mono uppercase tracking-wider">{block.title}</h4>
            <p className="text-text-primary font-sans leading-relaxed">{block.text}</p>
          </div>
        </div>
      );
    }

    case 'METRICS_GRID': {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs bg-bg-panel/50 p-2.5 rounded-lg border border-border-subtle/60">
          {block.metrics.map((m, i) => (
            <div key={i} className="space-y-0.5">
              <span className="text-[10px] uppercase text-text-muted block truncate">{m.label}</span>
              <span className="text-sm font-bold text-emerald-400 block">{m.value}</span>
            </div>
          ))}
        </div>
      );
    }

    case 'EVIDENCE_TABLE': {
      return (
        <div className="bg-bg-panel border border-border-subtle/80 rounded-lg overflow-hidden font-mono text-xs">
          {block.caption && (
            <div className="px-3 py-1.5 border-b border-border-subtle/60 text-[10px] uppercase font-bold text-text-muted">
              {block.caption}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-border-subtle bg-bg-surface/60 text-text-muted">
                  {block.headers.map((h, i) => (
                    <th key={i} className="px-3 py-1.5 font-bold uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/40 text-text-primary">
                {block.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-bg-surface/50 transition-colors">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-1.5 truncate max-w-xs">{String(cell)}</td>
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
      return (
        <div className="rounded-lg bg-bg-panel/70 border border-border-subtle/70 font-mono text-xs overflow-hidden transition-colors">
          <div
            onClick={() => setIsExpanded((prev) => !prev)}
            className="p-2.5 flex items-center justify-between cursor-pointer hover:bg-bg-surface/60 transition-colors"
          >
            <div className="flex items-center space-x-2 truncate">
              <ChevronRight className={`w-3.5 h-3.5 text-text-muted transition-transform ${isExpanded ? 'rotate-90 text-emerald-400' : ''}`} />
              <span className="text-emerald-400 font-bold">{block.artifactType}</span>
              <span className="font-bold text-text-primary">{block.field}:</span>
              <span className="text-text-muted truncate max-w-md">"{String(block.value)}"</span>
            </div>

            <div className="flex items-center space-x-2 shrink-0 text-[11px] text-text-muted">
              <span>{block.fileName}</span>
              {block.findingId && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectFinding?.(block.findingId);
                    onFocusInspector?.(block.findingId);
                    onCloseModal();
                  }}
                  className="px-1.5 py-0.5 rounded bg-bg-surface hover:bg-bg-panel text-emerald-400 border border-border-subtle flex items-center space-x-1 transition-colors cursor-pointer"
                  title="Inspect in Workbench"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Inspect</span>
                </button>
              )}
            </div>
          </div>

          {isExpanded && (
            <div className="p-3 bg-bg-base/60 border-t border-border-subtle/50 space-y-2 text-xs font-mono">
              <div className="grid grid-cols-2 gap-2 text-[11px] text-text-muted">
                <div>Confidence: <strong className="text-text-primary">{block.confidence}</strong></div>
                {block.offset !== undefined && <div>Byte Offset: <strong className="text-text-primary">+{block.offset} bytes</strong></div>}
                {block.timestamp && <div>Timestamp: <strong className="text-text-primary">{block.timestamp}</strong></div>}
                {block.provenance?.fileHash && <div>File Hash: <strong className="text-text-primary">{block.provenance.fileHash}</strong></div>}
              </div>

              {block.significance && (
                <div className="text-text-primary text-xs font-sans">
                  Significance: {block.significance}
                </div>
              )}

              {block.analystNote && (
                <div className="text-amber-300 bg-amber-500/10 p-2 rounded border border-amber-500/30 text-xs font-sans">
                  Analyst Note: {block.analystNote}
                </div>
              )}

              {block.mitreTechniques && block.mitreTechniques.length > 0 && (
                <div className="flex items-center space-x-1.5 pt-1">
                  <span className="text-[10px] text-text-muted uppercase">ATT&CK:</span>
                  {block.mitreTechniques.map((tId) => (
                    <TechniqueBadge key={tId} techniqueId={tId} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    case 'TECHNIQUE_RECORD': {
      return (
        <div className="p-2.5 rounded-lg bg-bg-panel/70 border border-border-subtle/60 flex items-center justify-between font-mono text-xs">
          <div className="flex items-center space-x-2.5">
            <TechniqueBadge techniqueId={block.techniqueId} />
            <span className="font-bold text-text-primary">{block.name}</span>
          </div>
          <span className="text-[10px] text-text-muted uppercase">{block.associationType}</span>
        </div>
      );
    }

    case 'CORRELATION_RECORD': {
      return (
        <div className="p-3 rounded-lg bg-bg-panel/70 border border-border-subtle/60 space-y-1.5 font-mono text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Link2 className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-bold text-text-primary">{block.title}</span>
            </div>
            <span className="text-[10px] text-emerald-400 font-bold">Confidence: {block.confidence}</span>
          </div>

          <p className="text-xs font-sans text-text-muted leading-relaxed">{block.description}</p>
        </div>
      );
    }

    case 'DIVIDER':
      return <hr className="border-border-subtle/40 my-3" />;

    default:
      return null;
  }
};
