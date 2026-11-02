# Lexis Studio

Interface responsive de reformulation française avec les vues Reformulation,
Multi-styles, Conversation, Historique et Configuration.

## Démarrage

```sh
npm install
cp .env.example .env
```

Renseignez `OPENAI_API_KEY` dans `.env`, puis lancez les deux services ensemble :

```sh
npm run dev
```

Vite sert l’interface et transmet `/api` au serveur local Lexis. Les reformulations
et les réponses de conversation utilisent un endpoint compatible avec l’API
OpenAI. Les variables de configuration sont :

| Variable | Valeur par défaut | Rôle |
| --- | --- | --- |
| `OPENAI_API_KEY` | — | Clé d’API, conservée uniquement côté serveur |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | URL de base du fournisseur compatible |
| `OPENAI_MODEL` | `gpt-4o-mini` | Identifiant du modèle |
| `API_PORT` | `3001` | Port du serveur API local |

L’historique et les retours sont enregistrés dans le stockage local du navigateur.
Ils ne sont pas envoyés au fournisseur. Les phrases saisies sont envoyées au
fournisseur configuré uniquement lorsque vous demandez une reformulation.

Le endpoint `GET /api/health` donne l’état de configuration. Les endpoints
`POST /api/reformulate` et `POST /api/conversation` appellent le modèle depuis
le serveur, sans exposer la clé dans le navigateur.

## Dépannage du fournisseur

- **503 / 502 / 504** : indisponibilité temporaire du fournisseur. Lexis retente
  automatiquement la requête deux fois, avec un court délai. Réessayez ensuite.
- **429** : limite de débit ou quota atteint. Attendez la remise à zéro du quota
  et consultez les limites d’usage du fournisseur. La requête n’est pas relancée
  automatiquement afin d’éviter des appels inutiles.
- **401 / 403** : vérifiez que la clé est valide et que l’API est autorisée.
- **404** : vérifiez l’identifiant du modèle dans `OPENAI_MODEL` et sa disponibilité
  pour votre compte.

Les messages d’erreur affichent, lorsqu’elle est fournie, une description du
fournisseur ainsi qu’une référence de requête. Si Lexis reste indisponible après
le délai de reprise, consultez le statut du fournisseur, vérifiez `OPENAI_BASE_URL`
et `OPENAI_MODEL`, puis redémarrez `npm run dev` après une modification de `.env`.
