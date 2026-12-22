# Sauvegarde et restauration

La sauvegarde est chiffrée avec `age`. La clé publique chiffre, la clé privée déchiffre. **Sans la clé privée, une sauvegarde est définitivement illisible** : la garder à deux endroits, hors du serveur et hors de GitHub.

## Préparer la clé, une fois

```
age-keygen -o cle-siloto.txt
```

## Sauvegarder

```
DATABASE_URL=… CLE_PUBLIQUE=age1… scripts/sauvegarder.sh siloto-2026-12-22.age
```

`pg_dump` doit être de la même version que le serveur, ou plus récent.

## Restaurer

Toujours dans une base vide. Le script refuse d'écraser une base existante, et une sauvegarde abîmée ne laisse rien à moitié rempli.

```
DATABASE_URL=… CLE_PRIVEE=cle-siloto.txt scripts/restaurer.sh siloto-2026-12-22.age
```

Faire ensuite pointer `DATABASE_URL` de l'application vers cette base. Les appareils se reconnectent, relisent tout, puis envoient les saisies faites entre-temps.

La sauvegarde automatique de chaque nuit sera programmée avec l'hébergement. Elle n'existe pas encore.
