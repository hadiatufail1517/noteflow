require('dotenv').config();
const { sequelize } = require('./models');
const { createApp } = require('./service-app');

const role = process.env.SERVICE_ROLE || 'notes';
const port = Number(process.env.PORT || 5000);
const app = createApp(role);

async function start() {
  if (role === 'identity') {
    await sequelize.authenticate();
    await sequelize.sync();
  } else {
    let connected = false;
    for (let attempt = 0; attempt < 30 && !connected; attempt += 1) {
      try { await sequelize.authenticate(); connected = true; }
      catch (err) { if (attempt === 29) throw err; await new Promise(resolve => setTimeout(resolve, 2000)); }
    }
  }
  app.listen(port, '0.0.0.0', () => console.log(`${role} service listening on ${port}`));
}

if (require.main === module) start().catch(err => { console.error(`${role} startup failed`, err); process.exit(1); });
module.exports = { app, start };
