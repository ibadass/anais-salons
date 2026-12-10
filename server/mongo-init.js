const appDb = db.getSiblingDB('anais_salons');
appDb.createUser({
  user: 'anais_app',
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [{ role: 'readWrite', db: 'anais_salons' }]
});
appDb.createCollection('states', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['_id', 'revision', 'value', 'updatedAt'],
      properties: {
        _id: { enum: ['itinerary', 'draft', 'lyon-itinerary'] },
        revision: { bsonType: 'string', maxLength: 64 },
        value: { bsonType: ['array', 'object', 'null'] },
        updatedAt: { bsonType: 'date' }
      }
    }
  },
  validationLevel: 'strict',
  validationAction: 'error'
});
