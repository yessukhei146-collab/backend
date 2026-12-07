import express from "express";
import { neon } from "@neondatabase/serverless";
import "dotenv/config";
import { clerkMiddleware, getAuth } from "@clerk/express";

const app = express();
const sql = neon(process.env.DATABASE_URL);

// CORS: хамгийн эхэнд. OPTIONS preflight-д шууд хариулна.
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
  res.setHeader("Vary", "Origin");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, OPTIONS",
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    req.headers["access-control-request-headers"] ||
      "Content-Type, Authorization",
  );
  res.setHeader("Access-Control-Max-Age", "86400");
  if (req.method === "OPTIONS") return res.status(204).end();
  next();
});

app.use(express.json());

app.get("/", (req, res) => {
  res.json({ ok: true, message: "Backend is running" });
});

app.use(clerkMiddleware());

function requireAuthUser(req, res, next) {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });
  req.userId = userId;
  next();
}

app.use("/series", requireAuthUser);
app.use("/profile", requireAuthUser);

// ---------- SERIES ----------
app.get("/series", async (req, res) => {
  try {
    const rows = await sql`
      SELECT * FROM series
      WHERE userid = ${req.userId}
      ORDER BY id DESC`;
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load series" });
  }
});

app.post("/series", async (req, res) => {
  try {
    const { title, status } = req.body;
    const rows = await sql`
      INSERT INTO series (title, status, season, episode, rating, userid)
      VALUES (${title || "Untitled Show"}, ${status || "plan"}, 1, 0, 0, ${req.userId})
      RETURNING *`;
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to create series" });
  }
});

app.put("/series/:id", async (req, res) => {
  try {
    const { title, status, season, episode, rating, profileid } = req.body;
    const image_url = req.body.image_url ?? req.body.img ?? "";
    const rows = await sql`
      UPDATE series SET
        title = ${title},
        status = ${status},
        season = ${season},
        episode = ${episode},
        rating = ${rating},
        image_url = ${image_url},
        profileid = ${profileid ?? null}
      WHERE id = ${req.params.id} AND userid = ${req.userId}
      RETURNING *`;
    if (!rows.length) return res.status(404).json({ error: "Not found" });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update series" });
  }
});

app.delete("/series/:id", async (req, res) => {
  try {
    await sql`
      DELETE FROM series
      WHERE id = ${req.params.id} AND userid = ${req.userId}`;
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete series" });
  }
});

// ---------- PROFILE ----------
app.get("/profile", async (req, res) => {
  try {
    const rows =
      await sql`SELECT *, displayname AS name FROM profile ORDER BY id`;
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load profiles" });
  }
});

// Алдаа гарсан ч CORS header-тэй JSON буцаана
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || "Server error" });
});

if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 4000;
  app.listen(PORT, () =>
    console.log(
      `Server is running on https://backend-show-tracker.vercel.app/`,
    ),
  );
}

export default app;
