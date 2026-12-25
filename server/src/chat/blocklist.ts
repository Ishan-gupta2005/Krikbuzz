// The floor of the moderation: instant, free, and still there when the AI provider is down.
// It holds only words that are never fine in a cricket chat. Anything that depends on
// context ("what a stupid shot" is fine) is left to the AI.
const WORDS = [
  // English
  'fuck', 'fck', 'fuk', 'fucker', 'fucking', 'fucked', 'motherfucker', 'shit', 'bullshit', 'bitch', 'btch', 'bastard',
  'asshole', 'arsehole', 'cunt', 'dick', 'dickhead', 'prick', 'pussy', 'slut', 'whore', 'wanker', 'retard', 'kys',
  // Slurs
  'nigger', 'nigga', 'faggot', 'paki', 'chink', 'tranny', 'katua', 'katwa', 'chamar', 'bhangi',
  // Hindi and Hinglish
  'madarchod', 'maderchod', 'behenchod', 'bhenchod', 'benchod', 'bhosdike', 'bhosdika', 'bhosadike',
  'bhosda', 'chutiya', 'chutiye', 'chutia', 'chutiyapa', 'choot', 'gandu', 'gaandu', 'gaand', 'randi',
  'harami', 'haramkhor', 'haramzada', 'haramzade', 'lodu', 'lauda', 'laude', 'lavde', 'lavda', 'loda', 'lode',
  'jhatu', 'jhaatu', 'kutte', 'kutiya', 'tatti', 'suar',
  // Hindi, Devanagari
  'मादरचोद', 'बहनचोद', 'भोसड़ीके', 'चूतिया', 'चुतिया', 'गांडू', 'रंडी', 'हरामी', 'हरामखोर', 'कुत्ते', 'लौड़ा',
];

const PHRASES = [
  /\b(kil|shot|stab|beat|rape|hang|murder|find) (you|u|yourself|urself|ur|your|yor) ?(family|house|mother|mom)?\b/,
  /\bgo die\b/,
  /\b(jan se )?mar (dalunga|dalungi|dunga|denge|dalenge)\b/,
  // Insults aimed at a person, not at a shot or a team
  /\b(you|u|ur|your|youre|tu|tum) (are |r |al |is |a |an |such |so |the |fucking |bloody |biggest |ek )*(idiot|moron|stupid|dumb|loser|ugly|trash|garbage|pathetic|worthless|pagal|gadha|bewakof)\b/,
];

const LOOKALIKES: Record<string, string> = {
  '@': 'a', '4': 'a', '3': 'e', '1': 'i', '!': 'i', '0': 'o', '$': 's', '5': 's', '7': 't', '+': 't',
};

// Turns "F.U.U.C.K", "fuuuck" and "$h1t" into plain words.
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFC')
    .replace(/[@431!0$57+](?=\S)|(?<=\S)[@431!0$57+]/g, (c) => LOOKALIKES[c]!)
    .replace(/['’*]/g, '') // you're -> youre, f*ck -> fck
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .replace(/(\p{L})\1+/gu, '$1') // same letter repeated -> once
    .replace(/\b(?:[a-z] ){2,}[a-z]\b/g, (letters) => letters.replaceAll(' ', '')) // f u c k -> fuck
    .trim();
}

// The list goes through the same steps, so "pussy" is stored the way it will be compared.
const BLOCKED = new Set(WORDS.map(normalise));

export function isBlocked(text: string): boolean {
  const plain = normalise(text);
  // Whole words only, so names and words that merely contain a blocked one are fine.
  return plain.split(' ').some((word) => BLOCKED.has(word)) || PHRASES.some((phrase) => phrase.test(plain));
}
