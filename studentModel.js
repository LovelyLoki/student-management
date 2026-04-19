'use strict';
const { pool } = require('../config/database');

/**
 * StudentModel — all raw SQL lives here (Data Layer).
 * All queries use parameterized placeholders to prevent SQL injection.
 */
class StudentModel {

  // ── helpers ────────────────────────────────────────────────────────────────

  static #ALLOWED_SORT_COLS = new Set([
    'student_id','first_name','last_name','email','status','gpa',
    'enrollment_year','department_id','created_at',
  ]);

  static #sanitizeSort(col, dir) {
    const safeCol = this.#ALLOWED_SORT_COLS.has(col) ? col : 'last_name';
    const safeDir = dir?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    return { col: safeCol, dir: safeDir };
  }

  // ── READ ───────────────────────────────────────────────────────────────────

  /**
   * Paginated, searchable, sortable student list with department join.
   */
  static async findAll({ search = '', status = '', departmentId = '', sortBy = 'last_name', sortDir = 'ASC', page = 1, limit = 15 } = {}) {
    const { col, dir } = this.#sanitizeSort(sortBy, sortDir);
    const offset = (Math.max(1, page) - 1) * limit;

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push(`(s.first_name LIKE ? OR s.last_name LIKE ? OR s.email LIKE ? OR s.student_id LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (status) {
      conditions.push(`s.status = ?`);
      params.push(status);
    }
    if (departmentId) {
      conditions.push(`s.department_id = ?`);
      params.push(departmentId);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `SELECT s.id, s.student_id, s.first_name, s.last_name, s.email, s.phone,
              s.gender, s.status, s.gpa, s.enrollment_year, s.created_at,
              d.name AS department_name, d.code AS department_code
       FROM students s
       LEFT JOIN departments d ON s.department_id = d.id
       ${where}
       ORDER BY s.${col} ${dir}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM students s ${where}`,
      params
    );

    return { data: rows, total, page, limit, pages: Math.ceil(total / limit) };
  }

  /**
   * Full student detail with enrollments.
   */
  static async findById(id) {
    const [[student]] = await pool.query(
      `SELECT s.*, d.name AS department_name, d.code AS department_code
       FROM students s
       LEFT JOIN departments d ON s.department_id = d.id
       WHERE s.id = ?`,
      [id]
    );
    if (!student) return null;

    const [enrollments] = await pool.query(
      `SELECT e.*, c.course_code, c.title AS course_title, c.credits
       FROM enrollments e
       JOIN courses c ON e.course_id = c.id
       WHERE e.student_id = ?
       ORDER BY e.year DESC, e.semester`,
      [id]
    );

    return { ...student, enrollments };
  }

  static async findByStudentId(studentId) {
    const [[row]] = await pool.query(
      `SELECT id FROM students WHERE student_id = ?`, [studentId]
    );
    return row || null;
  }

  static async findByEmail(email, excludeId = null) {
    const params = [email];
    const exclude = excludeId ? `AND id != ?` : '';
    if (excludeId) params.push(excludeId);
    const [[row]] = await pool.query(
      `SELECT id FROM students WHERE email = ? ${exclude}`, params
    );
    return row || null;
  }

  // ── CREATE ─────────────────────────────────────────────────────────────────

  static async create(data) {
    const {
      student_id, first_name, last_name, email, phone,
      date_of_birth, gender, address, city, state, postal_code,
      department_id, enrollment_year, status, gpa,
    } = data;

    const [result] = await pool.query(
      `INSERT INTO students
        (student_id, first_name, last_name, email, phone, date_of_birth,
         gender, address, city, state, postal_code,
         department_id, enrollment_year, status, gpa)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [student_id, first_name, last_name, email, phone || null,
       date_of_birth || null, gender,
       address || null, city || null, state || null, postal_code || null,
       department_id || null, enrollment_year || null,
       status || 'Active', gpa || null]
    );
    return this.findById(result.insertId);
  }

  // ── UPDATE ─────────────────────────────────────────────────────────────────

  static async update(id, data) {
    const fields = [];
    const values = [];

    const allowed = [
      'first_name','last_name','email','phone','date_of_birth',
      'gender','address','city','state','postal_code',
      'department_id','enrollment_year','status','gpa',
    ];

    for (const key of allowed) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(data[key] === '' ? null : data[key]);
      }
    }
    if (!fields.length) return this.findById(id);

    values.push(id);
    await pool.query(
      `UPDATE students SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    return this.findById(id);
  }

  // ── DELETE ─────────────────────────────────────────────────────────────────

  static async delete(id) {
    // enrollments cascade automatically via FK
    const [result] = await pool.query(`DELETE FROM students WHERE id = ?`, [id]);
    return result.affectedRows > 0;
  }

  // ── STATS ──────────────────────────────────────────────────────────────────

  static async getStats() {
    const [[counts]] = await pool.query(
      `SELECT
         COUNT(*)                                         AS total,
         SUM(status = 'Active')                           AS active,
         SUM(status = 'Inactive')                         AS inactive,
         SUM(status = 'Graduated')                        AS graduated,
         SUM(status = 'Suspended')                        AS suspended,
         ROUND(AVG(gpa), 2)                               AS avg_gpa,
         SUM(enrollment_year = YEAR(CURDATE()))           AS new_this_year
       FROM students`
    );

    const [byDept] = await pool.query(
      `SELECT d.name AS department, COUNT(s.id) AS count
       FROM departments d
       LEFT JOIN students s ON s.department_id = d.id
       GROUP BY d.id, d.name
       ORDER BY count DESC`
    );

    return { ...counts, by_department: byDept };
  }
}

module.exports = StudentModel;
