require('dotenv').config();
const { sequelize } = require('./models');
const { createApp } = require('./service-app');

const role = process.env.SERVICE_ROLE || 'notes';
const port = Number(process.env.PORT || 5000);
const app = createApp(role);

async function start() {
  for (let attempt = 1; attempt <= 30; attempt++) {
    try {
      await sequelize.authenticate();
      break;
    } catch (error) {
      if (attempt === 30) throw error;
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  if (role === 'identity') await sequelize.sync();
  app.listen(port, '0.0.0.0', () => console.log(`${role} service listening on ${port}`));
}

if (require.main === module) start().catch(err => { console.error(`${role} startup failed`, err); process.exit(1); });
module.exports = { app, start };
