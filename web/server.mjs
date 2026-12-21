import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { randomBytes } from "node:crypto";
import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import start from "./dist/server/server.js";
import { merge } from "../shared/day.ts";
process.umask(0o077);
const dir = process.env.MYDAY_HOME || homedir() + "/.myday";
mkdirSync(dir, { recursive: true });
const file = dir + "/days.json";
const key = dir + "/pair";
if (!existsSync(key)) writeFileSync(key, randomBytes(10).toString("hex"));
const secret = readFileSync(key, "utf8").trim();
let days = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
function api(local) {
  const app = new Hono();
  app.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    if (local) {
      const host = c.req.header("host");
      if (
        !["localhost:3020", "127.0.0.1:3020"].includes(host) ||
        c.req.header("x-forwarded-for") ||
        (c.req.header("origin") &&
          !["http://" + host, "http://127.0.0.1:3022", "http://localhost:3022"].includes(
            c.req.header("origin"),
          ))
      )
        return c.text("Local only", 403);
    } else if (c.req.header("authorization") !== "Bearer " + secret)
      return c.text("Check pairing code", 401);
    await next();
  });
  app.use("/sync", bodyLimit({ maxSize: 2_000_000 }));
  app.post("/sync", async (c) => {
    if (c.req.header("content-type") !== "application/json") return c.text("JSON required", 415);
    const incoming = await c.req.json().catch(() => null);
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming))
      return c.text("Expected day map", 400);
    for (const [d, r] of Object.entries(incoming)) {
      if (
        !/^\d{4}-\d\d-\d\d$/.test(d) ||
        !Number.isFinite(Date.parse(d)) ||
        new Date(d).toISOString().slice(0, 10) !== d ||
        !r ||
        ![-1, 0, 1].includes(r.value) ||
        !Number.isSafeInteger(r.at) ||
        r.at < 1 ||
        r.at > Date.now() + 86400000 ||
        Object.keys(r).length !== 2
      )
        return c.text("Invalid entry", 400);
    }
    const result = merge(days, incoming);
    if (Object.keys(incoming).some((d) => result[d] !== days[d])) {
      writeFileSync(file + ".tmp", JSON.stringify(result));
      renameSync(file + ".tmp", file);
      days = result;
    }
    return c.json(days);
  });
  if (local) {
    app.get("/pair", (c) => c.json({ code: secret }));
    app.use("/icon.png", serveStatic({ root: "./dist/client" }));
    app.use("/assets/*", serveStatic({ root: "./dist/client" }));
    app.all("*", (c) => start.fetch(c.req.raw));
  }
  return app;
}
for (const port of [3020, 3021])
  serve({ fetch: api(port === 3020).fetch, hostname: "127.0.0.1", port });
