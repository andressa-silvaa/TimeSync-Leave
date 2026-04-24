require('reflect-metadata');
require('dotenv').config();

const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('./app.module');

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const port = Number(process.env.PORT || 3000);

  await app.listen(port);
  return app;
}

if (require.main === module) {
  bootstrap();
}

module.exports = {
  bootstrap,
};
