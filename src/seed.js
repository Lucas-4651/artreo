'use strict';

/**
 * Jeu de données de démonstration pour Art'reo.
 *
 *   npm run db:seed          ajoute les données si la base est vide
 *   npm run db:reset         efface tout puis réinsère
 *
 * Le mot de passe est un secret de développement uniquement.
 * Définis SEED_PASSWORD dans l'environnement pour le changer.
 */

const { q, initDb, closeDb } = require('./db');
const { hashPassword } = require('./auth');
const { slugify } = require('./util');

const RESET = process.argv.includes('--reset');
const PASSWORD = process.env.SEED_PASSWORD || (process.env.NODE_ENV === 'production' ? null : 'artreo2026');
const DEMO_EMAILS = {
  admin: 'admin@artreo.mg',
  artist1: 'soa@artreo.mg',
  artist2: 'tovo@artreo.mg',
  artist3: 'miora@artreo.mg',
  artist4: 'faly@artreo.mg',
  visitor1: 'hery@artreo.mg',
  visitor2: 'nadia@artreo.mg',
};

const ago = (days, hours = 0) => `(NOW() - INTERVAL '${days} days' - INTERVAL '${hours} hours')`;

const reset = async () => {
  await q.exec(
    "TRUNCATE TABLE sessions, messages, comments, favorites, artwork_images, artworks, categories, users RESTART IDENTITY CASCADE",
  );
};

const insertUser = async ({ name, email, role, status = 'active', city, bio, bio_mg, phone, website, instagram, facebook, cover, daysAgo = 30 }) => {
  const { lastId } = await q.run(
    `INSERT INTO users (name, email, password_hash, role, status, city, bio, bio_mg, phone, website, instagram, facebook, cover, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${ago(daysAgo)}, ${ago(daysAgo)})
     RETURNING id`,
    name,
    email,
    hashPassword((role === 'admin' && process.env.ADMIN_PASSWORD) || PASSWORD),
    role,
    status,
    city || null,
    bio || null,
    bio_mg || null,
    phone || null,
    website || null,
    instagram || null,
    facebook || null,
    cover || null,
  );
  return lastId;
};

const insertCategory = async (slug, name_fr, name_mg, position) => {
  const { lastId } = await q.run(
    'INSERT INTO categories (slug, name_fr, name_mg, position) VALUES (?, ?, ?, ?) RETURNING id',
    slug,
    name_fr,
    name_mg,
    position,
  );
  return lastId;
};

const insertArtwork = async (work) => {
  const { lastId } = await q.run(
    `INSERT INTO artworks (artist_id, category_id, title, title_mg, slug, description, description_mg,
                           year, medium, medium_mg, dimensions, price, status, featured, cover, views,
                           created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${ago(work.daysAgo || 10)}, ${ago(work.daysAgo || 10)})
     RETURNING id`,
    work.artistId,
    work.categoryId,
    work.title,
    work.title_mg || null,
    work.slug || slugify(work.title),
    work.description || null,
    work.description_mg || null,
    work.year || null,
    work.medium || null,
    work.medium_mg || null,
    work.dimensions || null,
    work.price ?? null,
    work.status || 'published',
    work.featured ? 1 : 0,
    work.cover || null,
    work.views || 0,
  );
  return lastId;
};

const insertImage = (artworkId, path, position) =>
  q.run('INSERT INTO artwork_images (artwork_id, path, position) VALUES (?, ?, ?)', artworkId, path, position);

const insertComment = (artworkId, userId, body, status = 'visible', daysAgo = 2) =>
  q.run(
    `INSERT INTO comments (artwork_id, user_id, body, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ${ago(daysAgo)}, ${ago(daysAgo)})`,
    artworkId,
    userId,
    body,
    status,
  );

const insertFavorite = (userId, artworkId, daysAgo = 1) =>
  q.run(
    `INSERT INTO favorites (user_id, artwork_id, created_at) VALUES (?, ?, ${ago(daysAgo)})
     ON CONFLICT DO NOTHING`,
    userId,
    artworkId,
  );

const insertMessage = ({ from, to, artworkId, subject, body, read = false, daysAgo = 1, hours = 0 }) =>
  q.run(
    `INSERT INTO messages (from_user_id, to_artist_id, artwork_id, subject, body, read_at, created_at)
     VALUES (?, ?, ?, ?, ?, ${read ? ago(daysAgo, hours) : 'NULL'}, ${ago(daysAgo, hours)})`,
    from,
    to,
    artworkId || null,
    subject || null,
    body,
  );

const run = async () => {
  await initDb();
  const existing = (await q.get('SELECT COUNT(*) AS n FROM users')).n;
  if (existing > 0 && !RESET) {
    console.log(`  Base déjà remplie (${existing} comptes). Utilise « npm run db:reset » pour repartir de zéro.`);
    return;
  }
  if (!PASSWORD) {
    console.error('  SEED_PASSWORD est obligatoire pour initialiser les données de démo en production.');
    process.exitCode = 1;
    return;
  }
  if (RESET) await reset();

  /* ---------------------------------- Comptes --------------------------------- */

  const admin = await insertUser({
    name: 'Ravaka Andriamihaja',
    email: DEMO_EMAILS.admin,
    role: 'admin',
    city: 'Antananarivo',
    bio: "Responsable de la galerie et de la modération. Je garde la porte ouverte, pas fermée.",
    bio_mg: "Mpitantana ny galerie sy ny fanaraha-maso. Mitazona ny varavarana misokatra aho.",
    daysAgo: 120,
  });

  const soa = await insertUser({
    name: 'Soa Razafindrakoto',
    email: DEMO_EMAILS.artist1,
    role: 'artist',
    city: 'Antananarivo',
    phone: '+261 34 12 345 67',
    website: 'https://soa-art.mg',
    instagram: '@soa.razaf',
    bio: "Peintre. Je travaille la lumière des marchés et les visages des hauts plateaux, à l'huile et à l'acrylique.",
    bio_mg: "Mpanao sary. Miara-miasa amin'ny hazavan'ny tsena sy ny tarehin'ny tampon-tany aho, amin'ny menaka sy akrilika.",
    cover: '/art/work-07.svg',
    daysAgo: 95,
  });

  const tovo = await insertUser({
    name: 'Tovo Randriamampionona',
    email: DEMO_EMAILS.artist2,
    role: 'artist',
    city: 'Antsirabe',
    instagram: '@tovo.lamba',
    bio: "Tisserand. Lamba de soie sauvage, coton et raphia. Chaque pièce part d'un métier à bras.",
    bio_mg: "Mpandrary. Lamba landy dia, landihazo sy rafia. Ny lamba tsirairay dia manomboka amin'ny tenona tanana.",
    cover: '/art/work-14.svg',
    daysAgo: 88,
  });

  const miora = await insertUser({
    name: 'Miora Andrianarisoa',
    email: DEMO_EMAILS.artist3,
    role: 'artist',
    city: 'Mahajanga',
    website: 'https://miora.photo',
    instagram: '@miora.photo',
    bio: "Photographe. Côtes ouest, lumière salée, tirages argentiques et pigmentaires.",
    bio_mg: "Mpaka sary. Morontsiraka andrefana, hazavana misy sira, pirinty volafotsy sy pigment.",
    cover: '/art/work-03.svg',
    daysAgo: 70,
  });

  const faly = await insertUser({
    name: 'Faly Rakotondrabe',
    email: DEMO_EMAILS.artist4,
    role: 'artist',
    city: 'Fianarantsoa',
    phone: '+261 33 98 765 43',
    bio: "Sculpteur et céramiste. Bois, terre, argile de Betafo. Les formes utiles et les formes rituelles.",
    bio_mg: "Mpanao sokitra sy tanimanga. Hazo, tany, tanimanga Betafo. Ny endrika ilaina sy ny endrika fombafomba.",
    cover: '/art/work-10.svg',
    daysAgo: 64,
  });

  const hery = await insertUser({
    name: 'Hery Rakoto',
    email: DEMO_EMAILS.visitor1,
    role: 'visitor',
    city: 'Antananarivo',
    bio: "Collectionneur amateur, amateur de peinture et de lamba.",
    bio_mg: "Mpikarakara tsy matihanina, tia sary sy lamba.",
    daysAgo: 24,
  });

  const nadia = await insertUser({
    name: 'Nadia Rasoanaivo',
    email: DEMO_EMAILS.visitor2,
    role: 'visitor',
    city: 'Toamasina',
    bio: "Je regarde beaucoup, j'achète parfois. Photographie et céramique surtout.",
    bio_mg: "Mijery be aho, mividy indraindray. Sary sy tanimanga indrindra.",
    daysAgo: 12,
  });

  /* -------------------------------- Catégories -------------------------------- */

  const peinture = await insertCategory('peinture', 'Peinture', 'Sary hosodoko', 1);
  const lamba = await insertCategory('lamba', 'Lamba', 'Lamba', 2);
  const photographie = await insertCategory('photographie', 'Photographie', 'Sary', 3);
  const sculpture = await insertCategory('sculpture', 'Sculpture', 'Sokitra', 4);
  const ceramique = await insertCategory('ceramique', 'Céramique', 'Tanimanga', 5);

  /* --------------------------------- Œuvres ---------------------------------- */

  const works = [
    {
      artistId: soa,
      categoryId: peinture,
      title: "Marché d'Analakely, 6 h",
      title_mg: "Tsena Analakely, 6 ora",
      description:
        "Les étals s'ouvrent, la lumière tombe en biais sur les bâches. Une scène quotidienne de la capitale, peinte en une seule séance, sans retouche.",
      description_mg:
        "Misantatra ny tsena, mianjera miolakolaka ny hazavana amin'ny lamba fanarona. Seho andavanandro ao an-drenivohitra, nolokoina indray mandeha, tsy nasiam-panovana.",
      year: 2024,
      medium: 'Huile sur toile',
      medium_mg: 'Menaka amin’ny lamba',
      dimensions: '120 × 90 cm',
      price: 2400000,
      featured: true,
      cover: '/art/work-01.svg',
      views: 342,
      daysAgo: 18,
    },
    {
      artistId: tovo,
      categoryId: lamba,
      title: 'Lamba rouge de la Reine',
      title_mg: 'Lamba mena ny Mpanjakavavy',
      description:
        "Soie sauvage teinte à la garance, bandes d'ochre et de noir. Un lamba d'apparat inspiré des portraits royaux du XIXe siècle, tissé sur métier à bras.",
      description_mg:
        "Landy dia naloko mena, misy tsipika okra sy mainty. Lamba fombafomba nalaina tahaka amin'ny sarin'ny mpanjaka tamin'ny taonjato faha-19, tenona tamin'ny tenona tanana.",
      year: 2023,
      medium: 'Soie sauvage tissée main',
      medium_mg: 'Landy dia tenona tanana',
      dimensions: '220 × 60 cm',
      price: 1800000,
      featured: true,
      cover: '/art/work-02.svg',
      views: 287,
      daysAgo: 22,
    },
    {
      artistId: miora,
      categoryId: photographie,
      title: "Dunes de l'ouest",
      title_mg: "Ranomainty andrefana",
      description:
        "Tirage argentique réalisé à la chambre, entre Majunga et le cap Saint-André. Le grain du sable et la ligne d'horizon se confondent.",
      description_mg:
        "Pirinty volafotsy nalaina tamin'ny fakan-tsary lehibe, teo anelanelan'i Mahajanga sy ny tanjona Saint-André. Mikorontana ny fasika sy ny faravodilanitra.",
      year: 2025,
      medium: 'Tirage argentique, papier baryté',
      medium_mg: 'Pirinty volafotsy, taratasy baryta',
      dimensions: '60 × 90 cm',
      price: 950000,
      featured: true,
      cover: '/art/work-03.svg',
      views: 198,
      daysAgo: 9,
    },
    {
      artistId: faly,
      categoryId: sculpture,
      title: 'Vahiny',
      title_mg: 'Vahiny',
      description:
        "Figure d'étranger taillée dans une chute de palissandre. Les épaules portent un lamba gravé, le visage reste lisse, presque inachevé.",
      description_mg:
        "Sarin'olona vahiny voasokitra tamin'ny sombin'ny palissandre. Mitondra lamba voasokitra ny soroka, malama ny tarehy, saika tsy vita.",
      year: 2022,
      medium: 'Bois de palissandre',
      medium_mg: 'Hazo palissandre',
      dimensions: '45 × 20 × 18 cm',
      price: 3200000,
      cover: '/art/work-04.svg',
      views: 156,
      daysAgo: 40,
    },
    {
      artistId: faly,
      categoryId: ceramique,
      title: 'Terre de rizière',
      title_mg: 'Tanim-bariaka',
      description:
        "Grès émaillé, cuisson en four à bois. La glaçure reprend les verts et les bruns d'une rizière en saison des pluies.",
      description_mg:
        "Vato fasika voasary, natao tao amin'ny lafaoro hazo. Ny lokony maka ny maitso sy ny volontsôkôla amin'ny tanimbary amin'ny fahavaratra.",
      year: 2024,
      medium: 'Grès émaillé, four à bois',
      medium_mg: 'Vato fasika voasary, lafaoro hazo',
      dimensions: 'Ø 32 cm',
      price: 480000,
      cover: '/art/work-05.svg',
      views: 91,
      daysAgo: 31,
    },
    {
      artistId: soa,
      categoryId: peinture,
      title: 'Portrait de Rasoa',
      title_mg: "Sarin'i Rasoa",
      description:
        "Acrylique sur panneau de bois. Une amie de longue date, peinte en trois heures, sans esquisse préalable.",
      description_mg:
        "Akrilika amin'ny hazo. Namana efa ela, nolokoina tao anatin'ny telo ora, tsy nisy sarintsariny mialoha.",
      year: 2025,
      medium: 'Acrylique sur bois',
      medium_mg: 'Akrilika amin’ny hazo',
      dimensions: '60 × 45 cm',
      price: 1200000,
      cover: '/art/work-06.svg',
      views: 214,
      daysAgo: 6,
    },
    {
      artistId: soa,
      categoryId: peinture,
      title: 'Zébu au crépuscule',
      title_mg: 'Omby amin’ny hariva',
      description:
        "Un zébu isolé sur la route d'Arivonimamo. Le ciel passe du cuivre au bleu profond en quelques minutes ; c'est cette bascule que j'ai voulu garder.",
      description_mg:
        "Omby irery eny amin'ny lalana Arivonimamo. Ny lanitra miova avy amin'ny varahina mankany amin'ny manga lalina ao anatin'ny minitra vitsy; izany fiovana izany no notazoniko.",
      year: 2023,
      medium: 'Huile sur toile',
      medium_mg: 'Menaka amin’ny lamba',
      dimensions: '90 × 70 cm',
      price: 1650000,
      featured: true,
      cover: '/art/work-07.svg',
      views: 401,
      daysAgo: 55,
    },
    {
      artistId: tovo,
      categoryId: lamba,
      title: 'Lamba des hauts plateaux',
      title_mg: 'Lamba ny tampon-tany',
      description:
        "Coton tissé main, motif de losanges et de petites croix. Un format de tous les jours, souple, qui se porte en écharpe.",
      description_mg:
        "Landihazo tenona tanana, misy endrika telozoro sy lakroa kely. Endrika andavanandro, malefaka, azo ampiasaina ho lamba vozona.",
      year: 2024,
      medium: 'Coton tissé main',
      medium_mg: 'Landihazo tenona tanana',
      dimensions: '180 × 50 cm',
      price: 720000,
      cover: '/art/work-08.svg',
      views: 133,
      daysAgo: 27,
    },
    {
      artistId: miora,
      categoryId: photographie,
      title: 'Fianarantsoa, saison des pluies',
      title_mg: 'Fianarantsoa, fahavaratra',
      description:
        "Tirage pigmentaire. Les toits de tôle luisent après l'averse, la ville semble respirer.",
      description_mg:
        "Pirinty pigment. Mamiratra ny tafo vy rehefa afaka ny ranonorana, toa miaina ny tanàna.",
      year: 2024,
      medium: 'Tirage pigmentaire',
      medium_mg: 'Pirinty pigment',
      dimensions: '50 × 70 cm',
      price: 650000,
      cover: '/art/work-09.svg',
      views: 178,
      daysAgo: 35,
    },
    {
      artistId: faly,
      categoryId: sculpture,
      title: 'Aloalo',
      title_mg: 'Aloalo',
      description:
        "Mât funéraire du sud revisité en bois peint. Les registres superposés racontent un voyage, du village à la mer.",
      description_mg:
        "Andry fombafomba avy any atsimo, nohavaozina tamin'ny hazo nalokoina. Ny sosony mifandimby mitantara dia lavitra, avy eny amin'ny vohitra mankany amin'ny ranomasina.",
      year: 2023,
      medium: 'Bois peint',
      medium_mg: 'Hazo nalokoina',
      dimensions: '140 × 25 × 20 cm',
      price: 2100000,
      featured: true,
      cover: '/art/work-10.svg',
      views: 263,
      daysAgo: 47,
    },
    {
      artistId: faly,
      categoryId: ceramique,
      title: 'Bol de vanille',
      title_mg: 'Lovia lavanila',
      description:
        "Porcelaine fine, glaçure ivoire. Un bol pour la vanille de Sava, pensé pour la main et pour la table.",
      description_mg:
        "Porselana manify, voasary ivoire. Lovia ho an'ny lavanila Sava, natao ho an'ny tanana sy ny latabatra.",
      year: 2025,
      medium: 'Porcelaine, glaçure ivoire',
      medium_mg: 'Porselana, voasary ivoire',
      dimensions: 'Ø 18 cm',
      price: 320000,
      cover: '/art/work-11.svg',
      views: 64,
      daysAgo: 4,
    },
    {
      artistId: miora,
      categoryId: photographie,
      title: 'Vestiges de la côte',
      title_mg: 'Sisa tavela amorontsiraka',
      description:
        "Bois flottés, filets abandonnés, sel. Une série commencée il y a cinq ans sur la côte ouest.",
      description_mg:
        "Hazo mitsingevana, harato nilaozana, sira. Andiany natomboka dimy taona lasa izay teny amin'ny morontsiraka andrefana.",
      year: 2023,
      medium: 'Tirage argentique',
      medium_mg: 'Pirinty volafotsy',
      dimensions: '40 × 50 cm',
      price: 540000,
      cover: '/art/work-12.svg',
      views: 87,
      daysAgo: 61,
    },
    {
      artistId: soa,
      categoryId: peinture,
      title: 'Tisserande',
      title_mg: 'Mpandrary',
      description:
        "Huile sur lin. Une tisserande d'Antsirabe, les mains occupées, le regard ailleurs. Lumière de fin d'après-midi.",
      description_mg:
        "Menaka amin'ny rongony. Mpandrary avy any Antsirabe, miasa ny tanany, mibanjina lavitra ny masony. Hazavan'ny hariva.",
      year: 2024,
      medium: 'Huile sur lin',
      medium_mg: 'Menaka amin’ny rongony',
      dimensions: '80 × 60 cm',
      price: 1450000,
      cover: '/art/work-13.svg',
      views: 189,
      daysAgo: 14,
    },
    {
      artistId: tovo,
      categoryId: lamba,
      title: "Lamba d'apparat",
      title_mg: 'Lamba fombafomba',
      description:
        "Soie et raphia, franges nouées à la main. Pièce unique, réalisée pour une cérémonie de famille.",
      description_mg:
        "Landy sy rafia, volon-damba fehezina tanana. Pièce tokana, natao ho an'ny lanonana fianakaviana.",
      year: 2025,
      medium: 'Soie et raphia',
      medium_mg: 'Landy sy rafia',
      dimensions: '200 × 70 cm',
      price: 2750000,
      cover: '/art/work-14.svg',
      views: 112,
      daysAgo: 3,
    },
    {
      artistId: faly,
      categoryId: ceramique,
      title: 'Argile de Betafo',
      title_mg: 'Tanimanga Betafo',
      description:
        "Terre cuite non émaillée, polie au galet. La matière garde les traces du tour et de la main.",
      description_mg:
        "Tanimanga tsy voasary, nokosehina tamin'ny vato. Ny akora mitazona ny dian'ny kodiarana sy ny tanana.",
      year: 2022,
      medium: 'Terre cuite polie',
      medium_mg: 'Tanimanga nokosehina',
      dimensions: '35 × 35 × 40 cm',
      price: 390000,
      cover: '/art/work-15.svg',
      views: 73,
      daysAgo: 52,
    },
    {
      artistId: soa,
      categoryId: peinture,
      title: 'Étude pour le marché',
      title_mg: "Fanadihadiana ho an'ny tsena",
      description:
        "Étude préparatoire à l'huile, encore au stade de la composition. Deux figures, un étal, beaucoup de lumière.",
      description_mg:
        "Fanadihadiana mialoha amin'ny menaka, mbola amin'ny dingan'ny fandrafetana. Olona roa, tsena iray, hazavana be.",
      year: 2025,
      medium: 'Huile sur carton',
      medium_mg: 'Menaka amin’ny baoritra',
      dimensions: '40 × 30 cm',
      price: null,
      status: 'draft',
      cover: '/art/work-16.svg',
      views: 0,
      daysAgo: 1,
    },
    {
      artistId: tovo,
      categoryId: lamba,
      title: 'Essai de lamba',
      title_mg: 'Andrana lamba',
      description:
        "Essai de motif en cours. Le rouge est encore trop vif ; je cherche un ton plus proche de la terre.",
      description_mg:
        "Andrana endrika mbola mandeha. Mbola mamiratra loatra ny mena; mitady loko akaiky ny tany aho.",
      year: 2025,
      medium: 'Coton, essai de teinture',
      medium_mg: 'Landihazo, andrana fandokoana',
      dimensions: '90 × 40 cm',
      price: null,
      status: 'draft',
      cover: '/art/work-17.svg',
      views: 0,
      daysAgo: 2,
    },
  ];

  const ids = [];
  for (const work of works) ids.push(await insertArtwork(work));

  // Galerie secondaire : deux vues supplémentaires pour quelques œuvres.
  const extra = ['/art/work-18.svg', '/art/work-05.svg', '/art/work-11.svg'];
  const extraIndexes = [0, 1, 2, 6, 9, 13];
  for (let n = 0; n < extraIndexes.length; n += 1) {
    await insertImage(ids[extraIndexes[n]], extra[n % extra.length], 1);
  }

  /* ------------------------------ Commentaires -------------------------------- */

  await insertComment(ids[0], hery, "La lumière sur les bâches est incroyable. On entend presque le bruit du marché.", 'visible', 4);
  await insertComment(ids[0], nadia, "J'ai grandi pas loin d'Analakely. Merci pour ce souvenir.", 'visible', 2);
  await insertComment(ids[1], nadia, "Le rouge est superbe. Est-ce que la pièce est toujours disponible ?", 'visible', 6);
  await insertComment(ids[2], hery, "Le grain du tirage fait tout le travail. Très beau.", 'visible', 3);
  await insertComment(ids[6], nadia, "Ce zébu me regarde depuis hier soir. Je crois que je vais craquer.", 'visible', 1);
  await insertComment(ids[9], hery, "Les registres se lisent comme une histoire. Bravo.", 'visible', 8);
  await insertComment(ids[13], nadia, "Les franges sont magnifiques en vrai ?", 'visible', 1);
  await insertComment(ids[4], hery, "Commentaire masqué par la modération pour test.", 'hidden', 5);

  /* --------------------------------- Favoris ---------------------------------- */

  await insertFavorite(hery, ids[0], 5);
  await insertFavorite(hery, ids[6], 3);
  await insertFavorite(hery, ids[9], 2);
  await insertFavorite(hery, ids[2], 1);
  await insertFavorite(nadia, ids[1], 4);
  await insertFavorite(nadia, ids[4], 2);
  await insertFavorite(nadia, ids[13], 1);
  await insertFavorite(nadia, ids[10], 1);

  /* -------------------------------- Messages ---------------------------------- */

  await insertMessage({
    from: hery,
    to: soa,
    artworkId: ids[0],
    subject: "Disponibilité de Marché d'Analakely",
    body:
      "Bonjour Soa,\n\nJe suis très intéressé par la pièce vue sur le site. Est-elle toujours disponible, et serait-il possible de la voir à Antananarivo ?\n\nMerci,\nHery",
    read: false,
    daysAgo: 1,
  });

  await insertMessage({
    from: nadia,
    to: miora,
    artworkId: ids[2],
    subject: "Tirage de Dunes de l'ouest",
    body:
      "Bonjour Miora,\n\nLe tirage est-il vendu encadré ? Et combien d'exemplaires existe-t-il ?\n\nBien à vous,\nNadia",
    read: true,
    daysAgo: 4,
    hours: 3,
  });

  await insertMessage({
    from: soa,
    to: hery,
    artworkId: ids[0],
    subject: "Re: Disponibilité de Marché d'Analakely",
    body:
      "Bonjour Hery,\n\nOui, la pièce est disponible. Je peux vous la montrer à l'atelier d'Ambohijatovo samedi matin, ou l'expédier si vous préférez.\n\nSoa",
    read: false,
    daysAgo: 0,
    hours: 5,
  });

  await insertMessage({
    from: nadia,
    to: faly,
    artworkId: ids[4],
    subject: 'Bol de vanille',
    body: "Bonjour Faly, le bol est-il utilisable au four ou seulement pour le service ? Merci !",
    read: false,
    daysAgo: 2,
  });

  console.log(`
  Art'reo — données de démonstration prêtes.

  Comptes (mot de passe : ${PASSWORD}) :
    admin   ${DEMO_EMAILS.admin}
    artiste ${DEMO_EMAILS.artist1}
    artiste ${DEMO_EMAILS.artist2}
    artiste ${DEMO_EMAILS.artist3}
    artiste ${DEMO_EMAILS.artist4}
    visiteur ${DEMO_EMAILS.visitor1}
    visiteur ${DEMO_EMAILS.visitor2}

  ${works.length} œuvres, 5 catégories, 8 commentaires, 8 favoris, 4 messages.
  Change le mot de passe avec SEED_PASSWORD=... npm run db:reset
`);
};

run()
  .catch((error) => {
    console.error('[artreo] seed', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
