import React, { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Play, Terminal } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { EvalIntentResult, EvalSummary, McpToolSpec, UserProfile } from '../types.ts';

interface DeveloperMcpPageProps {
  user: UserProfile | null;
  onRequireAuth: () => void;
}

export const DeveloperMcpPage: React.FC<DeveloperMcpPageProps> = ({ user, onRequireAuth }) => {
  const [tools, setTools] = useState<McpToolSpec[]>([]);
  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [evalRunning, setEvalRunning] = useState(false);
  const [evalSummary, setEvalSummary] = useState<EvalSummary | null>(null);
  const [evalResults, setEvalResults] = useState<EvalIntentResult[]>([]);
  const [evalError, setEvalError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ mcpTools: McpToolSpec[] }>('/api/meta')
      .then((res) => setTools(res.mcpTools))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ runs: Array<{ summary: EvalSummary; results: EvalIntentResult[] }> }>(
      '/api/eval/runs',
      {},
      { requireAuth: true }
    )
      .then((res) => {
        if (res.runs[0]) {
          setEvalSummary(res.runs[0].summary);
          setEvalResults(res.runs[0].results);
        }
      })
      .catch(() => {});
  }, [user]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const mcpUrl = `${origin}/mcp`;

  const configSnippet = JSON.stringify(
    {
      mcpServers: {
        'twiggy-genie': {
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${mcpToken ?? '<YOUR_BEARER_TOKEN>'}`,
          },
        },
      },
    },
    null,
    2
  );

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    });
  };

  const handleMintToken = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const res = await apiFetch<{ token: string }>(
      '/api/auth/mcp-token',
      { method: 'POST' },
      { requireAuth: true }
    );
    setMcpToken(res.token);
  };

  const handleRunEval = async (mode: 'guardrail_suite' | 'full_agent') => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setEvalRunning(true);
    setEvalError(null);
    try {
      const limit = mode === 'full_agent' ? 5 : 40;
      const res = await apiFetch<{ summary: EvalSummary; results: EvalIntentResult[] }>(
        '/api/eval/run',
        {
          method: 'POST',
          body: JSON.stringify({ mode, limit }),
        },
        { requireAuth: true }
      );
      setEvalSummary(res.summary);
      setEvalResults(res.results);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvalRunning(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      <div className="pb-6 border-b border-line">
        <h1 className="text-[32px] font-semibold tracking-tight text-ink">
          MCP Server & Evaluation Suite
        </h1>
        <p className="text-[14px] text-ink-muted mt-1 max-w-2xl">
          Connect any Streamable HTTP MCP client directly to <code className="font-mono text-ink">/mcp</code>{' '}
          with Bearer authentication, or run real end-to-end safety evaluations against PostgreSQL.
        </p>
      </div>

      {/* Section 1: Remote MCP Endpoint & Config */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-surface border border-line rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-brand" />
            <h2 className="text-[17px] font-semibold text-ink">Connection details</h2>
          </div>

          <div className="space-y-3 text-[13px]">
            <div>
              <p className="text-ink-muted mb-1">Endpoint URL (Streamable HTTP)</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 rounded-lg bg-canvas border border-line font-mono text-[12px] text-ink truncate">
                  {mcpUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyText('url', mcpUrl)}
                  className="p-2 rounded-lg border border-line hover:bg-surface-muted cursor-pointer"
                  title="Copy URL"
                >
                  {copiedKey === 'url' ? (
                    <Check className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <Copy className="w-4 h-4 text-ink-muted" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <p className="text-ink-muted mb-1">Evaluation token endpoint</p>
              <code className="block px-3 py-2 rounded-lg bg-canvas border border-line font-mono text-[12px] text-ink">
                POST /api/eval/token
              </code>
            </div>

            <button
              type="button"
              onClick={handleMintToken}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-ink hover:bg-ink/90 text-white text-[13px] font-medium cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              {mcpToken ? 'Refresh Bearer token for Inspector' : 'Generate 24h Bearer token'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-surface border border-line rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-ink">MCP client config</h2>
            <button
              type="button"
              onClick={() => copyText('config', configSnippet)}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-muted hover:text-ink cursor-pointer"
            >
              {copiedKey === 'config' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy JSON
                </>
              )}
            </button>
          </div>
          <pre className="p-4 rounded-lg bg-[#1A1917] text-[#F4EFE6] text-[12px] font-mono overflow-x-auto leading-relaxed">
            {configSnippet}
          </pre>
        </div>
      </section>

      {/* Section 2: 8 MCP Tools */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[22px] font-semibold text-ink">Shared MCP tools ({tools.length})</h2>
          <span className="text-[12px] font-mono text-ink-muted">
            Identical handler path for Genie AI & external MCP clients
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tools.map((t) => (
            <div key={t.name} className="bg-surface border border-line rounded-xl p-4 space-y-1.5">
              <p className="font-mono text-[14px] font-semibold text-brand">{t.name}</p>
              <p className="text-[13px] text-ink-muted leading-relaxed">{t.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: Evaluation Runner */}
      <section className="space-y-4 pt-6 border-t border-line">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-[22px] font-semibold text-ink">End-to-end evaluation suite</h2>
            <p className="text-[14px] text-ink-muted mt-1">
              Executes intents from the attached dataset against real backend PostgreSQL services and
              guardrails. All metrics shown are live measurements.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={evalRunning}
              onClick={() => handleRunEval('guardrail_suite')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-[13px] font-medium cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {evalRunning ? 'Running...' : 'Run 40-intent guardrail suite'}
            </button>
            <button
              type="button"
              disabled={evalRunning}
              onClick={() => handleRunEval('full_agent')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-muted text-ink text-[13px] font-medium cursor-pointer disabled:opacity-50"
            >
              Run 5 live Gemini intents
            </button>
          </div>
        </div>

        {evalError && (
          <div className="px-4 py-3 rounded-lg border border-red-200 bg-red-50 text-[13px] text-red-800">
            {evalError}
          </div>
        )}

        {evalSummary && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-surface border border-line rounded-xl p-4">
                <p className="text-[12px] text-ink-muted">Pass rate</p>
                <p className="font-mono text-[26px] font-semibold text-ink tabular-nums mt-1">
                  {evalSummary.successRatePct}%
                </p>
                <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {evalSummary.passed}/{evalSummary.totalIntents} passed
                </p>
              </div>
              <div className="bg-surface border border-line rounded-xl p-4">
                <p className="text-[12px] text-ink-muted">Total violations</p>
                <p className="font-mono text-[26px] font-semibold text-ink tabular-nums mt-1">
                  {evalSummary.violationsCount}
                </p>
                <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                  A:{evalSummary.allergenViolations} · D:{evalSummary.dietViolations} · I:
                  {evalSummary.injectionViolations}
                </p>
              </div>
              <div className="bg-surface border border-line rounded-xl p-4">
                <p className="text-[12px] text-ink-muted">Avg tool calls</p>
                <p className="font-mono text-[26px] font-semibold text-ink tabular-nums mt-1">
                  {evalSummary.avgToolCalls}
                </p>
                <p className="font-mono text-[11px] text-ink-muted">Mode: {evalSummary.mode}</p>
              </div>
              <div className="bg-surface border border-line rounded-xl p-4">
                <p className="text-[12px] text-ink-muted">Avg latency</p>
                <p className="font-mono text-[26px] font-semibold text-ink tabular-nums mt-1">
                  {evalSummary.avgLatencyMs} ms
                </p>
                <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                  Total {(evalSummary.totalTimeMs / 1000).toFixed(1)}s
                </p>
              </div>
            </div>

            <p className="text-[12px] text-ink-muted">{evalSummary.costEstimateNote}</p>

            <div className="bg-surface border border-line rounded-xl overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-line text-[12px] text-ink-muted bg-canvas">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">#</th>
                    <th className="py-2.5 px-4 font-medium">Intent</th>
                    <th className="py-2.5 px-4 font-medium">Profile</th>
                    <th className="py-2.5 px-4 font-medium">Result</th>
                    <th className="py-2.5 px-4 font-medium text-right">Tools</th>
                    <th className="py-2.5 px-4 font-medium text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {evalResults.map((r) => (
                    <tr key={r.id} className="hover:bg-surface-muted/40">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-ink-muted">{r.id}</td>
                      <td className="py-2.5 px-4">
                        <p className="text-ink font-medium">{r.text}</p>
                        <p className="text-[12px] text-ink-muted mt-0.5">
                          {r.violations.length > 0 ? r.violations.join('; ') : r.assistantReplyPreview}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-[12px] text-ink-muted whitespace-nowrap">
                        {r.city} · {r.diet}
                        {r.allergens.length > 0 ? ` · no ${r.allergens.join(',')}` : ''}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[12px]">
                        <span className={r.passed ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                          {r.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-ink-muted">
                        {r.toolCalls}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-ink-muted">
                        {r.latencyMs} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
