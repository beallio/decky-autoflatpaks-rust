import { DialogButton, Field, SteamSpinner } from "@decky/ui";
import { useEffect, useState } from "react";
import { history, useStore } from "./api";
import { PagedList } from "./BrowseTab";
import { installationLabel, message, type LogEntry } from "./model";

export function HistoryTab() {
  const { completed } = useStore();
  const [rows, setRows] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const entries = await history();
        if (!active) return;
        setRows(entries);
        setError("");
      } catch (e) {
        if (active) setError(message(e));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [completed, retry]);
  return <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
    {error && <Field label="Could not load history" description={<span style={{ color: "var(--gpColor-Red, #ec5d5e)" }}>{error}</span>}>
      <DialogButton disabled={loading} onClick={() => setRetry(n => n + 1)}>{loading ? "Loading…" : "Try Again"}</DialogButton>
    </Field>}
    {rows.length ? <PagedList rows={rows} render={(entry, i) => <Field key={`${entry.time_ms}:${rows.length - i}`} focusable highlightOnFocus
      label={`${new Date(entry.time_ms).toLocaleString()} · ${installationLabel[entry.installation]}`}
      description={<span style={{ overflowWrap: "anywhere" }}>{entry.message}</span>} />} /> :
      !error && (loading ? <SteamSpinner /> : <Field focusable highlightOnFocus label="No history yet." />)}
  </div>;
}
