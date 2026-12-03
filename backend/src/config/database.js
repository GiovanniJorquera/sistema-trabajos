const mysql = require("mysql2/promise");
require("dotenv").config();

const opcionesDb = require("./opciones-db");

const pool = mysql.createPool({
    ...opcionesDb(),

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

module.exports = pool;