import React, { useState } from 'react';
import { useStudioStore, type AgentSpec } from '../../store/studioStore';
import { CodeEditor } from '../ui/CodeEditor';
import { HugeiconsIcon } from '@hugeicons/react';
import Copy01Icon from '@hugeicons/core-free-icons/Copy01Icon';
import CheckmarkSquare01Icon from '@hugeicons/core-free-icons/CheckmarkSquare01Icon';

type SnippetLang = 'curl' | 'typescript' | 'python' | 'javascript';

interface CodeSnippetPanelProps {
  agent?: AgentSpec;
}

export const CodeSnippetPanel: React.FC<CodeSnippetPanelProps> = ({ agent }) => {
  const [lang, setLang] = useState<SnippetLang>('curl');
  const [copied, setCopied] = useState(false);
  const runtimeUrl = useStudioStore((s) => s.runtimeStatus.runtimeUrl);

  if (!agent) {
    return (
      <div className="p-6 text-center text-[11.5px] text-text-secondary">
        Select an agent to generate API snippets.
      </div>
    );
  }

  let promptText = 'Hello!';
  try {
    if (agent.payload) {
      const parsed = JSON.parse(agent.payload);
      promptText = parsed.prompt || parsed.query || promptText;
    }
  } catch {
    promptText = agent.payload?.trim() || promptText;
  }

  const rawEp = (agent.endpoint || '/run').trim();
  const base = (runtimeUrl || 'http://127.0.0.1:7071').replace(/\/+$/, '');
  const targetUrl = /^https?:\/\//i.test(rawEp)
    ? rawEp
    : `${base}${rawEp.startsWith('/') ? rawEp : `/${rawEp}`}`;

  const bodyObj = {
    prompt: promptText,
    ...(agent.sourceSlug ? { agent: agent.sourceSlug } : {}),
  };
  const bodyJson = JSON.stringify(bodyObj, null, 2);

  const code =
    lang === 'curl'
      ? `curl --location '${targetUrl}' \\\n  --header 'Content-Type: application/json' \\\n  --data '${bodyJson}'`
      : lang === 'typescript'
      ? `const res = await fetch('${targetUrl}', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: JSON.stringify(${bodyJson}),\n});\nconst data = await res.json();\nconsole.log(data.text ?? data.output);`
      : lang === 'python'
      ? `import requests\n\nres = requests.post(\n    '${targetUrl}',\n    json=${bodyJson},\n)\nprint(res.json().get('text') or res.json().get('output'))`
      : `fetch('${targetUrl}', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: JSON.stringify(${bodyJson}),\n})\n  .then((r) => r.json())\n  .then(console.log);`;

  const copy = () => {
    void navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full select-none">
      <div className="h-8 px-3 border-b border-border/60 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'curl', label: 'cURL' },
              { id: 'typescript', label: 'TypeScript' },
              { id: 'python', label: 'Python' },
              { id: 'javascript', label: 'Fetch' },
            ] as Array<{ id: SnippetLang; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLang(opt.id)}
              className={`h-5.5 px-2 rounded text-[11px] shrink-0 transition cursor-pointer ${
                lang === opt.id
                  ? 'bg-element-hover text-text-primary font-medium'
                  : 'text-text-secondary hover:text-text-primary hover:bg-element'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={copy}
          className="h-5.5 px-2 rounded bg-element hover:bg-element-hover text-[10.5px] text-text-primary flex items-center gap-1 shrink-0 transition cursor-pointer"
        >
          <HugeiconsIcon
            icon={copied ? CheckmarkSquare01Icon : Copy01Icon}
            size={11}
            className={copied ? 'text-status-success' : ''}
          />
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden bg-ovl">
        <CodeEditor
          value={code}
          onChange={() => {}}
          language={lang === 'curl' ? 'curl' : lang}
          readOnly
          className="h-full min-h-0"
        />
      </div>
    </div>
  );
};
