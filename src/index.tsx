import { definePlugin, routerHook } from "@decky/api";
import { ErrorBoundary } from "@decky/ui";
import { FaBoxOpen } from "react-icons/fa";
import { store } from "./api";
import { ManagerPage } from "./ManagerPage";
import { installNativeSettings } from "./nativeSettings";
import { managerRoute, SettingsPage } from "./SettingsPage";

export default definePlugin(() => {
  routerHook.addRoute(managerRoute, () => <ErrorBoundary><ManagerPage /></ErrorBoundary>);
  const dispose = typeof ErrorBoundary === "function" && installNativeSettings({
    title: "AutoFlatpaks",
    route: "/settings/autoflatpaks",
    visible: true,
    icon: <FaBoxOpen />,
    content: <ErrorBoundary><SettingsPage /></ErrorBoundary>
  });
  if (!dispose) console.error("AutoFlatpaks: this Steam or Decky Loader version cannot show the Settings page.");
  const stop = store.start();
  return {
    name: "AutoFlatpaks (Rust)",
    icon: <FaBoxOpen />,
    onDismount() {
      stop();
      if (dispose) dispose();
      routerHook.removeRoute(managerRoute);
    }
  };
});
