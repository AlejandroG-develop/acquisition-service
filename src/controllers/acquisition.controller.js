const kunnaService = require(
    '../services/kunna.service'
);

const sampleService = require(
    '../services/sample.service'
);

function health(req, res) {

    res.status(200).json({
        status: 'ok',
        service: 'acquisition-service'
    });
}

async function createSample(req, res) {

    try {

        // Adquirir la muestra completa desde KUNNA
        const sampleData = await kunnaService.acquireSample();

        // Almacenar la muestra en MongoDB
        const sample = await sampleService.saveSample(sampleData);

        // Construir la respuesta según el contrato
        res.status(201).json({
            dataId: sample._id,
            features: sample.features,
            featureCount: sample.featureCount,
            createdAt: sample.createdAt
        });

    } catch (error) {

        console.error(error);

        // Códigos de error del contrato
        switch (error.code) {
            case 'UPSTREAM_TIMEOUT':
                return res.status(504).json({ message: error.message });
            case 'UPSTREAM_ERROR':
                return res.status(502).json({ message: error.message });
            default:
                // DB_ERROR, CONFIG_ERROR o cualquier error inesperado
                return res.status(500).json({
                    message: error.message || 'Internal server error'
                });
        }
    }
}

module.exports = {
    health,
    createSample
};
