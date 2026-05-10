import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import mermaid from 'mermaid';
import { Copy, Check, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  const [error, setError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`;

  useEffect(() => {
    const renderChart = async () => {
      try {
        const { svg } = await mermaid.render(id, chart);
        setSvg(svg);
        setError(null);
      } catch (err) {
        console.error('Mermaid rendering failed:', err);
        setError('Failed to render diagram. Check your syntax.');
      }
    };

    renderChart();
  }, [chart, id]);

  if (error) {
    return (
      <div className="p-4 rounded-lg bg-destructive/10 text-destructive text-xs font-mono border border-destructive/20">
        {error}
        <pre className="mt-2 text-[10px] opacity-70 whitespace-pre-wrap">{chart}</pre>
      </div>
    );
  }

  return (
    <div className="my-4 space-y-2">
      <div 
        className="flex justify-center p-4 rounded-lg bg-slate-900/50 border border-slate-700/50 overflow-x-auto"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <div className="flex flex-col rounded-lg border border-slate-700/50 overflow-hidden bg-slate-950">
        <button 
          onClick={() => setShowSource(!showSource)}
          className="flex items-center justify-between px-3 py-1.5 text-[10px] font-medium text-slate-400 hover:bg-slate-800 transition-colors"
        >
          <span className="flex items-center gap-1.5">
             Diagram Source
          </span>
          {showSource ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
        {showSource && (
          <div className="p-3 border-t border-slate-700/50">
            <pre className="text-[11px] font-mono text-slate-300 whitespace-pre-wrap">{chart}</pre>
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
