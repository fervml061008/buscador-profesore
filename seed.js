// Carga los profesores iniciales la primera vez que arranca el servidor (solo si no hay usuarios).
const bcrypt = require("bcryptjs");
const PASSWORD_INICIAL = process.env.PASSWORD_INICIAL || "profesor123";
const T = "Taller de Cómputo", D = "Diseño y Tecnología";
const HORARIO_VICTOR = [
  [1,"07:00","07:50","Tráf. y Psicología – 6B"],[2,"07:00","07:50",D+" – K9C"],[3,"07:00","07:50",D+" – K9C"],[4,"07:00","07:50",D+" – K9C"],[5,"07:00","07:50",D+" – K9D"],
  [1,"08:10","09:00",D+" – K9D"],[2,"08:10","09:00",D+" – K9D"],[3,"08:10","09:00",D+" – K9E"],[4,"08:10","09:00",D+" – K9E"],[5,"08:10","09:00",D+" – K9F"],
  [1,"09:30","10:20",D+" – 6B"],[2,"09:30","10:20",D+" – K9C"],[5,"09:30","10:20",D+" – K9F"],
  [3,"10:50","11:40",T+" – K10A/K10D"],
  [1,"11:40","12:30","Teorías B2. C – K12B/K12B/K12C/K12D"],[2,"11:40","12:30","Capítulos B2.2 – K12A/K12B/K12C/K12D"],[4,"11:40","12:30","Optativas B2.1 – K11A/K11B/K11C/K11D"],
  [2,"12:30","13:20","Optativas B2.2 – K12A/K12B/K12C/K12D/K12E"],[3,"12:30","13:20","Optativas B2.2 – K12A/K12B/K12C/K12D/K12E"],[4,"12:30","13:20","Optativas B2.2 – K12A/K12B/K12C/K12D/K12E"],[5,"12:30","13:20",T+" – K10C"],
  [1,"13:20","14:10",T+" – K10A/K10D"],[3,"13:20","14:10",T+" – K10B/K10E"],[4,"13:20","14:10",T+" – K10A/K10D"],[5,"13:20","14:10",T+" – K10C"],
  [1,"15:30","16:20",T+" – K10C"],[3,"15:30","16:20",T+" – K10C"],[5,"15:30","16:20",T+" – K10B/K10E"],
  [5,"16:20","17:10",T+" – K10B/K10E"],
  [1,"17:10","18:00",T+" – K10A/K10D"],[4,"17:10","18:00",T+" – K10A/K10D"],
];
const PROFES = [
  ["vnieto","Victor Hugo Nieto",D],["ycelaya","Yersin Celaya",""],["plopez","Patricia Lopez",""],["mmaya","Monica Maya",""],
  ["aplasencia","Aida Plasencia",""],["mosante","Magali Osante",""],["mhernandez","Maricela Hernandez",""],["obonfiglio","Oscar Bonfiglio",""],
];
module.exports = (db) => {
  if (db.prepare("SELECT COUNT(*) AS n FROM usuarios").get().n > 0) return;
  const hash = bcrypt.hashSync(PASSWORD_INICIAL, 10);
  const ins = db.prepare("INSERT INTO usuarios(usuario,hash,nombre,rol,materia) VALUES(?,?,?, 'profesor', ?)");
  const insH = db.prepare("INSERT INTO horarios(profesor_id,dia,inicio,fin,clase) VALUES(?,?,?,?,?)");
  db.transaction(() => {
    for (const [u, n, m] of PROFES) {
      const id = ins.run(u, hash, n, m).lastInsertRowid;
      if (u === "vnieto") HORARIO_VICTOR.forEach(h => insH.run(id, ...h));
    }
  })();
  console.log("Profesores iniciales creados. Contraseña inicial: " + PASSWORD_INICIAL);
};
