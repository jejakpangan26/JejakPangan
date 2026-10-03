// Broker MQTT untuk development, tanpa perlu memasang Mosquitto.
//
//   npm run broker --workspace Backend
//   MQTT_DEV_PORT=1884 npm run broker --workspace Backend   # kalau 1883 terpakai (Git Bash)
//   $env:MQTT_DEV_PORT=1884; npm run broker --workspace Backend   # (PowerShell)
//   node Backend/scripts/dev-broker.mjs --if-free   # dipakai `npm run dev:all`
//
// --if-free: kalau port sudah dipakai (biasanya Mosquitto yang terpasang),
// pakai broker itu dan keluar tanpa error, supaya `npm run dev:all` tetap
// jalan di laptop yang punya Mosquitto maupun yang tidak.
//
// HANYA untuk laptop. Tanpa autentikasi, tanpa TLS, data di memori. Server
// pilot tetap memakai Mosquitto dengan password + ACL (lihat Backend/README.md).
import { createServer } from 'node:net';
import { Aedes } from 'aedes';

const port = Number(process.env.MQTT_DEV_PORT ?? 1883);
const broker = await Aedes.createBroker();
const server = createServer(broker.handle);

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && process.argv.includes('--if-free')) {
    console.log(`Port ${port} sudah dipakai broker lain (Mosquitto?). Backend dan simulator memakai broker itu.`);
    process.exit(0);
  }
  if (err.code === 'EADDRINUSE') {
    console.error(
      [
        `Port ${port} sudah dipakai program lain, kemungkinan Mosquitto.`,
        '- Kalau itu broker MQTT, pakai saja langsung: broker ini tidak perlu dijalankan.',
        '- Kalau tetap butuh broker ini, jalankan di port lain:',
        '    PowerShell: $env:MQTT_DEV_PORT=1884; npm run broker --workspace Backend',
        '    Git Bash  : MQTT_DEV_PORT=1884 npm run broker --workspace Backend',
        '  lalu pakai mqtt://127.0.0.1:1884 sebagai MQTT_URL di Backend/.env dan di terminal simulator.',
      ].join('\n')
    );
    process.exit(1);
  }
  throw err;
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Broker MQTT dev siap di mqtt://127.0.0.1:${port}`);
  console.log(`Isi Backend/.env:  MQTT_URL=mqtt://127.0.0.1:${port}\n`);
});

broker.on('client', (c) => console.log(`+ ${c.id}`));
broker.on('clientDisconnect', (c) => console.log(`- ${c.id}`));
broker.on('publish', (packet, client) => {
  if (!client) return; // pesan internal broker ($SYS)
  const isi = packet.payload.toString('utf8');
  console.log(`[${client.id}] ${packet.topic}${packet.retain ? ' (retained)' : ''}  ${isi.slice(0, 160)}`);
});

const tutup = () => {
  server.close();
  broker.close(() => process.exit(0));
};
process.on('SIGINT', tutup);
process.on('SIGTERM', tutup);
