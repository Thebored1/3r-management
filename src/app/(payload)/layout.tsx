import type { ServerFunctionClient } from "payload";
import { RootLayout, handleServerFunctions } from "@payloadcms/next/layouts";
import config from "@payload-config";
import { importMap } from "./admin/importMap";
// Prebuilt admin stylesheet. RootLayout also imports the SCSS
// source, but that does not compile under Turbopack here, which
// leaves the admin unstyled — this ships the compiled CSS.
import "@payloadcms/next/css";
import "./custom.scss";

export { metadata } from "@payloadcms/next/layouts";

const serverFunction: ServerFunctionClient = async function (args) {
  "use server";
  return handleServerFunctions({ ...args, config, importMap });
};

export default function PayloadLayout({ children }: { children: React.ReactNode }) {
  return (
    <RootLayout config={config} importMap={importMap} serverFunction={serverFunction}>
      {children}
    </RootLayout>
  );
}
