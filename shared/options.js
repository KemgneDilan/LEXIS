// Source unique des options linguistiques, partagée par le serveur et l'interface.

export const REGISTERS = [
  { id: "courant", name: "Courant", description: "Clair et naturel, sans familiarité", color: "slate" },
  { id: "professionnel", name: "Professionnel", description: "Direct, neutre, orienté action", color: "blue" },
  { id: "soutenu", name: "Soutenu", description: "Élégant, lexique choisi", color: "green" },
  { id: "academique", name: "Académique", description: "Rigoureux, nuancé, argumenté", color: "sand" },
  { id: "administratif", name: "Administratif", description: "Formules consacrées, précision statutaire", color: "gray" },
  { id: "litteraire", name: "Littéraire", description: "Rythme travaillé, images sobres", color: "rose" },
];

export const FORMATS = [
  { id: "libre", name: "Texte libre", hint: "" },
  { id: "courriel", name: "Courriel", hint: "un courriel, avec formule d’appel et formule de politesse adaptées si le texte s’y prête" },
  { id: "courrier-administratif", name: "Courrier administratif", hint: "un courrier adressé à une administration, avec objet implicite clair et formule de politesse consacrée" },
  { id: "lettre-motivation", name: "Lettre de motivation", hint: "un extrait de lettre de motivation, valorisant sans exagération" },
  { id: "relance", name: "Relance", hint: "une relance courtoise mais ferme (facture, réponse attendue, dossier)" },
  { id: "reclamation", name: "Réclamation", hint: "une réclamation factuelle, ferme et sans agressivité" },
  { id: "message-enseignant", name: "Message à un enseignant", hint: "un message respectueux adressé à un enseignant ou à une école" },
  { id: "publication", name: "Publication professionnelle", hint: "une publication pour un réseau professionnel, lisible et engageante" },
];

export const LENGTHS = [
  { id: "plus-court", name: "Plus court", hint: "Condense nettement le texte (environ 30 % de mots en moins) sans perdre d’information essentielle." },
  { id: "identique", name: "Identique", hint: "Garde une longueur proche de l’original." },
  { id: "plus-developpe", name: "Plus développé", hint: "Développe légèrement la formulation (transitions, précisions de forme) sans ajouter de fait nouveau." },
];

export const VARIANTS = [
  { id: "france", name: "France" },
  { id: "belgique", name: "Belgique" },
  { id: "suisse", name: "Suisse" },
  { id: "quebec", name: "Québec" },
  { id: "afrique", name: "Afrique francophone" },
];

export const ADDRESSES = [
  { id: "vouvoiement", name: "Vouvoiement" },
  { id: "tutoiement", name: "Tutoiement" },
];

export const CORRECTION_CATEGORIES = [
  { id: "orthographe", name: "Orthographe" },
  { id: "accord", name: "Accord" },
  { id: "conjugaison", name: "Conjugaison" },
  { id: "anglicisme", name: "Anglicisme" },
  { id: "pleonasme", name: "Pléonasme" },
  { id: "syntaxe", name: "Syntaxe" },
  { id: "ponctuation", name: "Ponctuation" },
  { id: "ton", name: "Cohérence du ton" },
  { id: "autre", name: "Autre" },
];

export const DIFFICULTIES = [
  { id: "debutant", name: "Débutant (A2-B1)" },
  { id: "intermediaire", name: "Intermédiaire (B2)" },
  { id: "avance", name: "Avancé (C1-C2)" },
];

export const LIMITS = {
  text: 10_000,
  message: 5_000,
  thread: 12,
  examples: 3,
  exampleLength: 600,
  document: 30_000,
};

export const DEFAULT_OPTIONS = {
  registre: "professionnel",
  format: "libre",
  longueur: "identique",
  variante: "france",
  inclusif: false,
  adresse: "vouvoiement",
};

export function findOption(list, id) {
  return list.find((item) => item.id === id);
}
