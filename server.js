const express = require("express");
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const SECRET = process.env.JWT_SECRET || "cambia-este-secreto";
const db = new Database(process.env.DB_PATH || "profesores.db");
db.pragma("foreign_keys = ON");
db.exec(`
CREATE TABLE IF NOT EXISTS usuarios(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT UNIQUE NOT NULL, hash TEXT NOT NULL, nombre TEXT NOT NULL,
  rol TEXT NOT NULL CHECK(rol IN ('alumno','profesor')),
  materia TEXT, disponible INTEGER NOT NULL DEFAULT 0,
  foto BLOB, foto_ts INTEGER);
CREATE TABLE IF NOT EXISTS horarios(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profesor_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  dia INTEGER NOT NULL, inicio TEXT NOT NULL, fin TEXT NOT NULL, clase TEXT NOT NULL);`);

require("./seed")(db);

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname + "/public"));

const auth = (rol) => (req, res, next) => {
  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    req.u = jwt.verify(token, SECRET);
    if (rol && req.u.rol !== rol) return res.status(403).json({ error: "Sin permiso." });
    next();
  } catch { res.status(401).json({ error: "Tu sesión expiró. Inicia sesión de nuevo." }); }
};
const horarios = (id) => db.prepare("SELECT id,dia,inicio,fin,clase FROM horarios WHERE profesor_id=? ORDER BY dia,inicio").all(id);
const perfil = (p) => ({ id: p.id, nombre: p.nombre, materia: p.materia, disponible: !!p.disponible, foto_ts: p.foto_ts, horario: horarios(p.id) });
const COLS = "id,nombre,materia,disponible,foto_ts";

app.post("/api/registro", (req, res) => {
  const { usuario, password, nombre, rol, materia, codigo } = req.body || {};
  if (!usuario || usuario.length < 3 || !password || password.length < 6 || !nombre)
    return res.status(400).json({ error: "Completa los campos. La contraseña necesita 6 caracteres o más." });
  if (!["alumno", "profesor"].includes(rol)) return res.status(400).json({ error: "Tipo de cuenta no válido." });
  if (rol === "profesor") {
    if (!materia) return res.status(400).json({ error: "Escribe la materia que impartes." });
    if (process.env.CODIGO_PROFESOR && codigo !== process.env.CODIGO_PROFESOR)
      return res.status(403).json({ error: "Código de profesor incorrecto." });
  }
  try {
    db.prepare("INSERT INTO usuarios(usuario,hash,nombre,rol,materia) VALUES(?,?,?,?,?)")
      .run(usuario.toLowerCase().trim(), bcrypt.hashSync(password, 10), nombre.trim(), rol, rol === "profesor" ? materia.trim() : null);
    res.json({ ok: true });
  } catch { res.status(409).json({ error: "Ese usuario ya existe. Elige otro." }); }
});

app.post("/api/login", (req, res) => {
  const { usuario, password } = req.body || {};
  const u = db.prepare("SELECT * FROM usuarios WHERE usuario=?").get(String(usuario || "").toLowerCase().trim());
  if (!u || !bcrypt.compareSync(String(password || ""), u.hash))
    return res.status(401).json({ error: "Usuario o contraseña incorrectos." });
  const token = jwt.sign({ id: u.id, rol: u.rol }, SECRET, { expiresIn: "7d" });
  res.json({ token, user: { id: u.id, nombre: u.nombre, rol: u.rol, materia: u.materia } });
});

app.get("/api/profesores", auth(), (req, res) => {
  res.json(db.prepare(`SELECT ${COLS} FROM usuarios WHERE rol='profesor' ORDER BY nombre`).all().map(perfil));
});

app.get("/api/yo", auth("profesor"), (req, res) => {
  res.json(perfil(db.prepare(`SELECT ${COLS} FROM usuarios WHERE id=?`).get(req.u.id)));
});

// Foto de perfil: se sirve como imagen para poder usarla en <img>
app.get("/foto/:id", (req, res) => {
  const r = db.prepare("SELECT foto FROM usuarios WHERE id=?").get(req.params.id);
  if (!r || !r.foto) return res.status(404).end();
  res.set("Cache-Control", "public, max-age=86400").type("image/jpeg").send(r.foto);
});
app.put("/api/yo/foto", auth("profesor"), (req, res) => {
  const m = /^data:image\/jpeg;base64,(.+)$/.exec((req.body && req.body.foto) || "");
  const buf = m && Buffer.from(m[1], "base64");
  if (!buf || buf.length > 400000) return res.status(400).json({ error: "La foto no es válida o pesa demasiado." });
  db.prepare("UPDATE usuarios SET foto=?, foto_ts=? WHERE id=?").run(buf, Date.now(), req.u.id);
  res.json({ ok: true });
});

app.put("/api/yo/disponibilidad", auth("profesor"), (req, res) => {
  const d = req.body && req.body.disponible ? 1 : 0;
  db.prepare("UPDATE usuarios SET disponible=? WHERE id=?").run(d, req.u.id);
  res.json({ disponible: !!d });
});

app.post("/api/yo/horario", auth("profesor"), (req, res) => {
  const { dia, inicio, fin } = req.body || {};
  const clase = String((req.body && req.body.clase) || "").trim().slice(0, 60);
  const hora = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!(dia >= 1 && dia <= 5) || !hora.test(inicio) || !hora.test(fin) || inicio >= fin || !clase)
    return res.status(400).json({ error: "Escribe la clase, elige el día y revisa que la hora de inicio sea anterior a la de fin." });
  if (db.prepare("SELECT 1 FROM horarios WHERE profesor_id=? AND dia=? AND inicio<? AND fin>?").get(req.u.id, dia, fin, inicio))
    return res.status(409).json({ error: "Ese horario se empalma con otro que ya agregaste." });
  db.prepare("INSERT INTO horarios(profesor_id,dia,inicio,fin,clase) VALUES(?,?,?,?,?)").run(req.u.id, dia, inicio, fin, clase);
  res.json(horarios(req.u.id));
});

app.delete("/api/yo/horario/:id", auth("profesor"), (req, res) => {
  db.prepare("DELETE FROM horarios WHERE id=? AND profesor_id=?").run(req.params.id, req.u.id);
  res.json(horarios(req.u.id));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Servidor en http://localhost:" + PORT));
