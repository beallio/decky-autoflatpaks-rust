import { callable, toaster } from "@decky/api";
import { useEffect, useState } from "react";
import type { Action, Installation, LogEntry, Package, Settings, Unused, Update } from "./model";
import { createStore } from "./store";

const rpc = {
  settings: callable<[], Settings>("get_settings"),
  save: callable<[Partial<Settings>], Settings>("set_settings"),
  packages: callable<[], { packages: Package[]; degraded: boolean; warning: string | null }>("list_packages"),
  updates: callable<[], Update[]>("list_updates"),
  unused: callable<[], Unused[]>("list_unused"),
  running: callable<[], string[]>("list_running"),
  history: callable<[], LogEntry[]>("history"),
  mask: callable<[string, Installation], Action>("mask"),
  unmask: callable<[string, Installation], Action>("unmask"),
  install: callable<[string, Package["kind"], string, Installation, string], Action>("install"),
  uninstall: callable<[string, Package["kind"], Installation, boolean], Action>("uninstall"),
  update: callable<[string, string | null, string, string, Installation, boolean], Action>("update"),
  repair: callable<[Installation, boolean], Action>("repair"),
  appData: callable<[string], string[]>("list_appdata"),
  migrate: callable<[string, string, string], Action>("migrate_appdata")
};
export type Rpc = typeof rpc;
export const history = rpc.history;
export const store = createStore(rpc, (body, { showToast, playSound }) => {
  if (showToast || playSound) toaster.toast({ title: "AutoFlatpaks", body, showToast, playSound });
});

function useSubscription() {
  const [state, setState] = useState(store.snapshot);
  useEffect(() => {
    const update = () => setState(store.snapshot());
    const unsubscribe = store.subscribe(update);
    update();
    return unsubscribe;
  }, []);
  return state;
}
const sync = window.SP_REACT?.useSyncExternalStore;
export const useStore = typeof sync === "function" ? () => sync(store.subscribe, store.snapshot) : useSubscription;
