import { useMemo, useState } from "react";
import { Check, Copy, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { normalizeProspectInput } from "@/lib/prospects";

interface ProspectImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (rawItems: unknown[]) => { added: number; skipped: number };
}

const API_ENDPOINT = `${
  (import.meta.env.VITE_API_BASE as string | undefined) ?? "/api"
}/prospects`;

export function ProspectImportDialog({
  open,
  onOpenChange,
  onImport,
}: ProspectImportDialogProps) {
  const [rawText, setRawText] = useState("");
  const [result, setResult] = useState<{
    added: number;
    skipped: number;
  } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const parsed = useMemo(() => {
    const trimmed = rawText.trim();
    if (!trimmed) return { items: [] as unknown[], validCount: 0, error: null as string | null };
    try {
      const json = JSON.parse(trimmed) as unknown;
      const items = Array.isArray(json)
        ? json
        : json &&
            typeof json === "object" &&
            Array.isArray((json as { prospects?: unknown[] }).prospects)
          ? (json as { prospects: unknown[] }).prospects
          : json && typeof json === "object"
            ? [json]
            : [];
      const validCount = items.filter(
        (it) => normalizeProspectInput(it) !== null
      ).length;
      return { items, validCount, error: null };
    } catch {
      return {
        items: [] as unknown[],
        validCount: 0,
        error: "JSON invalide — vérifiez les accolades ou virgules.",
      };
    }
  }, [rawText]);

  const handleImport = () => {
    if (parsed.items.length === 0 || parsed.error) return;
    const res = onImport(parsed.items);
    setResult(res);
    if (res.added > 0) {
      setRawText("");
    }
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setResult(null);
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Importer des fiches prospects (JSON)</DialogTitle>
          <DialogDescription>
            Collez une fiche JSON ou un tableau de fiches générées par{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">treg</code>.
            Les doublons (ID, LinkedIn, signal ou entreprise + nom) sont
            ignorés automatiquement.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Textarea
            rows={10}
            className="font-mono text-xs"
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setResult(null);
            }}
            placeholder={`[\n  {\n    "id": "prospect_20261207_001",\n    "track": "admin_flexible",\n    "score": 9,\n    "company": { "name": "..." },\n    "contact": { "first_name": "...", "last_name": "..." },\n    "signal": { "type": "job_posting", "summary": "...", "url": "..." }\n  }\n]`}
          />

          {parsed.error && (
            <p className="text-xs font-medium text-destructive">
              {parsed.error}
            </p>
          )}
          {!parsed.error && rawText.trim() && (
            <p className="text-xs text-muted-foreground">
              {parsed.validCount} fiche(s) valide(s) détectée(s) sur{" "}
              {parsed.items.length}.
            </p>
          )}
          {result && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-900">
              Import terminé : <strong>{result.added}</strong> ajoutée(s)
              {result.skipped > 0
                ? `, ${result.skipped} doublon(s) ou entrée(s) ignorée(s)`
                : ""}
              .
            </div>
          )}

          {/* Encart API directe pour treg */}
          <details className="rounded-md border bg-muted/30 p-3 text-xs">
            <summary className="cursor-pointer font-medium text-foreground">
              Push automatique par API (pour l&apos;agent treg)
            </summary>
            <div className="mt-2 space-y-2 text-muted-foreground">
              <p>
                Envoyez directement une fiche ou un tableau JSON en{" "}
                <code>POST</code> sur :
              </p>
              <div className="flex items-center gap-1.5">
                <code className="flex-1 truncate rounded bg-background px-2 py-1 text-[11px] text-foreground">
                  POST {API_ENDPOINT}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2"
                  onClick={() => {
                    void navigator.clipboard.writeText(API_ENDPOINT);
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 1500);
                  }}
                >
                  {copiedUrl ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
              <p>
                Si la variable secrète <code>PROSPECTS_API_KEY</code> est
                définie sur le Worker, ajoutez l&apos;en-tête{" "}
                <code>Authorization: Bearer &lt;votre_cle&gt;</code>.
              </p>
            </div>
          </details>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
          >
            Fermer
          </Button>
          <Button
            type="button"
            disabled={!!parsed.error || parsed.validCount === 0}
            onClick={handleImport}
          >
            <Upload className="h-4 w-4" />
            Importer ({parsed.validCount})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
