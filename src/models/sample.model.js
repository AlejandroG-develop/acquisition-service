const mongoose = require('mongoose');

// Orden acordado en el contrato:
// [consumo_t, consumo_t-1, consumo_t-2, hora, dia_semana, mes, dia_mes]
const FEATURE_COUNT = 7;

const SampleSchema = new mongoose.Schema({
    // Vector de features (sin normalizar)
    features: {
        type: [Number],
        required: true,
        validate: {
            validator: v => Array.isArray(v) && v.length === FEATURE_COUNT,
            message: `features debe tener ${FEATURE_COUNT} valores`
        }
    },
    featureCount: {
        type: Number,
        required: true,
        default: FEATURE_COUNT
    },
    // Trazabilidad: de dónde salen los datos
    source: {
        type: String,
        default: 'kunna'
    },
    // Instante de la última medida usada (consumo_t)
    measuredAt: {
        type: Date
    }
}, {
    // createdAt / updatedAt automáticos
    timestamps: true,
    // El contrato habla de la colección prepared_samples
    collection: 'prepared_samples'
});

module.exports = mongoose.model('Sample', SampleSchema);
module.exports.FEATURE_COUNT = FEATURE_COUNT;
