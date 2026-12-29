# ClairCRM

ClairCRM est une application personnelle de gestion commerciale développée en HTML, CSS et Javascript  natif.

## Fonctionnalités

- Tableau de bord commercial.
- Gestion des contacts.
- Gestion des opportunités.
- Pipeline commercial et Kanban.
- Gestion des tâches et rendez-vous.
- Calendrier mensuel.
- Gestion des projets.
- Gestion des devis et factures.
- Historique des activités commerciales.
- Recherche globale.
- Export CSV.
- Impression de documents.
- Sauvegarde et restauration des données.

## Environnement technique

- Windows.
- Node.js 24.15.0.
- VS Code.
- Git Bash.
- HTML, CSS et JavaScript natif.

## Lancer le projet

Ouvrir index.html dans Firefox.

Depuis Git Bash :

```bash
start firefox "$(cygpath -w "$PWD/index.html")"
```

Aucun serveur n'est actuellement nécessaire pour
utiliser le frontend.

## Organisation du code

| Fichier | Responsabilité |
| --- | --- |
| index.html | Structure de l'interface |
| app.js | Fonctions principales du CRM |
| calendar.js | Calendrier et rendez-vous |
| billing.js | Devis et factures |
| enhancements.js | Fonctionnalités complémentaires |
| styles.css | Styles principaux |
| css/ | Styles des modules |
| tests/ | Tests automatisés |
| ROADMAP.md | Feuille de route |

## Stockage des données

Les données sont actuellement conservées dans
le localStorage du navigateur.

Une migration progressive vers SQLite est prévue.

Les sauvegardes doivent être conservées en dehors
du dépôt Git.

## Sécurité

- Affichage des données avec les API natives du DOM.
- Réduction des risques d'injection HTML et XSS.
- Validation des dates et des montants.
- Contrôle des pièces jointes.
- Neutralisation des formules lors des exports CSV.
- Gestion des erreurs de sauvegarde.
- Utilisation de données fictives pendant les tests.

Ces protections ne constituent pas un audit
de sécurité exhaustif.

La directive noindex du site déployé ne constitue
pas un contrôle d'accès.

## Tests automatisés

Les tests utilisent les modules natifs de Node.js,
un DOM simulé et un stockage fictif.

```bash
node --test
```

| Module | Tests validés |
| --- | --- |
| app.js | 12 |
| calendar.js | 12 |
| billing.js | 12 |
| enhancements.js | 12 |
| Total | 48 |

Dernière validation : 29 décembre 2026.

Résultat : 48 tests réussis, aucun échec.

## Modernisation

Architecture cible :

- Frontend HTML, CSS et JavaScript natif.
- Backend Node.js.
- Base de données SQLite.
- API REST locale sécurisée.
- Sauvegarde et restauration.
- Intégration future avec ZenEntreprise.

## Méthode de développement

1. Analyse.
2. Implémentation.
3. Tests.
4. Validation.
5. Documentation.
6. Commit Git.

Branche de développement :

develop/modernisation-claircrm

Aucun déploiement sans validation préalable.

## Pourquoi ce projet ?

Démontrer qu'il est possible de construire une
application métier sans framework JavaScript,
en privilégiant la simplicité, la fiabilité et
la maintenabilité.
