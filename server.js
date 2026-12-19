const { createApp } = require('./app');

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new RangeError('PORT must be an integer between 0 and 65535.');
}

const server = createApp().listen(port, () => {
  const address = server.address();
  console.log(`Inventory API is running at http://localhost:${address.port}`);
});

server.on('error', (error) => {
  console.error('Unable to start the inventory API:', error);
  process.exitCode = 1;
});
