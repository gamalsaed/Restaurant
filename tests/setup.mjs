// Runs the real routes and actions against an empty Postgres in memory, never the one in .env.
// TEST_DATABASE_URL points one test file at a real Postgres instead, for real parallel connections
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const root = path.resolve(import.meta.dirname, "..");
const require = createRequire(import.meta.url);
const ts = require("typescript");

// Node 22.15 breaks when an import reaches a CommonJS file that requires an ES module, and Next's navigation
// does that with @swc/helpers. A plain require can do it, and the imports after it reuse the loaded file
require("next/navigation.js");

export const requestHeaders = new AsyncLocalStorage();
globalThis.testHeaders = requestHeaders;

// The parts of Next.js that only work inside a running server
const stubs = {
    "server-only": "",
    "next/headers": "export const headers = async () => globalThis.testHeaders.getStore();",
    "next/cache":
        "export const refresh = () => {}; export const cacheLife = () => {}; export const io = async () => {}; export const cacheTag = () => {}; export const revalidateTag = (...args) => globalThis.revalidatedTags?.push(args);",
    "next/server": "export { NextResponse } from 'next/server.js'; export const after = () => {}; export const connection = async () => {};",
    "next-intl/server":
        "export const getLocale = async () => 'en'; export const getTranslations = async (options) => globalThis.testTranslations?.(options) ?? ((key) => key);",
    "@/i18n/navigation":
        "import { createElement } from 'react';" +
        "export const redirect = ({ href }) => { throw Object.assign(new Error('redirect'), { href }); };" +
        "export const Link = (props) => createElement('a', props);" +
        "export const useRouter = () => ({ push() {} });" +
        "export const getPathname = ({ href, locale }) => '/' + locale + href;" +
        "export const usePathname = () => globalThis.testPathname;",
    // Lazy components only show their placeholder
    "next/dynamic": "export default (load, { loading }) => loading;",
    "@/lib/email": "export const sendPasswordResetEmail = async () => {};",
    // Next's own image needs its build settings, a plain one is enough to render a page
    "next/image":
        "import { createElement } from 'react';" +
        "export default ({ fill, preload, ...props }) => createElement('img', props);",
};

const findFile = (file) =>
    [file, `${file}.ts`, `${file}.tsx`].find((name) => fs.statSync(name, { throwIfNoEntry: false })?.isFile());

registerHooks({
    resolve(specifier, context, next) {
        // Next has no export map, so Node needs the file name
        if (specifier === "next/navigation") return next("next/navigation.js", context);
        if (specifier in stubs) return { url: `stub:${specifier}`, shortCircuit: true };

        const parent = context.parentURL ?? "";
        // A stub has no folder of its own to find packages from
        if (parent.startsWith("stub:")) return next(specifier, { ...context, parentURL: import.meta.url });
        let file;
        if (specifier.startsWith("@/generated/")) file = findFile(path.join(root, specifier.slice(2)));
        else if (specifier.startsWith("@/")) file = findFile(path.join(root, "src", specifier.slice(2)));
        else if (specifier.startsWith(".") && parent.startsWith("file:") && !parent.includes("node_modules"))
            file = findFile(path.resolve(path.dirname(fileURLToPath(parent)), specifier));

        return file ? { url: pathToFileURL(file).href, shortCircuit: true } : next(specifier, context);
    },
    load(url, context, next) {
        if (url.startsWith("stub:")) return { format: "module", source: stubs[url.slice(5)], shortCircuit: true };
        if (!/\.tsx?$/.test(url)) return next(url, context);

        const { outputText } = ts.transpileModule(fs.readFileSync(fileURLToPath(url), "utf8"), {
            compilerOptions: { module: "esnext", target: "es2022", jsx: "react-jsx" },
        });
        return { format: "module", source: outputText, shortCircuit: true };
    },
});

const migrations = path.join(root, "prisma/migrations");
const migrationFiles = fs
    .readdirSync(migrations)
    .sort()
    .map((name) => path.join(migrations, name, "migration.sql"))
    .filter((file) => fs.existsSync(file));
const realUrl = process.env.TEST_DATABASE_URL;
let db, server;

if (realUrl) {
    // It must be a throwaway: on this computer and with nothing in it. It isn't cleaned afterwards
    if (!["localhost", "127.0.0.1"].includes(new URL(realUrl).hostname)) {
        throw new Error("TEST_DATABASE_URL has to be on this computer");
    }
    db = new pg.Client({ connectionString: realUrl });
    await db.connect();
    const { rows } = await db.query("SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' LIMIT 1");
    if (rows.length) throw new Error("TEST_DATABASE_URL has to be an empty database");
    for (const file of migrationFiles) await db.query(fs.readFileSync(file, "utf8"));
    process.env.DATABASE_URL = realUrl;
} else {
    db = await PGlite.create();
    for (const file of migrationFiles) await db.exec(fs.readFileSync(file, "utf8"));
    server = new PGLiteSocketServer({ db, port: 0, maxConnections: 20 });
    await server.start();
    process.env.DATABASE_URL = `postgresql://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`;
}
process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.BETTER_AUTH_SECRET = "only-for-tests-0123456789-abcdefghij";

// PGlite can mix up the answers of parallel connections, so there the app gets only one.
// src/lib/prisma.ts uses this client when it finds it
const { PrismaClient } = await import(pathToFileURL(path.join(root, "generated/prisma/client.ts")).href);
globalThis.prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: realUrl ? 10 : 1 }),
});

export const load = (file) => import(pathToFileURL(path.join(root, "src", file)).href);

export async function stop(prisma) {
    await prisma.$disconnect();
    await server?.stop();
    await (realUrl ? db.end() : db.close());
}
