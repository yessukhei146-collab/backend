import express from "express";
import { neon } from "@neondatabase/serverless";
import "dotenv/config";
import cors from "cors";
import multer from "multer";
import path from "path";
import fs from "fs";
import { clerkMiddleware, getAuth } from "@clerk/express";

const app = express();
const sql = neon(process.env.DATABASE_URL);

app.use(
  cors({
    origin: "http://localhost:3000",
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

const uploadDir = "uploads";
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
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

app.use("/image/upload", requireAuthUser);
app.use("/series", requireAuthUser);
app.use("/profile", requireAuthUser);

app.post("/image/upload", upload.single("image"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No image uploaded" });
  }
  const imageUrl = `http://localhost:4000/uploads/${req.file.filename}`;
  res.json({ imageUrl });
});

app.get("/series", async (req, res) => {
  const result = await sql`
    SELECT * FROM series
    WHERE userid = ${req.userId}
    ORDER BY id DESC
  `;
  res.json(result);
});

app.post("/series", async (req, res) => {
  const { title, status, rating, season, episode, image_url, img, profileid } =
    req.body;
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
});

// Зөвхөн өөрийн шоуг устгана
app.delete("/series/:id", async (req, res) => {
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
});

// Зөвхөн өөрийн шоуг засна
app.put("/series/:id", async (req, res) => {
  const { id } = req.params;
  const { title, status, rating, season, episode, image_url, img, profileid } =
    req.body;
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
});

app.get("/profile", async (req, res) => {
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
});

app.listen(4000, () => {
  console.log("Server is running on http://localhost:4000");
});
