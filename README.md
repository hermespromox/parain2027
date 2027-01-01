# Parain2027 — POC

**En ligne : https://parain2027.vercel.app** · code source : https://github.com/hermespromox/parain2027

**Les citoyens demandent à leur maire de parrainer un candidat à l'élection présidentielle de 2027.**
Une page pour chacune des 34 969 communes de France, avec son maire et le contact de la mairie.

> **Ceci est une démonstration technique (POC), pas le site de production.** Les candidats, leurs compteurs de parrainages et les signatures sont **fictifs**. Aucun e-mail n'est envoyé ; rien n'est transmis à un serveur : tout ce qui est « signé » reste dans le `localStorage` du navigateur. Les communes, maires et contacts proviennent, eux, de données ouvertes officielles.

## Ce que montre le POC

- **Accueil** : recherche instantanée parmi 34 969 communes (nom, code postal, code INSEE), chiffres clés, étapes, candidats de démonstration.
- **Page commune** (`#/c/<code INSEE>`) : population, département/région, maire (RNE), contacts (e-mail / formulaire / site / adresse / téléphone), liste des candidats avec bouton « Demander ».
- **Signature de démonstration** : formulaire e-mail + déclaration « j'habite la commune », un vote par e-mail et par candidat (empreinte SHA-256 tronquée stockée localement, l'adresse n'est pas conservée). Bouton « +1 signature (démo) » pour atteindre le seuil sans créer de comptes.
- **Seuil** (`SEUIL = 10` dans `assets/candidats.js`) : à 10 signatures, l'aperçu de la **lettre à la mairie** est prêt (copie ou `mailto:` vers l'e-mail de la mairie, formulaire sinon).
- **Fiche candidat** : compteur / 500, rappel des règles (500 parrainages, 30 départements, 50 max par département, un seul candidat par élu).
- **Comprendre** : fonctionnement, ce que le site n'est pas, sources, mentions légales.

## Données (officielles, ouvertes)

| Donnée | Source | Millésime | Volume |
|---|---|---|---|
| Communes, population, codes postaux | `geo.api.gouv.fr/communes` (INSEE) | 01/2027 | 34 969 communes |
| Maires | Répertoire national des élus, Ministère de l'intérieur (data.gouv.fr) | 20/11/2026 | 34 845 maires |
| Contacts mairies | Annuaire de l'administration, `api-lannuaire-administration` (service-public.fr, API ODS) | 01/2027 | 34 560 e-mails (98,8 %) ; 34 946 avec au moins un contact |

409 communes n'ont pas d'e-mail de mairie dans l'annuaire : 185 ont un formulaire (Paris, Lyon, Marseille, Toulouse, Bordeaux…), 224 n'ont ni e-mail ni formulaire (surtout villages « morts pour la France », TAAF). Le site affiche un avertissement et propose le formulaire / le courrier. **Aucun e-mail personnel de maire n'est publié** : c'est toujours l'adresse générique de la mairie.

Fichiers générés :

- `data/index.json` : index léger `[code, nom, population, département, code postal]` pour la recherche (1,5 Mo) ;
- `data/c/<département>.json` : fiche complète par commune (~100 fichiers, chargés à la demande) ;
- `data/meta.json` : totaux, départements/régions, sources.

Régénérer : `PARAIN2027_CACHE=/chemin/cache python3 scripts/build_data.py` (le script télécharge ce qui manque ; `PARAIN2027_CACHE` par défaut : `.cache/`).

## Lancer en local

```bash
python3 -m http.server 8123
# http://127.0.0.1:8123/
```

Site 100 % statique (HTML + CSS + JS modules, aucun build, aucune dépendance).

## Déployer sur Vercel

```bash
vercel --prod
```

(`vercel.json` ne contient que des réglages de cache ; le déploiement est statique.)

## Structure

```
index.html              coquille + header/footer
assets/style.css        thème bleu-blanc-rouge, responsive
assets/core.js          chargement des données, recherche, localStorage
assets/app.js           routeur (hash), vues, dialogues
assets/candidats.js     candidats FICTIFS + seuil (à remplacer)
data/                   données générées (communes, maires, contacts)
scripts/build_data.py   construction des données depuis les API officielles
```

## Ce qui reste à faire pour la version réelle

- Remplacer les candidats fictifs par la liste officielle et les **parrainages publiés par le Conseil constitutionnel** (source unique de vérité).
- Backend (Django/PostgreSQL envisagé) : signatures vérifiées par **double opt-in**, une par e-mail et par candidat, seuil par commune, **une seule lettre** par commune/candidat, journal des envois et publication des réponses.
- Règles produits : afficher les **tous** les candidats à égalité (pas de liste « petits candidats »), désactiver les demandes quand le maire a déjà parrainé quelqu'un (un élu ne présente qu'un seul candidat), ne jamais montrer les e-mails des signataires.
- Mentions légales complètes, RGPD, modération ; association loi 1901 seulement si dons / portage collectif (pas nécessaire pour un site perso).

## Licence

MIT (voir `LICENSE`). Données publiques sous leurs licences respectives (Licence Ouverte / Open Licence 2.0 pour le RNE et l'annuaire).