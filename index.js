import express from "express";
import { neon } from "@neondatabase/serverless";
import "dotenv/config";
import cors from "cors";
import multer from "multer";
import path from "path";
import fs from "fs";
import os from "os";
import { clerkMiddleware, getAuth } from "@clerk/express";

const app = express();
app.use(
  cors({
    origin: true, // эсвэл ["https://tanii-frontend.vercel.app", "http://localhost:3000"]
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.options("*", cors());

app.use(express.json());
app.use(clerkMiddleware());
const sql = neon(process.env.DATABASE_URL);

const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:4000",
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(express.json());
app.use(clerkMiddleware());

function requireAuthUser(req, res, next) {
  const auth = typeof getAuth === "function" ? getAuth(req) : null;
  const userId = auth?.userId || req.auth?.userId;

  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  req.userId = userId;
  next();
}

const uploadDir = process.env.VERCEL
  ? path.join(os.tmpdir(), "uploads")
  : path.join(process.cwd(), "uploads");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || ".jpg";
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({ storage });
app.use("/uploads", express.static(uploadDir));

app.get("/", (req, res) => {
  res.json({ ok: true, message: "Backend is running" });
});

app.use("/image/upload", requireAuthUser);
app.use("/series", requireAuthUser);
app.use("/profile", requireAuthUser);

app.post("/image/upload", upload.single("image"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No image uploaded" });
  }
  const baseUrl = process.env.VERCEL
    ? `https://${req.get("host")}`
    : "http://localhost:4000";
  const imageUrl = `${baseUrl}/uploads/${req.file.filename}`;
  res.json({ imageUrl });
});

app.get("/series", async (req, res) => {
  try {
    const result = await sql`
      SELECT * FROM series
      WHERE userid = ${req.userId}
      ORDER BY id DESC
    `;
    res.json(result);
  } catch (err) {
    console.error("GET /series error:", err);
    res.status(500).json({ error: "Failed to fetch series" });
  }
});

app.post("/series", async (req, res) => {
  try {
    const {
      title,
      status,
      rating,
      season,
      episode,
      image_url,
      img,
      profileid,
    } = req.body;
    const nextImageUrl = image_url ?? img ?? null;

    const [created] = await sql`
      INSERT INTO series (userid, profileid, title, status, image_url, rating, season, episode)
      VALUES (
        ${req.userId},
        ${profileid ?? null},
        ${title || "Untitled Show"},
        ${status || "plan"},
        ${nextImageUrl},
        ${rating ?? 0},
        ${season ?? 1},
        ${episode ?? 0}
      )
      RETURNING *
    `;
    res.status(201).json(created);
  } catch (err) {
    console.error("POST /series error:", err);
    res.status(500).json({ error: "Failed to create series" });
  }
});

app.delete("/series/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await sql`
      DELETE FROM series
      WHERE id = ${id} AND userid = ${req.userId}
      RETURNING id
    `;

    if (deleted.length === 0) {
      return res.status(404).json({ error: "Not found" });
    }

    res.json({ id });
  } catch (err) {
    console.error("DELETE /series/:id error:", err);
    res.status(500).json({ error: "Failed to delete series" });
  }
});

app.put("/series/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const {
      title,
      status,
      rating,
      season,
      episode,
      image_url,
      img,
      profileid,
    } = req.body;
    const nextImageUrl = image_url ?? img;

    const [updated] = await sql`
      UPDATE series
      SET
        title = COALESCE(${title ?? null}, title),
        status = COALESCE(${status ?? null}, status),
        rating = COALESCE(${rating ?? null}, rating),
        season = COALESCE(${season ?? null}, season),
        episode = COALESCE(${episode ?? null}, episode),
        profileid = COALESCE(${profileid ?? null}, profileid),
        image_url = COALESCE(${nextImageUrl ?? null}, image_url)
      WHERE id = ${id} AND userid = ${req.userId}
      RETURNING *
    `;

    if (!updated) {
      return res.status(404).json({ error: "Not found" });
    }

    res.json(updated);
  } catch (err) {
    console.error("PUT /series/:id error:", err);
    res.status(500).json({ error: "Failed to update series" });
  }
});

app.get("/profile", async (req, res) => {
  try {
    let result = await sql`
      SELECT * FROM profile
      WHERE userid = ${req.userId}
    `;

    if (result.length === 0) {
      result = await sql`
        INSERT INTO profile (userid, displayname)
        VALUES (${req.userId}, 'My Profile')
        RETURNING *
      `;
    }

    res.json(result);
  } catch (err) {
    console.error("GET /profile error:", err);
    res.status(500).json({ error: "Failed to fetch profile" });
  }
});

if (!process.env.VERCEL) {
  app.listen(4000, () => {
    console.log("Server is running on http://localhost:4000");
  });
}

export default app;
