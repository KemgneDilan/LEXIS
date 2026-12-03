# Lexis

Atelier du français : reformuler selon le registre, corriger en expliquant, ajuster ses réponses dans un échange et s’entraîner à passer d’un registre à l’autre.

## Fonctionnalités

| Vue | Ce qu’elle fait |
| --- | --- |
| **Reformuler** | Trois modes : *un registre*, *comparer les six registres* côte à côte, *document long* (paragraphe par paragraphe avec progression). Réglages : registre, type de texte (courriel, courrier administratif, lettre de motivation, relance, réclamation…), longueur, variante (France, Belgique, Suisse, Québec, Afrique francophone), écriture inclusive. |
| **Corriger** | Corrige sans réécrire. Chaque correction est classée (orthographe, accord, conjugaison, anglicisme, pléonasme, syntaxe, ponctuation, cohérence du ton) et expliquée. |
| **Conversation** | Fil à deux voix : on colle les messages reçus, Lexis ajuste uniquement *vos* réponses au fil de l’échange (registre, tutoiement ou vouvoiement). |
| **Apprendre** | Exercices de transposition générés par niveau (A2 à C2), évaluation notée sur 10, points forts, axes de progrès, suivi par registre. |
| **Historique** | 100 derniers travaux, favoris, recherche, réutilisation. |
| **Réglages** | Fournisseur d’IA (clé, modèle, test de connexion), thème clair/sombre, code d’accès, personnalisation, données locales. |

Partout :

- **Les différences sont visibles** : les mots modifiés sont surlignés par rapport à l’original.
- **Chaque choix est expliqué** : « Pourquoi ces choix ? » sous chaque version.
- **La personnalisation** : les versions marquées d’une étoile ou ajustées à la main servent d’exemples (3 au maximum par requête) pour les reformulations suivantes.
- **Le texte s’affiche pendant sa génération** (streaming), avec un bouton *Arrêter* ou la touche Échap. <kbd>Ctrl</kbd> + <kbd>Entrée</kbd> lance l’action.
- **L’interface s’adapte** : thème clair, sombre ou calé sur l’appareil (bouton soleil/lune en haut, ou *Réglages › Apparence*), version mobile, installable comme application (PWA).

## Démarrage

```sh
npm install
npm run dev             # interface sur http://127.0.0.1:5173, API sur :3001
```

Ouvrez ensuite **Réglages › Fournisseur d’IA** : choisissez un fournisseur (OpenAI, Mistral, OpenRouter, Groq, Ollama, LM Studio ou tout endpoint compatible OpenAI), collez votre clé, cliquez sur *Tester la connexion*, puis *Enregistrer*. Aucun fichier à modifier.

### Où va la clé ?

- Elle est envoyée **une seule fois** au serveur Lexis, qui l’enregistre dans `data/settings.json` (droits `600`, dossier ignoré par Git).
- Elle n’est **jamais renvoyée** au navigateur : l’interface n’affiche qu’un indice (`sk-…1234`). Laissez le champ vide pour la conserver.
- Seule la machine qui héberge le serveur peut la modifier, sauf si `LEXIS_ACCESS_TOKEN` est défini, auquel cas ce code est exigé. Derrière un proxy inverse, l’exception « machine locale » est désactivée.
- Les requêtes venant d’un autre site sont refusées (contrôle de l’en-tête `Origin` et du type `application/json`).
- *Revenir au fichier .env* efface les réglages faits dans l’application.

### Modèle local (aucune clé, aucun envoi externe)

Avec [Ollama](https://ollama.com) : `ollama pull qwen2.5:7b`, puis dans *Réglages*, choisissez « Ollama (local) ». Si un fournisseur refuse le mode JSON (`response_format`), désactivez l’option *Mode JSON*.

### Production

```sh
npm run build
npm start               # sert l’interface (dist/) et l’API sur le même port
```

Avant d’exposer le serveur (`HOST=0.0.0.0`), définissez `LEXIS_ACCESS_TOKEN`. L’interface demande alors ce code dans *Réglages*. Placez le serveur derrière un proxy HTTPS ; si ce proxy renseigne `X-Forwarded-For`, réglez `LEXIS_TRUST_PROXY=1` pour que la limitation de débit voie la vraie adresse.

### Vercel

`vercel.json` publie l’interface et dirige `/api/*` vers `api/index.js`. Dans les variables d’environnement du projet, définissez `OPENAI_API_KEY`, `OPENAI_BASE_URL` (`https://api.groq.com/openai/v1` pour Groq) et `OPENAI_MODEL` (`openai/gpt-oss-120b`). Les réglages du fournisseur y sont en lecture seule.

Sans `LEXIS_ACCESS_TOKEN`, toute personne qui connaît l’adresse peut consommer le quota de votre clé.

## Configuration du serveur (facultative)

Le fichier `.env` n’est plus nécessaire. Copiez `.env.example` seulement pour changer les réglages du serveur, ou pour fournir des valeurs par défaut au fournisseur (déploiement automatisé, par exemple). Les réglages faits dans l’application priment sur ces valeurs.

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `OPENAI_API_KEY` | — | Clé par défaut (remplaçable dans l’application) |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Endpoint par défaut |
| `OPENAI_MODEL` | `gpt-4o-mini` | Modèle par défaut |
| `LEXIS_JSON_MODE` | `1` | `0` pour ne pas envoyer `response_format` par défaut |
| `LEXIS_DATA_DIR` | `data` | Dossier de `settings.json` (réglages saisis dans l’application) |
| `LEXIS_TIMEOUT_MS` | `90000` | Durée maximale d’une génération |
| `HOST` / `PORT` | `127.0.0.1` / `3001` | Adresse d’écoute du serveur |
| `LEXIS_ACCESS_TOKEN` | — | Code d’accès exigé par l’API (recommandé hors local) |
| `LEXIS_RATE_LIMIT` | `30` | Requêtes au modèle par minute et par IP (`0` = illimité) |
| `LEXIS_TRUST_PROXY` | `0` | `1` derrière un proxy inverse |

## Extension de navigateur (Chrome, Edge)

1. `chrome://extensions` → activer le *mode développeur* → *Charger l’extension non empaquetée* → dossier `extension/`.
2. Dans les options de l’extension, indiquez l’adresse du serveur (par défaut `http://127.0.0.1:3001`) et le code d’accès éventuel.
3. Sélectionnez du texte sur n’importe quelle page → clic droit → **Lexis** → *Corriger* ou un registre. Dans un champ éditable (Gmail, LinkedIn, formulaires), le bouton *Remplacer la sélection* insère le résultat.

`npm run extension:zip` produit une archive à publier ; l’extension embarque une copie de `shared/options.js`, à resynchroniser avec `npm run extension:sync` (un test échoue si elle diverge).

## API

Toutes les routes `POST` acceptent `"stream": true` : la réponse devient un flux SSE avec des événements `partial` (aperçu), puis `result` ou `error`.

| Route | Corps principal |
| --- | --- |
| `GET /api/health` | État : modèle, fournisseur, local ou non, code d’accès requis, droit de configurer |
| `GET` / `PUT` / `DELETE /api/settings` | Lire (clé masquée), modifier (`baseUrl`, `model`, `apiKey` (`null` pour supprimer), `jsonMode`), réinitialiser |
| `POST /api/settings/test` | Tester une configuration via `GET /models` sans l’enregistrer |
| `POST /api/reformulate` | `texte`, `mode` (`unique` \| `comparer`), `registre`, `format`, `longueur`, `variante`, `inclusif`, `exemples` |
| `POST /api/correct` | `texte`, `variante` |
| `POST /api/conversation` | `brouillon`, `fil` (`[{auteur: "moi" \| "interlocuteur", texte}]`), `adresse` et options de style |
| `POST /api/exercise` | `registre`, `difficulte` |
| `POST /api/evaluate` | `registre`, `phrase`, `reponse` |

Les options sont comparées à des listes fermées (`shared/options.js`) : aucune valeur libre n’atteint le prompt système.

## Structure

```
shared/options.js   registres, formats, variantes… (source unique client + serveur)
server/             API Node sans dépendance : app, prompts, fournisseur (streaming), réglages, statique
data/               réglages saisis dans l’application (créé au premier enregistrement, ignoré par Git)
src/                interface React : vues, composants, utilitaires (diff, API, stockage)
extension/          extension Chrome/Edge (Manifest V3)
public/             manifeste PWA, service worker, icônes
test/               tests unitaires et d’intégration (faux fournisseur)
```

## Qualité

```sh
npm test        # node:test, sans clé API (faux fournisseur intégré)
npm run lint    # ESLint
npm run check   # lint + tests + build
```

## Dépannage

- **401 / 403** : clé refusée par le fournisseur. **404** : vérifiez l’identifiant du modèle (le test de connexion propose la liste des modèles disponibles).
- **429** : quota du fournisseur, ou limite `LEXIS_RATE_LIMIT` du serveur Lexis (le message précise le délai).
- **502 / 503 / 504** : Lexis réessaie automatiquement deux fois avant d’afficher l’erreur.
- **400 « mode JSON »** : désactivez *Mode JSON* dans Réglages.
- **« Modification réservée »** : vous configurez depuis une autre machine ; définissez `LEXIS_ACCESS_TOKEN` sur le serveur.
- Les réglages faits dans l’application s’appliquent immédiatement ; une modification de `.env` demande de relancer le serveur.

L’historique, les préférences et les progrès restent dans le stockage local du navigateur. Les textes ne sont envoyés au fournisseur que lorsque vous lancez une action.
