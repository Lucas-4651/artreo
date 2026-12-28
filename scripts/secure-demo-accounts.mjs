#!/usr/bin/env node
/**
 * Sécurise les comptes de démonstration avant l'ouverture publique.
 *
 *   npm run launch:secure                 → simulation (aucune écriture)
 *   npm run launch:secure -- --apply      → applique les changements
 *
 * Actions :
 *   - suspend les comptes visiteurs de démo (et supprime leurs sessions) ;
 *   - remplace le mot de passe des comptes artistes et administrateur de démo
 *     par un mot de passe aléatoire fort et supprime leurs sessions ;
 *   - conserve les œuvres de démo et les pages artistes publiques ;
 *   - écrit les nouveaux identifiants dans backups/launch-credentials-*.txt
 *     (permissions 600, dossier ignoré par Git).
 *
 * L'administrateur peut définir son propre mot de passe avec la variable
 * d'environnement NEW_ADMIN_PASSWORD (12 caractères minimum).
 *
 * Pense à passer SEED_ON_BOOT=0 sur l'hébergeur après ce script.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Les variables d'environnement sont chargées par le script npm (--env-file).
process.env.NODE_ENV = process.env.NODE_ENV || 'production';
const { q, initDb, closeDb, describeDb } = await import('../src/db.js');
const { hashPassword } = await import('../src/auth.js');

const APPLY = process.argv.includes('--apply');

const DEMO_ACCOUNTS = {
  admin: 'admin@artreo.mg',
  artists: ['soa@artreo.mg', 'tovo@artreo.mg', 'miora@artreo.mg', 'faly@artreo.mg'],
  visitors: ['hery@artreo.mg', 'nadia@artreo.mg'],
};

const randomPassword = () => crypto.randomBytes(18).toString('base64url'); // 24 caractères

const requestedAdminPassword = process.env.NEW_ADMIN_PASSWORD || '';
if (requestedAdminPassword && requestedAdminPassword.length < 12) {
  console.error('NEW_ADMIN_PASSWORD doit contenir au moins 12 caractères.');
  process.exit(1);
}

const emailList = [DEMO_ACCOUNTS.admin, ...DEMO_ACCOUNTS.artists, ...DEMO_ACCOUNTS.visitors];

const run = async () => {
  await initDb();
  console.log(`Base : ${describeDb()}`);
  console.log(APPLY ? 'Mode : APPLICATION RÉELLE\n' : 'Mode : simulation (ajoute --apply pour appliquer)\n');

  const placeholders = emailList.map(() => '?').join(', ');
  const users = await q.all(
    `SELECT id, name, email, role, status FROM users WHERE email IN (${placeholders}) ORDER BY email`,
    ...emailList,
  );

  if (users.length === 0) {
    console.log('Aucun compte de démonstration trouvé dans cette base.');
    return;
  }

  const credentials = [];
  let changed = 0;

  for (const user of users) {
    const isVisitor = DEMO_ACCOUNTS.visitors.includes(user.email);
    const isAdmin = user.email === DEMO_ACCOUNTS.admin;

    if (isVisitor) {
      console.log(`- ${user.email} (${user.role}, ${user.status}) → suspension + sessions supprimées`);
      if (APPLY) {
        await q.run("UPDATE users SET status = 'suspended', updated_at = NOW() WHERE id = ?", user.id);
        await q.run('DELETE FROM sessions WHERE user_id = ?', user.id);
        changed += 1;
      }
      continue;
    }

    const password = isAdmin && requestedAdminPassword ? requestedAdminPassword : randomPassword();
    console.log(`- ${user.email} (${user.role}, ${user.status}) → mot de passe régénéré + sessions supprimées`);
    credentials.push({ email: user.email, role: user.role, password });
    if (APPLY) {
      await q.run(
        'UPDATE users SET password_hash = ?, status = ?, updated_at = NOW() WHERE id = ?',
        hashPassword(password),
        'active',
        user.id,
      );
      await q.run('DELETE FROM sessions WHERE user_id = ?', user.id);
      changed += 1;
    }
  }

  if (!APPLY) {
    console.log('\nSimulation terminée. Relance avec --apply pour modifier la base.');
    return;
  }

  const dir = path.resolve(process.cwd(), 'backups');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const target = path.join(dir, `launch-credentials-${stamp}.txt`);
  const lines = [
    "Art'reo — identifiants de lancement générés le " + new Date().toISOString(),
    '',
    'Conserve ce fichier dans un gestionnaire de mots de passe puis supprime-le.',
    'Les comptes visiteurs de démo ont été suspendus.',
    '',
  ];
  for (const c of credentials) {
    lines.push(`${c.role.toUpperCase()} ${c.email} : ${c.password}`);
  }
  lines.push('');
  fs.writeFileSync(target, lines.join('\n'), { mode: 0o600 });
  fs.chmodSync(target, 0o600);

  console.log(`\n${changed} compte(s) mis à jour.`);
  console.log(`Identifiants écrits dans : ${target} (ne pas committer, supprimer après transfert)`);
};

run()
  .catch((error) => {
    console.error('[launch:secure] échec', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb().catch(() => {});
  });
