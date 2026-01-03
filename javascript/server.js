// javascript/server.js
const express = require("express");
const path = require("path");
const bcrypt = require("bcrypt");
const session = require("express-session");
const multer = require("multer");
require("dotenv").config();

const db = require("./db");

// Check and update database schema
async function initializeDatabase() {
  try {
    console.log("Checking database schema...");

    // Check and add each column individually
    const columnsToCheck = [
      { name: "display_name", type: "VARCHAR(255)" },
      { name: "bio", type: "TEXT" },
      { name: "avatar_url", type: "VARCHAR(255) DEFAULT '/Images/pp.jpg'" },
      { name: "is_admin", type: "BOOLEAN DEFAULT FALSE" },
      { name: "created_at", type: "TIMESTAMP DEFAULT CURRENT_TIMESTAMP" },
    ];

    for (const col of columnsToCheck) {
      try {
        const [columns] = await db.query(
          `SHOW COLUMNS FROM users LIKE '${col.name}'`
        );
        if (columns.length === 0) {
          console.log(`Adding column ${col.name}...`);
          await db.query(
            `ALTER TABLE users ADD COLUMN ${col.name} ${col.type}`
          );
          console.log(`✅ Added column ${col.name}`);
        }
      } catch (err) {
        console.log(
          `Column ${col.name} might already exist or error:`,
          err.message
        );
      }
    }

    // Check seasons table for trailer_url
    try {
      const [columns] = await db.query(
        "SHOW COLUMNS FROM seasons LIKE 'trailer_url'"
      );
      if (columns.length === 0) {
        console.log("Adding trailer_url column to seasons...");
        await db.query(
          "ALTER TABLE seasons ADD COLUMN trailer_url VARCHAR(255)"
        );
        console.log("✅ Added trailer_url to seasons");
      }
    } catch (err) {
      console.log("Seasons table might not exist or error:", err.message);
    }

    console.log("✅ Database schema check completed");
  } catch (err) {
    console.error("Error initializing database:", err);
  }
}

const app = express();
const port = process.env.PORT || 3000;

/* -------------------- MIDDLEWARE -------------------- */
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session middleware
app.use(
  session({
    secret: process.env.SESSION_SECRET || "your-secret-key",
    resave: true,
    saveUninitialized: true,
    cookie: { secure: false, httpOnly: false, domain: "localhost", path: "/" },
  })
);

// Multer configuration for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, "../public/uploads/"));
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(
      null,
      "profile-" +
        req.session.userId +
        "-" +
        uniqueSuffix +
        path.extname(file.originalname)
    );
  },
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed!"), false);
    }
  },
});

/* -------------------- STATIC FILES -------------------- */
app.use("/html", express.static(path.join(__dirname, "../html")));
app.use("/css", express.static(path.join(__dirname, "../css")));
app.use("/javascript", express.static(path.join(__dirname)));
app.use("/assets", express.static(path.join(__dirname, "../assets")));
app.use(express.static(path.join(__dirname, "../public")));
app.use("/uploads", express.static(path.join(__dirname, "../public/uploads")));

/* -------------------- AUTH ROUTES -------------------- */

// CHECK EMAIL
app.post("/api/check-email", async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: "Email is required" });

  try {
    const [rows] = await db.execute("SELECT id FROM users WHERE email = ?", [
      email,
    ]);

    if (rows.length > 0) {
      res.json({ exists: true, redirect: "/html/login.html" });
    } else {
      res.json({ exists: false, redirect: "/html/register.html" });
    }
  } catch (err) {
    res.status(500).json({ message: "Email check failed" });
  }
});

// REGISTER
app.post("/api/register", async (req, res) => {
  const { email, password } = req.body;
  console.log("Register attempt:", email, "password length:", password.length);
  if (!email || !password)
    return res.status(400).json({ message: "Missing credentials" });

  // Validate email format
  // const emailRegex = /^[a-zA-Z][a-zA-Z0-9._-]*@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/; // 1 char after @
  const emailRegex =
    /^[a-zA-Z][a-zA-Z0-9._-]*@[a-zA-Z0-9-]{3,}(\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,}$/;
  // 3 char after @
  if (!emailRegex.test(email)) {
    return res.status(400).json({ message: "Invalid email format" });
  }

  // Validate password
  if (password.length < 8) {
    return res.status(400).json({ message: "Password must be of 8 length" });
  }
  if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) {
    return res.status(400).json({
      message:
        "Password must contain at least one lowercase letter, one uppercase letter, and one number",
    });
  }

  try {
    const hash = await bcrypt.hash(password, 10);

    const [result] = await db.execute(
      "INSERT INTO users (email, password_hash) VALUES (?, ?)",
      [email, hash]
    );

    res.status(201).json({
      message: "Registered successfully",
      userId: result.insertId,
      redirect: "/html/login.html",
    });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Email already exists" });
    }
    res.status(500).json({ message: "Registration failed" });
  }
});

// LOGIN
app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;
  console.log("Login attempt for:", email);

  try {
    const [rows] = await db.execute("SELECT * FROM users WHERE email = ?", [
      email,
    ]);

    console.log("User found:", rows.length > 0);
    if (!rows.length)
      return res.status(401).json({ message: "Invalid credentials" });

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password_hash);
    console.log("Password match:", match);

    if (!match) return res.status(401).json({ message: "Invalid credentials" });

    // Set session
    req.session.userId = user.id;
    req.session.email = user.email;
    console.log("Session set for user:", user.id);
    req.session.save((err) => {
      if (err) console.error("Session save error:", err);
    });

    res.json({ userId: user.id, redirect: "/html/movies.html" });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Login failed" });
  }
});

// LOGOUT
app.post("/api/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ message: "Logout failed" });
    res.json({ redirect: "/html/index.html" });
  });
});

// GET CURRENT USER
app.get("/api/me", (req, res) => {
  console.log("Session userId:", req.session.userId);
  if (!req.session.userId)
    return res.status(401).json({ message: "Not logged in" });
  res.json({ userId: req.session.userId, email: req.session.email });
});

// Auth middleware
function requireAuth(req, res, next) {
  if (!req.session.userId)
    return res.status(401).json({ message: "Login required" });
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.userId)
    return res.status(401).json({ message: "Login required" });

  db.query("SELECT role FROM users WHERE id = ?", [req.session.userId])
    .then(([rows]) => {
      if (
        !rows.length ||
        (rows[0].role !== "admin" && rows[0].role !== "superadmin")
      ) {
        return res.status(403).json({ message: "Admin access required" });
      }
      req.userRole = rows[0].role;
      next();
    })
    .catch((err) => {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    });
}

/* -------------------- MOVIES ROUTES -------------------- */

/* Home route */
// app.get("/", (req, res) => {
//   res.sendFile(path.join(__dirname, "../html/movies.html"));
// });

// Get all movies or series
app.get("/api/movies", async (req, res) => {
  const { type, search } = req.query; // e.g., ?type=series, ?search=term
  let query = "SELECT * FROM movies";
  let params = [];
  if (type) {
    query += " WHERE type = ?";
    params = [type];
  }
  if (search) {
    query += (type ? " AND" : " WHERE") + " title LIKE ?";
    params.push(`%${search}%`);
  }
  try {
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch {
    res.status(500).json({ message: "Failed to fetch movies/series" });
  }
});

// ADMIN ADD MOVIE
// app.post("/api/admin/add-movie", async (req, res) => {
//   const {
//     slug,
//     title,
//     description,
//     year,
//     duration,
//     rating,
//     genre,
//     poster_url,
//     trailer_url,
//   } = req.body;

//   try {
//     await db.execute(
//       `INSERT INTO movies
//       (slug, title, description, year, duration, rating, genre, poster_url, trailer_url)
//       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
//       [
//         slug,
//         title,
//         description,
//         year,
//         duration,
//         rating,
//         genre,
//         poster_url,
//         trailer_url,
//       ]
//     );

//     res.json({ success: true });
//   } catch (err) {
//     res.json({ success: false, error: err.message });
//   }
// });

/* -------------------- HOME -------------------- */
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../html/index.html"));
});

/* -------------------- START SERVER -------------------- */
(async () => {
  await initializeDatabase();
  app.listen(port, () => {
    console.log(`🚀 Server running at http://localhost:${port}`);
  });
})();

// trying rating system
/* -------------------- MOVIE DETAILS & USER RATING -------------------- */

// Get single movie by slug (with dynamic average rating)
// Get single movie by slug
app.get("/api/movies/:slug", async (req, res) => {
  const { slug } = req.params;
  console.log("Fetching movie with slug:", slug);

  try {
    const [rows] = await db.query("SELECT * FROM movies WHERE slug = ?", [
      slug,
    ]);
    console.log("Query result rows length:", rows.length);
    if (!rows.length) {
      console.log("Movie not found for slug:", slug);
      return res.status(404).json({ message: "Movie not found" });
    }

    const movie = rows[0]; // first row
    console.log("Found movie:", movie.title);
    res.json(movie); // send the movie object directly
  } catch (err) {
    console.error("Error fetching movie:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// Get seasons for a series
app.get("/api/series/:slug/seasons", async (req, res) => {
  const { slug } = req.params;
  try {
    const [seriesRows] = await db.query(
      "SELECT id FROM movies WHERE slug = ? AND type = 'series'",
      [slug]
    );
    if (!seriesRows.length)
      return res.status(404).json({ message: "Series not found" });
    const seriesId = seriesRows[0].id;
    const [seasons] = await db.query(
      "SELECT * FROM seasons WHERE series_id = ? ORDER BY season_number",
      [seriesId]
    );
    res.json(seasons);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Get seasons for a series
app.get("/api/movies/:movieId/seasons", async (req, res) => {
  const { movieId } = req.params;
  try {
    const [seasons] = await db.query(
      "SELECT * FROM seasons WHERE series_id = ? ORDER BY season_number",
      [movieId]
    );
    res.json(seasons);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Get episodes for a season
app.get("/api/seasons/:seasonId/episodes", async (req, res) => {
  const { seasonId } = req.params;
  try {
    const [episodes] = await db.query(
      "SELECT * FROM episodes WHERE season_id = ? ORDER BY episode_number",
      [seasonId]
    );
    res.json(episodes);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Get single episode by id
app.get("/api/episodes/:id", async (req, res) => {
  const { id } = req.params;
  console.log("Fetching episode with id:", id);
  try {
    const [rows] = await db.query("SELECT * FROM episodes WHERE id = ?", [id]);
    console.log("Episode query result:", rows);
    if (!rows.length) {
      console.log("No episode found");
      return res.status(404).json({ message: "Episode not found" });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error("Error fetching episode:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// Submit user rating (float 0–10)
app.post("/api/movies/:movieId/rate", requireAuth, async (req, res) => {
  const { movieId } = req.params;
  const { rating } = req.body;
  const userId = req.session.userId;

  if (rating < 0 || rating > 10)
    return res.status(400).json({ message: "Rating must be 0-10" });

  try {
    // Insert or update user's rating
    await db.query(
      `INSERT INTO movie_ratings (movie_id, user_id, rating)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = VALUES(rating)`,
      [movieId, userId, rating]
    );

    // Recalculate average rating and count
    const [[stats]] = await db.query(
      "SELECT AVG(rating) AS avgRating, COUNT(*) AS ratingCount FROM movie_ratings WHERE movie_id = ?",
      [movieId]
    );

    // Update movies table (optional)
    await db.query(
      "UPDATE movies SET averageRating = ?, rating_count = ? WHERE id = ?",
      [stats.avgRating, stats.ratingCount, movieId]
    );

    res.json({
      success: true,
      averageRating: stats.avgRating,
      ratingCount: stats.ratingCount,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});
// rating system ended here

/* -------------------- USER LIST ROUTES -------------------- */

// Toggle add/remove from user list
app.post("/api/add-to-list", requireAuth, async (req, res) => {
  const movieId = parseInt(req.body.movieId);
  const userId = req.session.userId;

  if (!movieId || isNaN(movieId))
    return res.status(400).json({ message: "Invalid Movie ID" });

  try {
    // Check if already in list
    const [existing] = await db.query(
      "SELECT id FROM user_lists WHERE user_id = ? AND movie_id = ?",
      [userId, movieId]
    );

    if (existing.length > 0) {
      // Remove from list
      await db.query(
        "DELETE FROM user_lists WHERE user_id = ? AND movie_id = ?",
        [userId, movieId]
      );
      res.json({ success: true, action: "removed" });
    } else {
      // Add to list
      await db.query(
        "INSERT INTO user_lists (user_id, movie_id) VALUES (?, ?)",
        [userId, movieId]
      );
      res.json({ success: true, action: "added" });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Check if movie is in user's list
app.get(
  "/api/check-in-list/:userId/:movieId",
  requireAuth,
  async (req, res) => {
    const userId = parseInt(req.params.userId);
    const movieId = parseInt(req.params.movieId);

    // Ensure user can only check their own list
    if (userId !== req.session.userId) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    try {
      const [rows] = await db.query(
        "SELECT id FROM user_lists WHERE user_id = ? AND movie_id = ?",
        [userId, movieId]
      );
      res.json({ inList: rows.length > 0 });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// Get user's list
app.get("/api/user-list/:userId", requireAuth, async (req, res) => {
  const { userId } = req.params;

  // Ensure user can only access their own list
  if (parseInt(userId) !== req.session.userId) {
    return res.status(403).json({ message: "Unauthorized" });
  }

  try {
    const [rows] = await db.query(
      `SELECT m.* FROM user_lists ul
       JOIN movies m ON ul.movie_id = m.id
       WHERE ul.user_id = ?
       ORDER BY ul.added_at DESC`,
      [userId]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

/* -------------------- USER PROFILE ROUTES -------------------- */

// Get user profile
app.get("/api/user/profile", requireAuth, async (req, res) => {
  const userId = req.session.userId;

  try {
    const [rows] = await db.query(
      "SELECT id, email, display_name, bio, avatar_url, created_at FROM users WHERE id = ?",
      [userId]
    );

    if (!rows.length) {
      return res.status(404).json({ message: "User not found" });
    }

    const user = rows[0];
    res.json({
      profile: {
        id: user.id,
        email: user.email,
        displayName: user.display_name || user.email.split("@")[0],
        bio: user.bio || "",
        avatarUrl: user.avatar_url || "/Images/pp.jpg",
        memberSince: user.created_at,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Update user profile
app.post(
  "/api/user/profile/update",
  requireAuth,
  upload.single("avatarFile"),
  async (req, res) => {
    const userId = req.session.userId;
    const { displayName, bio, avatarUrl } = req.body;

    console.log("Profile update request:");
    console.log("Session userId:", userId);
    console.log("Body:", req.body);
    console.log("File:", req.file);

    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    try {
      let avatarPath = avatarUrl || null;

      // If a file was uploaded, use the uploaded file path
      if (req.file) {
        avatarPath = `/uploads/${req.file.filename}`;
      }

      console.log("Updating profile for userId:", userId, "with data:", {
        displayName,
        bio,
        avatarPath,
      });

      const result = await db.query(
        "UPDATE users SET display_name = ?, bio = ?, avatar_url = ? WHERE id = ?",
        [displayName, bio, avatarPath, userId]
      );

      console.log("Update result:", result);

      res.json({ success: true, message: "Profile updated successfully" });
    } catch (err) {
      console.error("Profile update error:", err);
      res.status(500).json({ message: "Failed to update profile" });
    }
  }
);

// Change user password
app.post("/api/user/change-password", requireAuth, async (req, res) => {
  const userId = req.session.userId;
  const { currentPassword, newPassword } = req.body;

  try {
    // Get current user data
    const [users] = await db.query(
      "SELECT password_hash FROM users WHERE id = ?",
      [userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    const user = users[0];

    // Verify current password
    const isValidPassword = await bcrypt.compare(
      currentPassword,
      user.password_hash
    );
    if (!isValidPassword) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update password
    await db.query("UPDATE users SET password_hash = ? WHERE id = ?", [
      hashedPassword,
      userId,
    ]);

    res.json({ message: "Password changed successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to change password" });
  }
});

// Delete user account
app.delete("/api/user/delete-account", requireAuth, async (req, res) => {
  const userId = req.session.userId;
  const { password } = req.body;

  try {
    // Get user data for password verification
    const [users] = await db.query(
      "SELECT password_hash FROM users WHERE id = ?",
      [userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    const user = users[0];

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(400).json({ message: "Password is incorrect" });
    }

    // Delete user data (you might want to implement soft delete or archive instead)
    // Delete from user_lists first (foreign key constraint)
    await db.query("DELETE FROM user_lists WHERE user_id = ?", [userId]);

    // Delete user account
    await db.query("DELETE FROM users WHERE id = ?", [userId]);

    res.json({ message: "Account deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to delete account" });
  }
});

/* -------------------- WATCHLIST ROUTES -------------------- */

// Get user's watchlist
app.get("/api/watchlist", requireAuth, async (req, res) => {
  const userId = req.session.userId;

  try {
    const [rows] = await db.query(
      `SELECT m.id as item_id, m.type as item_type, ul.added_at
       FROM user_lists ul
       JOIN movies m ON ul.movie_id = m.id
       WHERE ul.user_id = ?
       ORDER BY ul.added_at DESC`,
      [userId]
    );

    res.json({ watchlist: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Remove from watchlist
app.post("/api/watchlist/remove", requireAuth, async (req, res) => {
  const userId = req.session.userId;
  const { itemId, itemType } = req.body;

  try {
    // For now, assuming all items are movies (since we only have movies in user_lists)
    await db.query(
      "DELETE FROM user_lists WHERE user_id = ? AND movie_id = ?",
      [userId, itemId]
    );

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to remove from watchlist" });
  }
});

/* -------------------- WATCH HISTORY ROUTES -------------------- */

// Get user's watch history
app.get("/api/watch-history", requireAuth, async (req, res) => {
  const userId = req.session.userId;

  try {
    // For now, we'll simulate watch history since we don't have a watch_history table
    // In a real implementation, you'd have a watch_history table tracking what users watched
    const watchHistory = [];

    res.json({ watchHistory });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

/* -------------------- ADMIN ROUTES -------------------- */

// Check if user is admin
app.get("/api/admin/check", requireAuth, async (req, res) => {
  const userId = req.session.userId;

  try {
    const [rows] = await db.query("SELECT role FROM users WHERE id = ?", [
      userId,
    ]);

    if (!rows.length) {
      return res.json({ isAdmin: false });
    }

    const role = rows[0].role;
    const isAdmin = role === "admin" || role === "superadmin";
    res.json({ isAdmin, role });
  } catch (err) {
    console.error(err);
    res.json({ isAdmin: false });
  }
});

// Get all users
app.get("/api/admin/users", requireAdmin, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, email, display_name, role, created_at FROM users ORDER BY id"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Add new user
app.post("/api/admin/users", requireAdmin, async (req, res) => {
  const { email, password, display_name, role } = req.body;

  // Validate role permissions
  if (req.userRole === "admin" && role === "superadmin") {
    return res
      .status(403)
      .json({ message: "Admins cannot create superadmin accounts" });
  }

  try {
    // Check if email exists
    const [existing] = await db.query("SELECT id FROM users WHERE email = ?", [
      email,
    ]);
    if (existing.length) {
      return res.status(400).json({ message: "Email already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await db.query(
      "INSERT INTO users (email, password_hash, display_name, role) VALUES (?, ?, ?, ?)",
      [email, hashedPassword, display_name, role]
    );
    res.json({ message: "User created successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Delete user
app.delete("/api/admin/users/:id", requireAdmin, async (req, res) => {
  const userId = parseInt(req.params.id);
  const currentUserId = req.session.userId;

  try {
    const [userRows] = await db.query("SELECT role FROM users WHERE id = ?", [
      userId,
    ]);
    if (!userRows.length) {
      return res.status(404).json({ message: "User not found" });
    }

    const targetRole = userRows[0].role;

    // Permission checks
    if (req.userRole === "admin" && targetRole === "superadmin") {
      return res
        .status(403)
        .json({ message: "Admins cannot delete superadmin accounts" });
    }

    if (userId === currentUserId) {
      return res
        .status(400)
        .json({ message: "Cannot delete your own account" });
    }

    await db.query("DELETE FROM users WHERE id = ?", [userId]);
    res.json({ message: "User deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Change user role
app.put("/api/admin/users/:id/role", requireAdmin, async (req, res) => {
  const userId = parseInt(req.params.id);
  const { role } = req.body;
  const currentUserId = req.session.userId;

  // Validate role
  if (!["user", "admin", "superadmin"].includes(role)) {
    return res.status(400).json({ message: "Invalid role" });
  }

  // Permission checks
  if (req.userRole === "admin" && role === "superadmin") {
    return res
      .status(403)
      .json({ message: "Admins cannot assign superadmin role" });
  }

  if (userId === currentUserId && req.userRole !== "superadmin") {
    return res.status(400).json({ message: "Cannot change your own role" });
  }

  try {
    const [userRows] = await db.query("SELECT role FROM users WHERE id = ?", [
      userId,
    ]);
    if (!userRows.length) {
      return res.status(404).json({ message: "User not found" });
    }

    const currentRole = userRows[0].role;

    // Additional permission check
    if (req.userRole === "admin" && currentRole === "superadmin") {
      return res
        .status(403)
        .json({ message: "Admins cannot modify superadmin roles" });
    }

    await db.query("UPDATE users SET role = ? WHERE id = ?", [role, userId]);
    res.json({ message: "Role updated successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Get all movies/series
app.get("/api/admin/movies", requireAdmin, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, slug, title, type, year, genre FROM movies ORDER BY id"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Get single movie/series
app.get("/api/admin/movies/:id", requireAdmin, async (req, res) => {
  const movieId = parseInt(req.params.id);
  try {
    const [rows] = await db.query("SELECT * FROM movies WHERE id = ?", [
      movieId,
    ]);
    if (!rows.length) {
      return res.status(404).json({ message: "Content not found" });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Add new movie/series
app.post("/api/admin/movies", requireAdmin, async (req, res) => {
  const {
    slug,
    title,
    description,
    year,
    type,
    duration,
    genre,
    poster_url,
    trailer_url,
    seasons,
  } = req.body;

  try {
    // Check if slug exists
    const [existing] = await db.query("SELECT id FROM movies WHERE slug = ?", [
      slug,
    ]);
    if (existing.length) {
      return res.status(400).json({ message: "Slug already exists" });
    }

    await db.query(
      "INSERT INTO movies (slug, title, description, year, type, duration, genre, poster_url, trailer_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        slug,
        title,
        description,
        year,
        type,
        duration,
        genre,
        poster_url,
        trailer_url,
      ]
    );

    // If series, add seasons and episodes
    if (type === "series" && seasons && seasons.length > 0) {
      const [movieResult] = await db.query(
        "SELECT LAST_INSERT_ID() as movieId"
      );
      const movieId = movieResult[0].movieId;

      for (const season of seasons) {
        await db.query(
          "INSERT INTO seasons (series_id, season_number, title, description, trailer_url, year) VALUES (?, ?, ?, ?, ?, ?)",
          [
            movieId,
            season.season_number,
            season.title,
            season.description,
            season.trailer_url,
            season.year,
          ]
        );

        if (season.episodes && season.episodes.length > 0) {
          const [seasonResult] = await db.query(
            "SELECT LAST_INSERT_ID() as seasonId"
          );
          const seasonId = seasonResult[0].seasonId;

          for (const episode of season.episodes) {
            await db.query(
              "INSERT INTO episodes (season_id, episode_number, title, description, duration, video_url) VALUES (?, ?, ?, ?, ?, ?)",
              [
                seasonId,
                episode.episode_number,
                episode.title,
                episode.description,
                episode.duration,
                episode.video_url,
              ]
            );
          }
        }
      }
    }

    res.json({ message: "Content created successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Update movie/series
app.put("/api/admin/movies/:id", requireAdmin, async (req, res) => {
  const movieId = parseInt(req.params.id);
  const {
    slug,
    title,
    description,
    year,
    type,
    duration,
    genre,
    poster_url,
    trailer_url,
    seasons,
  } = req.body;

  try {
    // Check if slug exists for another movie
    const [existing] = await db.query(
      "SELECT id FROM movies WHERE slug = ? AND id != ?",
      [slug, movieId]
    );
    if (existing.length) {
      return res.status(400).json({ message: "Slug already exists" });
    }

    await db.query(
      "UPDATE movies SET slug = ?, title = ?, description = ?, year = ?, type = ?, duration = ?, genre = ?, poster_url = ?, trailer_url = ? WHERE id = ?",
      [
        slug,
        title,
        description,
        year,
        type,
        duration,
        genre,
        poster_url,
        trailer_url,
        movieId,
      ]
    );

    // If this is a series, update seasons and episodes
    if (type === "series" && seasons) {
      // Delete existing seasons and episodes
      await db.query(
        "DELETE FROM episodes WHERE season_id IN (SELECT id FROM seasons WHERE series_id = ?)",
        [movieId]
      );
      await db.query("DELETE FROM seasons WHERE series_id = ?", [movieId]);

      // Insert new seasons and episodes
      for (const season of seasons) {
        const [seasonResult] = await db.query(
          "INSERT INTO seasons (series_id, season_number, title, description, year, trailer_url) VALUES (?, ?, ?, ?, ?, ?)",
          [
            movieId,
            season.season_number,
            season.title,
            season.description,
            season.year,
            season.trailer_url,
          ]
        );
        const seasonId = seasonResult.insertId;

        for (const episode of season.episodes) {
          await db.query(
            "INSERT INTO episodes (season_id, episode_number, title, description, duration, video_url) VALUES (?, ?, ?, ?, ?, ?)",
            [
              seasonId,
              episode.episode_number,
              episode.title,
              episode.description,
              episode.duration,
              episode.video_url,
            ]
          );
        }
      }
    }

    res.json({ message: "Content updated successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Delete movie/series
app.delete("/api/admin/movies/:id", requireAdmin, async (req, res) => {
  const movieId = parseInt(req.params.id);

  try {
    await db.query("DELETE FROM movies WHERE id = ?", [movieId]);
    res.json({ message: "Content deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Legacy alias for older frontend pages that request /api/movie/:slug
app.get("/api/movie/:slug", async (req, res) => {
  const { slug } = req.params;
  try {
    const [rows] = await db.query("SELECT * FROM movies WHERE slug = ?", [
      slug,
    ]);
    if (!rows.length)
      return res.status(404).json({ message: "Movie not found" });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Dedicated large-player page for a given movie slug
app.get("/play/:slug", async (req, res) => {
  const { slug } = req.params;
  try {
    const [rows] = await db.query("SELECT * FROM movies WHERE slug = ?", [
      slug,
    ]);
    if (!rows.length) return res.status(404).send("Movie not found");
    const movie = rows[0];

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Watch - ${escapeHtml(movie.title || "")}</title>
  <style>
    html,body { height:100%; margin:0; background:black; }
    .player { width:100vw; height:100vh; display:flex; align-items:center; justify-content:center; }
    video { width:100%; height:100%; object-fit:contain; background:black; }
    .back { position:fixed; left:16px; top:16px; z-index:10; color:#fff; background:rgba(0,0,0,0.5); padding:8px 12px; border-radius:6px; text-decoration:none }
  </style>
</head>
<body>
  <a class="back" href="/html/movies.html">← Back</a>
  <div class="player">
    <video id="player" controls autoplay>
      <source src="${escapeHtml(movie.trailer_url || "")}" type="video/mp4">
      Your browser does not support the video tag.
    </video>
  </div>
  <script>
    // try to play; browsers allow this since it follows a user click that navigated here
    const v = document.getElementById('player');
    v.play().catch(()=>{});
  </script>
</body>
</html>`;

    res.send(html);
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// Dedicated large-player page for a given episode id
app.get("/play-episode/:episodeId", async (req, res) => {
  const { episodeId } = req.params;
  try {
    const [rows] = await db.query("SELECT * FROM episodes WHERE id = ?", [
      episodeId,
    ]);
    if (!rows.length) return res.status(404).send("Episode not found");
    const episode = rows[0];

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Watch - ${escapeHtml(episode.title || "")}</title>
  <style>
    html,body { height:100%; margin:0; background:black; }
    .player { width:100vw; height:100vh; display:flex; align-items:center; justify-content:center; }
    video { width:100%; height:100%; object-fit:contain; background:black; }
    .back { position:fixed; left:16px; top:16px; z-index:10; color:#fff; background:rgba(0,0,0,0.5); padding:8px 12px; border-radius:6px; text-decoration:none }
  </style>
</head>
<body>
  <a class="back" href="javascript:history.back()">← Back</a>
  <div class="player">
    <video id="player" controls autoplay>
      <source src="${escapeHtml(episode.video_url || "")}" type="video/mp4">
      Your browser does not support the video tag.
    </video>
  </div>
  <script>
    // try to play; browsers allow this since it follows a user click that navigated here
    const v = document.getElementById('player');
    v.play().catch(()=>{});
  </script>
</body>
</html>`;

    res.send(html);
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
