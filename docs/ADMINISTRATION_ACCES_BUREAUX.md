# Administration des accès personnels aux Bureaux

## Où ouvrir l’administration

Dans le Bureau principal, ouvrir **Administration des accès** après connexion avec un accès administrateur. Le même écran est disponible depuis la carte correspondante de **Mes applications**. L’administration se fait entièrement dans l’interface HTML.

## Première configuration de l’administrateur personnel

1. Se connecter avec le code du Bureau principal actuellement autorisé.
2. Ouvrir **Administration des accès**, rechercher son nom et sélectionner sa fiche membre existante.
3. Activer l’accès au Bureau principal et le rôle **Administrateur**, puis enregistrer les droits.
4. Cliquer sur **Créer un code personnel** et conserver le code affiché dans un gestionnaire de mots de passe. Aucun mail n’est envoyé automatiquement.
5. Se déconnecter et vérifier la connexion avec ce code personnel.

Le rôle n’est jamais attribué automatiquement sur la seule base d’un nom ou d’une adresse email saisis. Sa première attribution demande une session administrateur déjà autorisée. Un mot de passe membre existant fonctionne également pour les Bureaux dont le profil personnel a été activé.

## Attribuer des droits

Rechercher une personne puis sélectionner séparément ses droits au Bureau principal et au Bureau des jeunes.

Au Bureau principal, les présences et les agapes disposent de niveaux **Consulter** et **Gérer**. Les répertoires Contacts et DG et le pilotage des applications disposent d’un accès de consultation. Le rôle administrateur permet aussi de gérer les membres, les codes, les profils et les réglages. Les détails confidentiels d’absence et les journaux d’envoi restent réservés aux administrateurs.

Au Bureau des jeunes, les droits sont : événements, suppression d’événements, pointage, gestion des jeunes, documents et import. L’autorisation d’un opérateur ne change pas le périmètre des données : les fiches et réunions réservées aux Compagnons restent exclues de ce Bureau.

Les droits sont relus par le serveur lors des appels. Une session déjà ouverte ne permet donc pas de continuer une action dont le droit a été retiré. Les formulaires refusent aussi d’écraser une modification de profil effectuée entre-temps.

## Codes personnels et codes communs

Le code personnel Bureau est propre à une personne. Il ouvre chacun des deux Bureaux pour lesquels elle a une autorisation. Il ne remplace pas son mot de passe membre. Sa création ou son remplacement affiche le nouveau code une fois ; le serveur n’en conserve qu’une empreinte. Un remplacement invalide l’ancien code, et la révocation d’un code dédié laisse le mot de passe membre inchangé. Pour retirer tout accès Bureau, désactiver le profil concerné.

Les codes communs existants restent actifs pendant la transition. Leurs détenteurs conservent les droits collectifs associés. Après vérification d’une connexion administrateur personnelle, la section du mode de connexion permet de désactiver les codes communs, Bureau par Bureau. Cette modification ferme également leurs sessions déjà ouvertes. Le profil test collectif du Bureau principal suit ce même mode.

La suppression, la désactivation ou le retrait du dernier accès utilisable d’un administrateur personnel est refusé. Prévoir un second administrateur personnel avant de retirer le premier.

## Applications séparées

La comptabilité, les caisses, les quittances, les baux, les réservations et le suivi 1er en ville ont des déploiements distincts. Le droit **Ouvrir le raccourci** contrôle leur présence et leur lancement dans le portail. Ces applications conservent leurs propres autorisations : retirer un raccourci ne révoque pas un accès direct déjà accordé dans l’application concernée.

Le portail ne transmet jamais son jeton de session dans une URL d’application externe. Les liens proposés sont limités aux applications configurées. Le module Caisse / Jour J reste un accès aux anciens raccourcis tant que son adresse directe n’est pas raccordée.

## Validation technique

Les tests couvrent les sessions des deux Bureaux, les refus d’accès directs aux méthodes serveur, les niveaux consultation/gestion, la révocation des droits et des codes, les versions concurrentes, la protection du dernier administrateur et l’absence de secrets dans les listes de profils. Les tests navigateur simulés vérifient aussi qu’un profil limité ne charge pas les données des modules non autorisés.

La publication du code ne constitue pas l’activation nominative d’un utilisateur : cette activation est confirmée uniquement après l’enregistrement de sa fiche dans l’administration protégée.
