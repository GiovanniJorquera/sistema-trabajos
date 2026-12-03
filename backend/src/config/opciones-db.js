module.exports = function opcionesDb(env = process.env) {
    const options = {
        host: env.DB_HOST,
        port: Number(env.DB_PORT || 3306),
        user: env.DB_USER,
        password: env.DB_PASSWORD,
        database: env.DB_NAME
    };
    if (env.DB_SSL === "true") {
        options.ssl = { rejectUnauthorized: true };
        if (env.DB_SSL_CA) options.ssl.ca = env.DB_SSL_CA.replace(/\\n/g, "\n");
    }
    return options;
};
