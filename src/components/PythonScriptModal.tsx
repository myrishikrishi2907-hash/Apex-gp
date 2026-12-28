import { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { FIXED_PYTHON_SCRIPT } from '../game/fixedPythonScript';

interface PythonScriptModalProps {
  open: boolean;
  onClose: () => void;
}

export function PythonScriptModal({ open, onClose }: PythonScriptModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(FIXED_PYTHON_SCRIPT);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  const handleDownload = () => {
    const blob = new Blob([FIXED_PYTHON_SCRIPT], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'f1_pure_python.py';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="py-modal-title"
      onClick={onClose}
    >
      <div
        className="flex flex-col w-full max-w-3xl max-h-[82vh] bg-[#10131a] border border-white/15 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div>
            <h2 id="py-modal-title" className="font-display text-lg font-bold text-white">
              Fixed f1_pure_python.py
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Proper indentation restored and entry point fixed to if __name__ == &quot;__main__&quot;:
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-white/10 hover:bg-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Code'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#e10600] hover:bg-[#c20500] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download .py
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close script modal"
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <pre className="flex-1 overflow-auto p-4 text-xs leading-relaxed font-mono-num text-slate-200 bg-[#090b10] select-text">
          <code>{FIXED_PYTHON_SCRIPT}</code>
        </pre>
      </div>
    </div>
  );
}
