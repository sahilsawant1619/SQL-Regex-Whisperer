import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { synthesizeQuery, type GenerateRequestBody } from "./lib/synthesize.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "64kb" }));

  app.post("/api/generate", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const outcome = await synthesizeQuery((req.body || {}) as GenerateRequestBody);
    return res.status(outcome.status).json(outcome.body);
  });

  app.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  app.use(
    (
      err: Error & { status?: number },
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (req.path.startsWith("/api/")) {
        return res.status(err.status || 400).json({
          error: err.message || "Invalid API request.",
        });
      }
      return next(err);
    }
  );

  const distDir = path.resolve(__dirname, "dist");
  const isProduction =
    process.env.NODE_ENV === "production" ||
    (process.env.npm_lifecycle_event === "start" && fs.existsSync(distDir));

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Application build not found.");
      }
    });
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`SQL & Regex Whisperer server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
