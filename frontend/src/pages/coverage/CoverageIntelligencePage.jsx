import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  LayoutGrid, 
  Download, 
  Search, 
  Filter, 
  MoreHorizontal,
  ChevronRight,
  TrendingUp,
  AlertCircle,
  Clock,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { GapDetailPanel } from './components/GapDetailPanel';
import { toast } from 'sonner';
import { PageContainer } from '@/components/shared/PageContainer';
import { Button } from '@/components/ui/button';

export const CoverageIntelligencePage = () => {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({ modules: [] });
  const [tickets, setTickets] = useState([]);
  const [selectedModule, setSelectedModule] = useState(null);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [gapData, setGapData] = useState(null);
  const [loadingGaps, setLoadingGaps] = useState(false);

  // Initial Data Fetch
  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const summaryRes = await fetch('/api/v1/coverage/summary');
      const ticketsRes = await fetch('/api/v1/coverage/tickets');
      
      if (summaryRes.ok && ticketsRes.ok) {
        setSummary(await summaryRes.json());
        setTickets(await ticketsRes.json());
      } else {
        simulateData();
      }
    } catch (err) {
      simulateData();
    } finally {
      setLoading(false);
    }
  };

  const simulateData = () => {
    setSummary({
      modules: [
        { name: 'Auth & Security', totalTickets: 25, coveredCount: 18, partialCount: 4, missingCount: 3, score: 78 },
        { name: 'Payment Flow', totalTickets: 12, coveredCount: 10, partialCount: 2, missingCount: 0, score: 92 },
        { name: 'User Profile', totalTickets: 8, coveredCount: 2, partialCount: 3, missingCount: 3, score: 35 },
        { name: 'Dashboard Analytics', totalTickets: 15, coveredCount: 12, partialCount: 2, missingCount: 1, score: 85 },
        { name: 'Jira Integration', totalTickets: 20, coveredCount: 8, partialCount: 8, missingCount: 4, score: 55 },
        { name: 'Export Service', totalTickets: 10, coveredCount: 9, partialCount: 1, missingCount: 0, score: 95 },
      ]
    });
    setTickets([
      { ticketId: 'REQ-101', title: 'User Login with MFA', module: 'Auth & Security', priority: 'High', testCount: 5, expectedCount: 5, score: 100, status: 'covered' },
      { ticketId: 'REQ-102', title: 'Password Reset via Email', module: 'Auth & Security', priority: 'Medium', testCount: 3, expectedCount: 5, score: 60, status: 'partial' },
      { ticketId: 'REQ-105', title: 'Checkout with Stripe', module: 'Payment Flow', priority: 'High', testCount: 8, expectedCount: 8, score: 100, status: 'covered' },
      { ticketId: 'REQ-110', title: 'Update Avatar Image', module: 'User Profile', priority: 'Low', testCount: 0, expectedCount: 3, score: 0, status: 'missing' },
      { ticketId: 'REQ-115', title: 'Sync Jira Tickets Webhook', module: 'Jira Integration', priority: 'High', testCount: 2, expectedCount: 6, score: 33, status: 'partial' },
    ]);
  };

  const handleViewGaps = async (ticket) => {
    setSelectedTicket(ticket);
    setIsPanelOpen(true);
    setLoadingGaps(true);
    
    try {
      const res = await fetch(`/api/v1/coverage/gaps/${ticket.ticketId}`);
      if (res.ok) {
        setGapData(await res.json());
      } else {
        setGapData({
          missingCriteria: ['MFA backup codes generation', 'Rate limiting on failed attempts'],
          missingEdgeCases: ['Expired token during MFA input', 'No internet during code verification'],
          missingNFR: ['Latency check for SMS delivery', 'Brute force protection validation'],
          riskLevel: ticket.score < 50 ? 'high' : 'medium'
        });
      }
    } catch (err) {
      setGapData({
        missingCriteria: ['MFA backup codes generation', 'Rate limiting on failed attempts'],
        missingEdgeCases: ['Expired token during MFA input', 'No internet during code verification'],
        missingNFR: ['Latency check for SMS delivery', 'Brute force protection validation'],
        riskLevel: 'high'
      });
    } finally {
      setLoadingGaps(false);
    }
  };

  const handleGenerate = () => {
    toast.success('Triggering AI generation for missing test cases...');
    setTimeout(() => {
      toast.info('Generation job queued successfully.');
    }, 1000);
  };

  const filteredTickets = selectedModule 
    ? tickets.filter(t => t.module === selectedModule)
    : tickets;

  const kpis = [
    { label: 'Total Tickets', val: '90', icon: <TrendingUp size={20} className="text-indigo-500"/>, color: 'text-foreground' },
    { label: 'Covered (≥80%)', val: '55', icon: <ShieldCheck size={20} className="text-emerald-500"/>, color: 'text-emerald-500' },
    { label: 'Partial (20-79%)', val: '22', icon: <Filter size={20} className="text-amber-500"/>, color: 'text-amber-500' },
    { label: 'No Tests (0%)', val: '13', icon: <AlertCircle size={20} className="text-red-500"/>, color: 'text-red-500' },
  ];

  return (
    <PageContainer
      title="Coverage Intelligence"
      description="Identify untested requirements and coverage gaps across your sprint with AI-powered insight mapping."
      actions={
        <div className="flex items-center gap-4">
          <div className="relative">
            <select className="bg-background border border-input text-foreground text-sm rounded-lg block w-48 p-2.5 outline-none focus:ring-2 focus:ring-primary/20 transition-all appearance-none">
              <option>Current Sprint: 24.2</option>
              <option>Sprint 24.1</option>
              <option>Backlog Coverage</option>
            </select>
            <ChevronRight size={16} className="absolute right-3 top-3 rotate-90 text-muted-foreground pointer-events-none" />
          </div>
          <Button className="flex items-center gap-2">
            <Download size={18} />
            Export PDF Report
          </Button>
        </div>
      }
    >
      <div className="space-y-8 pb-12">
        {/* Section B: KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {kpis.map((kpi, idx) => (
            <div key={idx} className="bg-card text-card-foreground border border-border p-6 rounded-2xl hover:shadow-md transition-all group">
              <div className="flex justify-between items-start mb-4">
                <span className="text-muted-foreground text-sm font-medium">{kpi.label}</span>
                <div className="p-2 bg-muted rounded-lg group-hover:scale-110 transition-transform">
                  {kpi.icon}
                </div>
              </div>
              <div className={`text-4xl font-bold ${kpi.color}`}>{kpi.val}</div>
              <div className="mt-2 text-[10px] text-muted-foreground flex items-center gap-1 uppercase tracking-wider font-semibold">
                <Clock size={12} /> Last sync: 2 mins ago
              </div>
            </div>
          ))}
        </div>

        {/* Section C: Module Coverage Heatmap */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <LayoutGrid size={22} className="text-primary" />
              Coverage by Module
            </h2>
            {selectedModule && (
              <Button variant="ghost" size="sm" onClick={() => setSelectedModule(null)} className="text-primary">
                Clear Filter
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {summary.modules.map((mod, idx) => (
              <div 
                key={idx} 
                onClick={() => setSelectedModule(mod.name)}
                className={`bg-card text-card-foreground border ${selectedModule === mod.name ? 'border-primary ring-1 ring-primary' : 'border-border'} p-5 rounded-2xl cursor-pointer hover:shadow-lg transition-all group`}
              >
                <div className="flex justify-between items-center mb-3">
                  <span className="font-bold">{mod.name}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-muted text-muted-foreground">
                    {mod.totalTickets} TICKETS
                  </span>
                </div>
                <div className="flex items-baseline gap-2 mb-4">
                  <span className={`text-4xl font-black ${
                    mod.score >= 80 ? 'text-emerald-500' :
                    mod.score >= 50 ? 'text-amber-500' :
                    'text-red-500'
                  }`}>
                    {mod.score}%
                  </span>
                  <span className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest">Coverage</span>
                </div>
                <div className="w-full bg-muted h-2 rounded-full mb-4 overflow-hidden">
                  <div 
                    className={`h-full rounded-full transition-all duration-1000 ${
                      mod.score >= 80 ? 'bg-emerald-500' :
                      mod.score >= 50 ? 'bg-amber-500' :
                      'bg-red-500'
                    }`}
                    style={{ width: `${mod.score}%` }}
                  ></div>
                </div>
                <div className="flex justify-between text-[10px] font-bold uppercase tracking-tight text-muted-foreground/70">
                  <span>{mod.coveredCount} Covered</span>
                  <span>{mod.partialCount} Partial</span>
                  <span>{mod.missingCount} Missing</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section D: Coverage Table */}
        <div className="bg-card text-card-foreground border border-border rounded-2xl overflow-hidden shadow-sm">
          <div className="p-6 border-b border-border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <h3 className="text-lg font-bold">Requirement Coverage Matrix</h3>
            <div className="relative w-full sm:w-96">
              <Search className="absolute left-3 top-2.5 text-muted-foreground" size={18} />
              <input 
                type="text" 
                placeholder="Search by ticket ID or title..." 
                className="bg-background border border-input text-foreground text-sm rounded-xl block w-full pl-10 p-2.5 outline-none focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-muted-foreground/50"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-muted/30 text-muted-foreground text-[10px] font-bold uppercase tracking-widest">
                  <th className="px-6 py-4">Ticket ID</th>
                  <th className="px-6 py-4">Requirement Title</th>
                  <th className="px-6 py-4">Module</th>
                  <th className="px-6 py-4">Priority</th>
                  <th className="px-6 py-4 text-center">Tests</th>
                  <th className="px-6 py-4">Score</th>
                  <th className="px-6 py-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredTickets.map((row, i) => (
                  <tr key={i} className="hover:bg-muted/50 transition-colors group">
                    <td className="px-6 py-4 font-mono text-xs text-primary font-bold">{row.ticketId}</td>
                    <td className="px-6 py-4 text-sm font-semibold">{row.title}</td>
                    <td className="px-6 py-4 text-xs text-muted-foreground">{row.module}</td>
                    <td className="px-6 py-4">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase border ${
                        row.priority === 'High' ? 'text-red-500 border-red-500/20 bg-red-500/10' : 
                        row.priority === 'Medium' ? 'text-amber-500 border-amber-500/20 bg-amber-500/10' : 'text-emerald-500 border-emerald-500/20 bg-emerald-500/10'
                      }`}>
                        {row.priority}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center text-xs font-bold text-muted-foreground">{row.testCount}/{row.expectedCount}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-black w-8">{row.score}%</span>
                        <div className="w-20 bg-muted h-1 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full ${
                              row.score >= 80 ? 'bg-emerald-500' :
                              row.score >= 50 ? 'bg-amber-500' : 'bg-red-500'
                            }`}
                            style={{ width: `${row.score}%` }}
                          ></div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                         <Button 
                          variant="outline"
                          size="sm"
                          onClick={() => handleViewGaps(row)}
                          className="text-[10px] h-8 px-3"
                        >
                          View Gaps
                          <ArrowRight size={14} className="ml-1.5" />
                        </Button>
                        {row.score < 100 && (
                          <Button 
                            className="bg-primary hover:bg-primary/90 text-primary-foreground text-[10px] h-8 px-3"
                            onClick={handleGenerate}
                          >
                            <Sparkles size={14} className="mr-1.5" />
                            Generate
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <GapDetailPanel 
        isOpen={isPanelOpen}
        onClose={() => setIsPanelOpen(false)}
        ticket={selectedTicket}
        gaps={gapData}
        onGenerate={handleGenerate}
      />
    </PageContainer>
  );
};
