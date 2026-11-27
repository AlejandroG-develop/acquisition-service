const Sample = require('../models/sample.model');

// Recibe lo que devuelve kunnaService.getFeatures():
// { features: [...7 números], measuredAt: Date }
async function saveSample({ features, measuredAt }) {

    try {
        // TODO 1: Almacenar la muestra en MongoDB.
        const sample = await Sample.create({
            features,
            featureCount: features.length,
            source: 'kunna',
            measuredAt
        });

        // TODO 2: Devolver el documento almacenado.
        return sample;

    } catch (err) {
        const error = new Error(`Error al guardar la muestra: ${err.message}`);
        error.code = 'DB_ERROR';
        throw error;
    }
}

module.exports = {
    saveSample
};
