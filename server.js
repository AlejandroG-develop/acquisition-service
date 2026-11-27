require('dotenv').config();

const fs = require('fs');
const path = require('path');
const tls = require('tls');

// El servidor de KUNNA no envía el certificado intermedio de su cadena SSL,
// así que fetch() de Node falla con UNABLE_TO_VERIFY_LEAF_SIGNATURE.
// Se añade ese certificado intermedio a los de confianza por defecto.
const KUNNA_CA = path.join(__dirname, 'certs', 'kunna-intermediate.pem');
tls.setDefaultCACertificates([
    ...tls.getCACertificates('default'),
    fs.readFileSync(KUNNA_CA, 'utf8')
]);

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
