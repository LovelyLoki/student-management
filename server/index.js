const express = require("express");
const mysql = require("mysql2/promise");
if (process.env.NODE_ENV !== "production") {
  require("dotenv").config();
}
console.log("DB_HOST:", process.env.DB_HOST);
const path = require("path");
const jwt = require("jsonwebtoken");

const app = express();
app.use(express.json());

// Serve frontend
app.use(express.static(path.join(__dirname, "../public")));

// DB connection
const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT,
  ssl: {
    rejectUnauthorized: false
  }
});

// =======================
// 🔐 SIMPLE LOGIN (JWT)
// =======================
app.post("/api/login", (req, res) => {
  const { username, password } = req.body;

  if (username === "admin" && password === "1234") {
    const token = jwt.sign({ user: username }, "secretkey", {
      expiresIn: "1h",
    });

    return res.json({ token });
  }

  res.status(401).json({ error: "Invalid credentials" });
});

// =======================
// 📘 STUDENT APIs
// =======================

// ✅ GET all students
app.get("/api/students", async (req, res) => {
  const [rows] = await db.query("SELECT * FROM students");
  res.json(rows);
});

// ✅ ADD student
app.post("/api/students", async (req, res) => {
  try {
    const { student_id, first_name, last_name, email } = req.body;

    await db.query(
      "INSERT INTO students (student_id, first_name, last_name, email) VALUES (?, ?, ?, ?)",
      [student_id, first_name, last_name, email]
    );

    res.json({ message: "Student added" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ✅ UPDATE student
app.put("/api/students/:id", async (req, res) => {
  try {
    const { student_id, first_name, last_name, email } = req.body;

    await db.query(
      "UPDATE students SET student_id=?, first_name=?, last_name=?, email=? WHERE id=?",
      [student_id, first_name, last_name, email, req.params.id]
    );

    res.json({ message: "Student updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ✅ DELETE student
app.delete("/api/students/:id", async (req, res) => {
  try {
    await db.query("DELETE FROM students WHERE id=?", [req.params.id]);
    res.json({ message: "Student deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =======================
// 🚀 START SERVER
// =======================
const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Server running on port ${PORT}`);
});