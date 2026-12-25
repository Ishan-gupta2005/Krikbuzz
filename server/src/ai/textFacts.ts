import { MALABAR, THAR } from '../cricket/teams.ts';

// Helpers that find the checkable facts in a text: its numbers and the players it names.

const NUMBER_WORDS: Record<string, string> = {
  zero: '0', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
  eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17',
  eighteen: '18', nineteen: '19', twenty: '20', thirty: '30', forty: '40', fifty: '50', hundred: '100',
};

// All numbers in a text, written as digits or words. "one" is left out because it is so often
// not a number ("no one", "that one").
export function numbersIn(text: string): string[] {
  const digits = text.match(/\d+(?:\.\d+)?/g) ?? [];
  const words = (text.toLowerCase().match(/[a-z]+/g) ?? []).flatMap((word) => NUMBER_WORDS[word] ?? []);
  return [...digits.map(tidy), ...words];
}

// "7.50" and "7.5" are the same number.
function tidy(number: string): string {
  return String(Number(number));
}

const ALL_PLAYERS = [...MALABAR.players, ...THAR.players];

// Players named by full name, first name or surname.
export function playersIn(text: string): string[] {
  const words = new Set(text.match(/\p{L}+/gu) ?? []);
  return ALL_PLAYERS.filter((player) => player.split(' ').some((part) => words.has(part)));
}

export const KNOWN_NAMES = new Set([...ALL_PLAYERS, MALABAR.name, THAR.name].flatMap((name) => name.split(' ')));
