import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import mermaid from 'mermaid';
import { Copy, Check, ChevronDown, ChevronUp, Maximize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from '@/utils/cn';
import { useTheme } from '@/providers/ThemeProvider';
import githubDarkUrl from 'highlight.js/styles/github-dark.css?url';
import githubUrl from 'highlight.js/styles/github.css?url';

interface MarkdownRendererProps {
  content: string;
}

/**
 * Recursively extracts raw text from React children.
 * This is necessary because rehype-highlight transforms code children into a tree of spans,
 * and calling String(children) results in "[object Object]".
 */
const flattenText = (children: React.ReactNode): string => {
  return React.Children.toArray(children)
    .map((child) => {
      if (typeof child === 'string' || typeof child === 'number') {
        return child.toString();
      }
      if (React.isValidElement(child) && child.props.children) {
        return flattenText(child.props.children);
      }
      return '';
    })
    .join('');
};

const MermaidDiagram = ({ chart, isDark }: { chart: string; isDark: boolean }) => {
  const [svg, setSvg] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const id = `mermaid-${React.useId().replace(/\W/g, '')}`;

  useEffect(() => {
    mermaid.initialize({
      startOnLoad: false,
      theme: isDark ? 'dark' : 'default',
      // The text can repeat what someone wrote in a ticket
      securityLevel: 'strict',
      fontFamily: 'inherit',
    });
  }, [isDark]);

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
  }, [chart, id, isDark]);

  if (error) {
    return (
      <div className="p-4 rounded-lg bg-destructive/10 text-destructive text-xs font-mono border border-destructive/20 my-4">
        <p className="font-bold flex items-center gap-2">Rendering Error</p>
        <pre className="mt-2 text-[10px] opacity-70 whitespace-pre-wrap p-2 bg-black/20 rounded">{chart}</pre>
      </div>
    );
  }

  return (
    <div className="my-6 space-y-3 animate-in fade-in duration-500">
      <div
        className={cn(
          "group flex justify-center p-6 rounded-xl bg-muted/50 border border-border overflow-x-auto min-h-[150px] transition-all duration-300 relative",
          isLoading && "animate-pulse flex items-center"
        )}
      >
        {isLoading ? (
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
            <span className="text-[10px] font-medium tracking-wider uppercase">Generating Diagram...</span>
          </div>
        ) : (
          <>
            <div
              className="w-full flex justify-center"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
            <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              <Dialog open={isZoomed} onOpenChange={setIsZoomed}>
                <DialogTrigger asChild>
                  <Button variant="secondary" size="icon" aria-label="Enlarge the diagram" className="h-8 w-8 rounded-full backdrop-blur-sm">
                    <Maximize2 className="h-4 w-4" />
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-[95vw] max-h-[95vh] w-full h-full flex flex-col p-0 border-border bg-background">
                  <DialogHeader className="p-4 border-b border-border">
                    <div className="flex items-center justify-between">
                      <DialogTitle className="text-sm font-semibold flex items-center gap-2">
                        Full View Diagram
                      </DialogTitle>
                    </div>
                  </DialogHeader>
                  <div className="flex-1 overflow-auto p-8 flex items-center justify-center bg-muted/30">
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

      <div className="flex flex-col rounded-lg border border-border overflow-hidden bg-card/50 backdrop-blur-sm">
        <button
          onClick={() => setShowSource(!showSource)}
          aria-expanded={showSource}
          className="flex items-center justify-between px-3 py-2 text-[10px] font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-all"
        >
          <span className="flex items-center gap-2">
            <Copy className="h-3 w-3" />
            DIAGRAM SOURCE
          </span>
          {showSource ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
        {showSource && (
          <div className="p-4 border-t border-border bg-muted/20 animate-in slide-in-from-top-2 duration-200">
            <pre className="text-[11px] font-mono text-foreground whitespace-pre-wrap leading-relaxed">{chart}</pre>
          </div>
        )}
      </div>
    </div>
  );
};

const CodeBlock = ({ language, value, isDark }: { language?: string; value: string; isDark: boolean }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (language === 'mermaid') {
    return <MermaidDiagram chart={value} isDark={isDark} />;
  }

  return (
    <div className="group relative my-4 rounded-lg border border-border overflow-hidden bg-card">
      <div className="flex items-center justify-between px-4 py-1.5 border-b border-border">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          {language || 'text'}
        </span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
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
      <div className="p-4 text-[13px] leading-relaxed">
        <pre className="whitespace-pre-wrap break-words"><code className={language ? `language-${language}` : ''}>{value}</code></pre>
      </div>
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  const { theme } = useTheme();
  const isDark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    const linkId = 'hljs-theme-link';
    let link = document.getElementById(linkId) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = isDark ? githubDarkUrl : githubUrl;
  }, [isDark]);

  return (
    <div className={cn("markdown-content prose prose-slate max-w-none", isDark && "prose-invert")}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          code({ inline, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const value = flattenText(children).replace(/\n$/, '');

            if (!inline && match) {
              return <CodeBlock language={match[1]} value={value} isDark={isDark} />;
            }

            if (!inline && value.includes('\n')) {
              return <CodeBlock value={value} isDark={isDark} />;
            }

            return (
              <code className={cn("px-1.5 py-0.5 rounded bg-muted text-foreground font-mono text-[0.9em]", className)} {...props}>
                {children}
              </code>
            );
          },
          table({ children }) {
            return (
              <div className="my-6 overflow-x-auto rounded-lg border border-border">
                <table className="w-full border-collapse text-left text-sm">
                  {children}
                </table>
              </div>
            );
          },
          thead({ children }) {
            return <thead className="bg-muted text-foreground">{children}</thead>;
          },
          th({ children }) {
            return <th className="px-4 py-3 font-semibold border-b border-border">{children}</th>;
          },
          td({ children }) {
            return <td className="px-4 py-3 border-b border-border text-muted-foreground">{children}</td>;
          },
          h1: ({ children }) => <h1 className="text-2xl font-bold mt-8 mb-4 text-foreground">{children}</h1>,
          h2: ({ children }) => <h2 className="text-xl font-bold mt-6 mb-3 text-foreground">{children}</h2>,
          h3: ({ children }) => <h3 className="text-lg font-bold mt-5 mb-2 text-foreground">{children}</h3>,
          p: ({ children }) => <p className="mb-4 text-foreground last:mb-0 leading-relaxed">{children}</p>,
          ul: ({ children }) => <ul className="list-disc list-inside mb-4 space-y-1 text-foreground">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal list-inside mb-4 space-y-1 text-foreground">{children}</ol>,
          li: ({ children }) => <li className="marker:text-primary/70">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-primary/40 pl-4 py-1 my-4 italic text-muted-foreground bg-muted/30 rounded-r-lg">
              {children}
            </blockquote>
          ),
          // Loading a picture can send data from the answer to its address
          img: ({ alt }) => <>{alt}</>,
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
