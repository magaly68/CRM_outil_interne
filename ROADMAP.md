# ClairCRM — Feuille de route

Dernière mise à jour : 29 décembre 2026.

## Phase 1 — Stabilisation du frontend

- [x] Audit du code existant.
- [x] Correction des erreurs JavaScript.
- [x] Correction des chemins CSS.
- [x] Correction de l'annulation des formulaires.
- [x] Protection et sauvegarde des données.
- [x] Sécurisation XSS de app.js.
- [x] Sécurisation XSS de calendar.js.
- [x] Sécurisation XSS de billing.js.
- [x] Sécurisation XSS de enhancements.js.
- [x] 48 tests automatisés validés.
- [x] Correction et validation de l'affichage du calendrier.

## Phase 2 — Backend Node.js

- [ ] Définir l'architecture du backend.
- [ ] Créer le serveur HTTP local.
- [ ] Configurer les variables d'environnement.
- [ ] Servir les fichiers du frontend.
- [ ] Ajouter une route de vérification du serveur.
- [ ] Ajouter les tests du serveur.

## Phase 3 — SQLite

- [ ] Initialiser SQLite avec node:sqlite.
- [ ] Définir le modèle de données.
- [ ] Créer les tables et les relations.
- [ ] Mettre en place les migrations de schéma.
- [ ] Utiliser les requêtes préparées.
- [ ] Implémenter les transactions.
- [ ] Ajouter les tests de persistance.

## Phase 4 — API REST

- [ ] API des contacts.
- [ ] API des opportunités.
- [ ] API des tâches et rendez-vous.
- [ ] API des projets.
- [ ] API des activités commerciales.
- [ ] API des devis et factures.
- [ ] Validation des données côté serveur.
- [ ] Contrôle des accès.
- [ ] Tests automatisés de l'API.

## Phase 5 — Migration des données

- [ ] Vérifier l'intégralité des sauvegardes existantes.
- [ ] Inclure les compteurs de facturation.
- [ ] Développer un import JSON validé.
- [ ] Tester la migration sur des données fictives.
- [ ] Vérifier l'intégrité des données.
- [ ] Migrer progressivement les données réelles.
- [ ] Retirer localStorage après validation.

## Phase 6 — Sauvegarde et sécurité

- [ ] Sauvegarde SQLite.
- [ ] Restauration SQLite.
- [ ] Tests de restauration.
- [ ] Gestion des erreurs.
- [ ] Transactions de numérotation des documents.
- [ ] Audit de sécurité.

## Phase 7 — Intégration ZenEntreprise

- [ ] Définir le contrat d'API.
- [ ] Sécuriser les communications.
- [ ] Intégrer ZenChief.
- [ ] Intégrer ZenSales.
- [ ] Maintenir la validation humaine.
- [ ] Tester les échanges entre les applications.

ClairCRM doit rester indépendant de l'intelligence
artificielle et constituer la source de référence
des données commerciales.

## Améliorations fonctionnelles ultérieures

- [ ] Glisser-déposer dans le Kanban.
- [ ] Enrichissement des statistiques.
- [ ] Amélioration des fiches clients et opportunités.
