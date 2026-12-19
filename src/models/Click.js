const { Schema, model } = require('mongoose');

// Colección aparte (no un array dentro de Link): los documentos de Link no crecen sin límite.
const clickSchema = new Schema({
  link: { type: Schema.Types.ObjectId, ref: 'Link', required: true },
  source: { type: String, enum: ['link', 'qr'], required: true },
  at: { type: Date, default: Date.now },
});
clickSchema.index({ link: 1, at: -1 });

module.exports = model('Click', clickSchema);
