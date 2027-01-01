import { Focusable, Tabs } from "@decky/ui";
import { useState } from "react";
import { AboutTab } from "./AboutTab";
import { AdvancedTab } from "./AdvancedTab";
import { BrowseTab } from "./BrowseTab";
import { HistoryTab } from "./HistoryTab";
import { defaults } from "./model";

export function ManagerPage() {
  const [tab, setTab] = useState("browse");
  const [filters, setFilters] = useState(defaults);
  const page = { height: "100%", overflow: "hidden", padding: "0 4vw", boxSizing: "border-box" } as const;
  return <Focusable style={{ width: "100%", height: "100%", paddingTop: "var(--basicui-header-height, 40px)", boxSizing: "border-box" }}>
    <Tabs activeTab={tab} onShowTab={setTab} autoFocusContents tabs={[
      { id: "browse", title: "Browse", content: <div style={page}><BrowseTab value={filters} change={setFilters} /></div> },
      { id: "history", title: "History", content: <div style={page}><HistoryTab /></div> },
      { id: "advanced", title: "Advanced", content: <div style={{ ...page, padding: 0 }}><AdvancedTab /></div> },
      { id: "about", title: "About", content: <AboutTab /> }
    ]} />
  </Focusable>;
}
