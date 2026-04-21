import React from 'react';
import { 
  X, 
  XCircle, 
  AlertTriangle, 
  Zap, 
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Sparkles
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export const GapDetailPanel = ({ isOpen, onClose, ticket, gaps, onGenerate }) => {
  if (!isOpen) return null;

  const [expandedSections, setExpandedSections] = React.useState({
    criteria: true,
    edgeCases: true,
    nfr: true
  });

  const toggleSection = (section) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 transition-opacity" 
        onClick={onClose}
      />
      
      {/* Drawer */}
      <div className={`fixed inset-y-0 right-0 w-full sm:w-[520px] bg-card text-card-foreground border-l border-border shadow-2xl z-50 transform transition-transform duration-300 ease-in-out ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="p-6 border-b border-border shadow-sm">
            <div className="flex justify-between items-start mb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-bold font-mono text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/20">
                    {ticket?.ticketId}
                  </span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase ${
                    ticket?.priority === 'High' ? 'bg-red-500/10 text-red-500 border-red-500/20' : 
                    ticket?.priority === 'Medium' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                    'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                  }`}>
                    {ticket?.priority}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-foreground leading-tight">
                  {ticket?.title}
                </h2>
              </div>
              <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-all">
                <X size={20} />
              </button>
            </div>

            {/* Risk Level Banner */}
            {gaps?.riskLevel && (
              <div className={`flex items-center gap-3 p-3 rounded-xl border ${
                gaps.riskLevel === 'high' ? 'bg-red-500/10 border-red-500/30 text-red-500' :
                gaps.riskLevel === 'medium' ? 'bg-amber-500/10 border-amber-500/30 text-amber-500' :
                'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
              }`}>
                <ShieldAlert size={18} className="shrink-0" />
                <div className="text-xs">
                  <span className="font-bold uppercase mr-1">{gaps.riskLevel} Risk:</span>
                  Strategic coverage analysis shows high regression exposure.
                </div>
              </div>
            )}
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-8">
            {/* Missing Acceptance Criteria */}
            <section className="space-y-4">
              <button 
                onClick={() => toggleSection('criteria')}
                className="flex items-center justify-between w-full text-left group"
              >
                <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                  <XCircle size={18} className="text-red-500" />
                  <span>Missing Acceptance Criteria</span>
                </div>
                {expandedSections.criteria ? <ChevronUp size={16} className="text-muted-foreground" /> : <ChevronDown size={16} className="text-muted-foreground" />}
              </button>
              {expandedSections.criteria && (
                <ul className="space-y-3 ml-6 text-sm text-muted-foreground">
                  {gaps?.missingCriteria?.map((item, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-primary mt-1.5 shrink-0">•</span>
                      {item}
                    </li>
                  )) || <li className="italic opacity-50">No gaps identified by AI analyzer.</li>}
                </ul>
              )}
            </section>

            {/* Missing Edge Cases */}
            <section className="space-y-4">
              <button 
                onClick={() => toggleSection('edgeCases')}
                className="flex items-center justify-between w-full text-left group"
              >
                <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                  <AlertTriangle size={18} className="text-amber-500" />
                  <span>Missing Complex Edge Cases</span>
                </div>
                {expandedSections.edgeCases ? <ChevronUp size={16} className="text-muted-foreground" /> : <ChevronDown size={16} className="text-muted-foreground" />}
              </button>
              {expandedSections.edgeCases && (
                <ul className="space-y-3 ml-6 text-sm text-muted-foreground">
                  {gaps?.missingEdgeCases?.map((item, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-primary mt-1.5 shrink-0">•</span>
                      {item}
                    </li>
                  )) || <li className="italic opacity-50">No gaps identified by AI analyzer.</li>}
                </ul>
              )}
            </section>

            {/* Missing Non-Functional Tests */}
            <section className="space-y-4">
              <button 
                onClick={() => toggleSection('nfr')}
                className="flex items-center justify-between w-full text-left group"
              >
                <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                  <Zap size={18} className="text-purple-500" />
                  <span>Non-Functional Requirements</span>
                </div>
                {expandedSections.nfr ? <ChevronUp size={16} className="text-muted-foreground" /> : <ChevronDown size={16} className="text-muted-foreground" />}
              </button>
              {expandedSections.nfr && (
                <ul className="space-y-3 ml-6 text-sm text-muted-foreground">
                  {gaps?.missingNFR?.map((item, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-primary mt-1.5 shrink-0">•</span>
                      {item}
                    </li>
                  )) || <li className="italic opacity-50">No gaps identified by AI analyzer.</li>}
                </ul>
              )}
            </section>
          </div>

          {/* Footer */}
          <div className="p-6 border-t border-border bg-muted/30">
            <Button 
              onClick={onGenerate}
              className="w-full h-12 text-sm font-bold shadow-lg shadow-primary/10"
            >
              <Sparkles size={18} className="mr-2" />
              Generate Missing Test Cases
            </Button>
          </div>
        </div>
      </div>
    </>
  );
};
