import { Field, SteamSpinner } from "@decky/ui";
import { useEffect, useState } from "react";
import { history, useStore } from "./api";
import { PagedList } from "./BrowseTab";
import { installationLabel, message, type LogEntry } from "./model";

export function HistoryTab() {
  const { completed } = useStore();
  const [rows, setRows] = useState<LogEntry[]>([]);
  const [status, setStatus] = useState("Loading");
  useEffect(() => {
    let active = true;
    setStatus("Loading");
    history().then(entries => {
      if (!active) return;
      setRows(entries);
      setStatus(entries.length ? "" : "No history yet.");
    }, error => { if (active) setStatus(message(error)); });
    return () => { active = false; };
  }, [completed]);
  if (status === "Loading") return <SteamSpinner />;
  if (status) return <Field focusable label={status} />;
  return <div style={{ display: "flex", height: "100%" }}>
    <PagedList rows={rows} render={(entry, i) => <Field key={`${entry.time_ms}:${i}`} focusable
      label={`${new Date(entry.time_ms).toLocaleString()} · ${installationLabel[entry.installation]}`}
      description={<span style={{ overflowWrap: "anywhere" }}>{entry.message}</span>} />} />
  </div>;
}
