require("dotenv").config()
// Cargar variables del .env (si existe) antes de cargar los servicios
try {
    process.loadEnvFile();
} catch {
    console.warn('No se encontró .env; se usan las variables del entorno');
}

const mongoose = require('mongoose');
const app = require('./src/app');

const PORT = Number(process.env.PORT || 3001);
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/adquisicion';

async function iniciar() {
    // Conectar a MongoDB
    await mongoose.connect(MONGO_URI);
    console.log('Conexión a la base de datos establecida');

    // Arrancar servidor HTTP
    app.listen(PORT, () => {
        console.log(`Servidor en http://localhost:${PORT}`);
    });
}

iniciar().catch(error => {
    console.error('Error al iniciar el servidor:', error);
    process.exit(1);
});
