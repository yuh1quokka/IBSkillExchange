const { initializeApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

const serviceAccount = require('./ib-skill-exchange-firebase-adminsdk-fbsvc-dd88e22cdf.json');

initializeApp({
  credential: cert(serviceAccount)
});

async function main() {
  const list = await getAuth().listUsers();

  for (const user of list.users) {
    await getAuth().setCustomUserClaims(user.uid, {
      role: 'authenticated'
    });

    console.log(`Updated: ${user.email || user.uid}`);
  }

  console.log('Done!');
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});