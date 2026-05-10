import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import mermaid from 'mermaid';
import { Copy, Check, ChevronDown, ChevronUp, Maximize2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from '@/utils/cn';
import 'highlight.js/styles/github-dark.css';

interface MarkdownRendererProps {
  content: string;
}

// Initialize Mermaid
mermaid.initialize({
  startOnLoad: true,
  theme: 'dark',
  securityLevel: 'loose',
  fontFamily: 'inherit',
});

const MermaidDiagram = ({ chart }: { chart: string }) => {
  const [svg, setSvg] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const id = React.useMemo(() => `mermaid-${Math.random().toString(36).substr(2, 9)}`, []);

  useEffect(() => {
    let isMounted = true;
    const renderChart = async () => {
      setIsLoading(true);
      try {
        setError(null);
        const { svg } = await mermaid.render(id, chart);
        if (isMounted) {
          setSvg(svg);
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Mermaid rendering failed:', err);
        if (isMounted) {
          setError('Failed to render diagram. Check your syntax.');
          setIsLoading(false);
        }
      }
    };

    renderChart();
    return () => { isMounted = false; };
  }, [chart, id]);

  if (error) {
    return (
      <div className="p-4 rounded-lg bg-destructive/10 text-destructive text-xs font-mono border border-destructive/20 my-4">
        <p className="font-bold flex items-center gap-2">
           Rendering Error
        </p>
        <pre className="mt-2 text-[10px] opacity-70 whitespace-pre-wrap p-2 bg-black/20 rounded">{chart}</pre>
      </div>
    );
  }

  return (
    <div className="my-6 space-y-3 animate-in fade-in duration-500">
      <div 
        className={cn(
          "group flex justify-center p-6 rounded-xl bg-slate-900/40 border border-slate-700/30 overflow-x-auto min-h-[150px] transition-all duration-300 relative",
          isLoading && "animate-pulse flex items-center"
        )}
      >
        {isLoading ? (
          <div className="flex flex-col items-center gap-2 text-slate-500">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
            <span className="text-[10px] font-medium tracking-wider uppercase">Generating Diagram...</span>
          </div>
        ) : (
          <>
            <div 
              className="w-full flex justify-center" 
              dangerouslySetInnerHTML={{ __html: svg }} 
            />
            <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
              <Dialog open={isZoomed} onOpenChange={setIsZoomed}>
                <DialogTrigger asChild>
                  <Button variant="secondary" size="icon" className="h-8 w-8 rounded-full bg-slate-800/80 hover:bg-slate-700 backdrop-blur-sm border border-slate-600/50">
                    <Maximize2 className="h-4 w-4" />
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-[95vw] max-h-[95vh] w-full h-full flex flex-col p-0 border-slate-700 bg-slate-950">
                  <DialogHeader className="p-4 border-b border-slate-800">
                    <div className="flex items-center justify-between">
                      <DialogTitle className="text-sm font-semibold flex items-center gap-2">
                        Full View Diagram
                      </DialogTitle>
                    </div>
                  </DialogHeader>
                  <div className="flex-1 overflow-auto p-8 flex items-center justify-center bg-slate-900/50">
                    <div 
                      className="w-full h-full flex items-center justify-center min-w-min"
                      dangerouslySetInnerHTML={{ __html: svg.replace(/max-width:\d+px/, 'max-width:100%') }} 
                    />
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </>
        )}
      </div>
      
      <div className="flex flex-col rounded-lg border border-slate-700/30 overflow-hidden bg-slate-950/50 backdrop-blur-sm">
        <button 
          onClick={() => setShowSource(!showSource)}
          className="flex items-center justify-between px-3 py-2 text-[10px] font-semibold text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 transition-all"
        >
          <span className="flex items-center gap-2">
            <Copy className="h-3 w-3" />
            DIAGRAM SOURCE
          </span>
          {showSource ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
        {showSource && (
          <div className="p-4 border-t border-slate-700/30 bg-black/20 animate-in slide-in-from-top-2 duration-200">
            <pre className="text-[11px] font-mono text-slate-300 whitespace-pre-wrap leading-relaxed">{chart}</pre>
          </div>
        )}
      </div>
    </div>
  );
};

const CodeBlock = ({ language, value }: { language?: string; value: string }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (language === 'mermaid') {
    return <MermaidDiagram chart={value} />;
  }

  return (
    <div className="group relative my-4 rounded-lg border border-slate-700/50 overflow-hidden bg-slate-950">
      <div className="flex items-center justify-between px-4 py-1.5 bg-slate-900/80 border-b border-slate-700/50">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
          {language || 'text'}
        </span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-[10px] font-medium text-slate-400 hover:text-white transition-colors"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-green-500" />
              <span className="text-green-500">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy code</span>
            </>
          )}
        </button>
      </div>
      <div className="p-4 overflow-x-auto text-[13px] leading-relaxed">
        <pre><code className={language ? `language-${language}` : ''}>{value}</code></pre>
      </div>
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  return (
    <div className="markdown-content prose prose-slate prose-invert max-w-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          code({ node, inline, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const value = String(children).replace(/\n$/, '');
            
            if (!inline && match) {
              return <CodeBlock language={match[1]} value={value} />;
            }
            
            if (!inline && value.includes('\n')) {
              return <CodeBlock value={value} />;
            }

            return (
              <code className={cn("px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-mono text-[0.9em]", className)} {...props}>
                {children}
              </code>
            );
          },
          table({ children }) {
            return (
              <div className="my-6 overflow-x-auto rounded-lg border border-slate-700/50">
                <table className="w-full border-collapse text-left text-sm">
                  {children}
                </table>
              </div>
            );
          },
          thead({ children }) {
            return <thead className="bg-slate-900/80 text-slate-200">{children}</thead>;
          },
          th({ children }) {
            return <th className="px-4 py-3 font-semibold border-b border-slate-700/50">{children}</th>;
          },
          td({ children }) {
            return <td className="px-4 py-3 border-b border-slate-800/50 text-slate-300">{children}</td>;
          },
          h1: ({ children }) => <h1 className="text-2xl font-bold mt-8 mb-4 text-white">{children}</h1>,
          h2: ({ children }) => <h2 className="text-xl font-bold mt-6 mb-3 text-white/90">{children}</h2>,
          h3: ({ children }) => <h3 className="text-lg font-bold mt-5 mb-2 text-white/80">{children}</h3>,
          p: ({ children }) => <p className="mb-4 text-slate-300 last:mb-0 leading-relaxed">{children}</p>,
          ul: ({ children }) => <ul className="list-disc list-inside mb-4 space-y-1 text-slate-300">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal list-inside mb-4 space-y-1 text-slate-300">{children}</ol>,
          li: ({ children }) => <li className="marker:text-primary/70">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-primary/40 pl-4 py-1 my-4 italic text-slate-400 bg-slate-900/30 rounded-r-lg">
              {children}
            </blockquote>
          ),
          a: ({ children, href }) => (
            <a 
              href={href} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="text-primary hover:underline underline-offset-4 decoration-primary/30 transition-all font-medium"
            >
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
