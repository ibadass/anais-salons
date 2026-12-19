const appDb = db.getSiblingDB('anais_salons');
appDb.createUser({
  user: 'anais_app',
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [{ role: 'readWrite', db: 'anais_salons' }]
});
