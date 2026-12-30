# PHRASE POUR TOUTES LES PROMPTS

NB : n'oubli pas le système de couleurs, de langue, de police et du mode deconnecté ainsi que le systèmes de role et permissions, les système de id client et des parametrages.....

# Démarrer KOUE MANAGER en local

Ce dépôt contient trois applications : l’API Laravel (`api-laravel`), le web Next.js (`web-next`) et le mobile Expo (`mobile-expo`). Les commandes ci-dessous sont à lancer dans le terminal Bash intégré à VS Code, depuis la racine du dépôt.

## Prérequis

- PHP 8.3 ou plus récent, avec les extensions habituelles de Laravel et `pdo_mysql` activée
- Composer
- MySQL/MariaDB démarré (par exemple depuis WAMP)
- Node.js compatible avec Expo SDK 54 et pnpm (`corepack enable` peut activer pnpm)
- Android Studio pour l’émulateur Android, ou Expo Go sur un téléphone

Vérifier les outils :

```bash
php -v
composer --version
node --version
pnpm --version
```

Créer une fois la base vide depuis Bash si elle n’existe pas encore (retire `-p` si le compte MySQL `root` n’a pas de mot de passe ; sinon garde `-p`) :

```bash
mysql -u root -p -e "CREATE DATABASE appliservice_local CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

La configuration Laravel est dans `api-laravel/.env` : base `appliservice_local`, hôte `127.0.0.1`, port `3306`, utilisateur `root`. Le mot de passe est vide par défaut. Si ton MySQL utilise un mot de passe, renseigne `DB_PASSWORD` dans ce fichier. Le fichier `.env` est local et ignoré par Git.

## Installer et initialiser l’API

```bash
cd api-laravel
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve --host=0.0.0.0 --port=8020
```

Garde ce terminal ouvert. Vérifie l’API dans un navigateur à `http://127.0.0.1:8020/up`.

`migrate --seed` crée les tables et ajoute les données de démonstration. La commande `migrate:fresh --seed` efface toutes les tables avant de les recréer ; ne l’utilise que si tu veux supprimer les données locales.

Pour appliquer plus tard les nouvelles migrations sans effacer les données :

```bash
cd api-laravel
php artisan migrate
```

Commandes applicatives disponibles :

```bash
cd api-laravel
php artisan koue:generer-echeances
php artisan koue:actualiser-alertes
```

Le planificateur Laravel est défini dans `routes/console.php` (échéances quotidiennes à 06:00, alertes toutes les heures et archivage du bilan mensuel le premier jour du mois à 06:30, par plateforme). Les dates utilisent `APP_TIMEZONE` (par défaut `Africa/Sao_Tome`). Pour le faire tourner en continu en local, ouvre un autre terminal :

```bash
cd api-laravel
php artisan schedule:work
```

Sur un hébergement Linux/cPanel, configure une tâche cron qui lance Laravel chaque minute (remplace le chemin du projet et celui du PHP CLI par ceux fournis par l'hébergeur) :

```cron
* * * * * cd /chemin/absolu/vers/api-laravel && /usr/bin/php artisan schedule:run >> /dev/null 2>&1
```

Vérifie les tâches reconnues avec `php artisan schedule:list`. Les générations sont idempotentes : le cron peut relancer les commandes sans créer deux échéances ou deux bilans archivés pour la même activité/période et plateforme. Les dates utilisent `APP_TIMEZONE` (par défaut `Africa/Sao_Tome`).

## Lancer le web

Dans un deuxième terminal Bash :

```bash
cd web-next
pnpm install
pnpm dev
```

Ouvre `http://localhost:3000`. Le fichier `web-next/.env.local` configure le proxy vers Laravel à `http://127.0.0.1:8020`.

## Lancer le mobile

Dans un troisième terminal Bash :

```bash
cd mobile-expo
pnpm install
pnpm start
```

Pour l’émulateur Android, tu peux lancer `pnpm android`. Pour le web via Expo, lance `pnpm web`.

Le mobile lit son URL API depuis `mobile-expo/.env.local`. Elle est actuellement réglée sur `http://192.168.1.68:8081/api/v1`, l’adresse IPv4 actuelle de ce PC. Si ton réseau change, remplace cette adresse par l’IPv4 affichée par `ipconfig`. Le téléphone et le PC doivent être sur le même réseau Wi-Fi. L’API écoute sur `0.0.0.0` pour être joignable depuis le téléphone ; autorise PHP dans le pare-feu Windows si nécessaire.

Pour l’émulateur Android, l’adresse habituelle de l’hôte est `10.0.2.2` : mets `EXPO_PUBLIC_API_URL=http://10.0.2.2:8020/api/v1`. Pour tester dans un navigateur sur le même PC, utilise `http://127.0.0.1:8020/api/v1`.

Après une modification de `.env.local`, arrête Expo et redémarre avec `pnpm start`. Ces fichiers locaux sont ignorés par Git.

## Identifiants de démonstration

Après `php artisan migrate --seed`, le seeder définit le compte `admin@kouemanager.local` avec le mot de passe `Admin@1234`. Le seeder définit aussi `plateformes@kouemanager.local` avec le mot de passe `Knb0171ent`. Ce sont des identifiants de développement fournis par le code du projet ; change-les avant toute utilisation partagée.

## Dépendances et fichiers de configuration contrôlés

- Laravel : `composer.json` ; Sanctum et Spatie Laravel Permission sont installés par `composer install`.
- Next.js : `web-next/package.json` ; dépendances installées par `pnpm install`.
- Expo / React Native : `mobile-expo/package.json` ; dépendances installées par `pnpm install`.
- Les migrations Laravel sont dans `api-laravel/database/migrations` et les données de départ dans `api-laravel/database/seeders`.
- Il n’y a pas de plugin supplémentaire à installer séparément pour démarrer les trois applications ; Composer et pnpm installent les paquets déclarés.

Les anciens fichiers PHP et la sauvegarde SQL à la racine sont présents dans le dépôt, mais le parcours de démarrage décrit ici utilise les trois dossiers actifs ci-dessus.
